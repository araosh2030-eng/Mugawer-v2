import type {
  ListingStatus,
  ListingType,
  MainRecyclableCategory,
  PaymentPreference,
  SellItemInput,
  SellRequestStatus,
  StoreListingCategory,
  WithdrawMethod,
} from '../lib/citizenRules';
import {
  DEFAULT_FETCH_TIMEOUT_MS,
  fetchWithTimeoutAndRetry,
  HttpTimeoutError,
} from '../lib/httpFetch';

export interface PaginationParams {
  limit?: number;
  cursor?: string | null;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly isTimeout: boolean;

  constructor(message: string, status: number, code?: string, isTimeout = false) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.isTimeout = isTimeout;
  }
}

export function getFriendlyApiError(err: unknown, lang: 'ar' | 'en'): string {
  const isAr = lang !== 'en';
  if (err instanceof HttpTimeoutError || (err instanceof ApiClientError && err.isTimeout)) {
    return isAr
      ? 'انتهت مهلة الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.'
      : 'The request timed out. Please check your connection and try again.';
  }
  if (err instanceof ApiClientError) {
    if (err.status >= 500 || err.status === 0) {
      return isAr
        ? 'حدث خطأ مؤقت في الخادم. يرجى المحاولة مرة أخرى.'
        : 'A temporary server issue occurred. Please try again.';
    }
    return err.message;
  }
  return isAr
    ? 'تعذر إتمام الطلب حالياً. تحقق من الاتصال وحاول مرة أخرى.'
    : 'Could not complete the request right now. Please check your connection and try again.';
}

export interface CitizenUser {
  id: string;
  firstName: string;
  secondName: string;
  mobile: string;
  email: string | null;
  username: string;
  role: string;
  lat: number | null;
  lng: number | null;
  address: string;
  language: 'ar' | 'en' | string;
  photo: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: CitizenUser;
  walletBalancePiasters: number;
  pointsBalance: number;
}

export interface CatalogItem {
  id: string;
  nameAr: string;
  nameEn: string;
  unit: 'kg' | 'piece';
  pricePiasters: number;
  category: MainRecyclableCategory;
  icon: string;
  imageUrl?: string;
  isCutout?: boolean;
  active: boolean;
}

export interface InviteStats {
  count: number;
  goal: number;
  pointsPerInvite: number;
  totalPointsEarned: number;
}

export interface CitizenOffer {
  id: string;
  titleAr: string;
  titleEn: string;
  detailsAr: string;
  detailsEn: string;
  validityAr: string;
  validityEn: string;
  targetRoute: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  text: string;
  lat: number | null;
  lng: number | null;
  isDefault: boolean;
  createdAt: string;
}

export interface SuggestedItemRecord {
  id: string;
  name: string;
  quantity: string;
  details: string;
  photo: string;
  status: string;
  createdAt: string;
}

export interface ImpactReceipt {
  id: string;
  requestId: string;
  co2Kg: number;
  fuelLiters: number;
  treesEquivalent: number;
  totalWeightKg: number;
  itemsBreakdown: SellItemInput[];
  amountReceivedPiasters: number;
  createdAt: string;
}

export interface SellRequestRecord {
  id: string;
  items: SellItemInput[];
  estimatedTotalPiasters: number;
  finalTotalPiasters: number | null;
  addressId: string | null;
  addressSnapshot: string;
  paymentPreference: PaymentPreference;
  status: SellRequestStatus;
  statusHistory: Array<{ status: SellRequestStatus; at: string }>;
  pointsEarned: number;
  collectorOrgName?: string | null;
  collectorOrgKind?: 'company' | 'shop' | null;
  createdAt: string;
  completedAt: string | null;
  impactReceipt: ImpactReceipt | null;
}

export interface StoreListing {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  category: StoreListingCategory | string;
  pricePiasters: number;
  condition: string;
  description: string;
  photos: string[];
  area: string;
  meetingPlace: string;
  phoneVisible: boolean;
  sellerPhone: string;
  type: ListingType;
  status: ListingStatus;
  qrToken?: string;
  qrExpiresAt?: string;
  isDemoNeighbor: boolean;
  createdAt: string;
}

export interface CartEntry {
  cartItemId: string;
  addedAt: string;
  listing: StoreListing;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface StoreChat {
  id: string;
  listingId: string;
  listingTitle: string;
  listingPricePiasters: number;
  listingStatus: string;
  meetingPlace: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  updatedAt: string;
  unreadCount: number;
  lastMessage: ChatMessage | null;
  messages?: ChatMessage[];
}

export interface QrDealRecord {
  id: string;
  listingId: string;
  listingTitle: string;
  buyerId: string;
  sellerId: string;
  role?: 'buyer' | 'seller';
  paymentMethod: PaymentPreference;
  discountAppliedPiasters: number;
  amountPiasters: number;
  buyerPaidPiasters: number;
  sellerCreditedPiasters: number;
  confirmedAt: string;
}

export interface WalletTransaction {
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
  idempotencyKey: string | null;
  createdAt: string;
}

export interface PointsLedgerEntry {
  id: string;
  delta: number;
  reason: string;
  refId: string | null;
  createdAt: string;
}

export interface DiscountVoucher {
  id: string;
  code: string;
  pointsSpent: number;
  valuePiasters: number;
  status: 'active' | 'used' | string;
  usedDealId: string | null;
  createdAt: string;
}

export interface HomeSummary {
  walletBalancePiasters: number;
  pointsBalance: number;
  activeListingsCount: number;
  cartCount: number;
  unreadChatsCount?: number;
  latestOrder: {
    id: string;
    status: SellRequestStatus;
    estimatedTotalPiasters: number;
    finalTotalPiasters: number | null;
    paymentPreference: PaymentPreference;
    createdAt: string;
  } | null;
}

/**
 * Generates a unique Idempotency-Key per user action (UUID v4).
 * Callers reuse the same key on retry after error and clear it on success or input change.
 */
export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Keep bearer token in memory ONLY (never stored in localStorage); HttpOnly cookie persists across reloads.
let memoryToken: string | null = null;

export function setInMemoryToken(token: string | null) {
  memoryToken = token;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

let csrfTokenCache: string | null = null;

async function ensureCsrfToken(): Promise<string | null> {
  const fromCookie = readCookie('mugawer_csrf');
  if (fromCookie) {
    csrfTokenCache = fromCookie;
    return fromCookie;
  }
  if (csrfTokenCache) return csrfTokenCache;
  try {
    const res = await fetchWithTimeoutAndRetry('/api/auth/csrf', {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'MugawerApp' },
      timeoutMs: DEFAULT_FETCH_TIMEOUT_MS,
      maxRetries: 2,
    });
    const data = await res.json().catch(() => ({}));
    const token =
      (typeof data?.csrfToken === 'string' && data.csrfToken) || readCookie('mugawer_csrf');
    if (token) csrfTokenCache = token;
    return token ?? null;
  } catch {
    return null;
  }
}

interface ApiRequestOptions extends RequestInit {
  idempotencyKey?: string;
  timeoutMs?: number;
}

function buildPaginationQuery(params?: PaginationParams, extra?: Record<string, string | undefined>): string {
  const qs = new URLSearchParams();
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v !== undefined && v !== '') qs.set(k, v);
    }
  }
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.cursor) qs.set('cursor', params.cursor);
  const str = qs.toString();
  return str ? `?${str}` : '';
}

async function apiRequest<T>(url: string, options: ApiRequestOptions = {}): Promise<T> {
  const { idempotencyKey, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS, ...fetchOptions } = options;
  const method = (fetchOptions.method ?? 'GET').toUpperCase();
  const headers = new Headers(fetchOptions.headers);
  headers.set('X-Requested-With', 'MugawerApp');
  if (fetchOptions.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (idempotencyKey && !headers.has('Idempotency-Key')) {
    headers.set('Idempotency-Key', idempotencyKey);
  }
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && !headers.has('X-CSRF-Token')) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }
  }

  let res: Response;
  try {
    res = await fetchWithTimeoutAndRetry(url, {
      ...fetchOptions,
      method,
      credentials: 'include',
      headers,
      timeoutMs,
    });
  } catch (err: unknown) {
    if (err instanceof HttpTimeoutError) {
      throw new ApiClientError('Request timed out.', 504, 'REQUEST_TIMEOUT', true);
    }
    throw new ApiClientError('Network request failed.', 0, 'NETWORK_ERROR', false);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiClientError(
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`,
      res.status,
      typeof data?.code === 'string' ? data.code : undefined,
      res.status === 504
    );
  }
  return data as T;
}

export const citizenApi = {
  // Auth
  checkUsername(username: string) {
    return apiRequest<{ available: boolean; reason?: string }>(
      `/api/auth/check-username?username=${encodeURIComponent(username)}`
    );
  },
  register(payload: {
    firstName: string;
    secondName: string;
    mobile: string;
    email?: string;
    username: string;
    password: string;
    confirmPassword: string;
    address: string;
    lat: number | null;
    lng: number | null;
    governorate?: string;
    countryCode?: string;
    ref?: string;
    language: 'ar' | 'en';
  }) {
    return apiRequest<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  login(payload: { method: 'phone' | 'email'; identifier: string; password: string }) {
    return apiRequest<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  logout() {
    return apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },
  me() {
    return apiRequest<{
      authenticated: boolean;
      user: CitizenUser | null;
      walletBalancePiasters?: number;
      pointsBalance?: number;
      unreadChatsCount?: number;
    }>('/api/auth/me');
  },

  // Catalog, Offers & Home
  getCatalog(params?: PaginationParams) {
    return apiRequest<{
      items: CatalogItem[];
      lastUpdated?: string;
      nextCursor: string | null;
    }>(`/api/catalog${buildPaginationQuery(params)}`);
  },
  getOffers(params?: PaginationParams) {
    return apiRequest<{
      offers: CitizenOffer[];
      items: CitizenOffer[];
      nextCursor: string | null;
    }>(`/api/offers${buildPaginationQuery(params)}`);
  },
  getHomeSummary() {
    return apiRequest<HomeSummary>('/api/home-summary');
  },

  // Addresses & Account
  getAddresses() {
    return apiRequest<{ addresses: SavedAddress[] }>('/api/addresses');
  },
  addAddress(payload: {
    label: string;
    text: string;
    lat: number | null;
    lng: number | null;
    governorate?: string;
    countryCode?: string;
    isDefault?: boolean;
  }) {
    return apiRequest<{ address: SavedAddress }>('/api/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getInviteStats() {
    return apiRequest<InviteStats>('/api/account/invites');
  },
  deleteAddress(id: string) {
    return apiRequest<{ ok: boolean }>(`/api/addresses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  updateProfile(payload: Partial<{
    firstName: string;
    secondName: string;
    mobile: string;
    username: string;
    language: 'ar' | 'en';
    photo: string;
  }>) {
    return apiRequest<{ user: CitizenUser }>('/api/account/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) {
    return apiRequest<{ ok: boolean }>('/api/account/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteAccount() {
    return apiRequest<{ ok: boolean }>('/api/account', { method: 'DELETE' });
  },

  // Suggested items ("Other")
  getSuggestedItems(params?: PaginationParams) {
    return apiRequest<{ items: SuggestedItemRecord[]; nextCursor: string | null }>(
      `/api/suggested-items${buildPaginationQuery(params)}`
    );
  },
  createSuggestedItem(payload: {
    name: string;
    quantity: string;
    details: string;
    photo?: string;
  }) {
    return apiRequest<{ item: SuggestedItemRecord }>('/api/suggested-items', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Sell Requests (POST /api/sell-requests requires Idempotency-Key)
  getSellRequests(params?: PaginationParams) {
    return apiRequest<{
      requests: SellRequestRecord[];
      items: SellRequestRecord[];
      nextCursor: string | null;
    }>(`/api/sell-requests${buildPaginationQuery(params)}`);
  },
  createSellRequest(
    payload: {
      items: Array<{ catalogItemId: string; quantity: number; inputUnit: 'kg' | 'g' | 'piece' }>;
      addressId: string | null;
      addressSnapshot: string;
      lat?: number | null;
      lng?: number | null;
      governorate?: string;
      countryCode?: string;
      paymentPreference: PaymentPreference;
    },
    idempotencyKey: string
  ) {
    return apiRequest<{ request: SellRequestRecord }>('/api/sell-requests', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify(payload),
    });
  },
  advanceSellRequest(id: string, finalTotalPiasters?: number) {
    return apiRequest<{
      status: SellRequestStatus;
      statusHistory: Array<{ status: SellRequestStatus; at: string }>;
      finalTotalPiasters: number | null;
      pointsEarned: number;
      impactReceipt: ImpactReceipt | null;
      walletBalancePiasters: number;
      pointsBalance: number;
    }>(`/api/sell-requests/${encodeURIComponent(id)}/advance`, {
      method: 'POST',
      body: JSON.stringify(
        finalTotalPiasters !== undefined ? { finalTotalPiasters } : {}
      ),
    });
  },
  demoAdvanceSellRequest(id: string) {
    return apiRequest<{
      status: SellRequestStatus;
      statusHistory: Array<{ status: SellRequestStatus; at: string }>;
      finalTotalPiasters: number | null;
      pointsEarned: number;
      impactReceipt: ImpactReceipt | null;
      walletBalancePiasters: number;
      pointsBalance: number;
    }>(`/api/dev/sell-requests/${encodeURIComponent(id)}/demo-advance`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  // Exchange Store Listings
  getListings(params?: {
    category?: string;
    type?: string;
    district?: string;
    q?: string;
    sort?: string;
    mine?: boolean;
    limit?: number;
    cursor?: string | null;
  }) {
    const queryStr = buildPaginationQuery(
      { limit: params?.limit, cursor: params?.cursor },
      {
        category: params?.category && params.category !== 'all' ? params.category : undefined,
        type: params?.type && params.type !== 'all' ? params.type : undefined,
        district: params?.district || undefined,
        q: params?.q || undefined,
        sort: params?.sort || undefined,
        mine: params?.mine ? 'true' : undefined,
      }
    );
    return apiRequest<{
      listings: StoreListing[];
      items: StoreListing[];
      nextCursor: string | null;
    }>(`/api/listings${queryStr}`);
  },
  createListing(payload: {
    title: string;
    category: string;
    pricePiasters: number;
    condition: string;
    description: string;
    area: string;
    meetingPlace: string;
    lat: number | null;
    lng: number | null;
    phoneVisible: boolean;
    type: ListingType;
    photos: string[];
  }) {
    return apiRequest<{ listing: StoreListing }>('/api/listings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateListing(
    id: string,
    payload: Partial<{
      title: string;
      pricePiasters: number;
      condition: string;
      description: string;
      area: string;
      meetingPlace: string;
      type: ListingType;
      status: 'active' | 'hidden';
      phoneVisible: boolean;
    }>
  ) {
    return apiRequest<{ listing: StoreListing }>(`/api/listings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteListing(id: string) {
    return apiRequest<{ ok: boolean }>(`/api/listings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  issueListingQr(listingId: string, buyerId?: string) {
    return apiRequest<{ qrToken: string; expiresAt: string; buyerId: string | null }>(
      `/api/listings/${encodeURIComponent(listingId)}/qr`,
      {
        method: 'POST',
        body: JSON.stringify(buyerId ? { buyerId } : {}),
      }
    );
  },

  // Cart (Store-only)
  getCart(params?: PaginationParams) {
    return apiRequest<{ items: CartEntry[]; nextCursor: string | null }>(
      `/api/cart${buildPaginationQuery(params)}`
    );
  },
  addToCart(listingId: string) {
    return apiRequest<{ ok: boolean }>('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ listingId }),
    });
  },
  removeFromCart(listingId: string) {
    return apiRequest<{ ok: boolean }>(`/api/cart/${encodeURIComponent(listingId)}`, {
      method: 'DELETE',
    });
  },

  // Store Chats (N+1-free list + per-chat paginated messages + unread tracking)
  getChats(params?: PaginationParams) {
    return apiRequest<{
      chats: StoreChat[];
      items: StoreChat[];
      totalUnread: number;
      nextCursor: string | null;
    }>(`/api/chats${buildPaginationQuery(params)}`);
  },
  getChatMessages(chatId: string, params?: PaginationParams) {
    return apiRequest<{
      messages: ChatMessage[];
      items: ChatMessage[];
      nextCursor: string | null;
      totalUnread: number;
    }>(`/api/chats/${encodeURIComponent(chatId)}/messages${buildPaginationQuery(params)}`);
  },
  markChatRead(chatId: string) {
    return apiRequest<{ ok: boolean; unreadCount: number; totalUnread: number }>(
      `/api/chats/${encodeURIComponent(chatId)}/read`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  },
  startChat(listingId: string, message?: string) {
    return apiRequest<{ chatId: string }>('/api/chats', {
      method: 'POST',
      body: JSON.stringify({ listingId, message }),
    });
  },
  sendChatMessage(chatId: string, body: string) {
    return apiRequest<{ message: ChatMessage }>(`/api/chats/${encodeURIComponent(chatId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },

  // QR Deals (POST /api/deals/confirm requires Idempotency-Key)
  lookupQrDeal(qrToken: string) {
    return apiRequest<{ listing: StoreListing }>(
      `/api/deals/lookup?qrToken=${encodeURIComponent(qrToken)}`
    );
  },
  confirmQrDeal(
    payload: {
      qrToken: string;
      paymentMethod: PaymentPreference;
      voucherId?: string | null;
    },
    idempotencyKey: string
  ) {
    return apiRequest<{
      deal: QrDealRecord & {
        buyerCashDuePiasters: number;
        buyerWalletDebitPiasters: number;
        sellerWalletCreditPiasters: number;
        buyerPointsEarned: number;
        sellerPointsEarned: number;
      };
      walletBalancePiasters: number;
      pointsBalance: number;
    }>('/api/deals/confirm', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify(payload),
    });
  },
  getDeals(params?: PaginationParams) {
    return apiRequest<{
      deals: QrDealRecord[];
      items: QrDealRecord[];
      nextCursor: string | null;
    }>(`/api/deals${buildPaginationQuery(params)}`);
  },

  // Wallet (withdraw & topup require Idempotency-Key)
  getWallet(params?: PaginationParams) {
    return apiRequest<{
      balancePiasters: number;
      transactions: WalletTransaction[];
      items: WalletTransaction[];
      nextCursor: string | null;
    }>(`/api/wallet${buildPaginationQuery(params)}`);
  },
  withdrawWallet(
    payload: { amountPiasters: number; method: WithdrawMethod; destination?: string },
    idempotencyKey: string
  ) {
    return apiRequest<{
      balancePiasters: number;
      withdrawal: {
        id: string;
        grossPiasters: number;
        commissionPiasters: number;
        netPiasters: number;
        method: string;
        createdAt: string;
      };
    }>('/api/wallet/withdraw', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify(payload),
    });
  },
  topupWallet(
    payload: { amountPiasters: number; method: WithdrawMethod },
    idempotencyKey: string
  ) {
    return apiRequest<{
      balancePiasters: number;
      creditedPiasters: number;
      transactionId: string;
    }>('/api/wallet/topup', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify(payload),
    });
  },

  // Points (redeem requires Idempotency-Key)
  getPoints(params?: PaginationParams) {
    return apiRequest<{
      balance: number;
      discountMultiplier: number;
      ledger: PointsLedgerEntry[];
      items: PointsLedgerEntry[];
      nextCursor: string | null;
      vouchers: DiscountVoucher[];
    }>(`/api/points${buildPaginationQuery(params)}`);
  },
  redeemPoints(
    payload: { points: number; mode: 'cash' | 'discount' },
    idempotencyKey: string
  ) {
    return apiRequest<{
      mode: 'cash' | 'discount';
      pointsSpent: number;
      creditedPiasters: number;
      pointsBalance: number;
      walletBalancePiasters: number;
      voucher: DiscountVoucher | null;
    }>('/api/points/redeem', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify(payload),
    });
  },

  // Support
  submitSupport(payload: { subject: string; message: string }) {
    return apiRequest<{ ticket: { id: string; subject: string; createdAt: string } }>(
      '/api/support',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
};
