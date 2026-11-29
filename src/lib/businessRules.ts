/**
 * Pure domain math, state-machine validation, pro-rata upgrade calculation,
 * deterministic street-like route generation, and UTF-8 BOM CSV formatting
 * for the Mugawer Restaurants & Shops (Business) module.
 *
 * Reuses money.ts (integer piasters, Round Half Up once at the end) and
 * citizenRules.ts (calculateEnvironmentalImpact — no invented impact formulas).
 */

import {
  BUSINESS_MATERIALS,
  BUSINESS_PLANS,
  type BusinessMaterialKey,
  type BusinessMaterialUnit,
  type BusinessPlanCode,
} from '../config/businessPlans';
import {
  calculateEnvironmentalImpact,
  roundMetric,
  type ImpactReceiptMath,
  type SellItemInput,
} from './citizenRules';
import {
  calculateRatePiasters,
  formatEgp,
  multiplyPiasters,
} from './money';

export type BusinessDisposalStatus =
  | 'requested'
  | 'confirmed'
  | 'collected'
  | 'completed'
  | 'cancelled';

export const BUSINESS_REQUEST_TRANSITIONS: Record<
  BusinessDisposalStatus,
  readonly BusinessDisposalStatus[]
> = {
  requested: ['confirmed', 'cancelled'],
  confirmed: ['collected', 'cancelled'],
  collected: ['completed'],
  completed: [],
  cancelled: [],
};

export function isValidBusinessTransition(
  from: BusinessDisposalStatus,
  to: BusinessDisposalStatus
): boolean {
  const allowed = BUSINESS_REQUEST_TRANSITIONS[from];
  return Array.isArray(allowed) && allowed.includes(to);
}

export interface BusinessDisposalLineInput {
  material: BusinessMaterialKey;
  unit: BusinessMaterialUnit;
  quantity: number;
  /** Integer piasters per unit resolved strictly from catalog_items. */
  unitPricePiasters: number;
}

export interface BusinessDisposalLineComputed extends BusinessDisposalLineInput {
  catalogItemId: string;
  nameAr: string;
  nameEn: string;
  weightKg: number;
  lineTotalPiasters: number;
}

export interface BusinessDisposalTotals {
  lines: BusinessDisposalLineComputed[];
  totalValuePiasters: number;
  totalQuantity: number;
  totalWeightKg: number;
}

/**
 * Calculates line-by-line totals in exact integer piasters (Round Half Up once per line)
 * using catalog unit prices only.
 */
export function calculateBusinessDisposalTotals(
  items: ReadonlyArray<BusinessDisposalLineInput>
): BusinessDisposalTotals {
  const lines: BusinessDisposalLineComputed[] = [];
  let totalValuePiasters = 0;
  let totalQuantity = 0;
  let totalWeightKg = 0;

  for (const item of items) {
    const meta = BUSINESS_MATERIALS[item.material];
    const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? roundMetric(item.quantity, 3) : 0;
    const lineTotalPiasters = multiplyPiasters(item.unitPricePiasters, qty);
    const weightKg = roundMetric(item.unit === 'liter' ? qty * meta.kgPerLiter : qty, 3);

    lines.push({
      ...item,
      quantity: qty,
      catalogItemId: meta.catalogItemId,
      nameAr: meta.nameAr,
      nameEn: meta.nameEn,
      weightKg,
      lineTotalPiasters,
    });
    totalValuePiasters += lineTotalPiasters;
    totalQuantity += qty;
    totalWeightKg += weightKg;
  }

  return {
    lines,
    totalValuePiasters,
    totalQuantity: roundMetric(totalQuantity, 3),
    totalWeightKg: roundMetric(totalWeightKg, 3),
  };
}

/**
 * Reuses the exact citizen environmental impact formulas (CO2, fuel, trees)
 * without inventing any new coefficients.
 */
export function calculateBusinessEnvironmentalImpact(
  items: ReadonlyArray<BusinessDisposalLineInput>
): ImpactReceiptMath {
  const mapped: SellItemInput[] = items.map((item) => {
    const meta = BUSINESS_MATERIALS[item.material];
    const weightKg = item.unit === 'liter' ? item.quantity * meta.kgPerLiter : item.quantity;
    return {
      catalogItemId: meta.catalogItemId,
      nameAr: meta.nameAr,
      nameEn: meta.nameEn,
      category: meta.category,
      unit: 'kg',
      inputUnit: 'kg',
      quantity: Math.max(0, weightKg),
      unitPricePiasters: item.unitPricePiasters,
    };
  });
  return calculateEnvironmentalImpact(mapped);
}

export interface ProRataUpgradePreview {
  currentPlan: BusinessPlanCode;
  targetPlan: BusinessPlanCode;
  fullDiffPiasters: number;
  chargePiasters: number;
  remainingDays: number;
  totalDays: number;
  explanationAr: string;
  explanationEn: string;
}

/**
 * Simple pro-rata upgrade calculation (Pro -> Premium):
 * Charges only the remaining fraction of (Premium - Pro) using integer ratio math
 * with Round Half Up applied ONCE at the end via calculateRatePiasters().
 */
export function calculateProRataUpgradePiasters(params: {
  currentPlan: BusinessPlanCode;
  targetPlan: BusinessPlanCode;
  startedAtIso: string | null;
  renewsAtIso: string | null;
  nowMs?: number;
}): ProRataUpgradePreview {
  const { currentPlan, targetPlan } = params;
  const fullDiffPiasters = Math.max(
    0,
    BUSINESS_PLANS[targetPlan].monthlyFeePiasters - BUSINESS_PLANS[currentPlan].monthlyFeePiasters
  );

  const nowMs = params.nowMs ?? Date.now();
  const renewsMs = params.renewsAtIso ? Date.parse(params.renewsAtIso) : NaN;
  const startedMs = params.startedAtIso ? Date.parse(params.startedAtIso) : NaN;

  // Fallback to 30-day cycle if start timestamp missing
  const DAY_MS = 24 * 60 * 60 * 1000;
  const effectiveEnd = Number.isFinite(renewsMs) ? renewsMs : nowMs + 30 * DAY_MS;
  const effectiveStart =
    Number.isFinite(startedMs) && startedMs < effectiveEnd
      ? startedMs
      : effectiveEnd - 30 * DAY_MS;

  const totalSeconds = Math.max(1, Math.round((effectiveEnd - effectiveStart) / 1000));
  const remainingSeconds = Math.max(
    0,
    Math.min(totalSeconds, Math.round((effectiveEnd - nowMs) / 1000))
  );

  const chargePiasters =
    remainingSeconds === 0
      ? 0
      : calculateRatePiasters(fullDiffPiasters, remainingSeconds, totalSeconds);

  const totalDays = Math.max(1, Math.round(totalSeconds / 86400));
  const remainingDays = Math.max(0, Math.ceil(remainingSeconds / 86400));

  const diffEgp = formatEgp(fullDiffPiasters);
  const chargeEgp = formatEgp(chargePiasters);

  return {
    currentPlan,
    targetPlan,
    fullDiffPiasters,
    chargePiasters,
    remainingDays,
    totalDays,
    explanationAr: `فرق الباقة الشهري ${diffEgp} ج.م × (${remainingDays} يوم متبقي من ${totalDays} يوم) = ${chargeEgp} ج.م فقط حتى تاريخ التجديد الحالي.`,
    explanationEn: `Monthly difference (${diffEgp} EGP) × (${remainingDays} of ${totalDays} days remaining) = ${chargeEgp} EGP only until your current renewal date.`,
  };
}

/**
 * Adds 1 calendar month to an ISO date string safely (clamping day-of-month if needed).
 */
export function addOneMonthIso(fromDate: Date): string {
  const year = fromDate.getUTCFullYear();
  const month = fromDate.getUTCMonth();
  const day = fromDate.getUTCDate();
  const target = new Date(Date.UTC(year, month + 1, 1, fromDate.getUTCHours(), fromDate.getUTCMinutes(), fromDate.getUTCSeconds()));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString();
}

export interface SimulatedTrackingPoint {
  seq: number;
  lat: number;
  lng: number;
  heading: number;
  ts: string;
  distanceRemainingMeters: number;
}

/**
 * Simple deterministic 32-bit FNV-1a hash + Mulberry32 PRNG so tracking paths
 * are 100% deterministic per requestId (no external dependencies, works identically on server & client).
 */
function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeBearingDegrees(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLam = toRad(lng2 - lng1);
  const y = Math.sin(dLam) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Generates a deterministic street-like polyline (45 points, 4 turns, slight speed variation,
 * heading toward next waypoint, ~3 minutes total duration) from a nearby start point to the branch.
 * Because timestamps are deterministic from `startedAtIso`, reloading the page continues from the
 * exact live position instead of restarting.
 */
export function generateDeterministicTrackingPoints(params: {
  requestId: string;
  destLat: number;
  destLng: number;
  startedAtIso: string;
  pointCount?: number;
  totalDurationSec?: number;
}): SimulatedTrackingPoint[] {
  const pointCount = Math.max(30, Math.min(60, Math.floor(params.pointCount ?? 45)));
  const totalDurationSec = Math.max(60, Math.min(900, Math.floor(params.totalDurationSec ?? 180)));
  const rand = createPrng(hashSeed(params.requestId));

  // Pick a plausible start point ~1.4-2.1 km away from destination
  const angle = rand() * Math.PI * 2;
  const distDegLat = (0.012 + rand() * 0.007) * (Math.cos(angle) >= 0 ? 1 : -1);
  const distDegLng = (0.013 + rand() * 0.008) * (Math.sin(angle) >= 0 ? 1 : -1);
  const startLat = Number((params.destLat + distDegLat).toFixed(6));
  const startLng = Number((params.destLng + distDegLng).toFixed(6));

  // Build 5 street-like waypoints with L-turns / grid bends (never a straight line)
  const mid1Lat = startLat + (params.destLat - startLat) * (0.38 + rand() * 0.08);
  const mid1Lng = startLng + (params.destLng - startLng) * (0.08 + rand() * 0.06);

  const mid2Lat = mid1Lat + (params.destLat - mid1Lat) * (0.12 + rand() * 0.06);
  const mid2Lng = startLng + (params.destLng - startLng) * (0.58 + rand() * 0.1);

  const mid3Lat = startLat + (params.destLat - startLat) * (0.82 + rand() * 0.08);
  const mid3Lng = mid2Lng + (params.destLng - mid2Lng) * (0.2 + rand() * 0.12);

  const mid4Lat = mid3Lat;
  const mid4Lng = params.destLng;

  const waypoints: Array<[number, number]> = [
    [startLat, startLng],
    [mid1Lat, mid1Lng],
    [mid2Lat, mid2Lng],
    [mid3Lat, mid3Lng],
    [mid4Lat, mid4Lng],
    [params.destLat, params.destLng],
  ];

  // Measure cumulative segment distances
  const segLengths: number[] = [];
  let totalDist = 0;
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const d = haversineDistanceMeters(
      waypoints[i][0],
      waypoints[i][1],
      waypoints[i + 1][0],
      waypoints[i + 1][1]
    );
    segLengths.push(d);
    totalDist += d;
  }

  // Generate slightly variable progress steps (slower around turns/traffic, slightly faster on straight stretches)
  const rawWeights: number[] = [];
  for (let i = 0; i < pointCount - 1; i += 1) {
    const base = 0.78 + rand() * 0.44;
    // Slight slowdown near start and destination
    const edgeFactor = i < 4 || i > pointCount - 6 ? 0.72 : 1;
    rawWeights.push(base * edgeFactor);
  }
  const weightSum = rawWeights.reduce((acc, w) => acc + w, 0);

  const startMs = Date.parse(params.startedAtIso) || Date.now();
  const points: SimulatedTrackingPoint[] = [];

  let cumulativeWeight = 0;
  for (let seq = 0; seq < pointCount; seq += 1) {
    const progress = seq === 0 ? 0 : seq === pointCount - 1 ? 1 : cumulativeWeight / weightSum;
    if (seq < pointCount - 1) {
      cumulativeWeight += rawWeights[seq];
    }

    const targetDist = progress * totalDist;
    let walked = 0;
    let lat = params.destLat;
    let lng = params.destLng;

    for (let s = 0; s < segLengths.length; s += 1) {
      const len = segLengths[s];
      if (walked + len >= targetDist || s === segLengths.length - 1) {
        const localT = len > 0 ? Math.max(0, Math.min(1, (targetDist - walked) / len)) : 1;
        lat = waypoints[s][0] + (waypoints[s + 1][0] - waypoints[s][0]) * localT;
        lng = waypoints[s][1] + (waypoints[s + 1][1] - waypoints[s][1]) * localT;
        break;
      }
      walked += len;
    }

    const ts = new Date(
      startMs + Math.round((seq / (pointCount - 1)) * totalDurationSec * 1000)
    ).toISOString();

    points.push({
      seq,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      heading: 0,
      ts,
      distanceRemainingMeters: Math.max(0, Math.round(totalDist - targetDist)),
    });
  }

  // Compute realistic heading toward the next point
  for (let i = 0; i < points.length; i += 1) {
    if (i < points.length - 1) {
      points[i].heading = Math.round(
        computeBearingDegrees(points[i].lat, points[i].lng, points[i + 1].lat, points[i + 1].lng)
      );
    } else if (points.length > 1) {
      points[i].heading = points[i - 1].heading;
    }
  }

  return points;
}

/**
 * Escapes a single CSV field (RFC 4180 + formula-injection neutralization for Excel safety).
 */
export function escapeCsvCell(raw: string | number | null | undefined): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Builds a UTF-8 CSV string prefixed with UTF-8 BOM (`\uFEFF`) so Arabic opens cleanly in Excel.
 */
export function buildUtf8BomCsv(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>
): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/**
 * Computes a deterministic period key for a recurring schedule so running the job
 * twice in the same period NEVER creates duplicate requests.
 */
export function computeSchedulePeriodKey(
  frequency: 'weekly' | 'monthly',
  now: Date
): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  if (frequency === 'monthly') {
    return `${y}-${m}`;
  }
  // ISO week number (YYYY-Www)
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}
