/**
 * Typed HTTP client for `/api/v1/business/*` endpoints.
 * Reuses resilient timeout/retry fetch, CSRF cookie double-submit header,
 * HttpOnly session cookies, and UUID v4 Idempotency-Key generation.
 */

import type {
  BusinessActivityType,
  BusinessMaterialKey,
  BusinessMaterialUnit,
  BusinessPlanCode,
  BusinessPlanConfig,
  BusinessSubscriptionStatus,
} from '../config/businessPlans';
import type {
  BusinessDisposalLineComputed,
  BusinessDisposalStatus,
  ProRataUpgradePreview,
} from '../lib/businessRules';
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

export interface BusinessProfile {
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

export interface BusinessBranch {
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

export interface BusinessMaterialPrice {
  key: BusinessMaterialKey;
  catalogItemId: string;
  nameAr: string;
  nameEn: string;
  allowedUnits: readonly BusinessMaterialUnit[];
  defaultUnit: BusinessMaterialUnit;
  unitPricePiasters: number;
}

export interface BusinessDisposalRequest {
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
  statusHistory: Array<{ status: BusinessDisposalStatus; at: string; note?: string }>;
  isPriority: boolean;
  feePiasters: number;
  usedFreeTrial: boolean;
  feeRefunded: boolean;
  estimatedValuePiasters: number;
  actualValuePiasters: number | null;
  scheduleId: string | null;
  collectorName: string | null;
  collectorPhoneMasked: string | null;
  trackingStartedAt: string | null;
  createdAt: string;
  confirmedAt: string | null;
  collectedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
}

export interface BusinessInvoice {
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

export interface BusinessImpactReceipt {
  id: string;
  businessId: string;
  requestId: string;
  co2Kg: number;
  fuelLiters: number;
  treesEquivalent: number;
  totalWeightKg: number;
  itemsBreakdown: Array<{ nameAr: string; nameEn: string; weightKg: number; co2Kg: number }>;
  createdAt: string;
}

export interface BusinessSchedule {
  id: string;
  businessId: string;
  branchId: string;
  branchName: string;
  material: BusinessMaterialKey;
  quantity: number;
  unit: BusinessMaterialUnit;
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

export interface BusinessTrackingPoint {
  seq: number;
  lat: number;
  lng: number;
  heading: number;
  ts: string;
  distanceRemainingMeters: number;
}

export interface BusinessTrackingResponse {
  requestId: string;
  status: BusinessDisposalStatus;
  statusHistory: Array<{ status: BusinessDisposalStatus; at: string; note?: string }>;
  trackingEnabled: boolean;
  requiredPlan: 'pro' | 'premium' | null;
  isSimulated: boolean;
  collector: { name: string; phoneMasked: string | null; orgKind?: 'company' | 'shop' | null } | null;
  branch: { name: string; address: string; lat: number; lng: number };
  startedAt: string | null;
  serverNow: string;
  progress: number;
  etaSeconds: number;
  collectorStatus: 'waiting' | 'accepted' | 'on_the_way' | 'arrived' | 'completed';
  currentPoint: BusinessTrackingPoint | null;
  points: BusinessTrackingPoint[];
}

export interface BusinessDashboardResponse {
  business: BusinessProfile;
  planConfig: BusinessPlanConfig;
  walletBalancePiasters: number;
  stats: {
    activeRequestsCount: number;
    completedThisMonth: number;
    earnedThisMonthPiasters: number;
    weightThisMonthKg: number;
    co2ThisMonthKg: number;
    fuelThisMonthLiters: number;
    treesThisMonth: number;
    activeBranchesCount: number;
  };
  recentRequests: BusinessDisposalRequest[];
  nextSchedule: BusinessSchedule | null;
  materials: BusinessMaterialPrice[];
  isDevMode: boolean;
}

export interface BusinessMonthlyReport {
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
}

export interface BusinessWalletTransaction {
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

async function bizRequest<T>(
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
    res = await fetchWithTimeoutAndRetry(`/api/v1/business${path}`, {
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

export const businessApi = {
  async register(payload: {
    businessName: string;
    activityType: BusinessActivityType;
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
    const res = await bizRequest<{
      token: string;
      user: CitizenUser;
      business: BusinessProfile;
      mainBranch: BusinessBranch;
      walletBalancePiasters: number;
    }>('/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token) setInMemoryToken(res.token);
    return res;
  },

  me() {
    return bizRequest<{
      user: CitizenUser;
      business: BusinessProfile;
      planConfig: BusinessPlanConfig;
      plans: Record<BusinessPlanCode, BusinessPlanConfig>;
      materials: BusinessMaterialPrice[];
      branches: BusinessBranch[];
      walletBalancePiasters: number;
      isDevMode: boolean;
    }>('/me');
  },

  dashboard() {
    return bizRequest<BusinessDashboardResponse>('/dashboard');
  },

  estimateDisposal(items: Array<{ material: BusinessMaterialKey; unit: BusinessMaterialUnit; quantity: number }>) {
    return bizRequest<{
      lines: BusinessDisposalLineComputed[];
      estimatedValuePiasters: number;
      totalWeightKg: number;
      feePiasters: number;
      willUseFreeTrial: boolean;
      isPriority: boolean;
      walletBalancePiasters: number;
      canAffordFee: boolean;
      shortfallPiasters: number;
    }>('/requests/estimate', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  },

  createDisposalRequest(
    payload: {
      branchId: string;
      items: Array<{ material: BusinessMaterialKey; unit: BusinessMaterialUnit; quantity: number }>;
      photos?: string[];
      preferredWindow: string;
      notes?: string;
    },
    idempotencyKey = createIdempotencyKey()
  ) {
    return bizRequest<{
      request: BusinessDisposalRequest;
      walletBalancePiasters: number;
      freeTrialUsed: boolean;
    }>('/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  },

  listRequests(params: { status?: string; branchId?: string; limit?: number; cursor?: string | null } = {}) {
    const q = new URLSearchParams();
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.branchId && params.branchId !== 'all') q.set('branchId', params.branchId);
    if (params.limit) q.set('limit', String(params.limit));
    if (params.cursor) q.set('cursor', params.cursor);
    const qs = q.toString();
    return bizRequest<{
      requests: BusinessDisposalRequest[];
      items: BusinessDisposalRequest[];
      nextCursor: string | null;
    }>(`/requests${qs ? `?${qs}` : ''}`);
  },

  getRequest(id: string) {
    return bizRequest<{
      request: BusinessDisposalRequest;
      invoice: BusinessInvoice | null;
      impactReceipt: BusinessImpactReceipt | null;
      trackingEnabled: boolean;
      isDevMode: boolean;
    }>(`/requests/${encodeURIComponent(id)}`);
  },

  cancelRequest(id: string, idempotencyKey = createIdempotencyKey()) {
    return bizRequest<{
      request: BusinessDisposalRequest;
      refundedPiasters: number;
      walletBalancePiasters: number;
    }>(`/requests/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({}),
      idempotencyKey,
    });
  },

  getTracking(id: string) {
    return bizRequest<BusinessTrackingResponse>(`/requests/${encodeURIComponent(id)}/tracking`);
  },

  simulateTransition(
    id: string,
    payload: {
      targetStatus: 'confirmed' | 'collected' | 'completed' | 'cancelled';
      actualItems?: Array<{ material: BusinessMaterialKey; unit: BusinessMaterialUnit; quantity: number }>;
    }
  ) {
    return bizRequest<{
      request: BusinessDisposalRequest;
      invoice: BusinessInvoice | null;
      impactReceipt: BusinessImpactReceipt | null;
      walletBalancePiasters: number;
      alreadyCompleted: boolean;
    }>(`/requests/${encodeURIComponent(id)}/simulate-transition`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getSubscription() {
    return bizRequest<{
      business: BusinessProfile;
      plans: Record<BusinessPlanCode, BusinessPlanConfig>;
      upgradePreview: ProRataUpgradePreview | null;
      walletBalancePiasters: number;
      isDevMode: boolean;
    }>('/subscription');
  },

  subscribe(
    payload: { planCode: 'pro' | 'premium'; paymentSource: 'wallet' | 'test_card' },
    idempotencyKey = createIdempotencyKey()
  ) {
    return bizRequest<{
      business: BusinessProfile;
      chargedPiasters: number;
      walletBalancePiasters: number;
    }>('/subscription/subscribe', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  },

  upgradeToPremium(
    payload: { paymentSource: 'wallet' | 'test_card' },
    idempotencyKey = createIdempotencyKey()
  ) {
    return bizRequest<{
      business: BusinessProfile;
      proRata: ProRataUpgradePreview;
      chargedPiasters: number;
      walletBalancePiasters: number;
    }>('/subscription/upgrade', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  },

  cancelOrDowngradeSubscription(targetPlan: 'none' | 'pro') {
    return bizRequest<{ business: BusinessProfile }>('/subscription/cancel', {
      method: 'POST',
      body: JSON.stringify({ targetPlan }),
    });
  },

  simulateRenewal() {
    return bizRequest<{
      outcome: 'renewed' | 'cancelled' | 'downgraded' | 'lapsed' | 'noop';
      chargedPiasters: number;
      business: BusinessProfile;
      walletBalancePiasters: number;
    }>('/subscription/simulate-renewal', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  listSchedules(params: { limit?: number; cursor?: string | null } = {}) {
    const q = new URLSearchParams();
    if (params.limit) q.set('limit', String(params.limit));
    if (params.cursor) q.set('cursor', params.cursor);
    const qs = q.toString();
    return bizRequest<{
      schedules: BusinessSchedule[];
      items: BusinessSchedule[];
      nextCursor: string | null;
      isDevMode: boolean;
    }>(`/schedules${qs ? `?${qs}` : ''}`);
  },

  createSchedule(payload: {
    branchId: string;
    material: BusinessMaterialKey;
    unit: BusinessMaterialUnit;
    quantity: number;
    frequency: 'weekly' | 'monthly';
    dayOfWeek?: number;
    dayOfMonth?: number;
    preferredTime: string;
  }) {
    return bizRequest<{ schedule: BusinessSchedule }>('/schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  toggleScheduleStatus(id: string, status: 'active' | 'paused') {
    return bizRequest<{ schedule: BusinessSchedule }>(`/schedules/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  deleteSchedule(id: string) {
    return bizRequest<{ ok: true }>(`/schedules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  runSchedulesNow() {
    return bizRequest<{ createdCount: number; skippedCount: number; createdRequestIds: string[] }>(
      '/schedules/run-now',
      { method: 'POST', body: JSON.stringify({}) }
    );
  },

  listInvoices(params: { month?: string; limit?: number; cursor?: string | null } = {}) {
    const q = new URLSearchParams();
    if (params.month) q.set('month', params.month);
    if (params.limit) q.set('limit', String(params.limit));
    if (params.cursor) q.set('cursor', params.cursor);
    const qs = q.toString();
    return bizRequest<{
      invoices: BusinessInvoice[];
      items: BusinessInvoice[];
      nextCursor: string | null;
    }>(`/invoices${qs ? `?${qs}` : ''}`);
  },

  getInvoice(id: string) {
    return bizRequest<{
      invoice: BusinessInvoice;
      impactReceipt: BusinessImpactReceipt | null;
    }>(`/invoices/${encodeURIComponent(id)}`);
  },

  getMonthlyReport(month: string) {
    return bizRequest<BusinessMonthlyReport>(`/reports/monthly?month=${encodeURIComponent(month)}`);
  },

  async downloadMonthlyReportCsv(month: string): Promise<void> {
    const res = await fetchWithTimeoutAndRetry(
      `/api/v1/business/reports/monthly.csv?month=${encodeURIComponent(month)}`,
      { method: 'GET', credentials: 'include', timeoutMs: DEFAULT_FETCH_TIMEOUT_MS }
    );
    if (!res.ok) {
      throw new ApiClientError('Could not download CSV report', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mugawer-business-report-${month}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  listBranches() {
    return bizRequest<{
      branches: BusinessBranch[];
      maxBranches: number;
      canManageMultiple: boolean;
    }>('/branches');
  },

  createBranch(payload: {
    name: string;
    address: string;
    lat?: number | null;
    lng?: number | null;
    workingHours: string;
    governorate?: string;
    countryCode?: string;
  }) {
    return bizRequest<{ branch: BusinessBranch }>('/branches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateBranch(
    id: string,
    payload: Partial<{
      name: string;
      address: string;
      lat: number | null;
      lng: number | null;
      workingHours: string;
      active: boolean;
    }>
  ) {
    return bizRequest<{ branch: BusinessBranch }>(`/branches/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getWallet(params: { limit?: number; cursor?: string | null } = {}) {
    const q = new URLSearchParams();
    if (params.limit) q.set('limit', String(params.limit));
    if (params.cursor) q.set('cursor', params.cursor);
    const qs = q.toString();
    return bizRequest<{
      balancePiasters: number;
      transactions: BusinessWalletTransaction[];
      items: BusinessWalletTransaction[];
      nextCursor: string | null;
    }>(`/wallet${qs ? `?${qs}` : ''}`);
  },

  topupWallet(
    payload: { amountPiasters: number; method: string },
    idempotencyKey = createIdempotencyKey()
  ) {
    return bizRequest<{
      balancePiasters: number;
      creditedPiasters: number;
      transactionId: string;
    }>('/wallet/topup', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  },

  withdrawWallet(
    payload: { amountPiasters: number; method: string },
    idempotencyKey = createIdempotencyKey()
  ) {
    return bizRequest<{
      balancePiasters: number;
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

  updateAccount(payload: {
    businessName?: string;
    activityType?: BusinessActivityType;
    responsibleName?: string;
    commercialRegister?: string;
    language?: 'ar' | 'en';
  }) {
    return bizRequest<{ business: BusinessProfile; language: string }>('/account', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) {
    return bizRequest<{ ok: true }>('/account/password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteAccount() {
    return bizRequest<{ ok: true }>('/account', { method: 'DELETE' });
  },

  submitSupport(payload: { subject: string; message: string }) {
    return bizRequest<{
      ticket: { id: string; subject: string; message: string; status: string; createdAt: string };
    }>('/support', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
