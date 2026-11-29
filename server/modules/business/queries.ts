/**
 * Parameterized SQL queries & DTO mappers for the Restaurants & Shops (Business) module.
 *
 * Security & scale rules enforced here:
 * - Every query uses bound parameters (`?`).
 * - Every single-record read enforces `WHERE id = ? AND business_id = ?` so cross-tenant reads return null -> 404.
 * - Every list uses keyset cursor pagination (never OFFSET).
 * - Every money value is returned as integer piasters.
 */

import type { DatabaseSync } from 'node:sqlite';
import {
  BUSINESS_MATERIALS,
  BUSINESS_PLANS,
  type BusinessActivityType,
  type BusinessMaterialKey,
  type BusinessPlanCode,
  type BusinessSubscriptionStatus,
} from '../../../src/config/businessPlans.ts';
import type {
  BusinessDisposalLineComputed,
  BusinessDisposalStatus,
} from '../../../src/lib/businessRules.ts';
import { roundMetric } from '../../../src/lib/citizenRules.ts';
import {
  decodeCursor,
  parsePageLimit,
  sliceCursorPage,
} from '../../pagination.ts';

export interface BusinessProfileDTO {
  id: string;
  userId: string;
  businessName: string;
  activityType: BusinessActivityType;
  responsibleName: string;
  commercialRegister: string | null;
  freeTrialUsed: boolean;
  planCode: BusinessPlanCode;
  effectivePlanCode: BusinessPlanCode;
  subscriptionStatus: BusinessSubscriptionStatus;
  pendingPlanCode: BusinessPlanCode | null;
  subscriptionStartedAt: string | null;
  renewsAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessBranchDTO {
  id: string;
  businessId: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  workingHours: string;
  isMain: boolean;
  active: boolean;
  frozen: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DisposalStatusStep {
  status: BusinessDisposalStatus;
  at: string;
  note?: string;
}

export interface BusinessDisposalRequestDTO {
  id: string;
  businessId: string;
  branchId: string;
  branchName: string;
  branchAddress: string;
  branchLat: number | null;
  branchLng: number | null;
  items: BusinessDisposalLineComputed[];
  actualItems: BusinessDisposalLineComputed[] | null;
  photos: string[];
  preferredWindow: string;
  notes: string;
  status: BusinessDisposalStatus;
  statusHistory: DisposalStatusStep[];
  isPriority: boolean;
  feePiasters: number;
  usedFreeTrial: boolean;
  feeRefunded: boolean;
  estimatedValuePiasters: number;
  actualValuePiasters: number | null;
  scheduleId: string | null;
  collectorName: string | null;
  collectorPhoneMasked: string | null;
  collectorOrgId: string | null;
  collectorOrgName: string | null;
  collectorOrgKind: 'company' | 'shop' | null;
  assignedDriverId: string | null;
  trackingStartedAt: string | null;
  createdAt: string;
  confirmedAt: string | null;
  collectedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
}

export interface BusinessInvoiceDTO {
  id: string;
  invoiceNumber: string;
  businessId: string;
  requestId: string;
  branchName: string;
  businessName: string;
  items: BusinessDisposalLineComputed[];
  subtotalPiasters: number;
  feePiasters: number;
  netPayoutPiasters: number;
  issuedAt: string;
  createdAt: string;
}

export interface BusinessImpactReceiptDTO {
  id: string;
  businessId: string;
  requestId: string;
  co2Kg: number;
  fuelLiters: number;
  treesEquivalent: number;
  totalWeightKg: number;
  itemsBreakdown: Array<{
    nameAr: string;
    nameEn: string;
    weightKg: number;
    co2Kg: number;
  }>;
  createdAt: string;
}

export interface BusinessScheduleDTO {
  id: string;
  businessId: string;
  branchId: string;
  branchName: string;
  material: BusinessMaterialKey;
  quantity: number;
  unit: 'kg' | 'liter';
  frequency: 'weekly' | 'monthly';
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  preferredTime: string;
  status: 'active' | 'paused';
  lastRunPeriodKey: string | null;
  nextRunAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessTrackingPointDTO {
  seq: number;
  lat: number;
  lng: number;
  heading: number;
  ts: string;
  distanceRemainingMeters: number;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw !== 'string' || !raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getEffectivePlanCode(
  planCode: BusinessPlanCode,
  subscriptionStatus: BusinessSubscriptionStatus
): BusinessPlanCode {
  if (
    (planCode === 'pro' || planCode === 'premium') &&
    (subscriptionStatus === 'active' || subscriptionStatus === 'cancelling')
  ) {
    return planCode;
  }
  return 'none';
}

export function mapBusinessRow(row: Record<string, unknown>): BusinessProfileDTO {
  const planCode = (String(row.plan_code ?? 'none') as BusinessPlanCode) || 'none';
  const subscriptionStatus =
    (String(row.subscription_status ?? 'none') as BusinessSubscriptionStatus) || 'none';
  return {
    id: String(row.id),
    userId: String(row.user_id),
    businessName: String(row.business_name),
    activityType: String(row.activity_type) as BusinessActivityType,
    responsibleName: String(row.responsible_name),
    commercialRegister: row.commercial_register ? String(row.commercial_register) : null,
    freeTrialUsed: Number(row.free_trial_used) === 1,
    planCode,
    effectivePlanCode: getEffectivePlanCode(planCode, subscriptionStatus),
    subscriptionStatus,
    pendingPlanCode: row.pending_plan_code
      ? (String(row.pending_plan_code) as BusinessPlanCode)
      : null,
    subscriptionStartedAt: row.subscription_started_at ? String(row.subscription_started_at) : null,
    renewsAt: row.renews_at ? String(row.renews_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapBranchRow(row: Record<string, unknown>): BusinessBranchDTO {
  return {
    id: String(row.id),
    businessId: String(row.business_id),
    name: String(row.name),
    address: String(row.address),
    lat: typeof row.lat === 'number' ? row.lat : null,
    lng: typeof row.lng === 'number' ? row.lng : null,
    workingHours: String(row.working_hours ?? '09:00 - 22:00'),
    isMain: Number(row.is_main) === 1,
    active: Number(row.active) === 1,
    frozen: Number(row.frozen) === 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapRequestRow(row: Record<string, unknown>): BusinessDisposalRequestDTO {
  return {
    id: String(row.id),
    businessId: String(row.business_id),
    branchId: String(row.branch_id),
    branchName: String(row.branch_name_snapshot),
    branchAddress: String(row.branch_address_snapshot),
    branchLat: typeof row.branch_lat === 'number' ? row.branch_lat : null,
    branchLng: typeof row.branch_lng === 'number' ? row.branch_lng : null,
    items: safeJsonParse<BusinessDisposalLineComputed[]>(row.items_json, []),
    actualItems: row.actual_items_json
      ? safeJsonParse<BusinessDisposalLineComputed[]>(row.actual_items_json, [])
      : null,
    photos: safeJsonParse<string[]>(row.photos_json, []),
    preferredWindow: String(row.preferred_window ?? '10:00 - 14:00'),
    notes: String(row.notes ?? ''),
    status: String(row.status) as BusinessDisposalStatus,
    statusHistory: safeJsonParse<DisposalStatusStep[]>(row.status_history_json, []),
    isPriority: Number(row.is_priority) === 1,
    feePiasters: Math.trunc(Number(row.fee_piasters ?? 0)),
    usedFreeTrial: Number(row.used_free_trial) === 1,
    feeRefunded: Number(row.fee_refunded) === 1,
    estimatedValuePiasters: Math.trunc(Number(row.estimated_value_piasters ?? 0)),
    actualValuePiasters:
      row.actual_value_piasters !== null && row.actual_value_piasters !== undefined
        ? Math.trunc(Number(row.actual_value_piasters))
        : null,
    scheduleId: row.schedule_id ? String(row.schedule_id) : null,
    collectorName: row.collector_name ? String(row.collector_name) : null,
    collectorPhoneMasked: row.collector_phone_masked ? String(row.collector_phone_masked) : null,
    collectorOrgId: row.collector_org_id ? String(row.collector_org_id) : null,
    collectorOrgName: row.collector_org_name ? String(row.collector_org_name) : null,
    collectorOrgKind:
      row.collector_org_kind === 'company' || row.collector_org_kind === 'shop'
        ? row.collector_org_kind
        : null,
    assignedDriverId: row.assigned_driver_id ? String(row.assigned_driver_id) : null,
    trackingStartedAt: row.tracking_started_at ? String(row.tracking_started_at) : null,
    createdAt: String(row.created_at),
    confirmedAt: row.confirmed_at ? String(row.confirmed_at) : null,
    collectedAt: row.collected_at ? String(row.collected_at) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : null,
  };
}

export function mapInvoiceRow(row: Record<string, unknown>): BusinessInvoiceDTO {
  return {
    id: String(row.id),
    invoiceNumber: String(row.invoice_number),
    businessId: String(row.business_id),
    requestId: String(row.request_id),
    branchName: String(row.branch_name),
    businessName: String(row.business_name),
    items: safeJsonParse<BusinessDisposalLineComputed[]>(row.items_json, []),
    subtotalPiasters: Math.trunc(Number(row.subtotal_piasters ?? 0)),
    feePiasters: Math.trunc(Number(row.fee_piasters ?? 0)),
    netPayoutPiasters: Math.trunc(Number(row.net_payout_piasters ?? 0)),
    issuedAt: String(row.issued_at),
    createdAt: String(row.created_at),
  };
}

export function mapImpactRow(row: Record<string, unknown>): BusinessImpactReceiptDTO {
  return {
    id: String(row.id),
    businessId: String(row.business_id),
    requestId: String(row.request_id),
    co2Kg: Number(row.co2_kg ?? 0),
    fuelLiters: Number(row.fuel_liters ?? 0),
    treesEquivalent: Number(row.trees_equivalent ?? 0),
    totalWeightKg: Number(row.total_weight_kg ?? 0),
    itemsBreakdown: safeJsonParse(row.items_breakdown_json, []),
    createdAt: String(row.created_at),
  };
}

export function mapScheduleRow(row: Record<string, unknown>): BusinessScheduleDTO {
  return {
    id: String(row.id),
    businessId: String(row.business_id),
    branchId: String(row.branch_id),
    branchName: String(row.branch_name ?? ''),
    material: String(row.material) as BusinessMaterialKey,
    quantity: Number(row.quantity),
    unit: (String(row.unit) === 'liter' ? 'liter' : 'kg') as 'kg' | 'liter',
    frequency: (String(row.frequency) === 'monthly' ? 'monthly' : 'weekly') as 'weekly' | 'monthly',
    dayOfWeek:
      row.day_of_week !== null && row.day_of_week !== undefined ? Number(row.day_of_week) : null,
    dayOfMonth:
      row.day_of_month !== null && row.day_of_month !== undefined ? Number(row.day_of_month) : null,
    preferredTime: String(row.preferred_time ?? '10:00 - 14:00'),
    status: String(row.status) === 'paused' ? 'paused' : 'active',
    lastRunPeriodKey: row.last_run_period_key ? String(row.last_run_period_key) : null,
    nextRunAt: String(row.next_run_at),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function getBusinessByUserId(
  conn: DatabaseSync,
  userId: string
): BusinessProfileDTO | null {
  const row = conn
    .prepare('SELECT * FROM businesses WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;
  return row ? mapBusinessRow(row) : null;
}

export function getBusinessById(
  conn: DatabaseSync,
  businessId: string
): BusinessProfileDTO | null {
  const row = conn
    .prepare('SELECT * FROM businesses WHERE id = ?')
    .get(businessId) as Record<string, unknown> | undefined;
  return row ? mapBusinessRow(row) : null;
}

export function getCatalogPriceMap(conn: DatabaseSync): Map<string, number> {
  const rows = conn
    .prepare('SELECT id, price_piasters FROM catalog_items WHERE active = 1')
    .all() as Array<{ id: string; price_piasters: number }>;
  const map = new Map<string, number>();
  for (const r of rows) {
    map.set(String(r.id), Math.trunc(Number(r.price_piasters)));
  }
  return map;
}

export function getMaterialPricesResponse(conn: DatabaseSync) {
  const priceMap = getCatalogPriceMap(conn);
  return Object.values(BUSINESS_MATERIALS).map((m) => ({
    key: m.key,
    catalogItemId: m.catalogItemId,
    nameAr: m.nameAr,
    nameEn: m.nameEn,
    allowedUnits: m.allowedUnits,
    defaultUnit: m.defaultUnit,
    unitPricePiasters: priceMap.get(m.catalogItemId) ?? 500,
  }));
}

export function listBranchesForBusiness(
  conn: DatabaseSync,
  businessId: string
): BusinessBranchDTO[] {
  const rows = conn
    .prepare(`
      SELECT * FROM business_branches
      WHERE business_id = ?
      ORDER BY is_main DESC, active DESC, created_at ASC
    `)
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map(mapBranchRow);
}

export function getBranchByIdForBusiness(
  conn: DatabaseSync,
  businessId: string,
  branchId: string
): BusinessBranchDTO | null {
  const row = conn
    .prepare('SELECT * FROM business_branches WHERE id = ? AND business_id = ?')
    .get(branchId, businessId) as Record<string, unknown> | undefined;
  return row ? mapBranchRow(row) : null;
}

export function listRequestsPaginated(
  conn: DatabaseSync,
  params: {
    businessId: string;
    status?: string;
    branchId?: string;
    limit?: unknown;
    cursor?: unknown;
  }
): { items: BusinessDisposalRequestDTO[]; nextCursor: string | null } {
  const limit = parsePageLimit(params.limit);
  const cursor = decodeCursor(params.cursor);

  let sql = 'SELECT * FROM business_disposal_requests WHERE business_id = ?';
  const binds: Array<string | number> = [params.businessId];

  if (params.status && params.status !== 'all') {
    sql += ' AND status = ?';
    binds.push(params.status);
  }
  if (params.branchId && params.branchId !== 'all') {
    sql += ' AND branch_id = ?';
    binds.push(params.branchId);
  }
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
    items: pageRows.map(mapRequestRow),
    nextCursor,
  };
}

export function getRequestByIdForBusiness(
  conn: DatabaseSync,
  businessId: string,
  requestId: string
): BusinessDisposalRequestDTO | null {
  const row = conn
    .prepare('SELECT * FROM business_disposal_requests WHERE id = ? AND business_id = ?')
    .get(requestId, businessId) as Record<string, unknown> | undefined;
  return row ? mapRequestRow(row) : null;
}

export function getInvoiceByRequestIdForBusiness(
  conn: DatabaseSync,
  businessId: string,
  requestId: string
): BusinessInvoiceDTO | null {
  const row = conn
    .prepare('SELECT * FROM business_invoices WHERE request_id = ? AND business_id = ?')
    .get(requestId, businessId) as Record<string, unknown> | undefined;
  return row ? mapInvoiceRow(row) : null;
}

export function getInvoiceByIdForBusiness(
  conn: DatabaseSync,
  businessId: string,
  invoiceId: string
): BusinessInvoiceDTO | null {
  const row = conn
    .prepare('SELECT * FROM business_invoices WHERE id = ? AND business_id = ?')
    .get(invoiceId, businessId) as Record<string, unknown> | undefined;
  return row ? mapInvoiceRow(row) : null;
}

export function getImpactByRequestIdForBusiness(
  conn: DatabaseSync,
  businessId: string,
  requestId: string
): BusinessImpactReceiptDTO | null {
  const row = conn
    .prepare('SELECT * FROM business_impact_receipts WHERE request_id = ? AND business_id = ?')
    .get(requestId, businessId) as Record<string, unknown> | undefined;
  return row ? mapImpactRow(row) : null;
}

export function listInvoicesPaginated(
  conn: DatabaseSync,
  params: {
    businessId: string;
    month?: string;
    limit?: unknown;
    cursor?: unknown;
  }
): { items: BusinessInvoiceDTO[]; nextCursor: string | null } {
  const limit = parsePageLimit(params.limit);
  const cursor = decodeCursor(params.cursor);

  let sql = 'SELECT * FROM business_invoices WHERE business_id = ?';
  const binds: Array<string | number> = [params.businessId];

  if (params.month && /^\d{4}-\d{2}$/.test(params.month)) {
    sql += ' AND issued_at LIKE ?';
    binds.push(`${params.month}-%`);
  }
  if (cursor) {
    sql += ' AND (issued_at < ? OR (issued_at = ? AND id < ?))';
    binds.push(String(cursor.v), String(cursor.v), cursor.id);
  }
  sql += ' ORDER BY issued_at DESC, id DESC LIMIT ?';
  binds.push(limit + 1);

  const rows = conn.prepare(sql).all(...binds) as Array<Record<string, unknown>>;
  const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
    v: String(r.issued_at),
    id: String(r.id),
  }));

  return {
    items: pageRows.map(mapInvoiceRow),
    nextCursor,
  };
}

export function listSchedulesPaginated(
  conn: DatabaseSync,
  params: {
    businessId: string;
    limit?: unknown;
    cursor?: unknown;
  }
): { items: BusinessScheduleDTO[]; nextCursor: string | null } {
  const limit = parsePageLimit(params.limit);
  const cursor = decodeCursor(params.cursor);

  let sql = `
    SELECT s.*, COALESCE(b.name, '') AS branch_name
    FROM business_schedules s
    LEFT JOIN business_branches b ON b.id = s.branch_id
    WHERE s.business_id = ?
  `;
  const binds: Array<string | number> = [params.businessId];

  if (cursor) {
    sql += ' AND (s.created_at < ? OR (s.created_at = ? AND s.id < ?))';
    binds.push(String(cursor.v), String(cursor.v), cursor.id);
  }
  sql += ' ORDER BY s.created_at DESC, s.id DESC LIMIT ?';
  binds.push(limit + 1);

  const rows = conn.prepare(sql).all(...binds) as Array<Record<string, unknown>>;
  const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
    v: String(r.created_at),
    id: String(r.id),
  }));

  return {
    items: pageRows.map(mapScheduleRow),
    nextCursor,
  };
}

export function getScheduleByIdForBusiness(
  conn: DatabaseSync,
  businessId: string,
  scheduleId: string
): BusinessScheduleDTO | null {
  const row = conn
    .prepare(`
      SELECT s.*, COALESCE(b.name, '') AS branch_name
      FROM business_schedules s
      LEFT JOIN business_branches b ON b.id = s.branch_id
      WHERE s.id = ? AND s.business_id = ?
    `)
    .get(scheduleId, businessId) as Record<string, unknown> | undefined;
  return row ? mapScheduleRow(row) : null;
}

export function getTrackingPointsCapped(
  conn: DatabaseSync,
  requestId: string,
  maxPoints = 60
): BusinessTrackingPointDTO[] {
  const safeCap = Math.max(1, Math.min(60, Math.floor(maxPoints)));
  const rows = conn
    .prepare(`
      SELECT seq, lat, lng, heading, ts, distance_remaining_m
      FROM business_tracking_points
      WHERE request_id = ?
      ORDER BY seq ASC
      LIMIT ?
    `)
    .all(requestId, safeCap) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    seq: Number(r.seq),
    lat: Number(r.lat),
    lng: Number(r.lng),
    heading: Number(r.heading ?? 0),
    ts: String(r.ts),
    distanceRemainingMeters: Math.trunc(Number(r.distance_remaining_m ?? 0)),
  }));
}

export function listBusinessWalletTransactions(
  conn: DatabaseSync,
  params: {
    userId: string;
    limit?: unknown;
    cursor?: unknown;
  }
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

  const items = pageRows.map((t) => ({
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
  }));

  return { items, nextCursor };
}

export function getDashboardSummary(
  conn: DatabaseSync,
  business: BusinessProfileDTO,
  walletBalancePiasters: number
) {
  const now = new Date();
  const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-%`;

  const monthStats = conn
    .prepare(`
      SELECT
        COUNT(*) AS completed_count,
        COALESCE(SUM(actual_value_piasters), 0) AS earned_piasters
      FROM business_disposal_requests
      WHERE business_id = ? AND status = 'completed' AND completed_at LIKE ?
    `)
    .get(business.id, monthPrefix) as { completed_count: number; earned_piasters: number };

  const activeStats = conn
    .prepare(`
      SELECT COUNT(*) AS active_count
      FROM business_disposal_requests
      WHERE business_id = ? AND status IN ('requested', 'confirmed', 'collected')
    `)
    .get(business.id) as { active_count: number };

  const impactStats = conn
    .prepare(`
      SELECT
        COALESCE(SUM(co2_kg), 0) AS co2_kg,
        COALESCE(SUM(fuel_liters), 0) AS fuel_liters,
        COALESCE(SUM(trees_equivalent), 0) AS trees_eq,
        COALESCE(SUM(total_weight_kg), 0) AS total_weight_kg
      FROM business_impact_receipts
      WHERE business_id = ? AND created_at LIKE ?
    `)
    .get(business.id, monthPrefix) as {
    co2_kg: number;
    fuel_liters: number;
    trees_eq: number;
    total_weight_kg: number;
  };

  const recentRows = conn
    .prepare(`
      SELECT * FROM business_disposal_requests
      WHERE business_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT 5
    `)
    .all(business.id) as Array<Record<string, unknown>>;

  const nextScheduleRow = conn
    .prepare(`
      SELECT s.*, COALESCE(b.name, '') AS branch_name
      FROM business_schedules s
      LEFT JOIN business_branches b ON b.id = s.branch_id
      WHERE s.business_id = ? AND s.status = 'active'
      ORDER BY s.next_run_at ASC
      LIMIT 1
    `)
    .get(business.id) as Record<string, unknown> | undefined;

  const activeBranches = conn
    .prepare(
      'SELECT COUNT(*) AS c FROM business_branches WHERE business_id = ? AND active = 1 AND frozen = 0'
    )
    .get(business.id) as { c: number };

  const planConfig = BUSINESS_PLANS[business.effectivePlanCode];

  return {
    business,
    planConfig,
    walletBalancePiasters,
    stats: {
      activeRequestsCount: Number(activeStats?.active_count ?? 0),
      completedThisMonth: Number(monthStats?.completed_count ?? 0),
      earnedThisMonthPiasters: Math.trunc(Number(monthStats?.earned_piasters ?? 0)),
      weightThisMonthKg: roundMetric(Number(impactStats?.total_weight_kg ?? 0), 2),
      co2ThisMonthKg: roundMetric(Number(impactStats?.co2_kg ?? 0), 2),
      fuelThisMonthLiters: roundMetric(Number(impactStats?.fuel_liters ?? 0), 2),
      treesThisMonth: roundMetric(Number(impactStats?.trees_eq ?? 0), 3),
      activeBranchesCount: Number(activeBranches?.c ?? 0),
    },
    recentRequests: recentRows.map(mapRequestRow),
    nextSchedule: nextScheduleRow ? mapScheduleRow(nextScheduleRow) : null,
  };
}

export interface MonthlyReportData {
  month: string;
  businessName: string;
  summary: {
    completedRequests: number;
    totalWeightKg: number;
    totalEarnedPiasters: number;
    totalFeesPiasters: number;
    netPiasters: number;
    co2Kg: number;
    fuelLiters: number;
    treesEquivalent: number;
  };
  byMaterial: Array<{
    material: BusinessMaterialKey;
    nameAr: string;
    nameEn: string;
    weightKg: number;
    quantity: number;
    unit: string;
    valuePiasters: number;
  }>;
  byBranch: Array<{
    branchId: string;
    branchName: string;
    requestsCount: number;
    weightKg: number;
    valuePiasters: number;
  }>;
  dailySeries: Array<{
    day: string;
    valuePiasters: number;
    weightKg: number;
    requestsCount: number;
  }>;
  rows: Array<{
    date: string;
    requestId: string;
    invoiceNumber: string;
    branchName: string;
    materialAr: string;
    materialEn: string;
    quantity: number;
    unit: string;
    weightKg: number;
    valuePiasters: number;
    feePiasters: number;
    co2Kg: number;
  }>;
}

export function getMonthlyReportData(
  conn: DatabaseSync,
  business: BusinessProfileDTO,
  month: string
): MonthlyReportData {
  const prefix = `${month}-%`;

  const reqRows = conn
    .prepare(`
      SELECT r.*, inv.invoice_number, imp.co2_kg, imp.fuel_liters, imp.trees_equivalent, imp.total_weight_kg
      FROM business_disposal_requests r
      LEFT JOIN business_invoices inv ON inv.request_id = r.id
      LEFT JOIN business_impact_receipts imp ON imp.request_id = r.id
      WHERE r.business_id = ? AND r.status = 'completed' AND r.completed_at LIKE ?
      ORDER BY r.completed_at ASC, r.id ASC
    `)
    .all(business.id, prefix) as Array<Record<string, unknown>>;

  const materialMap = new Map<
    string,
    {
      material: BusinessMaterialKey;
      nameAr: string;
      nameEn: string;
      weightKg: number;
      quantity: number;
      unit: string;
      valuePiasters: number;
    }
  >();

  const branchMap = new Map<
    string,
    {
      branchId: string;
      branchName: string;
      requestsCount: number;
      weightKg: number;
      valuePiasters: number;
    }
  >();

  const dayMap = new Map<
    string,
    { day: string; valuePiasters: number; weightKg: number; requestsCount: number }
  >();

  let totalWeightKg = 0;
  let totalEarnedPiasters = 0;
  let totalFeesPiasters = 0;
  let co2Kg = 0;
  let fuelLiters = 0;
  let treesEquivalent = 0;

  const csvRows: MonthlyReportData['rows'] = [];

  for (const r of reqRows) {
    const req = mapRequestRow(r);
    const items = req.actualItems && req.actualItems.length > 0 ? req.actualItems : req.items;
    const reqValue = req.actualValuePiasters ?? req.estimatedValuePiasters;
    const reqFee = req.feeRefunded ? 0 : req.feePiasters;
    const reqWeight = Number(r.total_weight_kg ?? items.reduce((s, i) => s + i.weightKg, 0));
    const reqCo2 = Number(r.co2_kg ?? 0);
    const reqFuel = Number(r.fuel_liters ?? 0);
    const reqTrees = Number(r.trees_equivalent ?? 0);
    const invNumber = r.invoice_number ? String(r.invoice_number) : '';
    const dateStr = (req.completedAt ?? req.createdAt).slice(0, 10);

    totalWeightKg += reqWeight;
    totalEarnedPiasters += reqValue;
    totalFeesPiasters += reqFee;
    co2Kg += reqCo2;
    fuelLiters += reqFuel;
    treesEquivalent += reqTrees;

    // By branch
    const bEntry = branchMap.get(req.branchId) ?? {
      branchId: req.branchId,
      branchName: req.branchName,
      requestsCount: 0,
      weightKg: 0,
      valuePiasters: 0,
    };
    bEntry.requestsCount += 1;
    bEntry.weightKg = roundMetric(bEntry.weightKg + reqWeight, 2);
    bEntry.valuePiasters += reqValue;
    branchMap.set(req.branchId, bEntry);

    // By day
    const dEntry = dayMap.get(dateStr) ?? {
      day: dateStr,
      valuePiasters: 0,
      weightKg: 0,
      requestsCount: 0,
    };
    dEntry.requestsCount += 1;
    dEntry.weightKg = roundMetric(dEntry.weightKg + reqWeight, 2);
    dEntry.valuePiasters += reqValue;
    dayMap.set(dateStr, dEntry);

    // By material + CSV rows
    items.forEach((line, idx) => {
      const mKey = line.material;
      const mEntry = materialMap.get(mKey) ?? {
        material: mKey,
        nameAr: line.nameAr,
        nameEn: line.nameEn,
        weightKg: 0,
        quantity: 0,
        unit: line.unit,
        valuePiasters: 0,
      };
      mEntry.weightKg = roundMetric(mEntry.weightKg + line.weightKg, 2);
      mEntry.quantity = roundMetric(mEntry.quantity + line.quantity, 2);
      mEntry.valuePiasters += line.lineTotalPiasters;
      materialMap.set(mKey, mEntry);

      csvRows.push({
        date: dateStr,
        requestId: req.id,
        invoiceNumber: invNumber,
        branchName: req.branchName,
        materialAr: line.nameAr,
        materialEn: line.nameEn,
        quantity: line.quantity,
        unit: line.unit,
        weightKg: line.weightKg,
        valuePiasters: line.lineTotalPiasters,
        feePiasters: idx === 0 ? reqFee : 0,
        co2Kg: idx === 0 ? roundMetric(reqCo2, 2) : 0,
      });
    });
  }

  return {
    month,
    businessName: business.businessName,
    summary: {
      completedRequests: reqRows.length,
      totalWeightKg: roundMetric(totalWeightKg, 2),
      totalEarnedPiasters,
      totalFeesPiasters,
      netPiasters: totalEarnedPiasters - totalFeesPiasters,
      co2Kg: roundMetric(co2Kg, 2),
      fuelLiters: roundMetric(fuelLiters, 2),
      treesEquivalent: roundMetric(treesEquivalent, 3),
    },
    byMaterial: Array.from(materialMap.values()).sort((a, b) => b.valuePiasters - a.valuePiasters),
    byBranch: Array.from(branchMap.values()).sort((a, b) => b.valuePiasters - a.valuePiasters),
    dailySeries: Array.from(dayMap.values()).sort((a, b) => a.day.localeCompare(b.day)),
    rows: csvRows,
  };
}
