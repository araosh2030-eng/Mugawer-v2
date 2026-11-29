/**
 * Parameterized SQL queries & DTO mappers for the Collection Organisations module (`/api/v1/collector/*`).
 *
 * Security & scale guarantees:
 * - Every SQL query uses bound parameters (`?`).
 * - Cross-org ID isolation: single-record reads verify `org_id = ?` (or open `status = 'requested'`).
 * - List endpoints use cursor pagination (20 per page + Load more).
 * - Money values are integer piasters everywhere.
 */

import type { DatabaseSync } from 'node:sqlite';
import {
  COLLECTOR_CONFIG,
  COLLECTOR_MATERIALS,
  type CollectorMaterialKey,
  type CollectorOrgKind,
  type CollectorVehicleType,
} from '../../../src/config/collectorConfig.ts';
import type { BusinessDisposalLineComputed } from '../../../src/lib/businessRules.ts';
import { haversineDistanceMeters } from '../../../src/lib/businessRules.ts';
import {
  calculateEnvironmentalImpact,
  roundMetric,
  type SellItemInput,
} from '../../../src/lib/citizenRules.ts';
import {
  aggregateRequestsByArea,
  extractDistrictFromAddress,
  normalizeCollectorMaterialKey,
  type AreaClusterSummary,
  type ManualRoundStop,
  type UnifiedMaterialLine,
} from '../../../src/lib/collectorRules.ts';
import { multiplyPiasters } from '../../../src/lib/money.ts';
import { decodeCursor, parsePageLimit, sliceCursorPage } from '../../pagination.ts';

export interface CollectorOrgProfileDTO {
  id: string;
  userId: string;
  orgName: string;
  kind: CollectorOrgKind;
  responsibleName: string;
  commercialRegister: string | null;
  address: string;
  district: string;
  lat: number | null;
  lng: number | null;
  ratingScore: number;
  ratingCount: number;
  monthlyFeePiasters: number;
  createdAt: string;
  updatedAt: string;
}

export interface CollectorDriverDTO {
  id: string;
  orgId: string;
  name: string;
  mobile: string;
  vehicleType: CollectorVehicleType;
  vehiclePlate: string;
  active: boolean;
  completedJobsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CollectorRoundDTO {
  id: string;
  orgId: string;
  title: string;
  status: 'active' | 'completed' | 'cancelled';
  stops: ManualRoundStop[];
  createdAt: string;
  updatedAt: string;
}

export interface UnifiedCollectionRequestDTO {
  id: string;
  source: 'business' | 'citizen';
  status: 'requested' | 'confirmed' | 'collected' | 'completed' | 'cancelled';
  isPriority: boolean;
  sellerName: string;
  sellerType: 'restaurant' | 'shop' | 'citizen';
  branchName: string | null;
  address: string;
  districtKey: string;
  districtNameAr: string;
  districtNameEn: string;
  lat: number;
  lng: number;
  distanceKm: number | null;
  preferredWindow: string;
  notes: string;
  photos: string[];
  items: UnifiedMaterialLine[];
  actualItems: UnifiedMaterialLine[] | null;
  totalWeightKg: number;
  estimatedValuePiasters: number;
  actualValuePiasters: number | null;
  collectorOrgId: string | null;
  collectorOrgName: string | null;
  collectorOrgKind: CollectorOrgKind | null;
  assignedDriverId: string | null;
  assignedDriverName: string | null;
  assignedVehicleType: CollectorVehicleType | null;
  assignedVehiclePlate: string | null;
  createdAt: string;
  confirmedAt: string | null;
  collectedAt: string | null;
  completedAt: string | null;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw !== 'string' || !raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapCollectorOrgRow(row: Record<string, unknown>): CollectorOrgProfileDTO {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    orgName: String(row.org_name),
    kind: row.kind === 'shop' ? 'shop' : 'company',
    responsibleName: String(row.responsible_name),
    commercialRegister: row.commercial_register ? String(row.commercial_register) : null,
    address: String(row.address ?? ''),
    district: String(row.district ?? 'cairo_center'),
    lat: typeof row.lat === 'number' ? row.lat : null,
    lng: typeof row.lng === 'number' ? row.lng : null,
    ratingScore: roundMetric(Number(row.rating_score ?? 5), 1),
    ratingCount: Math.trunc(Number(row.rating_count ?? 0)),
    monthlyFeePiasters: COLLECTOR_CONFIG.monthlyFeePiasters,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapDriverRow(row: Record<string, unknown>): CollectorDriverDTO {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    name: String(row.name),
    mobile: String(row.mobile),
    vehicleType: String(row.vehicle_type) as CollectorVehicleType,
    vehiclePlate: String(row.vehicle_plate ?? ''),
    active: Number(row.active) === 1,
    completedJobsCount: Math.trunc(Number(row.completed_jobs_count ?? 0)),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapRoundRow(row: Record<string, unknown>): CollectorRoundDTO {
  const statusRaw = String(row.status ?? 'active');
  const status =
    statusRaw === 'completed' || statusRaw === 'cancelled' ? statusRaw : 'active';
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    title: String(row.title ?? ''),
    status,
    stops: safeJsonParse<ManualRoundStop[]>(row.stops_json, []),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function getCollectorOrgByUserId(
  conn: DatabaseSync,
  userId: string
): CollectorOrgProfileDTO | null {
  const row = conn
    .prepare('SELECT * FROM collector_orgs WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;
  return row ? mapCollectorOrgRow(row) : null;
}

export function getCollectorOrgById(
  conn: DatabaseSync,
  orgId: string
): CollectorOrgProfileDTO | null {
  const row = conn
    .prepare('SELECT * FROM collector_orgs WHERE id = ?')
    .get(orgId) as Record<string, unknown> | undefined;
  return row ? mapCollectorOrgRow(row) : null;
}

function mapBusinessItemsToUnified(items: BusinessDisposalLineComputed[]): UnifiedMaterialLine[] {
  return items.map((line) => ({
    materialKey: normalizeCollectorMaterialKey({
      material: line.material,
      catalogItemId: line.catalogItemId,
      nameAr: line.nameAr,
      nameEn: line.nameEn,
    }),
    catalogItemId: line.catalogItemId,
    businessMaterial: line.material,
    nameAr: line.nameAr,
    nameEn: line.nameEn,
    quantity: Number(line.quantity),
    unit: line.unit === 'liter' ? 'liter' : 'kg',
    weightKg: Number(line.weightKg ?? line.quantity),
    unitPricePiasters: Math.trunc(Number(line.unitPricePiasters ?? 0)),
    lineTotalPiasters: Math.trunc(Number(line.lineTotalPiasters ?? 0)),
  }));
}

function mapCitizenItemsToUnified(items: SellItemInput[]): UnifiedMaterialLine[] {
  return items.map((item) => {
    const qty = Number(item.quantity ?? 0);
    const weightKg =
      item.inputUnit === 'g'
        ? roundMetric(qty / 1000, 3)
        : item.unit === 'piece'
          ? roundMetric(qty * 2.5, 3)
          : roundMetric(qty, 3);
    const unitPricePiasters = Math.trunc(Number(item.unitPricePiasters ?? 0));
    const effectivePricingQty = item.inputUnit === 'g' ? qty / 1000 : qty;
    const lineTotalPiasters = multiplyPiasters(unitPricePiasters, effectivePricingQty);
    return {
      materialKey: normalizeCollectorMaterialKey({
        catalogItemId: item.catalogItemId,
        category: item.category,
        nameAr: item.nameAr,
        nameEn: item.nameEn,
      }),
      catalogItemId: item.catalogItemId,
      nameAr: item.nameAr,
      nameEn: item.nameEn,
      quantity: item.inputUnit === 'g' ? roundMetric(qty / 1000, 3) : roundMetric(qty, 3),
      unit: item.unit === 'piece' ? 'piece' : 'kg',
      weightKg,
      unitPricePiasters,
      lineTotalPiasters,
    };
  });
}

function mapBusinessRequestRowToUnified(
  row: Record<string, unknown>,
  orgCoords?: { lat: number | null; lng: number | null }
): UnifiedCollectionRequestDTO {
  const rawItems = safeJsonParse<BusinessDisposalLineComputed[]>(row.items_json, []);
  const rawActual = row.actual_items_json
    ? safeJsonParse<BusinessDisposalLineComputed[]>(row.actual_items_json, [])
    : null;
  const items = mapBusinessItemsToUnified(rawItems);
  const actualItems = rawActual ? mapBusinessItemsToUnified(rawActual) : null;
  const activeItems = actualItems ?? items;
  const totalWeightKg = roundMetric(
    activeItems.reduce((sum, i) => sum + i.weightKg, 0),
    2
  );

  const address = String(row.branch_address_snapshot ?? '');
  const rawLat = typeof row.branch_lat === 'number' ? row.branch_lat : null;
  const rawLng = typeof row.branch_lng === 'number' ? row.branch_lng : null;
  const district = extractDistrictFromAddress(address, rawLat, rawLng);
  const lat = rawLat ?? district.lat;
  const lng = rawLng ?? district.lng;

  const distanceKm =
    orgCoords && typeof orgCoords.lat === 'number' && typeof orgCoords.lng === 'number'
      ? roundMetric(haversineDistanceMeters(orgCoords.lat, orgCoords.lng, lat, lng) / 1000, 1)
      : null;

  return {
    id: String(row.id),
    source: 'business',
    status: String(row.status) as UnifiedCollectionRequestDTO['status'],
    isPriority: Number(row.is_priority) === 1,
    sellerName: String(row.business_name ?? row.branch_name_snapshot ?? 'نشاط تجاري'),
    sellerType: row.activity_type === 'shop' ? 'shop' : 'restaurant',
    branchName: row.branch_name_snapshot ? String(row.branch_name_snapshot) : null,
    address,
    districtKey: district.key,
    districtNameAr: district.nameAr,
    districtNameEn: district.nameEn,
    lat,
    lng,
    distanceKm,
    preferredWindow: String(row.preferred_window ?? '10:00 - 14:00'),
    notes: String(row.notes ?? ''),
    photos: safeJsonParse<string[]>(row.photos_json, []),
    items,
    actualItems,
    totalWeightKg,
    estimatedValuePiasters: Math.trunc(Number(row.estimated_value_piasters ?? 0)),
    actualValuePiasters:
      row.actual_value_piasters !== null && row.actual_value_piasters !== undefined
        ? Math.trunc(Number(row.actual_value_piasters))
        : null,
    collectorOrgId: row.collector_org_id ? String(row.collector_org_id) : null,
    collectorOrgName: row.collector_org_name ? String(row.collector_org_name) : null,
    collectorOrgKind:
      row.collector_org_kind === 'company' || row.collector_org_kind === 'shop'
        ? row.collector_org_kind
        : null,
    assignedDriverId: row.assigned_driver_id ? String(row.assigned_driver_id) : null,
    assignedDriverName: row.driver_name ? String(row.driver_name) : null,
    assignedVehicleType: row.driver_vehicle_type
      ? (String(row.driver_vehicle_type) as CollectorVehicleType)
      : null,
    assignedVehiclePlate: row.driver_vehicle_plate ? String(row.driver_vehicle_plate) : null,
    createdAt: String(row.created_at),
    confirmedAt: row.confirmed_at ? String(row.confirmed_at) : null,
    collectedAt: row.collected_at ? String(row.collected_at) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
  };
}

function mapCitizenRequestRowToUnified(
  row: Record<string, unknown>,
  orgCoords?: { lat: number | null; lng: number | null }
): UnifiedCollectionRequestDTO {
  const rawItems = safeJsonParse<SellItemInput[]>(row.items_json, []);
  const items = mapCitizenItemsToUnified(rawItems);
  const totalWeightKg = roundMetric(
    items.reduce((sum, i) => sum + i.weightKg, 0),
    2
  );

  const address = String(row.address_snapshot ?? '');
  const rawLat =
    typeof row.lat === 'number'
      ? row.lat
      : typeof row.user_lat === 'number'
        ? row.user_lat
        : null;
  const rawLng =
    typeof row.lng === 'number'
      ? row.lng
      : typeof row.user_lng === 'number'
        ? row.user_lng
        : null;
  const district = extractDistrictFromAddress(
    String(row.district || address),
    rawLat,
    rawLng
  );
  const lat = rawLat ?? district.lat;
  const lng = rawLng ?? district.lng;

  const distanceKm =
    orgCoords && typeof orgCoords.lat === 'number' && typeof orgCoords.lng === 'number'
      ? roundMetric(haversineDistanceMeters(orgCoords.lat, orgCoords.lng, lat, lng) / 1000, 1)
      : null;

  const sellerFullName = `${String(row.first_name ?? '')} ${String(row.second_name ?? '')}`.trim();

  return {
    id: String(row.id),
    source: 'citizen',
    status: String(row.status) as UnifiedCollectionRequestDTO['status'],
    isPriority: false,
    sellerName: sellerFullName || 'مواطن مُجاور',
    sellerType: 'citizen',
    branchName: null,
    address,
    districtKey: district.key,
    districtNameAr: district.nameAr,
    districtNameEn: district.nameEn,
    lat,
    lng,
    distanceKm,
    preferredWindow: String(row.preferred_window ?? '10:00 - 14:00'),
    notes: String(row.notes ?? ''),
    photos: safeJsonParse<string[]>(row.photos_json, []),
    items,
    actualItems: row.status === 'collected' || row.status === 'completed' ? items : null,
    totalWeightKg,
    estimatedValuePiasters: Math.trunc(Number(row.estimated_total_piasters ?? 0)),
    actualValuePiasters:
      row.final_total_piasters !== null && row.final_total_piasters !== undefined
        ? Math.trunc(Number(row.final_total_piasters))
        : null,
    collectorOrgId: row.collector_org_id ? String(row.collector_org_id) : null,
    collectorOrgName: row.collector_org_name ? String(row.collector_org_name) : null,
    collectorOrgKind:
      row.collector_org_kind === 'company' || row.collector_org_kind === 'shop'
        ? row.collector_org_kind
        : null,
    assignedDriverId: row.assigned_driver_id ? String(row.assigned_driver_id) : null,
    assignedDriverName: row.driver_name ? String(row.driver_name) : null,
    assignedVehicleType: row.driver_vehicle_type
      ? (String(row.driver_vehicle_type) as CollectorVehicleType)
      : null,
    assignedVehiclePlate: row.driver_vehicle_plate ? String(row.driver_vehicle_plate) : null,
    createdAt: String(row.created_at),
    confirmedAt: null,
    collectedAt: row.collected_at ? String(row.collected_at) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
  };
}

/**
 * Fetches all open (`status = 'requested' AND collector_org_id IS NULL`) collection requests
 * across both Restaurants/Shops and Citizens, sorted Priority DESC, CreatedAt DESC.
 */
export function fetchAllOpenRequests(
  conn: DatabaseSync,
  orgCoords?: { lat: number | null; lng: number | null },
  filters?: {
    material?: string;
    district?: string;
    minQuantity?: number;
    q?: string;
  }
): UnifiedCollectionRequestDTO[] {
  const bizRows = conn
    .prepare(`
      SELECT r.*, b.business_name, b.activity_type
      FROM business_disposal_requests r
      JOIN businesses b ON b.id = r.business_id
      WHERE r.status = 'requested' AND r.collector_org_id IS NULL
      ORDER BY r.is_priority DESC, r.created_at DESC, r.id DESC
      LIMIT 300
    `)
    .all() as Array<Record<string, unknown>>;

  const citizenRows = conn
    .prepare(`
      SELECT sr.*, u.first_name, u.second_name, u.lat AS user_lat, u.lng AS user_lng
      FROM sell_requests sr
      JOIN users u ON u.id = sr.user_id
      WHERE sr.status = 'requested' AND sr.collector_org_id IS NULL
      ORDER BY sr.created_at DESC, sr.id DESC
      LIMIT 300
    `)
    .all() as Array<Record<string, unknown>>;

  let all: UnifiedCollectionRequestDTO[] = [
    ...bizRows.map((r) => mapBusinessRequestRowToUnified(r, orgCoords)),
    ...citizenRows.map((r) => mapCitizenRequestRowToUnified(r, orgCoords)),
  ];

  // Apply server-side filters
  const matFilter = filters?.material?.trim().toLowerCase();
  if (matFilter && matFilter !== 'all') {
    all = all.filter((req) => req.items.some((i) => i.materialKey === matFilter));
  }

  const distFilter = filters?.district?.trim().toLowerCase();
  if (distFilter && distFilter !== 'all') {
    all = all.filter(
      (req) =>
        req.districtKey === distFilter ||
        req.districtNameAr.toLowerCase().includes(distFilter) ||
        req.districtNameEn.toLowerCase().includes(distFilter)
    );
  }

  if (typeof filters?.minQuantity === 'number' && Number.isFinite(filters.minQuantity) && filters.minQuantity > 0) {
    const minQ = filters.minQuantity;
    all = all.filter((req) => {
      if (matFilter && matFilter !== 'all') {
        const matTotal = req.items
          .filter((i) => i.materialKey === matFilter)
          .reduce((s, i) => s + i.quantity, 0);
        return matTotal >= minQ;
      }
      return req.totalWeightKg >= minQ;
    });
  }

  const qFilter = filters?.q?.trim().toLowerCase();
  if (qFilter) {
    all = all.filter(
      (req) =>
        req.sellerName.toLowerCase().includes(qFilter) ||
        req.address.toLowerCase().includes(qFilter) ||
        req.districtNameAr.toLowerCase().includes(qFilter) ||
        req.districtNameEn.toLowerCase().includes(qFilter) ||
        req.items.some(
          (i) => i.nameAr.toLowerCase().includes(qFilter) || i.nameEn.toLowerCase().includes(qFilter)
        )
    );
  }

  // Sort: Premium Priority FIRST, then newest created_at DESC, then id DESC
  all.sort((a, b) => {
    if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
    if (b.createdAt !== a.createdAt) return b.createdAt.localeCompare(a.createdAt);
    return b.id.localeCompare(a.id);
  });

  return all;
}

/**
 * Paginated open requests feed (20 per page + keyset cursor).
 */
export function listOpenRequestsPaginated(
  conn: DatabaseSync,
  params: {
    orgCoords?: { lat: number | null; lng: number | null };
    material?: string;
    district?: string;
    minQuantity?: number;
    q?: string;
    limit?: unknown;
    cursor?: unknown;
  }
): { items: UnifiedCollectionRequestDTO[]; nextCursor: string | null; totalOpenCount: number } {
  const limit = parsePageLimit(params.limit);
  const cursor = decodeCursor(params.cursor);
  const all = fetchAllOpenRequests(conn, params.orgCoords, {
    material: params.material,
    district: params.district,
    minQuantity: params.minQuantity,
    q: params.q,
  });

  let filtered = all;
  if (cursor) {
    // Cursor value packs `${isPriority ? '1' : '0'}|${createdAt}`
    const curVal = String(cursor.v);
    filtered = all.filter((r) => {
      const k = `${r.isPriority ? '1' : '0'}|${r.createdAt}`;
      return k < curVal || (k === curVal && r.id < cursor.id);
    });
  }

  const sliced = sliceCursorPage(filtered.slice(0, limit + 1), limit, (r) => ({
    v: `${r.isPriority ? '1' : '0'}|${r.createdAt}`,
    id: r.id,
  }));

  return {
    items: sliced.pageRows,
    nextCursor: sliced.nextCursor,
    totalOpenCount: all.length,
  };
}

/**
 * Aggregates open requests into areas (districts) with material breakdown & quantities.
 */
export function listOpenAreas(
  conn: DatabaseSync,
  orgCoords?: { lat: number | null; lng: number | null },
  filters?: { material?: string; minQuantity?: number }
): AreaClusterSummary[] {
  const open = fetchAllOpenRequests(conn, orgCoords, filters);
  return aggregateRequestsByArea(open, orgCoords);
}

/**
 * Reads a single unified request ONLY if it is still open OR already owned by `orgId`.
 * Returns `null` (-> 404) if it belongs to another collector organisation!
 */
export function getUnifiedRequestForOrg(
  conn: DatabaseSync,
  orgId: string,
  requestId: string,
  orgCoords?: { lat: number | null; lng: number | null }
): UnifiedCollectionRequestDTO | null {
  const bizRow = conn
    .prepare(`
      SELECT r.*, b.business_name, b.activity_type,
             d.name AS driver_name, d.vehicle_type AS driver_vehicle_type, d.vehicle_plate AS driver_vehicle_plate
      FROM business_disposal_requests r
      JOIN businesses b ON b.id = r.business_id
      LEFT JOIN collector_drivers d ON d.id = r.assigned_driver_id AND d.org_id = r.collector_org_id
      WHERE r.id = ?
        AND ((r.status = 'requested' AND r.collector_org_id IS NULL) OR r.collector_org_id = ?)
    `)
    .get(requestId, orgId) as Record<string, unknown> | undefined;

  if (bizRow) {
    return mapBusinessRequestRowToUnified(bizRow, orgCoords);
  }

  const citizenRow = conn
    .prepare(`
      SELECT sr.*, u.first_name, u.second_name, u.lat AS user_lat, u.lng AS user_lng,
             d.name AS driver_name, d.vehicle_type AS driver_vehicle_type, d.vehicle_plate AS driver_vehicle_plate
      FROM sell_requests sr
      JOIN users u ON u.id = sr.user_id
      LEFT JOIN collector_drivers d ON d.id = sr.assigned_driver_id AND d.org_id = sr.collector_org_id
      WHERE sr.id = ?
        AND ((sr.status = 'requested' AND sr.collector_org_id IS NULL) OR sr.collector_org_id = ?)
    `)
    .get(requestId, orgId) as Record<string, unknown> | undefined;

  if (citizenRow) {
    return mapCitizenRequestRowToUnified(citizenRow, orgCoords);
  }

  return null;
}

/**
 * Paginated list of jobs accepted/owned by this collector organisation (`my-jobs`).
 */
export function listOrgJobsPaginated(
  conn: DatabaseSync,
  params: {
    orgId: string;
    orgCoords?: { lat: number | null; lng: number | null };
    status?: string;
    driverId?: string;
    limit?: unknown;
    cursor?: unknown;
  }
): { items: UnifiedCollectionRequestDTO[]; nextCursor: string | null } {
  const limit = parsePageLimit(params.limit);
  const cursor = decodeCursor(params.cursor);

  const bizBinds: Array<string | number> = [params.orgId];
  let bizSql = `
    SELECT r.*, b.business_name, b.activity_type,
           d.name AS driver_name, d.vehicle_type AS driver_vehicle_type, d.vehicle_plate AS driver_vehicle_plate
    FROM business_disposal_requests r
    JOIN businesses b ON b.id = r.business_id
    LEFT JOIN collector_drivers d ON d.id = r.assigned_driver_id AND d.org_id = r.collector_org_id
    WHERE r.collector_org_id = ?
  `;
  if (params.status && params.status !== 'all') {
    bizSql += ' AND r.status = ?';
    bizBinds.push(params.status);
  }
  if (params.driverId && params.driverId !== 'all') {
    bizSql += ' AND r.assigned_driver_id = ?';
    bizBinds.push(params.driverId);
  }
  bizSql += ' ORDER BY r.created_at DESC, r.id DESC LIMIT 300';

  const citBinds: Array<string | number> = [params.orgId];
  let citSql = `
    SELECT sr.*, u.first_name, u.second_name, u.lat AS user_lat, u.lng AS user_lng,
           d.name AS driver_name, d.vehicle_type AS driver_vehicle_type, d.vehicle_plate AS driver_vehicle_plate
    FROM sell_requests sr
    JOIN users u ON u.id = sr.user_id
    LEFT JOIN collector_drivers d ON d.id = sr.assigned_driver_id AND d.org_id = sr.collector_org_id
    WHERE sr.collector_org_id = ?
  `;
  if (params.status && params.status !== 'all') {
    citSql += ' AND sr.status = ?';
    citBinds.push(params.status);
  }
  if (params.driverId && params.driverId !== 'all') {
    citSql += ' AND sr.assigned_driver_id = ?';
    citBinds.push(params.driverId);
  }
  citSql += ' ORDER BY sr.created_at DESC, sr.id DESC LIMIT 300';

  const bizRows = conn.prepare(bizSql).all(...bizBinds) as Array<Record<string, unknown>>;
  const citRows = conn.prepare(citSql).all(...citBinds) as Array<Record<string, unknown>>;

  let combined = [
    ...bizRows.map((r) => mapBusinessRequestRowToUnified(r, params.orgCoords)),
    ...citRows.map((r) => mapCitizenRequestRowToUnified(r, params.orgCoords)),
  ];

  combined.sort((a, b) => {
    if (b.createdAt !== a.createdAt) return b.createdAt.localeCompare(a.createdAt);
    return b.id.localeCompare(a.id);
  });

  if (cursor) {
    const curVal = String(cursor.v);
    combined = combined.filter(
      (r) => r.createdAt < curVal || (r.createdAt === curVal && r.id < cursor.id)
    );
  }

  const { pageRows, nextCursor } = sliceCursorPage(combined.slice(0, limit + 1), limit, (r) => ({
    v: r.createdAt,
    id: r.id,
  }));

  return { items: pageRows, nextCursor };
}

export function listDriversPaginated(
  conn: DatabaseSync,
  params: { orgId: string; activeOnly?: boolean; limit?: unknown; cursor?: unknown }
): { items: CollectorDriverDTO[]; nextCursor: string | null } {
  const limit = parsePageLimit(params.limit);
  const cursor = decodeCursor(params.cursor);

  let sql = 'SELECT * FROM collector_drivers WHERE org_id = ?';
  const binds: Array<string | number> = [params.orgId];

  if (params.activeOnly) {
    sql += ' AND active = 1';
  }
  if (cursor) {
    sql += ' AND (created_at < ? OR (created_at = ? AND id < ?))';
    binds.push(String(cursor.v), String(cursor.v), cursor.id);
  }
  sql += ' ORDER BY active DESC, created_at DESC, id DESC LIMIT ?';
  binds.push(limit + 1);

  const rows = conn.prepare(sql).all(...binds) as Array<Record<string, unknown>>;
  const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
    v: String(r.created_at),
    id: String(r.id),
  }));

  return { items: pageRows.map(mapDriverRow), nextCursor };
}

export function getDriverByIdForOrg(
  conn: DatabaseSync,
  orgId: string,
  driverId: string
): CollectorDriverDTO | null {
  const row = conn
    .prepare('SELECT * FROM collector_drivers WHERE id = ? AND org_id = ?')
    .get(driverId, orgId) as Record<string, unknown> | undefined;
  return row ? mapDriverRow(row) : null;
}

export function getActiveRoundForOrg(
  conn: DatabaseSync,
  orgId: string
): CollectorRoundDTO | null {
  const row = conn
    .prepare(
      "SELECT * FROM collector_rounds WHERE org_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1"
    )
    .get(orgId) as Record<string, unknown> | undefined;
  return row ? mapRoundRow(row) : null;
}

export function listRoundsForOrg(conn: DatabaseSync, orgId: string): CollectorRoundDTO[] {
  const rows = conn
    .prepare('SELECT * FROM collector_rounds WHERE org_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(orgId) as Array<Record<string, unknown>>;
  return rows.map(mapRoundRow);
}

export function getRoundByIdForOrg(
  conn: DatabaseSync,
  orgId: string,
  roundId: string
): CollectorRoundDTO | null {
  const row = conn
    .prepare('SELECT * FROM collector_rounds WHERE id = ? AND org_id = ?')
    .get(roundId, orgId) as Record<string, unknown> | undefined;
  return row ? mapRoundRow(row) : null;
}

export function listCollectorWalletTransactions(
  conn: DatabaseSync,
  params: { userId: string; limit?: unknown; cursor?: unknown }
) {
  const limit = parsePageLimit(params.limit);
  const cursor = decodeCursor(params.cursor);

  let sql = 'SELECT * FROM wallet_transactions WHERE user_id = ?';
  const binds: Array<string | number> = [params.userId];
  if (cursor) {
    sql += ' AND (created_at < ? OR (created_at = ? AND id < ?))';
    binds.push(String(cursor.v), String(cursor.v), cursor.id);
  }
  sql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
  binds.push(limit + 1);

  const rows = conn.prepare(sql).all(...binds) as Array<Record<string, unknown>>;
  const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
    v: String(r.created_at),
    id: String(r.id),
  }));

  return {
    items: pageRows.map((t) => ({
      id: String(t.id),
      type: String(t.type),
      amountPiasters: Math.trunc(Number(t.amount_piasters)),
      balanceAfterPiasters: Math.trunc(Number(t.balance_after_piasters)),
      commissionPiasters: Math.trunc(Number(t.commission_piasters)),
      netAmountPiasters: Math.trunc(Number(t.net_amount_piasters)),
      method: String(t.method),
      status: String(t.status),
      note: String(t.note),
      reference: t.reference ? String(t.reference) : null,
      createdAt: String(t.created_at),
    })),
    nextCursor,
  };
}

/**
 * Dashboard KPIs + Top 3 areas for the Home Areas Map.
 */
export function getCollectorDashboardSummary(
  conn: DatabaseSync,
  org: CollectorOrgProfileDTO,
  walletBalancePiasters: number
) {
  const now = new Date();
  const todayPrefix = `${now.toISOString().slice(0, 10)}%`;
  const monthPrefix = `${now.toISOString().slice(0, 7)}-%`;

  const todayEarnRow = conn
    .prepare(`
      SELECT COUNT(*) AS jobs_today, COALESCE(SUM(amount_piasters), 0) AS earnings_today
      FROM wallet_transactions
      WHERE user_id = ? AND type = 'collection_earning' AND created_at LIKE ?
    `)
    .get(org.userId, todayPrefix) as { jobs_today: number; earnings_today: number };

  const monthEarnRow = conn
    .prepare(`
      SELECT COUNT(*) AS jobs_month, COALESCE(SUM(amount_piasters), 0) AS earnings_month
      FROM wallet_transactions
      WHERE user_id = ? AND type = 'collection_earning' AND created_at LIKE ?
    `)
    .get(org.userId, monthPrefix) as { jobs_month: number; earnings_month: number };

  const activeBizJobs = conn
    .prepare(
      "SELECT COUNT(*) AS c FROM business_disposal_requests WHERE collector_org_id = ? AND status IN ('confirmed', 'collected')"
    )
    .get(org.id) as { c: number };
  const activeCitJobs = conn
    .prepare(
      "SELECT COUNT(*) AS c FROM sell_requests WHERE collector_org_id = ? AND status IN ('confirmed', 'collected')"
    )
    .get(org.id) as { c: number };

  // Today's collected weight & CO2 impact (reusing exact impact math)
  const completedTodayBiz = conn
    .prepare(`
      SELECT r.actual_items_json, r.items_json, imp.co2_kg, imp.total_weight_kg
      FROM business_disposal_requests r
      LEFT JOIN business_impact_receipts imp ON imp.request_id = r.id
      WHERE r.collector_org_id = ? AND r.status = 'completed' AND r.completed_at LIKE ?
    `)
    .all(org.id, todayPrefix) as Array<Record<string, unknown>>;

  const completedTodayCit = conn
    .prepare(`
      SELECT sr.items_json, imp.co2_kg, imp.total_weight_kg
      FROM sell_requests sr
      LEFT JOIN impact_receipts imp ON imp.request_id = sr.id
      WHERE sr.collector_org_id = ? AND sr.status = 'completed' AND sr.completed_at LIKE ?
    `)
    .all(org.id, todayPrefix) as Array<Record<string, unknown>>;

  let collectedTodayKg = 0;
  let co2TodayKg = 0;
  for (const r of completedTodayBiz) {
    collectedTodayKg += Number(r.total_weight_kg ?? 0);
    co2TodayKg += Number(r.co2_kg ?? 0);
  }
  for (const r of completedTodayCit) {
    collectedTodayKg += Number(r.total_weight_kg ?? 0);
    co2TodayKg += Number(r.co2_kg ?? 0);
  }

  const orgCoords = { lat: org.lat, lng: org.lng };
  const allAreas = listOpenAreas(conn, orgCoords);
  const topAreas = allAreas.slice(0, COLLECTOR_CONFIG.topHomeAreasCount);
  const openRequestsNearCount = allAreas.reduce((s, a) => s + a.openRequestCount, 0);

  const activeDriversRow = conn
    .prepare('SELECT COUNT(*) AS c FROM collector_drivers WHERE org_id = ? AND active = 1')
    .get(org.id) as { c: number };

  const activeRound = getActiveRoundForOrg(conn, org.id);

  return {
    org,
    walletBalancePiasters,
    stats: {
      jobsToday: Number(todayEarnRow?.jobs_today ?? 0),
      activeJobsCount: Number(activeBizJobs?.c ?? 0) + Number(activeCitJobs?.c ?? 0),
      earningsTodayPiasters: Math.trunc(Number(todayEarnRow?.earnings_today ?? 0)),
      earningsMonthPiasters: Math.trunc(Number(monthEarnRow?.earnings_month ?? 0)),
      jobsMonth: Number(monthEarnRow?.jobs_month ?? 0),
      openRequestsNearCount,
      collectedTodayKg: roundMetric(collectedTodayKg, 2),
      co2TodayKg: roundMetric(co2TodayKg, 2),
      activeDriversCount: Number(activeDriversRow?.c ?? 0),
      weeklyRatingScore: org.ratingScore,
      weeklyRatingCount: org.ratingCount,
    },
    topAreas,
    totalActiveAreasCount: allAreas.length,
    activeRound,
  };
}

export interface CollectorReportData {
  month: string;
  orgName: string;
  summary: {
    completedJobs: number;
    totalWeightKg: number;
    totalEarningsPiasters: number;
    co2Kg: number;
    treesEquivalent: number;
  };
  byMaterial: Array<{
    materialKey: CollectorMaterialKey;
    nameAr: string;
    nameEn: string;
    quantity: number;
    weightKg: number;
    earningsPiasters: number;
  }>;
  rows: Array<{
    date: string;
    requestId: string;
    source: 'business' | 'citizen';
    districtAr: string;
    districtEn: string;
    sellerName: string;
    driverName: string;
    materialAr: string;
    materialEn: string;
    quantity: number;
    unit: string;
    weightKg: number;
    earningsPiasters: number;
  }>;
}

export function getCollectorReportData(
  conn: DatabaseSync,
  org: CollectorOrgProfileDTO,
  month: string
): CollectorReportData {
  const prefix = `${month}-%`;

  const bizRows = conn
    .prepare(`
      SELECT r.*, b.business_name, b.activity_type,
             d.name AS driver_name, d.vehicle_type AS driver_vehicle_type, d.vehicle_plate AS driver_vehicle_plate,
             imp.co2_kg, imp.trees_equivalent
      FROM business_disposal_requests r
      JOIN businesses b ON b.id = r.business_id
      LEFT JOIN collector_drivers d ON d.id = r.assigned_driver_id
      LEFT JOIN business_impact_receipts imp ON imp.request_id = r.id
      WHERE r.collector_org_id = ? AND r.status = 'completed' AND r.completed_at LIKE ?
      ORDER BY r.completed_at DESC, r.id DESC
    `)
    .all(org.id, prefix) as Array<Record<string, unknown>>;

  const citRows = conn
    .prepare(`
      SELECT sr.*, u.first_name, u.second_name, u.lat AS user_lat, u.lng AS user_lng,
             d.name AS driver_name, d.vehicle_type AS driver_vehicle_type, d.vehicle_plate AS driver_vehicle_plate,
             imp.co2_kg, imp.trees_eq AS trees_equivalent
      FROM sell_requests sr
      JOIN users u ON u.id = sr.user_id
      LEFT JOIN collector_drivers d ON d.id = sr.assigned_driver_id
      LEFT JOIN impact_receipts imp ON imp.request_id = sr.id
      WHERE sr.collector_org_id = ? AND sr.status = 'completed' AND sr.completed_at LIKE ?
      ORDER BY sr.completed_at DESC, sr.id DESC
    `)
    .all(org.id, prefix) as Array<Record<string, unknown>>;

  const materialMap = new Map<
    CollectorMaterialKey,
    {
      materialKey: CollectorMaterialKey;
      nameAr: string;
      nameEn: string;
      quantity: number;
      weightKg: number;
      earningsPiasters: number;
    }
  >();

  let totalWeightKg = 0;
  let totalEarningsPiasters = 0;
  let co2Kg = 0;
  let treesEquivalent = 0;
  const rows: CollectorReportData['rows'] = [];

  const processJob = (
    job: UnifiedCollectionRequestDTO,
    rowCo2: number,
    rowTrees: number
  ) => {
    const lines = job.actualItems && job.actualItems.length > 0 ? job.actualItems : job.items;
    const jobEarnings = job.actualValuePiasters ?? job.estimatedValuePiasters;
    const dateStr = (job.completedAt ?? job.createdAt).slice(0, 10);

    totalEarningsPiasters += jobEarnings;
    co2Kg += rowCo2;
    treesEquivalent += rowTrees;

    for (const line of lines) {
      totalWeightKg += line.weightKg;
      const meta = COLLECTOR_MATERIALS[line.materialKey] ?? COLLECTOR_MATERIALS.other;
      const mEntry = materialMap.get(line.materialKey) ?? {
        materialKey: line.materialKey,
        nameAr: meta.nameAr,
        nameEn: meta.nameEn,
        quantity: 0,
        weightKg: 0,
        earningsPiasters: 0,
      };
      mEntry.quantity = roundMetric(mEntry.quantity + line.quantity, 2);
      mEntry.weightKg = roundMetric(mEntry.weightKg + line.weightKg, 2);
      mEntry.earningsPiasters += line.lineTotalPiasters;
      materialMap.set(line.materialKey, mEntry);

      rows.push({
        date: dateStr,
        requestId: job.id,
        source: job.source,
        districtAr: job.districtNameAr,
        districtEn: job.districtNameEn,
        sellerName: job.sellerName,
        driverName: job.assignedDriverName ?? '—',
        materialAr: line.nameAr,
        materialEn: line.nameEn,
        quantity: line.quantity,
        unit: line.unit,
        weightKg: line.weightKg,
        earningsPiasters: line.lineTotalPiasters,
      });
    }
  };

  for (const r of bizRows) {
    const job = mapBusinessRequestRowToUnified(r);
    processJob(job, Number(r.co2_kg ?? 0), Number(r.trees_equivalent ?? 0));
  }
  for (const r of citRows) {
    const job = mapCitizenRequestRowToUnified(r);
    const fallbackImpact = calculateEnvironmentalImpact(
      safeJsonParse<SellItemInput[]>(r.items_json, [])
    );
    processJob(
      job,
      Number(r.co2_kg ?? fallbackImpact.co2Kg),
      Number(r.trees_equivalent ?? fallbackImpact.treesEquivalent)
    );
  }

  rows.sort((a, b) => b.date.localeCompare(a.date));

  return {
    month,
    orgName: org.orgName,
    summary: {
      completedJobs: bizRows.length + citRows.length,
      totalWeightKg: roundMetric(totalWeightKg, 2),
      totalEarningsPiasters,
      co2Kg: roundMetric(co2Kg, 2),
      treesEquivalent: roundMetric(treesEquivalent, 3),
    },
    byMaterial: Array.from(materialMap.values()).sort(
      (a, b) => b.earningsPiasters - a.earningsPiasters
    ),
    rows,
  };
}
