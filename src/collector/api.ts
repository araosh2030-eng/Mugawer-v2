/**
 * Typed HTTP client for `/api/v1/collector/*` endpoints.
 * Handles HttpOnly cookies, CSRF double-submit header, X-Requested-With,
 * timeouts/retries, and UUID v4 Idempotency-Key generation.
 */

import type {
  CollectorMaterialKey,
  CollectorOrgKind,
  CollectorVehicleType,
} from '../config/collectorConfig';
import type {
  AreaClusterSummary,
  ManualRoundStop,
  OnDemandRouteResult,
  UnifiedMaterialLine,
} from '../lib/collectorRules';
import {
  DEFAULT_FETCH_TIMEOUT_MS,
  fetchWithTimeoutAndRetry,
  HttpTimeoutError,
} from '../lib/httpFetch';
import {
  ApiClientError,
  createIdempotencyKey,
  getFriendlyApiError,
  setInMemoryToken,
  type CitizenUser,
} from '../citizen/api';

export { ApiClientError, createIdempotencyKey, getFriendlyApiError };

export interface CollectorOrgProfile {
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

export interface CollectorDriver {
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

export interface CollectorRound {
  id: string;
  orgId: string;
  title: string;
  status: 'active' | 'completed' | 'cancelled';
  stops: ManualRoundStop[];
  createdAt: string;
  updatedAt: string;
}

export interface UnifiedCollectionRequest {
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

export interface CollectorDashboardResponse {
  org: CollectorOrgProfile;
  walletBalancePiasters: number;
  stats: {
    jobsToday: number;
    activeJobsCount: number;
    earningsTodayPiasters: number;
    earningsMonthPiasters: number;
    jobsMonth: number;
    openRequestsNearCount: number;
    collectedTodayKg: number;
    co2TodayKg: number;
    activeDriversCount: number;
    weeklyRatingScore: number;
    weeklyRatingCount: number;
  };
  topAreas: AreaClusterSummary[];
  totalActiveAreasCount: number;
  activeRound: CollectorRound | null;
}

export interface CollectorWalletTransaction {
  id: string;
  type: string;
  amountPiasters: number;
  balanceAfterPiasters: number;
  commissionPiasters: number;
  netAmountPiasters: number;
  method: string;
  status: string;
  note: string;
  reference: string | null;
  createdAt: string;
}

export interface CollectorReportResponse {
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

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

let csrfCache: string | null = null;

async function ensureCsrfToken(): Promise<string | null> {
  const fromCookie = readCookie('mugawer_csrf');
  if (fromCookie) {
    csrfCache = fromCookie;
    return fromCookie;
  }
  if (csrfCache) return csrfCache;
  try {
    const res = await fetchWithTimeoutAndRetry('/api/auth/csrf', {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'MugawerApp' },
      timeoutMs: DEFAULT_FETCH_TIMEOUT_MS,
    });
    if (res.ok) {
      const data = (await res.json()) as { csrfToken?: string };
      if (data.csrfToken) {
        csrfCache = data.csrfToken;
        return data.csrfToken;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function collectorRequest<T>(
  path: string,
  options: RequestInit & { idempotencyKey?: string } = {}
): Promise<T> {
  const { idempotencyKey, ...init } = options;
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers ?? {});
  headers.set('X-Requested-With', 'MugawerApp');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = await ensureCsrfToken();
    if (csrf) headers.set('X-CSRF-Token', csrf);
  }
  if (idempotencyKey) {
    headers.set('Idempotency-Key', idempotencyKey);
  }

  let res: Response;
  try {
    res = await fetchWithTimeoutAndRetry(`/api/v1/collector${path}`, {
      ...init,
      method,
      headers,
      credentials: 'include',
      timeoutMs: DEFAULT_FETCH_TIMEOUT_MS,
    });
  } catch (err) {
    if (err instanceof HttpTimeoutError) {
      throw new ApiClientError('Request timed out', 408, 'REQUEST_TIMEOUT', true);
    }
    throw new ApiClientError(
      err instanceof Error ? err.message : 'Network error',
      0,
      'NETWORK_ERROR'
    );
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiClientError(
      typeof data.error === 'string' ? data.error : `Request failed (${res.status})`,
      res.status,
      typeof data.code === 'string' ? data.code : undefined
    );
  }
  return data as T;
}

export const collectorApi = {
  async register(payload: {
    orgName: string;
    kind: CollectorOrgKind;
    responsibleName: string;
    mobile: string;
    email?: string;
    username: string;
    password: string;
    confirmPassword: string;
    address: string;
    lat?: number | null;
    lng?: number | null;
    commercialRegister?: string;
    language: 'ar' | 'en';
    governorate?: string;
    countryCode?: string;
  }) {
    const res = await collectorRequest<{
      token: string;
      user: CitizenUser;
      org: CollectorOrgProfile;
      walletBalancePiasters: number;
    }>('/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token) setInMemoryToken(res.token);
    return res;
  },

  me() {
    return collectorRequest<{
      user: CitizenUser;
      org: CollectorOrgProfile;
      walletBalancePiasters: number;
    }>('/me');
  },

  dashboard() {
    return collectorRequest<CollectorDashboardResponse>('/dashboard');
  },

  listAreas(params: { material?: string; minQuantity?: number } = {}) {
    const q = new URLSearchParams();
    if (params.material && params.material !== 'all') q.set('material', params.material);
    if (params.minQuantity && params.minQuantity > 0) q.set('minQuantity', String(params.minQuantity));
    const qs = q.toString();
    return collectorRequest<{ areas: AreaClusterSummary[] }>(`/areas${qs ? `?${qs}` : ''}`);
  },

  listRequests(params: {
    material?: string;
    district?: string;
    minQuantity?: number;
    q?: string;
    limit?: number;
    cursor?: string | null;
  } = {}) {
    const q = new URLSearchParams();
    if (params.material && params.material !== 'all') q.set('material', params.material);
    if (params.district && params.district !== 'all') q.set('district', params.district);
    if (params.minQuantity && params.minQuantity > 0) q.set('minQuantity', String(params.minQuantity));
    if (params.q && params.q.trim()) q.set('q', params.q.trim());
    if (params.limit) q.set('limit', String(params.limit));
    if (params.cursor) q.set('cursor', params.cursor);
    const qs = q.toString();
    return collectorRequest<{
      items: UnifiedCollectionRequest[];
      nextCursor: string | null;
      totalOpenCount: number;
    }>(`/requests${qs ? `?${qs}` : ''}`);
  },

  getRequest(id: string) {
    return collectorRequest<{ request: UnifiedCollectionRequest }>(
      `/requests/${encodeURIComponent(id)}`
    );
  },

  acceptRequest(
    id: string,
    payload: { driverId?: string | null } = {},
    idempotencyKey = createIdempotencyKey()
  ) {
    return collectorRequest<{ request: UnifiedCollectionRequest }>(
      `/requests/${encodeURIComponent(id)}/accept`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        idempotencyKey,
      }
    );
  },

  pullArea(
    district: string,
    payload: { driverId?: string | null } = {},
    idempotencyKey = createIdempotencyKey()
  ) {
    return collectorRequest<{
      districtKey: string;
      acceptedCount: number;
      acceptedIds: string[];
      skippedCount: number;
    }>(`/areas/${encodeURIComponent(district)}/pull`, {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  },

  assignDriver(
    requestId: string,
    driverId: string | null,
    idempotencyKey = createIdempotencyKey()
  ) {
    return collectorRequest<{ request: UnifiedCollectionRequest }>(
      `/requests/${encodeURIComponent(requestId)}/assign-driver`,
      {
        method: 'POST',
        body: JSON.stringify({ driverId }),
        idempotencyKey,
      }
    );
  },

  markCollected(
    requestId: string,
    actualItems?: Array<{ catalogItemId?: string; materialKey?: string; quantity: number }>,
    idempotencyKey = createIdempotencyKey()
  ) {
    return collectorRequest<{
      request: UnifiedCollectionRequest;
      walletBalancePiasters: number;
      alreadyCompleted: boolean;
    }>(`/requests/${encodeURIComponent(requestId)}/collect`, {
      method: 'POST',
      body: JSON.stringify(actualItems ? { actualItems } : {}),
      idempotencyKey,
    });
  },

  completeJob(
    requestId: string,
    actualItems?: Array<{
      key?: string;
      material?: string;
      catalogItemId?: string;
      materialKey?: string;
      unit?: 'kg' | 'liter' | 'piece';
      quantity: number;
    }>,
    idempotencyKey = createIdempotencyKey()
  ) {
    return collectorRequest<{
      request: UnifiedCollectionRequest;
      walletBalancePiasters: number;
      alreadyCompleted: boolean;
      invoiceNumber: string | null;
    }>(`/requests/${encodeURIComponent(requestId)}/complete`, {
      method: 'POST',
      body: JSON.stringify(actualItems ? { actualItems } : {}),
      idempotencyKey,
    });
  },

  listMyJobs(params: {
    status?: string;
    driverId?: string;
    limit?: number;
    cursor?: string | null;
  } = {}) {
    const q = new URLSearchParams();
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.driverId && params.driverId !== 'all') q.set('driverId', params.driverId);
    if (params.limit) q.set('limit', String(params.limit));
    if (params.cursor) q.set('cursor', params.cursor);
    const qs = q.toString();
    return collectorRequest<{
      items: UnifiedCollectionRequest[];
      nextCursor: string | null;
    }>(`/my-jobs${qs ? `?${qs}` : ''}`);
  },

  getOnDemandRoute(params: { district?: string; requestId?: string }) {
    const q = new URLSearchParams();
    if (params.district) q.set('district', params.district);
    if (params.requestId) q.set('requestId', params.requestId);
    return collectorRequest<{
      mode: 'district' | 'request';
      route: OnDemandRouteResult;
    }>(`/route?${q.toString()}`);
  },

  listRounds() {
    return collectorRequest<{
      activeRound: CollectorRound | null;
      activeRoute: OnDemandRouteResult | null;
      rounds: CollectorRound[];
    }>('/rounds');
  },

  startRound(
    payload: { title?: string; stops: ManualRoundStop[] },
    idempotencyKey = createIdempotencyKey()
  ) {
    return collectorRequest<{
      round: CollectorRound;
      route: OnDemandRouteResult;
    }>('/rounds', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  },

  updateRound(
    roundId: string,
    payload: {
      title?: string;
      stops: ManualRoundStop[];
      status?: 'active' | 'completed' | 'cancelled';
    },
    idempotencyKey = createIdempotencyKey()
  ) {
    return collectorRequest<{
      round: CollectorRound;
      route: OnDemandRouteResult;
    }>(`/rounds/${encodeURIComponent(roundId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  },

  listDrivers(params: { activeOnly?: boolean; limit?: number; cursor?: string | null } = {}) {
    const q = new URLSearchParams();
    if (params.activeOnly) q.set('activeOnly', 'true');
    if (params.limit) q.set('limit', String(params.limit));
    if (params.cursor) q.set('cursor', params.cursor);
    const qs = q.toString();
    return collectorRequest<{
      items: CollectorDriver[];
      nextCursor: string | null;
    }>(`/drivers${qs ? `?${qs}` : ''}`);
  },

  createDriver(payload: {
    name: string;
    mobile: string;
    vehicleType: CollectorVehicleType;
    vehiclePlate?: string;
  }) {
    return collectorRequest<{ driver: CollectorDriver }>('/drivers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateDriver(
    id: string,
    payload: Partial<{
      name: string;
      mobile: string;
      vehicleType: CollectorVehicleType;
      vehiclePlate: string;
      active: boolean;
    }>
  ) {
    return collectorRequest<{ driver: CollectorDriver }>(`/drivers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getWallet(params: { limit?: number; cursor?: string | null } = {}) {
    const q = new URLSearchParams();
    if (params.limit) q.set('limit', String(params.limit));
    if (params.cursor) q.set('cursor', params.cursor);
    const qs = q.toString();
    return collectorRequest<{
      balancePiasters: number;
      withdrawalCommissionRate: number;
      perDealCommissionBps: number;
      transactions: CollectorWalletTransaction[];
      items: CollectorWalletTransaction[];
      nextCursor: string | null;
    }>(`/wallet${qs ? `?${qs}` : ''}`);
  },

  withdrawWallet(
    payload: { amountPiasters: number; method: string; destination?: string },
    idempotencyKey = createIdempotencyKey()
  ) {
    return collectorRequest<{
      balancePiasters: number;
      walletBalancePiasters: number;
      withdrawal: {
        id: string;
        grossPiasters: number;
        commissionPiasters: number;
        netPiasters: number;
        method: string;
        createdAt: string;
      };
    }>('/wallet/withdraw', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  },

  topupWallet(
    payload: { amountPiasters: number; method: string },
    idempotencyKey = createIdempotencyKey()
  ) {
    return collectorRequest<{
      balancePiasters: number;
      creditedPiasters: number;
      transactionId: string;
    }>('/wallet/topup', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  },

  getReports(month: string) {
    return collectorRequest<CollectorReportResponse>(`/reports?month=${encodeURIComponent(month)}`);
  },

  async downloadReportCsv(month: string, lang: 'ar' | 'en'): Promise<void> {
    const res = await fetchWithTimeoutAndRetry(
      `/api/v1/collector/reports.csv?month=${encodeURIComponent(month)}&lang=${lang}`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { 'X-Requested-With': 'MugawerApp' },
        timeoutMs: DEFAULT_FETCH_TIMEOUT_MS,
      }
    );
    if (!res.ok) {
      throw new ApiClientError('Could not download CSV report', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mugawer-collector-report-${month}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  updateAccount(payload: {
    orgName?: string;
    kind?: CollectorOrgKind;
    responsibleName?: string;
    commercialRegister?: string;
    address?: string;
    lat?: number | null;
    lng?: number | null;
    language?: 'ar' | 'en';
  }) {
    return collectorRequest<{ org: CollectorOrgProfile }>('/account', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) {
    return collectorRequest<{ ok: true }>('/account/password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteAccount() {
    return collectorRequest<{ ok: true; deleted: true }>('/account', { method: 'DELETE' });
  },

  submitSupport(payload: { subject: string; message: string }) {
    return collectorRequest<{
      ticket: { id: string; subject: string; message: string; status: string; createdAt: string };
    }>('/support', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
