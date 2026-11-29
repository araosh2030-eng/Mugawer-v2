/**
 * Pure domain helpers for the Mugawer Collection Organisations app (/d/*):
 * - District extraction from Egyptian addresses / coordinates
 * - Material normalization across citizen sell_requests and business_disposal_requests
 * - Areas aggregation & Top-3 ranking for the home Areas map
 * - Strictly on-demand straight-line routing (NEVER pre-built daily routes)
 * - Manual Round dispatch route calculation
 * - Integer piaster earnings calculation (0% per-deal commission)
 */

import {
  COLLECTOR_MATERIALS,
  EGYPT_DISTRICTS,
  type CollectorMaterialKey,
  type DistrictMeta,
} from '../config/collectorConfig.ts';
import { haversineDistanceMeters } from './businessRules.ts';
import { roundMetric } from './citizenRules.ts';
import { multiplyPiasters } from './money.ts';

export interface UnifiedMaterialLine {
  materialKey: CollectorMaterialKey;
  catalogItemId?: string;
  businessMaterial?: string;
  nameAr: string;
  nameEn: string;
  quantity: number;
  unit: 'kg' | 'liter' | 'piece';
  weightKg: number;
  unitPricePiasters: number;
  lineTotalPiasters: number;
}

export interface UnifiedCollectionRequestSummary {
  id: string;
  source: 'business' | 'citizen';
  districtKey: string;
  districtNameAr: string;
  districtNameEn: string;
  lat: number;
  lng: number;
  isPriority: boolean;
  estimatedValuePiasters: number;
  items: UnifiedMaterialLine[];
}

export interface AreaMaterialAggregate {
  materialKey: CollectorMaterialKey;
  nameAr: string;
  nameEn: string;
  totalQuantity: number;
  totalWeightKg: number;
  unit: 'kg' | 'liter';
}

export interface AreaClusterSummary {
  districtKey: string;
  nameAr: string;
  nameEn: string;
  lat: number;
  lng: number;
  openRequestCount: number;
  priorityRequestCount: number;
  totalWeightKg: number;
  totalEstimatedPiasters: number;
  distanceKm: number | null;
  materials: AreaMaterialAggregate[];
  requestIds: string[];
}

export interface OnDemandRouteResult {
  origin: { lat: number; lng: number; label?: string };
  destination: { lat: number; lng: number; label?: string };
  polyline: Array<[number, number]>;
  distanceKm: number;
  estimatedMinutes: number;
  mode: 'on_demand_straight_line';
}

export interface ManualRoundStop {
  id: string;
  type: 'area' | 'request';
  labelAr: string;
  labelEn: string;
  districtKey?: string;
  requestId?: string;
  source?: 'business' | 'citizen';
  lat: number;
  lng: number;
  completed?: boolean;
}

export interface ManualRoundRouteResult {
  polyline: Array<[number, number]>;
  totalDistanceKm: number;
  estimatedMinutes: number;
  legDistancesKm: number[];
}

/**
 * Resolves an Egyptian address string (and optional GPS coordinates) to a canonical district.
 */
export function extractDistrictFromAddress(
  address: string,
  lat?: number | null,
  lng?: number | null
): DistrictMeta {
  const normalized = (address || '').trim().toLowerCase();

  for (const d of EGYPT_DISTRICTS) {
    if (d.key === 'cairo_center') continue;
    for (const kw of d.keywords) {
      if (normalized.includes(kw.toLowerCase())) {
        return d;
      }
    }
  }

  // Fallback by nearest coordinate if lat/lng are valid Cairo/Egypt coords
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  ) {
    let closest = EGYPT_DISTRICTS[EGYPT_DISTRICTS.length - 1];
    let minMeters = Infinity;
    for (const d of EGYPT_DISTRICTS) {
      const meters = haversineDistanceMeters(lat, lng, d.lat, d.lng);
      if (meters < minMeters) {
        minMeters = meters;
        closest = d;
      }
    }
    return closest;
  }

  return EGYPT_DISTRICTS[EGYPT_DISTRICTS.length - 1];
}

/**
 * Looks up a canonical district by key or Arabic/English name.
 */
export function findDistrictByKeyOrName(query: string): DistrictMeta | null {
  const q = (query || '').trim().toLowerCase();
  if (!q) return null;
  for (const d of EGYPT_DISTRICTS) {
    if (
      d.key === q ||
      d.nameAr.toLowerCase() === q ||
      d.nameEn.toLowerCase() === q ||
      d.keywords.some((kw) => kw.toLowerCase() === q)
    ) {
      return d;
    }
  }
  return null;
}

/**
 * Maps any business disposal material key or citizen catalog item into a unified collector material key.
 */
export function normalizeCollectorMaterialKey(input: {
  material?: string;
  catalogItemId?: string;
  category?: string;
  nameAr?: string;
  nameEn?: string;
}): CollectorMaterialKey {
  const mat = (input.material || '').toLowerCase();
  const catId = (input.catalogItemId || '').toLowerCase();
  const cat = (input.category || '').toLowerCase();
  const text = `${mat} ${catId} ${input.nameAr || ''} ${input.nameEn || ''}`.toLowerCase();

  if (mat === 'used_frying_oil' || catId === 'cat_cooking_oil' || cat === 'oil' || text.includes('زيت') || text.includes('oil')) {
    return 'oil';
  }
  if (mat === 'cardboard' || catId === 'cat_cardboard' || text.includes('كرتون') || text.includes('cardboard')) {
    return 'cardboard';
  }
  if (
    mat === 'paper' ||
    catId === 'cat_paper' ||
    catId === 'cat_newspapers' ||
    catId === 'cat_books' ||
    text.includes('ورق') ||
    text.includes('كتب') ||
    text.includes('جرائد') ||
    text.includes('paper') ||
    text.includes('book')
  ) {
    return 'paper';
  }
  if (mat === 'plastic' || catId === 'cat_plastic' || catId === 'cat_pet' || text.includes('بلاستيك') || text.includes('pet') || text.includes('plastic')) {
    return 'plastic';
  }
  if (mat === 'glass' || catId === 'cat_glass' || text.includes('زجاج') || text.includes('glass')) {
    return 'glass';
  }
  if (
    mat === 'metal_cans' ||
    cat === 'metals' ||
    catId === 'cat_iron' ||
    catId === 'cat_aluminum' ||
    catId === 'cat_copper' ||
    catId === 'cat_other_metals' ||
    text.includes('حديد') ||
    text.includes('ألومنيوم') ||
    text.includes('نحاس') ||
    text.includes('معدن') ||
    text.includes('كانز') ||
    text.includes('metal') ||
    text.includes('iron') ||
    text.includes('aluminum') ||
    text.includes('copper')
  ) {
    return 'metals';
  }
  if (cat === 'electronics' || catId.includes('electr') || catId.includes('cable') || catId.includes('batter') || catId.includes('appliance')) {
    return 'electronics';
  }
  if (cat === 'textiles' || catId === 'cat_textiles' || text.includes('ملابس') || text.includes('أقمشة')) {
    return 'textiles';
  }
  if (catId === 'cat_wood' || text.includes('خشب') || text.includes('wood')) {
    return 'wood';
  }
  return 'other';
}

/**
 * Aggregates open collection requests by district for the Areas map & Quantities view.
 * Sorted by priority count DESC, open request count DESC, total weight DESC, distance ASC.
 */
export function aggregateRequestsByArea(
  requests: ReadonlyArray<UnifiedCollectionRequestSummary>,
  orgCoords?: { lat: number | null; lng: number | null }
): AreaClusterSummary[] {
  const byDistrict = new Map<
    string,
    {
      districtKey: string;
      nameAr: string;
      nameEn: string;
      latSum: number;
      lngSum: number;
      coordCount: number;
      fallbackLat: number;
      fallbackLng: number;
      openRequestCount: number;
      priorityRequestCount: number;
      totalWeightKg: number;
      totalEstimatedPiasters: number;
      materials: Map<CollectorMaterialKey, AreaMaterialAggregate>;
      requestIds: string[];
    }
  >();

  for (const req of requests) {
    const existing = byDistrict.get(req.districtKey) ?? {
      districtKey: req.districtKey,
      nameAr: req.districtNameAr,
      nameEn: req.districtNameEn,
      latSum: 0,
      lngSum: 0,
      coordCount: 0,
      fallbackLat: req.lat,
      fallbackLng: req.lng,
      openRequestCount: 0,
      priorityRequestCount: 0,
      totalWeightKg: 0,
      totalEstimatedPiasters: 0,
      materials: new Map<CollectorMaterialKey, AreaMaterialAggregate>(),
      requestIds: [] as string[],
    };

    existing.openRequestCount += 1;
    if (req.isPriority) existing.priorityRequestCount += 1;
    existing.totalEstimatedPiasters += Math.trunc(req.estimatedValuePiasters);
    existing.requestIds.push(req.id);
    if (Number.isFinite(req.lat) && Number.isFinite(req.lng)) {
      existing.latSum += req.lat;
      existing.lngSum += req.lng;
      existing.coordCount += 1;
    }

    for (const item of req.items) {
      const mMeta = COLLECTOR_MATERIALS[item.materialKey] ?? COLLECTOR_MATERIALS.other;
      const mAgg = existing.materials.get(item.materialKey) ?? {
        materialKey: item.materialKey,
        nameAr: mMeta.nameAr,
        nameEn: mMeta.nameEn,
        totalQuantity: 0,
        totalWeightKg: 0,
        unit: mMeta.defaultUnit,
      };
      mAgg.totalQuantity = roundMetric(mAgg.totalQuantity + item.quantity, 2);
      mAgg.totalWeightKg = roundMetric(mAgg.totalWeightKg + item.weightKg, 2);
      existing.materials.set(item.materialKey, mAgg);
      existing.totalWeightKg = roundMetric(existing.totalWeightKg + item.weightKg, 2);
    }

    byDistrict.set(req.districtKey, existing);
  }

  const hasOrg =
    orgCoords &&
    typeof orgCoords.lat === 'number' &&
    typeof orgCoords.lng === 'number' &&
    Number.isFinite(orgCoords.lat) &&
    Number.isFinite(orgCoords.lng);

  const clusters: AreaClusterSummary[] = Array.from(byDistrict.values()).map((entry) => {
    const lat = entry.coordCount > 0 ? Number((entry.latSum / entry.coordCount).toFixed(5)) : entry.fallbackLat;
    const lng = entry.coordCount > 0 ? Number((entry.lngSum / entry.coordCount).toFixed(5)) : entry.fallbackLng;
    const distanceKm = hasOrg
      ? roundMetric(haversineDistanceMeters(orgCoords!.lat!, orgCoords!.lng!, lat, lng) / 1000, 1)
      : null;

    return {
      districtKey: entry.districtKey,
      nameAr: entry.nameAr,
      nameEn: entry.nameEn,
      lat,
      lng,
      openRequestCount: entry.openRequestCount,
      priorityRequestCount: entry.priorityRequestCount,
      totalWeightKg: roundMetric(entry.totalWeightKg, 2),
      totalEstimatedPiasters: entry.totalEstimatedPiasters,
      distanceKm,
      materials: Array.from(entry.materials.values()).sort((a, b) => b.totalWeightKg - a.totalWeightKg),
      requestIds: entry.requestIds,
    };
  });

  return clusters.sort((a, b) => {
    if (b.priorityRequestCount !== a.priorityRequestCount) {
      return b.priorityRequestCount - a.priorityRequestCount;
    }
    if (b.openRequestCount !== a.openRequestCount) {
      return b.openRequestCount - a.openRequestCount;
    }
    if (b.totalWeightKg !== a.totalWeightKg) {
      return b.totalWeightKg - a.totalWeightKg;
    }
    if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    return a.districtKey.localeCompare(b.districtKey);
  });
}

/**
 * Computes a straight-line on-demand route ONLY when the collector explicitly selects
 * a destination area or request. Never generates a pre-built daily route.
 */
export function buildOnDemandRoute(
  origin: { lat: number; lng: number; label?: string },
  destination: { lat: number; lng: number; label?: string }
): OnDemandRouteResult {
  const meters = haversineDistanceMeters(origin.lat, origin.lng, destination.lat, destination.lng);
  const distanceKm = roundMetric(meters / 1000, 2);
  // Conservative Cairo urban dispatch speed (~26 km/h) + 3 min pickup buffer
  const estimatedMinutes = Math.max(4, Math.round((distanceKm / 26) * 60 + 3));

  return {
    origin,
    destination,
    polyline: [
      [Number(origin.lat.toFixed(6)), Number(origin.lng.toFixed(6))],
      [Number(destination.lat.toFixed(6)), Number(destination.lng.toFixed(6))],
    ],
    distanceKm,
    estimatedMinutes,
    mode: 'on_demand_straight_line',
  };
}

/**
 * Computes sequential straight-line legs for the optional manual Round dispatch tool.
 */
export function buildManualRoundRoute(
  origin: { lat: number; lng: number },
  stops: ReadonlyArray<Pick<ManualRoundStop, 'lat' | 'lng'>>
): ManualRoundRouteResult {
  const polyline: Array<[number, number]> = [
    [Number(origin.lat.toFixed(6)), Number(origin.lng.toFixed(6))],
  ];
  const legDistancesKm: number[] = [];
  let prevLat = origin.lat;
  let prevLng = origin.lng;
  let totalMeters = 0;

  for (const stop of stops) {
    const meters = haversineDistanceMeters(prevLat, prevLng, stop.lat, stop.lng);
    totalMeters += meters;
    legDistancesKm.push(roundMetric(meters / 1000, 2));
    polyline.push([Number(stop.lat.toFixed(6)), Number(stop.lng.toFixed(6))]);
    prevLat = stop.lat;
    prevLng = stop.lng;
  }

  const totalDistanceKm = roundMetric(totalMeters / 1000, 2);
  const estimatedMinutes =
    stops.length === 0 ? 0 : Math.max(5, Math.round((totalDistanceKm / 25) * 60 + stops.length * 6));

  return {
    polyline,
    totalDistanceKm,
    estimatedMinutes,
    legDistancesKm,
  };
}

/**
 * Calculates exact collector organisation earning in integer piasters (actual quantity × catalog unit price).
 * Per-deal commission on collectors is strictly 0.
 */
export function calculateCollectorEarningPiasters(
  lines: ReadonlyArray<{ quantity: number; unitPricePiasters: number }>
): number {
  let total = 0;
  for (const line of lines) {
    const qty = Number.isFinite(line.quantity) && line.quantity > 0 ? roundMetric(line.quantity, 3) : 0;
    total += multiplyPiasters(line.unitPricePiasters, qty);
  }
  return total;
}
