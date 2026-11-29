import 'dotenv/config';
import express, { type Request, type Response, type NextFunction, type Express } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  db,
  hashPassword,
  verifyPassword,
  hashSessionToken,
  newId,
  newQrToken,
  issueSaleQrToken,
  getActiveQrTokenForListing,
  getActiveQrTokensForListings,
  runInTransaction,
} from './server/db.ts';
import {
  decodeCursor,
  InvalidCursorError,
  parsePageLimit,
  sliceCursorPage,
} from './server/pagination.ts';
import {
  appCache,
  PUBLIC_CACHE_KEYS,
  type TtlCache,
} from './server/cache.ts';
import {
  createRequestLoggerMiddleware,
  createSafeErrorHandler,
  logServerError,
  type LogWriter,
  type RequestWithId,
} from './server/middleware/requestLogger.ts';
import {
  appendWalletLedgerEntry,
  getWalletBalancePiasters,
} from './server/ledger.ts';
import {
  requireIdempotencyKey,
  runIdempotentTransaction,
  startIdempotencyCleanupJob,
  type IdempotentRequest,
} from './server/middleware/idempotency.ts';
import { RATE_LIMITS } from './server/config/rateLimits.ts';
import {
  MemoryRateLimitStore,
  createRateLimitMiddleware,
  getClientIp,
  type RateLimitStore,
} from './server/middleware/rateLimit.ts';
import {
  createCsrfOriginGuard,
  createSecurityHeadersMiddleware,
  ensureCsrfCookie,
  parseCookieHeader,
  requireRole,
} from './server/middleware/security.ts';
import {
  INVITE_GOAL_COUNT,
  POINTS_DISCOUNT_MULTIPLIER,
  POINTS_PER_INVITE,
  POINTS_PER_QR_DEAL,
  POINTS_PER_SELL_REQUEST,
  calculateEnvironmentalImpact,
  calculatePointsConversionPiasters,
  calculateQrDealSettlementPiasters,
  calculateSellRequestTotalsPiasters,
  calculateWithdrawalPiasters,
  isSafePhotoSrc,
  isValidEgyptianMobile,
  isValidUsername,
  normalizeEgyptianMobile,
  validateStrongPassword,
  type PaymentPreference,
  type SellItemInput,
  type SellRequestStatus,
} from './src/lib/citizenRules.ts';
import {
  MoneyValidationError,
  assertValidPiasters,
} from './src/lib/money.ts';
import { CATALOG_LAST_UPDATED } from './src/config/recyclablesCatalog.ts';
import {
  SERVICE_AREA_UNAVAILABLE_MESSAGE,
  checkServiceArea,
  isWithinEgyptBounds,
} from './src/config/serviceAreas.ts';
import { createBusinessRouter } from './server/modules/business/routes.ts';
import { createCollectorRouter } from './server/modules/collector/routes.ts';
import { startBusinessScheduleRunner } from './server/modules/business/service.ts';

interface AuthUser {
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
  language: string;
  photo: string;
  createdAt: string;
}

const APP_VERSION = (() => {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')
    ) as { version?: string };
    return pkg.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
})();

interface AuthedRequest extends IdempotentRequest, RequestWithId {
  user?: AuthUser;
  sessionTokenHash?: string;
}

function sendRouteError(
  req: AuthedRequest,
  res: Response,
  err: unknown,
  fallbackMessage: string,
  logWriter?: LogWriter
) {
  if (err instanceof MoneyValidationError) {
    res.status(err.statusCode).json({
      error: err.message,
      errorAr: err.errorAr,
      errorEn: err.errorEn,
      code: err.code,
      requestId: req.requestId,
    });
    return;
  }
  if (err instanceof InvalidCursorError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      requestId: req.requestId,
    });
    return;
  }
  const e = err as Error & { statusCode?: number; code?: string };
  const status = e.statusCode ?? 500;
  if (status >= 500) {
    logServerError(req, err, 'route_error', logWriter);
  }
  res.status(status).json({
    error:
      status >= 500
        ? 'حدث خطأ مؤقت. حاول مرة أخرى. | Temporary server error. Please try again.'
        : e.message || fallbackMessage,
    ...(e.code ? { code: e.code } : {}),
    requestId: req.requestId,
  });
}

const COOKIE_NAME = 'mugawer_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const DUMMY_PASSWORD_HASH = hashPassword('mugawer-timing-pad#2026!');

function parseCookies(header?: string): Record<string, string> {
  return parseCookieHeader(header);
}

function setSessionCookie(req: Request, res: Response, rawToken: string) {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    (typeof req.headers.origin === 'string' && req.headers.origin.startsWith('https://'));

  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
  ensureCsrfCookie(req, res);
}

function clearSessionCookie(req: Request, res: Response) {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    (typeof req.headers.origin === 'string' && req.headers.origin.startsWith('https://'));
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function mapUserRow(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    firstName: String(row.first_name),
    secondName: String(row.second_name),
    mobile: String(row.mobile),
    email: row.email ? String(row.email) : null,
    username: String(row.username),
    role: String(row.role),
    lat: typeof row.lat === 'number' ? row.lat : null,
    lng: typeof row.lng === 'number' ? row.lng : null,
    address: String(row.address ?? ''),
    language: String(row.language ?? 'ar'),
    photo: String(row.photo ?? ''),
    createdAt: String(row.created_at),
  };
}

function getUserPointsBalance(userId: string): number {
  const row = db
    .prepare('SELECT COALESCE(SUM(delta), 0) AS balance FROM points_ledger WHERE user_id = ?')
    .get(userId) as { balance: number } | undefined;
  return Number(row?.balance ?? 0);
}

function getUserWalletBalancePiasters(userId: string): number {
  return getWalletBalancePiasters(db, userId);
}

function markChatAsRead(chatId: string, userId: string, atIso = new Date().toISOString()): void {
  db.prepare(`
    INSERT INTO chat_read_state (chat_id, user_id, last_read_at)
    VALUES (?, ?, ?)
    ON CONFLICT(chat_id, user_id) DO UPDATE SET
      last_read_at = CASE
        WHEN excluded.last_read_at > chat_read_state.last_read_at THEN excluded.last_read_at
        ELSE chat_read_state.last_read_at
      END
  `).run(chatId, userId, atIso);
}

function getTotalUnreadChatsCount(userId: string): number {
  const row = db
    .prepare(`
      SELECT COUNT(m.id) AS total_unread
      FROM chat_messages m
      JOIN chats c ON c.id = m.chat_id
      JOIN listings l ON l.id = c.listing_id
      LEFT JOIN chat_read_state rs ON rs.chat_id = c.id AND rs.user_id = ?
      WHERE (c.buyer_id = ? OR c.seller_id = ?)
        AND l.status != 'deleted'
        AND l.deleted_at IS NULL
        AND m.sender_id != ?
        AND (rs.last_read_at IS NULL OR m.created_at > rs.last_read_at)
    `)
    .get(userId, userId, userId, userId) as { total_unread: number } | undefined;
  return Number(row?.total_unread ?? 0);
}

function createSession(userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, expiresAt, now.toISOString());
  return rawToken;
}

function resolveSessionUser(req: AuthedRequest): AuthUser | null {
  const authHeader = req.headers.authorization;
  let rawToken: string | null = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    rawToken = cookies[COOKIE_NAME] ?? null;
  }
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  const session = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { user_id: string; expires_at: string } | undefined;

  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id) as
    | Record<string, unknown>
    | undefined;
  if (!userRow) return null;

  req.sessionTokenHash = tokenHash;
  return mapUserRow(userRow);
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = resolveSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.user = user;
  next();
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const user = resolveSessionUser(req);
  if (user) req.user = user;
  next();
}

function formatListingRow(
  row: Record<string, unknown>,
  viewerId?: string,
  isProd = false,
  preloadedQrMap?: Map<string, { token: string; expiresAt: string; buyerId: string | null }>
) {
  const listingId = String(row.id);
  const sellerId = String(row.seller_id);
  const isOwner = viewerId === sellerId;
  const isDemoNeighbor = Number(row.is_demo_neighbor) === 1;
  const status = String(row.status);
  let photos: string[] = [];
  try {
    photos = JSON.parse(String(row.photos_json ?? '[]'));
  } catch {
    photos = [];
  }

  let qrToken: string | undefined;
  let qrExpiresAt: string | undefined;

  if (status === 'active') {
    if (isOwner) {
      const activeToken = preloadedQrMap
        ? preloadedQrMap.get(listingId) ?? null
        : getActiveQrTokenForListing(listingId);
      if (activeToken) {
        qrToken = activeToken.token;
        qrExpiresAt = activeToken.expiresAt;
      }
    } else if (isDemoNeighbor && !isProd) {
      // Demo neighbor QR is strictly limited to non-production development mode for single-user testing
      let activeToken = preloadedQrMap
        ? preloadedQrMap.get(listingId) ?? null
        : getActiveQrTokenForListing(listingId);
      if (!activeToken) {
        const issued = issueSaleQrToken({ listingId, sellerId });
        activeToken = { token: issued.token, expiresAt: issued.expiresAt, buyerId: issued.buyerId };
      }
      qrToken = activeToken.token;
      qrExpiresAt = activeToken.expiresAt;
    }
  }

  return {
    id: listingId,
    sellerId,
    sellerName: String(row.seller_name),
    title: String(row.title),
    category: String(row.category),
    pricePiasters: Math.trunc(Number(row.price_piasters)),
    condition: String(row.condition),
    description: String(row.description),
    photos,
    area: String(row.area),
    // Privacy: never expose raw GPS coordinates on public listing responses — public area name only
    meetingPlace: String(row.meeting_place),
    phoneVisible: Number(row.phone_visible) === 1,
    sellerPhone: Number(row.phone_visible) === 1 || isOwner ? String(row.seller_phone ?? '') : '',
    type: String(row.type),
    status,
    qrToken,
    qrExpiresAt,
    isDemoNeighbor,
    createdAt: String(row.created_at),
  };
}

function validateServiceLocation(params: {
  addressText: string;
  governorate?: unknown;
  countryCode?: unknown;
  lat?: number | null;
  lng?: number | null;
  lang?: 'ar' | 'en';
}): { ok: true } | { ok: false; error: string } {
  const lang = params.lang === 'en' ? 'en' : 'ar';
  if (
    typeof params.lat === 'number' &&
    typeof params.lng === 'number' &&
    !isWithinEgyptBounds(params.lat, params.lng)
  ) {
    return { ok: false, error: SERVICE_AREA_UNAVAILABLE_MESSAGE[lang] };
  }
  const gov = typeof params.governorate === 'string' ? params.governorate.trim() : undefined;
  const cc = typeof params.countryCode === 'string' ? params.countryCode.trim() : undefined;
  if (gov || cc) {
    const check = checkServiceArea({
      countryCode: cc,
      governorate: gov,
      rawAddressText: params.addressText,
    });
    if (!check.allowed) {
      return { ok: false, error: SERVICE_AREA_UNAVAILABLE_MESSAGE[lang] };
    }
  } else {
    // Even if manual text only, block explicitly inactive Egyptian governorates (e.g. Qena, Aswan, Luxor)
    const check = checkServiceArea({ rawAddressText: params.addressText });
    if (!check.allowed && (check.reason === 'inactive_governorate' || check.reason === 'outside_egypt')) {
      return { ok: false, error: SERVICE_AREA_UNAVAILABLE_MESSAGE[lang] };
    }
  }
  return { ok: true };
}

export interface CreateApiAppOptions {
  isProd?: () => boolean;
  rateLimitStore?: RateLimitStore;
  logWriter?: LogWriter;
  cache?: TtlCache;
  healthDbCheck?: () => void;
  requestTimeoutMs?: number;
}

export function createApiApp(options: CreateApiAppOptions = {}): {
  app: Express;
  rateLimitStore: RateLimitStore;
  cache: TtlCache;
} {
  const isProdFn = options.isProd ?? (() => process.env.NODE_ENV === 'production');
  const rateLimitStore = options.rateLimitStore ?? new MemoryRateLimitStore();
  const logWriter = options.logWriter;
  const cache = options.cache ?? appCache;
  const healthDbCheck =
    options.healthDbCheck ??
    (() => {
      db.prepare('SELECT 1 AS ok').get();
    });
  const requestTimeoutMs = options.requestTimeoutMs ?? 15_000;

  // Periodically prune expired 24-hour idempotency keys & run due recurring business schedules (unref'd timers)
  startIdempotencyCleanupJob(db);
  startBusinessScheduleRunner(db);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Structured single-line JSON request logger + X-Request-Id on every response
  app.use(createRequestLoggerMiddleware(logWriter));

  // Per-request timeout guard so no API request can hang indefinitely
  app.use('/api', (req: AuthedRequest, res: Response, next: NextFunction) => {
    const timer = setTimeout(() => {
      if (!res.headersSent) {
        res.status(504).json({
          error: 'انتهت مهلة معالجة الطلب. حاول مرة أخرى. | Request timed out. Please try again.',
          code: 'REQUEST_TIMEOUT',
          requestId: req.requestId,
        });
      }
    }, requestTimeoutMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    res.on('finish', () => clearTimeout(timer));
    res.on('close', () => clearTimeout(timer));
    next();
  });

  // Public health check: BEFORE CSRF and rate limits, zero secrets, trivial DB check
  app.get('/api/health', (_req, res) => {
    const uptimeSeconds = Math.floor(process.uptime());
    try {
      healthDbCheck();
      res.status(200).json({
        status: 'ok',
        uptimeSeconds,
        version: APP_VERSION,
        database: 'ok',
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        uptimeSeconds,
        version: APP_VERSION,
        database: 'error',
      });
    }
  });

  app.use(express.json({ limit: '4mb' }));

  // Standard security headers (CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, HSTS in prod)
  app.use(createSecurityHeadersMiddleware(isProdFn));

  // Strict CSRF & Origin guard on ALL state-changing API routes (including requests without Origin).
  // Any Authorization: Bearer token used without Origin/CSRF must match a valid, unexpired session.
  const verifyActiveBearerSession = (rawToken: string): boolean => {
    const tokenHash = hashSessionToken(rawToken);
    const session = db
      .prepare('SELECT expires_at FROM sessions WHERE token_hash = ?')
      .get(tokenHash) as { expires_at: string } | undefined;
    if (!session) return false;
    return new Date(session.expires_at).getTime() >= Date.now();
  };
  app.use('/api', createCsrfOriginGuard(verifyActiveBearerSession));

  // Helper key extractors for per-IP and per-user rate limiters
  const userKey = (req: Request) => (req as AuthedRequest).user?.id ?? null;
  const ipKey = (req: Request) => getClientIp(req);

  const loginRateLimit = createRateLimitMiddleware(rateLimitStore, [
    {
      rule: RATE_LIMITS.loginIdentity,
      keyFn: (req) => {
        const body = req.body ?? {};
        const rawId = String(body.identifier ?? body.phone ?? body.email ?? '')
          .trim()
          .toLowerCase();
        return `${getClientIp(req)}:${rawId || 'anon'}`;
      },
    },
    { rule: RATE_LIMITS.loginIp, keyFn: ipKey },
  ]);

  const registerRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.registerIp, keyFn: ipKey },
    {
      rule: RATE_LIMITS.inviteClaimIp,
      keyFn: (req) => {
        const ref = typeof req.body?.ref === 'string' ? req.body.ref.trim().toLowerCase() : '';
        return ref ? getClientIp(req) : null;
      },
    },
    {
      rule: RATE_LIMITS.inviteClaimInviter,
      keyFn: (req) => {
        const ref = typeof req.body?.ref === 'string' ? req.body.ref.trim().toLowerCase() : '';
        return ref || null;
      },
    },
  ]);

  const checkUsernameRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.checkUsernameIp, keyFn: ipKey },
  ]);

  const changePasswordRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.changePasswordUser, keyFn: userKey },
    { rule: RATE_LIMITS.changePasswordIp, keyFn: ipKey },
  ]);

  const inviteReadRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.inviteReadUser, keyFn: userKey },
    { rule: RATE_LIMITS.inviteReadIp, keyFn: ipKey },
  ]);

  const createListingRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.createListingUser, keyFn: userKey },
    { rule: RATE_LIMITS.createListingIp, keyFn: ipKey },
  ]);

  const chatSendRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.chatSendUser, keyFn: userKey },
    { rule: RATE_LIMITS.chatSendIp, keyFn: ipKey },
  ]);

  const qrLookupRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.qrLookupUser, keyFn: userKey },
    { rule: RATE_LIMITS.qrLookupIp, keyFn: ipKey },
  ]);

  const qrIssueRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.qrIssueUser, keyFn: userKey },
    { rule: RATE_LIMITS.qrIssueIp, keyFn: ipKey },
  ]);

  const qrConfirmRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.qrConfirmUser, keyFn: userKey },
    { rule: RATE_LIMITS.qrConfirmIp, keyFn: ipKey },
  ]);

  const pointsRedeemRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.pointsRedeemUser, keyFn: userKey },
    { rule: RATE_LIMITS.pointsRedeemIp, keyFn: ipKey },
  ]);

  const walletWithdrawRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.walletWithdrawUser, keyFn: userKey },
    { rule: RATE_LIMITS.walletWithdrawIp, keyFn: ipKey },
  ]);

  const walletTopupRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.walletTopupUser, keyFn: userKey },
    { rule: RATE_LIMITS.walletTopupIp, keyFn: ipKey },
  ]);

  const createSellRequestRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.createSellRequestUser, keyFn: userKey },
    { rule: RATE_LIMITS.createSellRequestIp, keyFn: ipKey },
  ]);

  // =========================================================================
  // 1. AUTHENTICATION, CSRF TOKEN & USERNAME CHECK
  // =========================================================================

  app.get('/api/auth/csrf', (req, res) => {
    const csrfToken = ensureCsrfCookie(req, res);
    res.json({ csrfToken });
  });

  app.get('/api/auth/check-username', checkUsernameRateLimit, (req, res) => {
    const raw = String(req.query.username ?? '').trim().toLowerCase();
    if (!isValidUsername(raw)) {
      res.json({ available: false, reason: 'invalid_format' });
      return;
    }
    const existing = db
      .prepare('SELECT id FROM users WHERE LOWER(username) = ?')
      .get(raw);
    res.json({ available: !existing });
  });

  app.post('/api/auth/register', registerRateLimit, (req, res) => {
    const body = req.body ?? {};
    const firstName = String(body.firstName ?? '').trim();
    const secondName = String(body.secondName ?? '').trim();
    const mobile = normalizeEgyptianMobile(String(body.mobile ?? ''));
    const emailRaw = String(body.email ?? '').trim().toLowerCase();
    const email = emailRaw ? emailRaw : null;
    const username = String(body.username ?? '').trim();
    const password = String(body.password ?? '');
    const confirmPassword = String(body.confirmPassword ?? '');
    const address = String(body.address ?? '').trim();
    const lat = typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : null;
    const lng = typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : null;
    const governorate = typeof body.governorate === 'string' ? body.governorate.trim() : undefined;
    const countryCode = typeof body.countryCode === 'string' ? body.countryCode.trim() : undefined;
    const refUsername = typeof body.ref === 'string' ? body.ref.trim().toLowerCase() : '';
    const language = body.language === 'en' ? 'en' : 'ar';

    if (firstName.length < 2 || secondName.length < 2) {
      res.status(400).json({ error: 'First name and second name are required (min 2 characters).' });
      return;
    }
    if (!isValidEgyptianMobile(mobile)) {
      res.status(400).json({ error: 'Valid Egyptian mobile number (01XXXXXXXXX) is required.' });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Invalid email address format.' });
      return;
    }
    if (!address || address.length < 4) {
      res.status(400).json({ error: 'Please provide your address or detect it via GPS.' });
      return;
    }
    const locCheck = validateServiceLocation({
      addressText: address,
      governorate,
      countryCode,
      lat,
      lng,
      lang: language,
    });
    if (!locCheck.ok) {
      res.status(400).json({ error: locCheck.error, code: 'SERVICE_AREA_UNAVAILABLE' });
      return;
    }
    if (!isValidUsername(username)) {
      res.status(400).json({ error: 'Username must be 3-24 characters (letters, numbers, ., _, -).' });
      return;
    }
    const pwdCheck = validateStrongPassword(password);
    if (!pwdCheck.valid) {
      res.status(400).json({
        error: 'Password must be at least 8 characters and include at least one symbol (e.g. ! @ # $ %).',
      });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const dupMobile = db.prepare('SELECT id FROM users WHERE mobile = ?').get(mobile);
    if (dupMobile) {
      res.status(409).json({ error: 'This mobile number is already registered.' });
      return;
    }
    const dupUsername = db
      .prepare('SELECT id FROM users WHERE LOWER(username) = ?')
      .get(username.toLowerCase());
    if (dupUsername) {
      res.status(409).json({ error: 'This username is already taken.' });
      return;
    }
    if (email) {
      const dupEmail = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
      if (dupEmail) {
        res.status(409).json({ error: 'This email is already registered.' });
        return;
      }
    }

    const userId = newId('usr');
    const addrId = newId('addr');
    const now = new Date().toISOString();
    const passHash = hashPassword(password);

    const token = runInTransaction(() => {
      db.prepare(`
        INSERT INTO users
        (id, first_name, second_name, mobile, email, username, password_hash, role, lat, lng, address, language, photo, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'citizen', ?, ?, ?, ?, '', ?)
      `).run(
        userId,
        firstName,
        secondName,
        mobile,
        email,
        username,
        passHash,
        lat,
        lng,
        address,
        language,
        now
      );

      db.prepare(`
        INSERT INTO addresses (id, user_id, label, text, lat, lng, is_default, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?)
      `).run(addrId, userId, language === 'ar' ? 'المنزل' : 'Home', address, lat, lng, now);

      db.prepare('INSERT INTO wallets (user_id, balance_piasters, updated_at) VALUES (?, 0, ?)').run(
        userId,
        now
      );

      // Award +10 points ONCE to the inviting friend when a new user registers via their invite link
      if (refUsername && refUsername !== username.toLowerCase()) {
        const inviter = db
          .prepare('SELECT id FROM users WHERE LOWER(username) = ?')
          .get(refUsername) as { id: string } | undefined;
        if (inviter && inviter.id !== userId) {
          db.prepare(`
            INSERT INTO invitations (id, inviter_user_id, invitee_user_id, points_awarded, created_at)
            VALUES (?, ?, ?, ?, ?)
          `).run(newId('inv'), inviter.id, userId, POINTS_PER_INVITE, now);
          db.prepare(`
            INSERT INTO points_ledger (id, user_id, delta, reason, ref_id, created_at)
            VALUES (?, ?, ?, 'friend_invite_completed', ?, ?)
          `).run(newId('pts'), inviter.id, POINTS_PER_INVITE, userId, now);
        }
      }

      return createSession(userId);
    });

    setSessionCookie(req, res, token);
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<
      string,
      unknown
    >;
    res.status(201).json({
      token,
      user: mapUserRow(userRow),
      walletBalancePiasters: 0,
      pointsBalance: 0,
    });
  });

  app.post('/api/auth/login', loginRateLimit, (req, res) => {
    const body = req.body ?? {};
    const method = body.method === 'email' ? 'email' : 'phone';
    const password = String(body.password ?? '');

    let userRow: Record<string, unknown> | undefined;
    if (method === 'phone') {
      const rawIdentifier = String(body.phone ?? body.identifier ?? '').trim();
      const mobile = normalizeEgyptianMobile(rawIdentifier);
      userRow = db
        .prepare('SELECT * FROM users WHERE mobile = ? OR LOWER(username) = ?')
        .get(mobile, rawIdentifier.toLowerCase()) as Record<string, unknown> | undefined;
    } else {
      const email = String(body.email ?? body.identifier ?? '').trim().toLowerCase();
      userRow = db
        .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?')
        .get(email, email) as Record<string, unknown> | undefined;
    }

    const validPassword = userRow
      ? verifyPassword(password, String(userRow.password_hash))
      : (verifyPassword(password, DUMMY_PASSWORD_HASH), false);

    if (!userRow || !validPassword) {
      res.status(401).json({ error: 'Invalid credentials. Please check your phone/email and password.' });
      return;
    }

    const userId = String(userRow.id);
    const token = createSession(userId);
    setSessionCookie(req, res, token);

    res.json({
      token,
      user: mapUserRow(userRow),
      walletBalancePiasters: getUserWalletBalancePiasters(userId),
      pointsBalance: getUserPointsBalance(userId),
    });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    const user = resolveSessionUser(req);
    if (user && req.sessionTokenHash) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    ensureCsrfCookie(req, res);
    const user = resolveSessionUser(req);
    if (!user) {
      res.json({ authenticated: false, user: null });
      return;
    }
    req.user = user;
    res.json({
      authenticated: true,
      user,
      walletBalancePiasters: getUserWalletBalancePiasters(user.id),
      pointsBalance: getUserPointsBalance(user.id),
      unreadChatsCount: getTotalUnreadChatsCount(user.id),
    });
  });

  // =========================================================================
  // 2. CATALOG, OFFERS & DASHBOARD SUMMARY
  // =========================================================================

  // Cached public reference catalog (60s TTL, NEVER caches user/money data) + cursor pagination
  app.get('/api/catalog', (req: AuthedRequest, res) => {
    try {
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);

      const allItems = cache.getOrSet(PUBLIC_CACHE_KEYS.catalogActive, () => {
        const rows = db
          .prepare('SELECT * FROM catalog_items WHERE active = 1 ORDER BY category ASC, name_en ASC, id ASC')
          .all() as Array<Record<string, unknown>>;
        return rows.map((r) => ({
          id: String(r.id),
          nameAr: String(r.name_ar),
          nameEn: String(r.name_en),
          unit: String(r.unit),
          pricePiasters: Math.trunc(Number(r.price_piasters)),
          category: String(r.category),
          icon: String(r.icon),
          imageUrl: String(r.image_url ?? ''),
          isCutout: Number(r.is_cutout) === 1,
          active: Number(r.active) === 1,
          _sortKey: `${String(r.category)}\u0000${String(r.name_en)}`,
        }));
      });

      const filtered = cursor
        ? allItems.filter((item) => {
            const cVal = String(cursor.v);
            return item._sortKey > cVal || (item._sortKey === cVal && item.id > cursor.id);
          })
        : allItems;

      const { pageRows, nextCursor } = sliceCursorPage(
        filtered.slice(0, limit + 1),
        limit,
        (item) => ({ v: item._sortKey, id: item.id })
      );

      res.json({
        lastUpdated: CATALOG_LAST_UPDATED,
        items: pageRows.map(({ _sortKey: _ignored, ...rest }) => rest),
        nextCursor,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load catalog.', logWriter);
    }
  });

  // Cached public offers (60s TTL, NEVER caches user/money data) + cursor pagination
  app.get('/api/offers', (req: AuthedRequest, res) => {
    try {
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);

      const allOffers = cache.getOrSet(PUBLIC_CACHE_KEYS.offersActive, () => {
        const rows = db
          .prepare('SELECT * FROM offers WHERE active = 1 ORDER BY id ASC')
          .all() as Array<Record<string, unknown>>;
        return rows.map((r) => ({
          id: String(r.id),
          titleAr: String(r.title_ar),
          titleEn: String(r.title_en),
          detailsAr: String(r.details_ar),
          detailsEn: String(r.details_en),
          validityAr: String(r.validity_ar),
          validityEn: String(r.validity_en),
          targetRoute: String(r.target_route),
        }));
      });

      const filtered = cursor ? allOffers.filter((o) => o.id > cursor.id) : allOffers;
      const { pageRows, nextCursor } = sliceCursorPage(
        filtered.slice(0, limit + 1),
        limit,
        (o) => ({ v: o.id, id: o.id })
      );

      res.json({
        offers: pageRows,
        items: pageRows,
        nextCursor,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load offers.', logWriter);
    }
  });

  app.get('/api/home-summary', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const walletBalancePiasters = getUserWalletBalancePiasters(userId);
    const pointsBalance = getUserPointsBalance(userId);
    const latestOrderRow = db
      .prepare('SELECT * FROM sell_requests WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1')
      .get(userId) as Record<string, unknown> | undefined;
    const activeListingsCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM listings WHERE seller_id = ? AND status = 'active' AND deleted_at IS NULL")
        .get(userId) as { c: number }
    ).c;
    const cartCount = (
      db
        .prepare(`
          SELECT COUNT(*) as c
          FROM cart_items c
          JOIN listings l ON l.id = c.listing_id
          WHERE c.user_id = ? AND l.status != 'deleted' AND l.deleted_at IS NULL
        `)
        .get(userId) as { c: number }
    ).c;
    const unreadChatsCount = getTotalUnreadChatsCount(userId);

    res.json({
      walletBalancePiasters,
      pointsBalance,
      activeListingsCount,
      cartCount,
      unreadChatsCount,
      latestOrder: latestOrderRow
        ? {
            id: String(latestOrderRow.id),
            status: String(latestOrderRow.status),
            estimatedTotalPiasters: Math.trunc(Number(latestOrderRow.estimated_total_piasters)),
            finalTotalPiasters:
              latestOrderRow.final_total_piasters != null
                ? Math.trunc(Number(latestOrderRow.final_total_piasters))
                : null,
            paymentPreference: String(latestOrderRow.payment_preference),
            createdAt: String(latestOrderRow.created_at),
          }
        : null,
    });
  });

  // =========================================================================
  // 3. ADDRESSES & ACCOUNT MANAGEMENT
  // =========================================================================

  app.get(
    '/api/addresses',
    requireAuth,
    requireRole('citizen', 'restaurant', 'collector', 'admin'),
    (req: AuthedRequest, res) => {
      const rows = db
        .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
        .all(req.user!.id) as Array<Record<string, unknown>>;
      res.json({
        addresses: rows.map((r) => ({
          id: String(r.id),
          label: String(r.label),
          text: String(r.text),
          lat: typeof r.lat === 'number' ? r.lat : null,
          lng: typeof r.lng === 'number' ? r.lng : null,
          isDefault: Number(r.is_default) === 1,
          createdAt: String(r.created_at),
        })),
      });
    }
  );

  app.post(
    '/api/addresses',
    requireAuth,
    requireRole('citizen', 'restaurant', 'collector', 'admin'),
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const label = String(req.body?.label ?? '').trim() || 'العنوان';
      const text = String(req.body?.text ?? '').trim();
      const lat = typeof req.body?.lat === 'number' ? req.body.lat : null;
      const lng = typeof req.body?.lng === 'number' ? req.body.lng : null;
      const governorate = typeof req.body?.governorate === 'string' ? req.body.governorate.trim() : undefined;
      const countryCode = typeof req.body?.countryCode === 'string' ? req.body.countryCode.trim() : undefined;
      const isDefault = Boolean(req.body?.isDefault);

      if (text.length < 4) {
        res.status(400).json({ error: 'Address text is required (min 4 characters).' });
        return;
      }
      const locCheck = validateServiceLocation({
        addressText: text,
        governorate,
        countryCode,
        lat,
        lng,
        lang: req.user!.language === 'en' ? 'en' : 'ar',
      });
      if (!locCheck.ok) {
        res.status(400).json({ error: locCheck.error, code: 'SERVICE_AREA_UNAVAILABLE' });
        return;
      }

      const id = newId('addr');
      const now = new Date().toISOString();
      runInTransaction(() => {
        if (isDefault) {
          db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(userId);
          db.prepare('UPDATE users SET address = ?, lat = ?, lng = ? WHERE id = ?').run(
            text,
            lat,
            lng,
            userId
          );
        }
        db.prepare(
          'INSERT INTO addresses (id, user_id, label, text, lat, lng, is_default, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(id, userId, label.slice(0, 60), text.slice(0, 300), lat, lng, isDefault ? 1 : 0, now);
      });

      res.status(201).json({
        address: { id, label, text, lat, lng, isDefault, createdAt: now },
      });
    }
  );

  app.delete(
    '/api/addresses/:id',
    requireAuth,
    requireRole('citizen', 'restaurant', 'collector', 'admin'),
    (req: AuthedRequest, res) => {
      const addrId = String(req.params.id);
      const existing = db.prepare('SELECT user_id FROM addresses WHERE id = ?').get(addrId) as
        | { user_id: string }
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Address not found.' });
        return;
      }
      if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'You do not own this address.' });
        return;
      }
      db.prepare('DELETE FROM addresses WHERE id = ?').run(addrId);
      res.json({ ok: true });
    }
  );

  app.patch(
    '/api/account/profile',
    requireAuth,
    requireRole('citizen', 'restaurant', 'collector', 'admin'),
    (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const firstName = String(req.body?.firstName ?? req.user!.firstName).trim();
    const secondName = String(req.body?.secondName ?? req.user!.secondName).trim();
    const mobile = normalizeEgyptianMobile(String(req.body?.mobile ?? req.user!.mobile));
    const username = String(req.body?.username ?? req.user!.username).trim();
    const language = req.body?.language === 'en' ? 'en' : req.body?.language === 'ar' ? 'ar' : req.user!.language;
    const photo =
      typeof req.body?.photo === 'string'
        ? req.body.photo === '' || isSafePhotoSrc(req.body.photo)
          ? req.body.photo
          : req.user!.photo
        : req.user!.photo;

    if (firstName.length < 2 || secondName.length < 2) {
      res.status(400).json({ error: 'First and second names are required.' });
      return;
    }
    if (!isValidEgyptianMobile(mobile)) {
      res.status(400).json({ error: 'Invalid Egyptian mobile number.' });
      return;
    }
    if (!isValidUsername(username)) {
      res.status(400).json({ error: 'Invalid username format.' });
      return;
    }

    const dupMobile = db
      .prepare('SELECT id FROM users WHERE mobile = ? AND id != ?')
      .get(mobile, userId);
    if (dupMobile) {
      res.status(409).json({ error: 'Mobile number already used by another account.' });
      return;
    }
    const dupUser = db
      .prepare('SELECT id FROM users WHERE LOWER(username) = ? AND id != ?')
      .get(username.toLowerCase(), userId);
    if (dupUser) {
      res.status(409).json({ error: 'Username is already taken.' });
      return;
    }

    db.prepare(`
      UPDATE users
      SET first_name = ?, second_name = ?, mobile = ?, username = ?, language = ?, photo = ?
      WHERE id = ?
    `).run(firstName, secondName, mobile, username, language, photo, userId);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<
      string,
      unknown
    >;
    res.json({ user: mapUserRow(updated) });
  });

  app.post(
    '/api/account/change-password',
    requireAuth,
    requireRole('citizen', 'restaurant', 'collector', 'admin'),
    changePasswordRateLimit,
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = String(req.body?.newPassword ?? '');
      const confirmPassword = String(req.body?.confirmPassword ?? '');

      const userRow = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId) as {
        password_hash: string;
      };
      if (!verifyPassword(currentPassword, userRow.password_hash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
      const pwdCheck = validateStrongPassword(newPassword);
      if (!pwdCheck.valid) {
        res.status(400).json({
          error: 'New password must be at least 8 characters and include at least one symbol.',
        });
        return;
      }
      if (newPassword !== confirmPassword) {
        res.status(400).json({ error: 'New passwords do not match.' });
        return;
      }

      runInTransaction(() => {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
          hashPassword(newPassword),
          userId
        );
        if (req.sessionTokenHash) {
          db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(
            userId,
            req.sessionTokenHash
          );
        }
      });
      res.json({ ok: true });
    }
  );

  app.get(
    '/api/account/invites',
    requireAuth,
    requireRole('citizen'),
    inviteReadRateLimit,
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const row = db
        .prepare(
          'SELECT COUNT(*) AS count, COALESCE(SUM(points_awarded), 0) AS total_points FROM invitations WHERE inviter_user_id = ?'
        )
        .get(userId) as { count: number; total_points: number } | undefined;
      res.json({
        count: Number(row?.count ?? 0),
        goal: INVITE_GOAL_COUNT,
        pointsPerInvite: POINTS_PER_INVITE,
        totalPointsEarned: Number(row?.total_points ?? 0),
      });
    }
  );

  // Privacy-compliant account deletion:
  // Physically removes personal data (name, phone, email, address, photos, username, sessions)
  // while keeping accounting ledger rows (wallet_transactions, points_ledger, vouchers, deals)
  // with a non-reversible anonymized reference ID.
  app.delete(
    '/api/account',
    requireAuth,
    requireRole('citizen', 'restaurant', 'collector', 'admin'),
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const now = new Date().toISOString();
      const anonRef = `anon_${crypto
        .createHash('sha256')
        .update(`${userId}:${crypto.randomBytes(16).toString('hex')}`)
        .digest('hex')
        .slice(0, 16)}`;

      runInTransaction(() => {
        // 1. Preserve & anonymize financial/points accounting ledgers and vouchers
        db.prepare(`
          UPDATE wallet_transactions
          SET user_id = ?,
              note = CASE WHEN type = 'withdrawal' THEN 'Withdrawal (anonymized)' ELSE note END
          WHERE user_id = ?
        `).run(anonRef, userId);

        db.prepare('UPDATE points_ledger SET user_id = ? WHERE user_id = ?').run(anonRef, userId);

        db.prepare(`
          UPDATE vouchers
          SET user_id = ?,
              status = CASE WHEN status = 'active' THEN 'revoked' ELSE status END
          WHERE user_id = ?
        `).run(anonRef, userId);

        db.prepare('UPDATE deals SET buyer_id = ? WHERE buyer_id = ?').run(anonRef, userId);
        db.prepare('UPDATE deals SET seller_id = ? WHERE seller_id = ?').run(anonRef, userId);

        // 2. Soft-delete and scrub PII from listings owned by this user
        db.prepare(`
          UPDATE listings
          SET seller_id = ?,
              seller_name = 'Deleted User',
              seller_phone = '',
              phone_visible = 0,
              lat = NULL,
              lng = NULL,
              photos_json = '[]',
              status = 'deleted',
              deleted_at = COALESCE(deleted_at, ?)
          WHERE seller_id = ?
        `).run(anonRef, now, userId);

        // 3. Invalidate unused QR tokens and anonymize historical QR references
        db.prepare('DELETE FROM qr_tokens WHERE seller_id = ? AND used_at IS NULL').run(userId);
        db.prepare('UPDATE qr_tokens SET seller_id = ? WHERE seller_id = ?').run(anonRef, userId);
        db.prepare('UPDATE qr_tokens SET buyer_id = ? WHERE buyer_id = ?').run(anonRef, userId);
        db.prepare('UPDATE qr_tokens SET used_by_buyer_id = ? WHERE used_by_buyer_id = ?').run(
          anonRef,
          userId
        );

        // 4. Delete personal/PII tables, cached idempotency snapshots, and user profile row
        db.prepare('DELETE FROM idempotency_keys WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM chat_read_state WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM chats WHERE buyer_id = ? OR seller_id = ?').run(userId, userId);
        db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM addresses WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM suggested_items WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM support_tickets WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM invitations WHERE inviter_user_id = ? OR invitee_user_id = ?').run(
          userId,
          userId
        );
        db.prepare('DELETE FROM impact_receipts WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM sell_requests WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM wallets WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      });

      clearSessionCookie(req, res);
      res.json({ ok: true });
    }
  );

  // =========================================================================
  // 4. SUGGESTED ITEMS ("Other" recyclable suggestion — NOT sold directly)
  // =========================================================================

  app.get('/api/suggested-items', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    try {
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);
      const userId = req.user!.id;

      let sql = 'SELECT * FROM suggested_items WHERE user_id = ?';
      const params: Array<string | number> = [userId];
      if (cursor) {
        sql += ' AND (created_at < ? OR (created_at = ? AND id < ?))';
        params.push(String(cursor.v), String(cursor.v), cursor.id);
      }
      sql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
      params.push(limit + 1);

      const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
      const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
        v: String(r.created_at),
        id: String(r.id),
      }));

      res.json({
        items: pageRows.map((r) => ({
          id: String(r.id),
          name: String(r.name),
          quantity: String(r.quantity),
          details: String(r.details),
          photo: String(r.photo),
          status: String(r.status),
          createdAt: String(r.created_at),
        })),
        nextCursor,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load suggested items.', logWriter);
    }
  });

  app.post('/api/suggested-items', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    const name = String(req.body?.name ?? '').trim();
    const quantity = String(req.body?.quantity ?? '').trim();
    const details = String(req.body?.details ?? '').trim();
    const photo = String(req.body?.photo ?? '').trim();

    if (name.length < 2 || !quantity) {
      res.status(400).json({ error: 'Item name and quantity are required.' });
      return;
    }
    if (photo && !isSafePhotoSrc(photo)) {
      res.status(400).json({ error: 'Invalid photo format.' });
      return;
    }

    const id = newId('sug');
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO suggested_items (id, user_id, name, quantity, details, photo, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'suggested', ?)
    `).run(id, req.user!.id, name.slice(0, 120), quantity.slice(0, 60), details.slice(0, 400), photo, now);

    res.status(201).json({
      item: { id, name, quantity, details, photo, status: 'suggested', createdAt: now },
    });
  });

  // =========================================================================
  // 5. SELL REQUESTS (4 statuses + 30 points + environmental impact receipt)
  // =========================================================================

  app.get('/api/sell-requests', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    try {
      const userId = req.user!.id;
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);

      let sql = 'SELECT * FROM sell_requests WHERE user_id = ?';
      const params: Array<string | number> = [userId];
      if (cursor) {
        sql += ' AND (created_at < ? OR (created_at = ? AND id < ?))';
        params.push(String(cursor.v), String(cursor.v), cursor.id);
      }
      sql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
      params.push(limit + 1);

      const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
      const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
        v: String(r.created_at),
        id: String(r.id),
      }));

      // Batch-load impact receipts strictly for the current page IDs
      const receiptByReq = new Map<string, Record<string, unknown>>();
      const pageIds = pageRows.map((r) => String(r.id));
      if (pageIds.length > 0) {
        const placeholders = pageIds.map(() => '?').join(', ');
        const receiptRows = db
          .prepare(`SELECT * FROM impact_receipts WHERE request_id IN (${placeholders})`)
          .all(...pageIds) as Array<Record<string, unknown>>;
        for (const r of receiptRows) {
          receiptByReq.set(String(r.request_id), r);
        }
      }

      const requests = pageRows.map((row) => {
        const id = String(row.id);
        const receipt = receiptByReq.get(id);
        return {
          id,
          items: JSON.parse(String(row.items_json)),
          estimatedTotalPiasters: Math.trunc(Number(row.estimated_total_piasters)),
          finalTotalPiasters:
            row.final_total_piasters != null ? Math.trunc(Number(row.final_total_piasters)) : null,
          addressId: row.address_id ? String(row.address_id) : null,
          addressSnapshot: String(row.address_snapshot),
          paymentPreference: String(row.payment_preference),
          status: String(row.status) as SellRequestStatus,
          statusHistory: JSON.parse(String(row.status_history_json)),
          pointsEarned: Number(row.points_earned),
          collectorOrgName: row.collector_org_name ? String(row.collector_org_name) : null,
          collectorOrgKind:
            row.collector_org_kind === 'company' || row.collector_org_kind === 'shop'
              ? String(row.collector_org_kind)
              : null,
          createdAt: String(row.created_at),
          completedAt: row.completed_at ? String(row.completed_at) : null,
          impactReceipt: receipt
            ? {
                id: String(receipt.id),
                requestId: id,
                co2Kg: Number(receipt.co2_kg),
                fuelLiters: Number(receipt.fuel_liters),
                treesEquivalent: Number(receipt.trees_eq),
                totalWeightKg: Number(receipt.total_weight_kg),
                itemsBreakdown: JSON.parse(String(receipt.items_breakdown_json)),
                amountReceivedPiasters: Math.trunc(Number(receipt.amount_received_piasters)),
                createdAt: String(receipt.created_at),
              }
            : null,
        };
      });

      res.json({ requests, items: requests, nextCursor });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load sell requests.', logWriter);
    }
  });

  app.get(
    '/api/sell-requests/:id',
    requireAuth,
    requireRole('citizen', 'collector', 'admin'),
    (req: AuthedRequest, res) => {
      const reqId = String(req.params.id);
      const row = db.prepare('SELECT * FROM sell_requests WHERE id = ?').get(reqId) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Sell request not found.' });
        return;
      }
      const ownerId = String(row.user_id);
      const assignedCollectorId = row.assigned_collector_id ? String(row.assigned_collector_id) : null;
      const role = req.user!.role;
      const isAllowed =
        role === 'admin' ||
        (role === 'citizen' && ownerId === req.user!.id) ||
        (role === 'collector' && assignedCollectorId === req.user!.id);

      if (!isAllowed) {
        res.status(403).json({ error: 'You do not have access to this sell request.' });
        return;
      }

      const receipt = db.prepare('SELECT * FROM impact_receipts WHERE request_id = ?').get(reqId) as
        | Record<string, unknown>
        | undefined;

      res.json({
        request: {
          id: reqId,
          items: JSON.parse(String(row.items_json)),
          estimatedTotalPiasters: Math.trunc(Number(row.estimated_total_piasters)),
          finalTotalPiasters:
            row.final_total_piasters != null ? Math.trunc(Number(row.final_total_piasters)) : null,
          addressId: row.address_id ? String(row.address_id) : null,
          addressSnapshot: String(row.address_snapshot),
          paymentPreference: String(row.payment_preference),
          status: String(row.status) as SellRequestStatus,
          statusHistory: JSON.parse(String(row.status_history_json)),
          pointsEarned: Number(row.points_earned),
          createdAt: String(row.created_at),
          completedAt: row.completed_at ? String(row.completed_at) : null,
          impactReceipt: receipt
            ? {
                id: String(receipt.id),
                requestId: reqId,
                co2Kg: Number(receipt.co2_kg),
                fuelLiters: Number(receipt.fuel_liters),
                treesEquivalent: Number(receipt.trees_eq),
                totalWeightKg: Number(receipt.total_weight_kg),
                itemsBreakdown: JSON.parse(String(receipt.items_breakdown_json)),
                amountReceivedPiasters: Math.trunc(Number(receipt.amount_received_piasters)),
                createdAt: String(receipt.created_at),
              }
            : null,
        },
      });
    }
  );

  app.post(
    '/api/sell-requests',
    requireAuth,
    requireRole('citizen'),
    createSellRequestRateLimit,
    requireIdempotencyKey,
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const idempotencyKey = req.idempotencyKey!;

      try {
        const result = runIdempotentTransaction(
          db,
          {
            key: idempotencyKey,
            userId,
            route: 'POST /api/sell-requests',
            requestBody: req.body,
          },
          () => {
            const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
            const paymentPreference: PaymentPreference =
              req.body?.paymentPreference === 'wallet' ? 'wallet' : 'cash';
            const addressId = req.body?.addressId ? String(req.body.addressId) : null;
            const addressSnapshot = String(req.body?.addressSnapshot ?? '').trim();
            const lat =
              typeof req.body?.lat === 'number' && Number.isFinite(req.body.lat) ? req.body.lat : null;
            const lng =
              typeof req.body?.lng === 'number' && Number.isFinite(req.body.lng) ? req.body.lng : null;
            const governorate =
              typeof req.body?.governorate === 'string' ? req.body.governorate.trim() : undefined;
            const countryCode =
              typeof req.body?.countryCode === 'string' ? req.body.countryCode.trim() : undefined;

            if (rawItems.length === 0) {
              throw Object.assign(
                new Error('Select at least one recyclable item from the catalog.'),
                { statusCode: 400 }
              );
            }
            if (addressSnapshot.length < 4) {
              throw Object.assign(new Error('Pickup address is required.'), { statusCode: 400 });
            }
            if (addressId) {
              const ownedAddr = db
                .prepare('SELECT id FROM addresses WHERE id = ? AND user_id = ?')
                .get(addressId, userId);
              if (!ownedAddr) {
                throw Object.assign(new Error('You do not own the selected address.'), {
                  statusCode: 403,
                });
              }
            }
            const locCheck = validateServiceLocation({
              addressText: addressSnapshot,
              governorate,
              countryCode,
              lat,
              lng,
              lang: req.user!.language === 'en' ? 'en' : 'ar',
            });
            if (!locCheck.ok) {
              throw Object.assign(new Error(locCheck.error), {
                statusCode: 400,
                code: 'SERVICE_AREA_UNAVAILABLE',
              });
            }

            // Re-validate prices strictly against catalog_items (integer piasters) on the server
            const validatedItems: SellItemInput[] = [];
            for (const raw of rawItems) {
              const catId = String(raw.catalogItemId ?? '');
              const qty = Number(raw.quantity ?? 0);
              if (!catId || !Number.isFinite(qty) || qty <= 0 || qty > 100_000) {
                throw new MoneyValidationError(
                  'كمية الصنف غير صالحة.',
                  'Item quantity must be a valid positive number.'
                );
              }

              const cat = db
                .prepare('SELECT * FROM catalog_items WHERE id = ? AND active = 1')
                .get(catId) as Record<string, unknown> | undefined;
              if (!cat) continue;

              const unit = String(cat.unit) as 'kg' | 'piece';
              const inputUnit =
                unit === 'piece' ? 'piece' : raw.inputUnit === 'g' ? 'g' : 'kg';

              validatedItems.push({
                catalogItemId: String(cat.id),
                nameAr: String(cat.name_ar),
                nameEn: String(cat.name_en),
                category: String(cat.category) as SellItemInput['category'],
                unit,
                inputUnit,
                quantity: qty,
                unitPricePiasters: Math.trunc(Number(cat.price_piasters)),
              });
            }

            if (validatedItems.length === 0) {
              throw Object.assign(new Error('No valid catalog items found in request.'), {
                statusCode: 400,
              });
            }

            const totals = calculateSellRequestTotalsPiasters(validatedItems);
            assertValidPiasters(totals.estimatedTotalPiasters, { allowZero: true });

            const id = newId('sreq');
            const now = new Date().toISOString();
            const statusHistory = [{ status: 'requested', at: now }];

            db.prepare(`
              INSERT INTO sell_requests
              (id, user_id, items_json, estimated_total_piasters, final_total_piasters, address_id, address_snapshot, payment_preference, status, status_history_json, points_earned, created_at)
              VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'requested', ?, 0, ?)
            `).run(
              id,
              userId,
              JSON.stringify(validatedItems),
              totals.estimatedTotalPiasters,
              addressId,
              addressSnapshot.slice(0, 300),
              paymentPreference,
              JSON.stringify(statusHistory),
              now
            );

            return {
              status: 201,
              body: {
                request: {
                  id,
                  items: validatedItems,
                  estimatedTotalPiasters: totals.estimatedTotalPiasters,
                  finalTotalPiasters: null,
                  addressId,
                  addressSnapshot,
                  paymentPreference,
                  status: 'requested',
                  statusHistory,
                  pointsEarned: 0,
                  createdAt: now,
                  completedAt: null,
                  impactReceipt: null,
                },
              },
            };
          }
        );

        res.status(result.status).json(result.body);
      } catch (err: unknown) {
        sendRouteError(req, res, err, 'Could not create sell request.', logWriter);
      }
    }
  );

  function executeSellRequestAdvance(
    row: Record<string, unknown>,
    collectorFinalTotalPiasters?: number
  ) {
    const reqId = String(row.id);
    const citizenId = String(row.user_id);
    const current = String(row.status) as SellRequestStatus;
    const transitions: Record<SellRequestStatus, SellRequestStatus | null> = {
      requested: 'confirmed',
      confirmed: 'collected',
      collected: 'completed',
      completed: null,
    };
    const nextStatus = transitions[current];
    if (!nextStatus) {
      throw Object.assign(new Error('Sell request is already completed.'), { statusCode: 400 });
    }

    const now = new Date().toISOString();
    const history = JSON.parse(String(row.status_history_json)) as Array<{
      status: string;
      at: string;
    }>;
    history.push({ status: nextStatus, at: now });

    const items = JSON.parse(String(row.items_json)) as SellItemInput[];
    const estimatedTotalPiasters = Math.trunc(Number(row.estimated_total_piasters));
    const finalTotalPiasters =
      collectorFinalTotalPiasters !== undefined
        ? assertValidPiasters(collectorFinalTotalPiasters, { allowZero: false })
        : estimatedTotalPiasters;
    const paymentPreference = String(row.payment_preference) as PaymentPreference;

    return runInTransaction(() => {
      if (nextStatus !== 'completed') {
        db.prepare(
          'UPDATE sell_requests SET status = ?, status_history_json = ? WHERE id = ?'
        ).run(nextStatus, JSON.stringify(history), reqId);
        return {
          status: nextStatus,
          statusHistory: history,
          finalTotalPiasters: null,
          pointsEarned: 0,
          impactReceipt: null,
          walletBalancePiasters: getUserWalletBalancePiasters(citizenId),
          pointsBalance: getUserPointsBalance(citizenId),
        };
      }

      // Completing the sell request atomically for the owning citizen:
      db.prepare(`
        UPDATE sell_requests
        SET status = 'completed', final_total_piasters = ?, status_history_json = ?, points_earned = ?, completed_at = ?
        WHERE id = ?
      `).run(finalTotalPiasters, JSON.stringify(history), POINTS_PER_SELL_REQUEST, now, reqId);

      db.prepare(`
        INSERT INTO points_ledger (id, user_id, delta, reason, ref_id, created_at)
        VALUES (?, ?, ?, 'sell_request_completed', ?, ?)
      `).run(newId('pts'), citizenId, POINTS_PER_SELL_REQUEST, reqId, now);

      if (paymentPreference === 'wallet' && finalTotalPiasters > 0) {
        appendWalletLedgerEntry(db, {
          userId: citizenId,
          type: 'sell_payout',
          amountPiasters: finalTotalPiasters,
          commissionPiasters: 0,
          netAmountPiasters: finalTotalPiasters,
          method: 'wallet',
          status: 'completed',
          note: 'Recyclables doorstep payout',
          reference: reqId,
          createdAt: now,
        });
      }

      const impact = calculateEnvironmentalImpact(items);
      const receiptId = newId('imp');
      db.prepare(`
        INSERT INTO impact_receipts
        (id, request_id, user_id, co2_kg, fuel_liters, trees_eq, total_weight_kg, items_breakdown_json, amount_received_piasters, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        receiptId,
        reqId,
        citizenId,
        impact.co2Kg,
        impact.fuelLiters,
        impact.treesEquivalent,
        impact.totalWeightKg,
        JSON.stringify(items),
        finalTotalPiasters,
        now
      );

      return {
        status: 'completed' as const,
        statusHistory: history,
        finalTotalPiasters,
        pointsEarned: POINTS_PER_SELL_REQUEST,
        impactReceipt: {
          id: receiptId,
          requestId: reqId,
          co2Kg: impact.co2Kg,
          fuelLiters: impact.fuelLiters,
          treesEquivalent: impact.treesEquivalent,
          totalWeightKg: impact.totalWeightKg,
          itemsBreakdown: items,
          amountReceivedPiasters: finalTotalPiasters,
          createdAt: now,
        },
        walletBalancePiasters: getUserWalletBalancePiasters(citizenId),
        pointsBalance: getUserPointsBalance(citizenId),
      };
    });
  }

  // Strictly collector/admin route: citizens CANNOT advance their own request or supply finalTotalPiasters.
  app.post(
    '/api/sell-requests/:id/advance',
    requireAuth,
    requireRole('collector', 'admin'),
    (req: AuthedRequest, res) => {
      const reqId = String(req.params.id);
      const row = db.prepare('SELECT * FROM sell_requests WHERE id = ?').get(reqId) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Sell request not found.' });
        return;
      }

      if (
        req.user!.role === 'collector' &&
        String(row.assigned_collector_id ?? '') !== req.user!.id
      ) {
        res.status(403).json({
          error: 'Only the assigned collector or an admin can advance this request.',
        });
        return;
      }

      try {
        const collectorFinalTotalPiasters =
          req.body?.finalTotalPiasters !== undefined
            ? assertValidPiasters(req.body.finalTotalPiasters, { allowZero: false })
            : undefined;
        const result = executeSellRequestAdvance(row, collectorFinalTotalPiasters);
        res.json(result);
      } catch (err: unknown) {
        sendRouteError(req, res, err, 'Could not advance request.', logWriter);
      }
    }
  );

  // Development-only demo simulator for the Citizen UI "Advance status (Demo)" button.
  // Disabled completely (404) in production, and NEVER accepts client-supplied finalTotalPiasters.
  app.post(
    '/api/dev/sell-requests/:id/demo-advance',
    (req, res, next) => {
      if (isProdFn()) {
        res.status(404).json({ error: 'Not found.' });
        return;
      }
      next();
    },
    requireAuth,
    requireRole('citizen'),
    (req: AuthedRequest, res) => {
      const reqId = String(req.params.id);
      const row = db.prepare('SELECT * FROM sell_requests WHERE id = ?').get(reqId) as
        | Record<string, unknown>
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'Sell request not found.' });
        return;
      }
      if (String(row.user_id) !== req.user!.id) {
        res.status(403).json({ error: 'You do not own this sell request.' });
        return;
      }
      try {
        // Always ignore any client-supplied finalTotal — uses server estimated_total_piasters only
        const result = executeSellRequestAdvance(row, undefined);
        res.json(result);
      } catch (err: unknown) {
        sendRouteError(req, res, err, 'Could not advance request.', logWriter);
      }
    }
  );

  // =========================================================================
  // 6. EXCHANGE STORE LISTINGS, MY LISTINGS, CART & CHATS
  // =========================================================================

  app.get('/api/listings', optionalAuth, (req: AuthedRequest, res) => {
    try {
      const category = String(req.query.category ?? 'all');
      const type = String(req.query.type ?? 'all');
      const district = String(req.query.district ?? req.query.area ?? '').trim();
      const q = String(req.query.q ?? '').trim().toLowerCase();
      const sort = String(req.query.sort ?? 'newest');
      const mine = req.query.mine === 'true';
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);

      let sql = 'SELECT * FROM listings WHERE deleted_at IS NULL AND ';
      const params: Array<string | number> = [];

      if (mine) {
        if (!req.user) {
          res.status(401).json({ error: 'Authentication required' });
          return;
        }
        if (req.user.role !== 'citizen' && req.user.role !== 'admin') {
          res.status(403).json({ error: 'Forbidden role.' });
          return;
        }
        sql += "seller_id = ? AND status != 'deleted'";
        params.push(req.user.id);
      } else {
        sql += "status = 'active'";
      }

      if (category !== 'all') {
        sql += ' AND category = ?';
        params.push(category);
      }
      if (type === 'sale' || type === 'exchange') {
        sql += ' AND type = ?';
        params.push(type);
      }
      if (district) {
        sql += ' AND area = ?';
        params.push(district);
      }
      if (q) {
        sql += ' AND (LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(area) LIKE ?)';
        const like = `%${q}%`;
        params.push(like, like, like);
      }

      if (sort === 'price_asc') {
        if (cursor) {
          const pVal = Number(cursor.v);
          sql += ' AND (price_piasters > ? OR (price_piasters = ? AND id > ?))';
          params.push(pVal, pVal, cursor.id);
        }
        sql += ' ORDER BY price_piasters ASC, id ASC LIMIT ?';
      } else if (sort === 'price_desc') {
        if (cursor) {
          const pVal = Number(cursor.v);
          sql += ' AND (price_piasters < ? OR (price_piasters = ? AND id < ?))';
          params.push(pVal, pVal, cursor.id);
        }
        sql += ' ORDER BY price_piasters DESC, id DESC LIMIT ?';
      } else {
        if (cursor) {
          const cVal = String(cursor.v);
          sql += ' AND (created_at < ? OR (created_at = ? AND id < ?))';
          params.push(cVal, cVal, cursor.id);
        }
        sql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
      }
      params.push(limit + 1);

      const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
      const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
        v:
          sort === 'price_asc' || sort === 'price_desc'
            ? Math.trunc(Number(r.price_piasters))
            : String(r.created_at),
        id: String(r.id),
      }));

      const isProd = isProdFn();
      const qrIdsNeeded = pageRows
        .filter((r) => {
          if (String(r.status) !== 'active') return false;
          const isOwner = req.user?.id === String(r.seller_id);
          const isDemo = Number(r.is_demo_neighbor) === 1 && !isProd;
          return isOwner || isDemo;
        })
        .map((r) => String(r.id));
      const qrMap = getActiveQrTokensForListings(qrIdsNeeded);

      const listings = pageRows.map((r) => formatListingRow(r, req.user?.id, isProd, qrMap));
      res.json({
        listings,
        items: listings,
        nextCursor,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load listings.', logWriter);
    }
  });

  app.get('/api/listings/:id', optionalAuth, (req: AuthedRequest, res) => {
    const id = String(req.params.id);
    const row = db
      .prepare("SELECT * FROM listings WHERE id = ? AND status != 'deleted' AND deleted_at IS NULL")
      .get(id) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    const isOwner = req.user?.id === String(row.seller_id);
    const isAdmin = req.user?.role === 'admin';
    if (String(row.status) === 'hidden' && !isOwner && !isAdmin) {
      res.status(403).json({ error: 'You do not have access to this hidden listing.' });
      return;
    }

    res.json({ listing: formatListingRow(row, req.user?.id, isProdFn()) });
  });

  app.post(
    '/api/listings',
    requireAuth,
    requireRole('citizen'),
    createListingRateLimit,
    (req: AuthedRequest, res) => {
      const user = req.user!;
      const title = String(req.body?.title ?? '').trim();
      const category = String(req.body?.category ?? 'other').trim();
      const condition = String(req.body?.condition ?? '').trim();
      const description = String(req.body?.description ?? '').trim();
      const area = String(req.body?.area ?? '').trim();
      const meetingPlace = String(req.body?.meetingPlace ?? '').trim();
      const lat = typeof req.body?.lat === 'number' ? req.body.lat : user.lat;
      const lng = typeof req.body?.lng === 'number' ? req.body.lng : user.lng;
      const phoneVisible = Boolean(req.body?.phoneVisible);
      const type = req.body?.type === 'exchange' ? 'exchange' : 'sale';
      const rawPhotos = Array.isArray(req.body?.photos) ? req.body.photos : [];
      const photos = rawPhotos
        .filter((p: unknown): p is string => typeof p === 'string' && isSafePhotoSrc(p))
        .slice(0, 4);

      if (title.length < 3 || !condition || !area || !meetingPlace) {
        res.status(400).json({
          error: 'Title, condition, area, and meeting place are required.',
        });
        return;
      }

      let pricePiasters: number;
      try {
        pricePiasters = assertValidPiasters(req.body?.pricePiasters, { allowZero: true });
      } catch (err) {
        sendRouteError(req, res, err, 'Valid integer price in piasters is required.', logWriter);
        return;
      }

      const id = newId('lst');
      const initialToken = newQrToken();
      const now = new Date().toISOString();
      const sellerName = `${user.firstName} ${user.secondName}`.trim();

      runInTransaction(() => {
        db.prepare(`
          INSERT INTO listings
          (id, seller_id, seller_name, title, category, price_piasters, condition, description, photos_json, area, lat, lng, meeting_place, phone_visible, seller_phone, type, status, qr_token, is_demo_neighbor, deleted_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, 0, NULL, ?)
        `).run(
          id,
          user.id,
          sellerName,
          title.slice(0, 140),
          category,
          pricePiasters,
          condition.slice(0, 80),
          description.slice(0, 1000),
          JSON.stringify(photos),
          area.slice(0, 120),
          lat,
          lng,
          meetingPlace.slice(0, 200),
          phoneVisible ? 1 : 0,
          user.mobile,
          type,
          initialToken,
          now
        );

        issueSaleQrToken({ listingId: id, sellerId: user.id, invalidatePrevious: false });
      });

      const row = db.prepare('SELECT * FROM listings WHERE id = ?').get(id) as Record<
        string,
        unknown
      >;
      res.status(201).json({ listing: formatListingRow(row, user.id, isProdFn()) });
    }
  );

  // Seller-only endpoint to issue/refresh a fresh 15-minute, 16-byte single-use QR token
  app.post(
    '/api/listings/:id/qr',
    requireAuth,
    requireRole('citizen'),
    qrIssueRateLimit,
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const listingId = String(req.params.id);
      const buyerIdRaw = typeof req.body?.buyerId === 'string' ? req.body.buyerId.trim() : '';

      const listing = db
        .prepare("SELECT id, seller_id, status FROM listings WHERE id = ? AND status != 'deleted' AND deleted_at IS NULL")
        .get(listingId) as { id: string; seller_id: string; status: string } | undefined;

      if (!listing) {
        res.status(404).json({ error: 'Listing not found.' });
        return;
      }
      if (listing.seller_id !== userId) {
        res.status(403).json({ error: 'Only the listing seller can generate a sale QR token.' });
        return;
      }
      if (listing.status !== 'active') {
        res.status(400).json({ error: 'Sale QR can only be generated for active listings.' });
        return;
      }

      let boundBuyerId: string | null = null;
      if (buyerIdRaw) {
        if (buyerIdRaw === userId) {
          res.status(400).json({ error: 'Cannot bind a sale QR token to yourself.' });
          return;
        }
        const buyerExists = db.prepare('SELECT id FROM users WHERE id = ?').get(buyerIdRaw);
        if (!buyerExists) {
          res.status(404).json({ error: 'Specified buyer not found.' });
          return;
        }
        boundBuyerId = buyerIdRaw;
      }

      const issued = issueSaleQrToken({
        listingId,
        sellerId: userId,
        buyerId: boundBuyerId,
      });

      res.status(201).json({
        qrToken: issued.token,
        expiresAt: issued.expiresAt,
        buyerId: issued.buyerId,
      });
    }
  );

  app.patch('/api/listings/:id', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const id = String(req.params.id);
    const existing = db
      .prepare("SELECT * FROM listings WHERE id = ? AND status != 'deleted' AND deleted_at IS NULL")
      .get(id) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    if (String(existing.seller_id) !== userId) {
      res.status(403).json({ error: 'You do not own this listing.' });
      return;
    }
    if (String(existing.status) === 'sold') {
      res.status(400).json({ error: 'Sold listings cannot be modified.' });
      return;
    }

    const title = req.body?.title ? String(req.body.title).trim().slice(0, 140) : String(existing.title);
    let pricePiasters = Math.trunc(Number(existing.price_piasters));
    if (req.body?.pricePiasters !== undefined) {
      try {
        pricePiasters = assertValidPiasters(req.body.pricePiasters, { allowZero: true });
      } catch (err) {
        sendRouteError(req, res, err, 'Invalid price in piasters.', logWriter);
        return;
      }
    }
    const condition = req.body?.condition
      ? String(req.body.condition).trim().slice(0, 80)
      : String(existing.condition);
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim().slice(0, 1000)
        : String(existing.description);
    const area = req.body?.area ? String(req.body.area).trim().slice(0, 120) : String(existing.area);
    const meetingPlace = req.body?.meetingPlace
      ? String(req.body.meetingPlace).trim().slice(0, 200)
      : String(existing.meeting_place);
    const type =
      req.body?.type === 'exchange'
        ? 'exchange'
        : req.body?.type === 'sale'
          ? 'sale'
          : String(existing.type);
    const status =
      req.body?.status === 'hidden'
        ? 'hidden'
        : req.body?.status === 'active'
          ? 'active'
          : String(existing.status);
    const phoneVisible =
      typeof req.body?.phoneVisible === 'boolean'
        ? req.body.phoneVisible
          ? 1
          : 0
        : Number(existing.phone_visible);

    db.prepare(`
      UPDATE listings
      SET title = ?, price_piasters = ?, condition = ?, description = ?, area = ?, meeting_place = ?, type = ?, status = ?, phone_visible = ?
      WHERE id = ? AND seller_id = ?
    `).run(
      title,
      pricePiasters,
      condition,
      description,
      area,
      meetingPlace,
      type,
      status,
      phoneVisible,
      id,
      userId
    );

    const updated = db.prepare('SELECT * FROM listings WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    res.json({ listing: formatListingRow(updated, userId, isProdFn()) });
  });

  // Soft-delete listings (status = 'deleted', deleted_at = ISO timestamp)
  app.delete(
    '/api/listings/:id',
    requireAuth,
    requireRole('citizen', 'admin'),
    (req: AuthedRequest, res) => {
      const id = String(req.params.id);
      const existing = db
        .prepare("SELECT id, seller_id FROM listings WHERE id = ? AND status != 'deleted' AND deleted_at IS NULL")
        .get(id) as { id: string; seller_id: string } | undefined;

      if (!existing) {
        res.status(404).json({ error: 'Listing not found.' });
        return;
      }
      if (existing.seller_id !== req.user!.id && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'You do not own this listing.' });
        return;
      }

      const now = new Date().toISOString();
      runInTransaction(() => {
        db.prepare("UPDATE listings SET status = 'deleted', deleted_at = ? WHERE id = ?").run(
          now,
          id
        );
        db.prepare('DELETE FROM cart_items WHERE listing_id = ?').run(id);
        db.prepare('UPDATE qr_tokens SET expires_at = ? WHERE listing_id = ? AND used_at IS NULL').run(
          now,
          id
        );
      });

      res.json({ ok: true });
    }
  );

  // Store Cart (Store-only saved items, cursor-paginated)
  app.get('/api/cart', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    try {
      const userId = req.user!.id;
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);

      let sql = `
        SELECT l.*, c.id AS cart_item_id, c.created_at AS added_at
        FROM cart_items c
        JOIN listings l ON l.id = c.listing_id
        WHERE c.user_id = ? AND l.status != 'deleted' AND l.deleted_at IS NULL
      `;
      const params: Array<string | number> = [userId];
      if (cursor) {
        sql += ' AND (c.created_at < ? OR (c.created_at = ? AND c.id < ?))';
        params.push(String(cursor.v), String(cursor.v), cursor.id);
      }
      sql += ' ORDER BY c.created_at DESC, c.id DESC LIMIT ?';
      params.push(limit + 1);

      const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
      const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
        v: String(r.added_at),
        id: String(r.cart_item_id),
      }));

      const isProd = isProdFn();
      const qrMap = getActiveQrTokensForListings(pageRows.map((r) => String(r.id)));
      res.json({
        items: pageRows.map((r) => ({
          cartItemId: String(r.cart_item_id),
          addedAt: String(r.added_at),
          listing: formatListingRow(r, userId, isProd, qrMap),
        })),
        nextCursor,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load cart.', logWriter);
    }
  });

  app.post('/api/cart', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const listingId = String(req.body?.listingId ?? '');
    const listing = db
      .prepare("SELECT id, seller_id, status FROM listings WHERE id = ? AND status = 'active' AND deleted_at IS NULL")
      .get(listingId) as { id: string; seller_id: string; status: string } | undefined;

    if (!listing) {
      res.status(404).json({ error: 'Listing not available.' });
      return;
    }
    if (listing.seller_id === userId) {
      res.status(400).json({ error: 'You cannot add your own listing to cart.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      'INSERT OR IGNORE INTO cart_items (id, user_id, listing_id, created_at) VALUES (?, ?, ?, ?)'
    ).run(newId('cart'), userId, listingId, now);
    res.status(201).json({ ok: true });
  });

  app.delete('/api/cart/:listingId', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND listing_id = ?').run(
      req.user!.id,
      String(req.params.listingId)
    );
    res.json({ ok: true });
  });

  // Buyer-Seller Store Chats — CONSTANT query count (NO N+1!), cursor-paginated, with per-user unread counts
  app.get('/api/chats', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    try {
      const userId = req.user!.id;
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);

      let sql = `
        SELECT
          c.id,
          c.listing_id,
          c.buyer_id,
          c.seller_id,
          c.created_at,
          c.updated_at,
          l.title AS listing_title,
          l.price_piasters AS listing_price_piasters,
          l.status AS listing_status,
          l.seller_name,
          l.meeting_place,
          COALESCE(u.first_name || ' ' || u.second_name, 'Deleted User') AS buyer_name,
          rs.last_read_at AS last_read_at,
          lm.id AS last_msg_id,
          lm.sender_id AS last_msg_sender_id,
          lm.body AS last_msg_body,
          lm.created_at AS last_msg_created_at,
          (
            SELECT COUNT(*)
            FROM chat_messages um
            WHERE um.chat_id = c.id
              AND um.sender_id != ?
              AND (rs.last_read_at IS NULL OR um.created_at > rs.last_read_at)
          ) AS unread_count
        FROM chats c
        JOIN listings l ON l.id = c.listing_id
        LEFT JOIN users u ON u.id = c.buyer_id
        LEFT JOIN chat_read_state rs ON rs.chat_id = c.id AND rs.user_id = ?
        LEFT JOIN chat_messages lm ON lm.id = (
          SELECT m2.id
          FROM chat_messages m2
          WHERE m2.chat_id = c.id
          ORDER BY m2.created_at DESC, m2.id DESC
          LIMIT 1
        )
        WHERE (c.buyer_id = ? OR c.seller_id = ?)
          AND l.status != 'deleted'
          AND l.deleted_at IS NULL
      `;

      const params: Array<string | number> = [userId, userId, userId, userId];
      if (cursor) {
        sql += ' AND (c.updated_at < ? OR (c.updated_at = ? AND c.id < ?))';
        params.push(String(cursor.v), String(cursor.v), cursor.id);
      }
      sql += ' ORDER BY c.updated_at DESC, c.id DESC LIMIT ?';
      params.push(limit + 1);

      const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
      const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
        v: String(r.updated_at),
        id: String(r.id),
      }));

      const totalUnread = getTotalUnreadChatsCount(userId);

      const chats = pageRows.map((c) => {
        const lastMessage = c.last_msg_id
          ? {
              id: String(c.last_msg_id),
              senderId: String(c.last_msg_sender_id),
              body: String(c.last_msg_body),
              createdAt: String(c.last_msg_created_at),
            }
          : null;

        return {
          id: String(c.id),
          listingId: String(c.listing_id),
          listingTitle: String(c.listing_title),
          listingPricePiasters: Math.trunc(Number(c.listing_price_piasters)),
          listingStatus: String(c.listing_status),
          meetingPlace: String(c.meeting_place),
          buyerId: String(c.buyer_id),
          buyerName: String(c.buyer_name),
          sellerId: String(c.seller_id),
          sellerName: String(c.seller_name),
          updatedAt: String(c.updated_at),
          unreadCount: Number(c.unread_count ?? 0),
          lastMessage,
        };
      });

      res.json({ chats, items: chats, totalUnread, nextCursor });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load chats.', logWriter);
    }
  });

  // Paginated messages for a single conversation + marks conversation as read for this user
  app.get('/api/chats/:chatId/messages', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    try {
      const userId = req.user!.id;
      const chatId = String(req.params.chatId);
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);

      const chat = db
        .prepare(`
          SELECT c.id, c.buyer_id, c.seller_id
          FROM chats c
          JOIN listings l ON l.id = c.listing_id
          WHERE c.id = ? AND l.status != 'deleted' AND l.deleted_at IS NULL
        `)
        .get(chatId) as { id: string; buyer_id: string; seller_id: string } | undefined;

      if (!chat) {
        res.status(404).json({ error: 'Chat not found.' });
        return;
      }
      if (chat.buyer_id !== userId && chat.seller_id !== userId) {
        res.status(403).json({ error: 'You are not a participant in this chat.' });
        return;
      }

      let sql = 'SELECT * FROM chat_messages WHERE chat_id = ?';
      const params: Array<string | number> = [chatId];
      if (cursor) {
        sql += ' AND (created_at < ? OR (created_at = ? AND id < ?))';
        params.push(String(cursor.v), String(cursor.v), cursor.id);
      }
      sql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
      params.push(limit + 1);

      const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
      const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
        v: String(r.created_at),
        id: String(r.id),
      }));

      // Mark read when opening the latest page (no cursor)
      if (!cursor) {
        const latestMsgTime =
          pageRows.length > 0 ? String(pageRows[0].created_at) : new Date().toISOString();
        const readAt =
          latestMsgTime > new Date().toISOString() ? latestMsgTime : new Date().toISOString();
        markChatAsRead(chatId, userId, readAt);
      }

      // Return messages in ascending chronological order for chat display
      const messages = pageRows
        .slice()
        .reverse()
        .map((m) => ({
          id: String(m.id),
          senderId: String(m.sender_id),
          body: String(m.body),
          createdAt: String(m.created_at),
        }));

      const totalUnread = getTotalUnreadChatsCount(userId);
      res.json({ messages, items: messages, nextCursor, totalUnread });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load chat messages.', logWriter);
    }
  });

  app.post('/api/chats/:chatId/read', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const chatId = String(req.params.chatId);
    const chat = db
      .prepare(`
        SELECT c.id, c.buyer_id, c.seller_id
        FROM chats c
        JOIN listings l ON l.id = c.listing_id
        WHERE c.id = ? AND l.status != 'deleted' AND l.deleted_at IS NULL
      `)
      .get(chatId) as { id: string; buyer_id: string; seller_id: string } | undefined;

    if (!chat) {
      res.status(404).json({ error: 'Chat not found.' });
      return;
    }
    if (chat.buyer_id !== userId && chat.seller_id !== userId) {
      res.status(403).json({ error: 'You are not a participant in this chat.' });
      return;
    }

    const latestMsg = db
      .prepare('SELECT created_at FROM chat_messages WHERE chat_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(chatId) as { created_at?: string } | undefined;
    const nowIso = new Date().toISOString();
    const readAt =
      latestMsg?.created_at && latestMsg.created_at > nowIso ? latestMsg.created_at : nowIso;
    markChatAsRead(chatId, userId, readAt);

    res.json({ ok: true, unreadCount: 0, totalUnread: getTotalUnreadChatsCount(userId) });
  });

  app.get('/api/chats/:chatId', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    try {
      const userId = req.user!.id;
      const chatId = String(req.params.chatId);
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);

      const chat = db
        .prepare(`
          SELECT c.*, l.title AS listing_title, l.price_piasters AS listing_price_piasters, l.status AS listing_status,
                 l.seller_name, l.meeting_place,
                 COALESCE(u.first_name || ' ' || u.second_name, 'Deleted User') AS buyer_name
          FROM chats c
          JOIN listings l ON l.id = c.listing_id
          LEFT JOIN users u ON u.id = c.buyer_id
          WHERE c.id = ? AND l.status != 'deleted' AND l.deleted_at IS NULL
        `)
        .get(chatId) as Record<string, unknown> | undefined;

      if (!chat) {
        res.status(404).json({ error: 'Chat not found.' });
        return;
      }
      if (String(chat.buyer_id) !== userId && String(chat.seller_id) !== userId) {
        res.status(403).json({ error: 'You are not a participant in this chat.' });
        return;
      }

      let msgSql = 'SELECT * FROM chat_messages WHERE chat_id = ?';
      const msgParams: Array<string | number> = [chatId];
      if (cursor) {
        msgSql += ' AND (created_at < ? OR (created_at = ? AND id < ?))';
        msgParams.push(String(cursor.v), String(cursor.v), cursor.id);
      }
      msgSql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
      msgParams.push(limit + 1);

      const rows = db.prepare(msgSql).all(...msgParams) as Array<Record<string, unknown>>;
      const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
        v: String(r.created_at),
        id: String(r.id),
      }));

      if (!cursor) {
        const latestMsgTime =
          pageRows.length > 0 ? String(pageRows[0].created_at) : new Date().toISOString();
        const readAt =
          latestMsgTime > new Date().toISOString() ? latestMsgTime : new Date().toISOString();
        markChatAsRead(chatId, userId, readAt);
      }

      res.json({
        chat: {
          id: String(chat.id),
          listingId: String(chat.listing_id),
          listingTitle: String(chat.listing_title),
          listingPricePiasters: Math.trunc(Number(chat.listing_price_piasters)),
          listingStatus: String(chat.listing_status),
          meetingPlace: String(chat.meeting_place),
          buyerId: String(chat.buyer_id),
          buyerName: String(chat.buyer_name),
          sellerId: String(chat.seller_id),
          sellerName: String(chat.seller_name),
          updatedAt: String(chat.updated_at),
          unreadCount: 0,
          messages: pageRows
            .slice()
            .reverse()
            .map((m) => ({
              id: String(m.id),
              senderId: String(m.sender_id),
              body: String(m.body),
              createdAt: String(m.created_at),
            })),
        },
        nextCursor,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load chat.', logWriter);
    }
  });

  app.post(
    '/api/chats',
    requireAuth,
    requireRole('citizen'),
    chatSendRateLimit,
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const listingId = String(req.body?.listingId ?? '');
      const initialMessage = String(req.body?.message ?? '').trim();

      const listing = db
        .prepare(
          "SELECT id, seller_id, is_demo_neighbor, meeting_place FROM listings WHERE id = ? AND status != 'deleted' AND deleted_at IS NULL"
        )
        .get(listingId) as
        | { id: string; seller_id: string; is_demo_neighbor: number; meeting_place: string }
        | undefined;

      if (!listing) {
        res.status(404).json({ error: 'Listing not found.' });
        return;
      }
      if (listing.seller_id === userId) {
        res.status(400).json({ error: 'Cannot start a buyer chat on your own listing.' });
        return;
      }

      const now = new Date().toISOString();
      const chat = db
        .prepare('SELECT id FROM chats WHERE listing_id = ? AND buyer_id = ? AND seller_id = ?')
        .get(listingId, userId, listing.seller_id) as { id: string } | undefined;

      const chatId = chat?.id ?? newId('chat');
      if (!chat) {
        db.prepare(
          'INSERT INTO chats (id, listing_id, buyer_id, seller_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(chatId, listingId, userId, listing.seller_id, now, now);
      }

      if (initialMessage) {
        db.prepare(
          'INSERT INTO chat_messages (id, chat_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)'
        ).run(newId('msg'), chatId, userId, initialMessage.slice(0, 800), now);
        db.prepare('UPDATE chats SET updated_at = ? WHERE id = ?').run(now, chatId);
        markChatAsRead(chatId, userId, now);

        // Friendly instant reply from seeded neighborhood accounts in non-production mode
        if (listing.is_demo_neighbor === 1 && !isProdFn()) {
          const replyTime = new Date(Date.now() + 500).toISOString();
          db.prepare(
            'INSERT INTO chat_messages (id, chat_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)'
          ).run(
            newId('msg'),
            chatId,
            listing.seller_id,
            `أهلاً بك! متاح للمعاينة والاستلام في: ${listing.meeting_place}. عند المقابلة افتح مسح الـ QR لتأكيد الصفقة.`,
            replyTime
          );
          db.prepare('UPDATE chats SET updated_at = ? WHERE id = ?').run(replyTime, chatId);
        }
      } else {
        markChatAsRead(chatId, userId, now);
      }

      res.status(201).json({ chatId });
    }
  );

  app.post(
    '/api/chats/:chatId/messages',
    requireAuth,
    requireRole('citizen'),
    chatSendRateLimit,
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const chatId = String(req.params.chatId);
      const bodyText = String(req.body?.body ?? '').trim();

      if (!bodyText) {
        res.status(400).json({ error: 'Message cannot be empty.' });
        return;
      }

      const chat = db
        .prepare(`
          SELECT c.*
          FROM chats c
          JOIN listings l ON l.id = c.listing_id
          WHERE c.id = ? AND l.status != 'deleted' AND l.deleted_at IS NULL
        `)
        .get(chatId) as Record<string, unknown> | undefined;
      if (!chat) {
        res.status(404).json({ error: 'Chat not found.' });
        return;
      }
      if (String(chat.buyer_id) !== userId && String(chat.seller_id) !== userId) {
        res.status(403).json({ error: 'You are not a participant in this chat.' });
        return;
      }

      const now = new Date().toISOString();
      const msgId = newId('msg');
      db.prepare(
        'INSERT INTO chat_messages (id, chat_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(msgId, chatId, userId, bodyText.slice(0, 800), now);
      db.prepare('UPDATE chats SET updated_at = ? WHERE id = ?').run(now, chatId);
      markChatAsRead(chatId, userId, now);

      res.status(201).json({
        message: { id: msgId, senderId: userId, body: bodyText.slice(0, 800), createdAt: now },
      });
    }
  );

  // =========================================================================
  // 7. QR DEALS & ATOMIC WALLET/VOUCHER/POINTS SETTLEMENT
  // =========================================================================

  app.get(
    '/api/deals/lookup',
    requireAuth,
    requireRole('citizen'),
    qrLookupRateLimit,
    (req: AuthedRequest, res) => {
      const buyerId = req.user!.id;
      const token = String(req.query.qrToken ?? '').trim().toUpperCase();
      if (!token) {
        res.status(400).json({ error: 'QR code token is required.' });
        return;
      }

      const qrRow = db
        .prepare('SELECT * FROM qr_tokens WHERE UPPER(token) = ?')
        .get(token) as Record<string, unknown> | undefined;

      if (!qrRow) {
        res.status(404).json({ error: 'No listing matches this QR code.', code: 'QR_INVALID' });
        return;
      }
      if (qrRow.used_at != null) {
        res.status(400).json({
          error: 'This QR code has already been used. | تم استخدام رمز الـ QR هذا بالفعل.',
          code: 'QR_ALREADY_USED',
        });
        return;
      }
      if (new Date(String(qrRow.expires_at)).getTime() <= Date.now()) {
        res.status(400).json({
          error:
            'This QR code has expired (15-minute limit). Ask the seller to generate a new one. | انتهت صلاحية رمز الـ QR (15 دقيقة). اطلب من البائع إنشاء رمز جديد.',
          code: 'QR_EXPIRED',
        });
        return;
      }
      if (String(qrRow.seller_id) === buyerId) {
        res.status(400).json({ error: 'You cannot scan your own listing QR as a buyer.' });
        return;
      }
      if (qrRow.buyer_id && String(qrRow.buyer_id) !== buyerId) {
        res.status(403).json({
          error: 'This QR code is tied to another buyer. | رمز الـ QR مرتبط بمشتري آخر.',
          code: 'QR_BOUND_TO_OTHER_BUYER',
        });
        return;
      }

      const listingRow = db
        .prepare(
          "SELECT * FROM listings WHERE id = ? AND seller_id = ? AND status != 'deleted' AND deleted_at IS NULL"
        )
        .get(String(qrRow.listing_id), String(qrRow.seller_id)) as Record<string, unknown> | undefined;

      if (!listingRow) {
        res.status(404).json({ error: 'Listing is no longer available.' });
        return;
      }
      if (String(listingRow.status) !== 'active') {
        res.status(400).json({ error: 'This listing is already sold or hidden.' });
        return;
      }

      // Bind token to this buyer on first valid lookup so it is strictly tied to listing + seller + buyer
      if (!qrRow.buyer_id) {
        db.prepare('UPDATE qr_tokens SET buyer_id = ? WHERE token = ? AND buyer_id IS NULL').run(
          buyerId,
          String(qrRow.token)
        );
      }

      res.json({ listing: formatListingRow(listingRow, buyerId, isProdFn()) });
    }
  );

  app.post(
    '/api/deals/confirm',
    requireAuth,
    requireRole('citizen'),
    qrConfirmRateLimit,
    requireIdempotencyKey,
    (req: AuthedRequest, res) => {
      const buyerId = req.user!.id;
      const idempotencyKey = req.idempotencyKey!;

      try {
        const result = runIdempotentTransaction(
          db,
          {
            key: idempotencyKey,
            userId: buyerId,
            route: 'POST /api/deals/confirm',
            requestBody: req.body,
          },
          () => {
            const qrToken = String(req.body?.qrToken ?? '').trim().toUpperCase();
            const paymentMethod: PaymentPreference =
              req.body?.paymentMethod === 'wallet' ? 'wallet' : 'cash';
            const voucherId = req.body?.voucherId ? String(req.body.voucherId) : null;

            if (!qrToken) {
              throw Object.assign(new Error('QR code is required to confirm a deal.'), {
                statusCode: 400,
              });
            }

            const qrRow = db
              .prepare('SELECT * FROM qr_tokens WHERE UPPER(token) = ?')
              .get(qrToken) as Record<string, unknown> | undefined;

            if (!qrRow) {
              throw Object.assign(new Error('Invalid QR code.'), { statusCode: 404, code: 'QR_INVALID' });
            }
            if (qrRow.used_at != null) {
              throw Object.assign(
                new Error('This QR code has already been used. | تم استخدام رمز الـ QR هذا بالفعل.'),
                { statusCode: 400, code: 'QR_ALREADY_USED' }
              );
            }
            if (new Date(String(qrRow.expires_at)).getTime() <= Date.now()) {
              throw Object.assign(
                new Error(
                  'This QR code has expired (15-minute limit). Ask the seller to generate a new one. | انتهت صلاحية رمز الـ QR (15 دقيقة). اطلب من البائع إنشاء رمز جديد.'
                ),
                { statusCode: 400, code: 'QR_EXPIRED' }
              );
            }

            const sellerId = String(qrRow.seller_id);
            if (sellerId === buyerId) {
              throw Object.assign(new Error('Seller cannot confirm their own QR code as buyer.'), {
                statusCode: 400,
              });
            }
            if (qrRow.buyer_id && String(qrRow.buyer_id) !== buyerId) {
              throw Object.assign(
                new Error('This QR code is tied to another buyer. | رمز الـ QR مرتبط بمشتري آخر.'),
                { statusCode: 403, code: 'QR_BOUND_TO_OTHER_BUYER' }
              );
            }

            const listing = db
              .prepare(
                "SELECT * FROM listings WHERE id = ? AND seller_id = ? AND status != 'deleted' AND deleted_at IS NULL"
              )
              .get(String(qrRow.listing_id), sellerId) as Record<string, unknown> | undefined;
            if (!listing) {
              throw Object.assign(new Error('Listing is no longer available.'), { statusCode: 404 });
            }
            if (String(listing.status) !== 'active') {
              throw Object.assign(new Error('Listing is already sold or unavailable.'), {
                statusCode: 400,
              });
            }

            const listingId = String(listing.id);
            const listingTitle = String(listing.title);
            const listingPricePiasters = Math.trunc(Number(listing.price_piasters));

            let voucherValuePiasters = 0;
            let verifiedVoucherId: string | null = null;
            if (voucherId) {
              const v = db
                .prepare(
                  "SELECT * FROM vouchers WHERE id = ? AND user_id = ? AND status = 'active'"
                )
                .get(voucherId, buyerId) as Record<string, unknown> | undefined;
              if (!v) {
                throw Object.assign(new Error('Selected discount voucher is no longer active.'), {
                  statusCode: 400,
                });
              }
              voucherValuePiasters = Math.trunc(Number(v.value_piasters));
              verifiedVoucherId = String(v.id);
            }

            const settlement = calculateQrDealSettlementPiasters(
              listingPricePiasters,
              paymentMethod,
              voucherValuePiasters
            );
            const now = new Date().toISOString();
            const dealId = newId('deal');

            // 0) Atomically mark the single-use QR token as used and bound to this buyer
            const qrConsume = db
              .prepare(`
                UPDATE qr_tokens
                SET used_at = ?, used_by_buyer_id = ?, buyer_id = COALESCE(buyer_id, ?)
                WHERE token = ? AND used_at IS NULL
              `)
              .run(now, buyerId, buyerId, String(qrRow.token));
            if (qrConsume.changes !== 1) {
              throw Object.assign(
                new Error('This QR code has already been used. | تم استخدام رمز الـ QR هذا بالفعل.'),
                { statusCode: 400, code: 'QR_ALREADY_USED' }
              );
            }

            // 1) Mark listing as SOLD
            const listConsume = db
              .prepare("UPDATE listings SET status = 'sold' WHERE id = ? AND status = 'active'")
              .run(listingId);
            if (listConsume.changes !== 1) {
              throw Object.assign(new Error('Listing is already sold or unavailable.'), {
                statusCode: 400,
              });
            }

            // 2) Remove from carts
            db.prepare('DELETE FROM cart_items WHERE listing_id = ?').run(listingId);

            // 3) Consume discount voucher if applied
            if (verifiedVoucherId) {
              db.prepare("UPDATE vouchers SET status = 'used', used_deal_id = ? WHERE id = ?").run(
                dealId,
                verifiedVoucherId
              );
            }

            // 4) Debit buyer wallet via append-only ledger (checks balance >= debit atomically)
            if (settlement.buyerWalletDebitPiasters > 0) {
              appendWalletLedgerEntry(db, {
                userId: buyerId,
                type: 'store_purchase',
                amountPiasters: -settlement.buyerWalletDebitPiasters,
                commissionPiasters: 0,
                netAmountPiasters: -settlement.buyerWalletDebitPiasters,
                method: 'wallet',
                status: 'completed',
                note: `QR Store Deal: ${listingTitle}`,
                reference: dealId,
                idempotencyKey,
                createdAt: now,
              });
            }

            // 5) Credit seller wallet via append-only ledger
            if (settlement.sellerWalletCreditPiasters > 0) {
              appendWalletLedgerEntry(db, {
                userId: sellerId,
                type: 'store_sale_credit',
                amountPiasters: settlement.sellerWalletCreditPiasters,
                commissionPiasters: 0,
                netAmountPiasters: settlement.sellerWalletCreditPiasters,
                method: paymentMethod === 'wallet' ? 'wallet' : 'voucher_credit',
                status: 'completed',
                note: `QR Sale Credit: ${listingTitle}`,
                reference: dealId,
                idempotencyKey,
                createdAt: now,
              });
            }

            const buyerPaidPiasters =
              paymentMethod === 'wallet'
                ? settlement.buyerWalletDebitPiasters
                : settlement.buyerCashDuePiasters;

            // 6) Record Deal row
            db.prepare(`
              INSERT INTO deals
              (id, listing_id, listing_title, buyer_id, seller_id, payment_method, voucher_id, discount_applied_piasters, amount_piasters, buyer_paid_piasters, seller_credited_piasters, confirmed_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              dealId,
              listingId,
              listingTitle,
              buyerId,
              sellerId,
              paymentMethod,
              verifiedVoucherId,
              settlement.discountAppliedPiasters,
              settlement.listingPricePiasters,
              buyerPaidPiasters,
              settlement.sellerWalletCreditPiasters,
              now
            );

            // 7) Award 40 points to BOTH buyer AND seller
            db.prepare(
              'INSERT INTO points_ledger (id, user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
            ).run(newId('pts'), buyerId, POINTS_PER_QR_DEAL, 'qr_deal_buyer', dealId, now);

            db.prepare(
              'INSERT INTO points_ledger (id, user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
            ).run(newId('pts'), sellerId, POINTS_PER_QR_DEAL, 'qr_deal_seller', dealId, now);

            return {
              status: 201,
              body: {
                deal: {
                  id: dealId,
                  listingId,
                  listingTitle,
                  buyerId,
                  sellerId,
                  paymentMethod,
                  discountAppliedPiasters: settlement.discountAppliedPiasters,
                  amountPiasters: settlement.listingPricePiasters,
                  buyerPaidPiasters,
                  sellerCreditedPiasters: settlement.sellerWalletCreditPiasters,
                  buyerCashDuePiasters: settlement.buyerCashDuePiasters,
                  buyerWalletDebitPiasters: settlement.buyerWalletDebitPiasters,
                  sellerWalletCreditPiasters: settlement.sellerWalletCreditPiasters,
                  buyerPointsEarned: POINTS_PER_QR_DEAL,
                  sellerPointsEarned: POINTS_PER_QR_DEAL,
                  confirmedAt: now,
                },
                walletBalancePiasters: getUserWalletBalancePiasters(buyerId),
                pointsBalance: getUserPointsBalance(buyerId),
              },
            };
          }
        );

        res.status(result.status).json(result.body);
      } catch (err: unknown) {
        sendRouteError(req, res, err, 'Could not confirm deal.', logWriter);
      }
    }
  );

  app.get('/api/deals', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    try {
      const userId = req.user!.id;
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);

      let sql = 'SELECT * FROM deals WHERE (buyer_id = ? OR seller_id = ?)';
      const params: Array<string | number> = [userId, userId];
      if (cursor) {
        sql += ' AND (confirmed_at < ? OR (confirmed_at = ? AND id < ?))';
        params.push(String(cursor.v), String(cursor.v), cursor.id);
      }
      sql += ' ORDER BY confirmed_at DESC, id DESC LIMIT ?';
      params.push(limit + 1);

      const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
      const { pageRows, nextCursor } = sliceCursorPage(rows, limit, (r) => ({
        v: String(r.confirmed_at),
        id: String(r.id),
      }));

      const deals = pageRows.map((d) => ({
        id: String(d.id),
        listingId: String(d.listing_id),
        listingTitle: String(d.listing_title),
        buyerId: String(d.buyer_id),
        sellerId: String(d.seller_id),
        role: String(d.buyer_id) === userId ? 'buyer' : 'seller',
        paymentMethod: String(d.payment_method),
        discountAppliedPiasters: Math.trunc(Number(d.discount_applied_piasters)),
        amountPiasters: Math.trunc(Number(d.amount_piasters)),
        buyerPaidPiasters: Math.trunc(Number(d.buyer_paid_piasters)),
        sellerCreditedPiasters: Math.trunc(Number(d.seller_credited_piasters)),
        confirmedAt: String(d.confirmed_at),
      }));

      res.json({ deals, items: deals, nextCursor });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load deals.', logWriter);
    }
  });

  // =========================================================================
  // 8. WALLET & POINTS (APPEND-ONLY INTEGER LEDGER, 0.5% WITHDRAWAL FEE, 1.4x VOUCHER)
  // =========================================================================

  // Live money endpoint: NEVER cached, cursor-paginated ledger
  app.get('/api/wallet', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    try {
      const userId = req.user!.id;
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);
      const balancePiasters = getUserWalletBalancePiasters(userId);

      let sql = 'SELECT * FROM wallet_transactions WHERE user_id = ?';
      const params: Array<string | number> = [userId];
      if (cursor) {
        sql += ' AND (created_at < ? OR (created_at = ? AND id < ?))';
        params.push(String(cursor.v), String(cursor.v), cursor.id);
      }
      sql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
      params.push(limit + 1);

      const txRows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
      const { pageRows, nextCursor } = sliceCursorPage(txRows, limit, (r) => ({
        v: String(r.created_at),
        id: String(r.id),
      }));

      const transactions = pageRows.map((t) => ({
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
        idempotencyKey: t.idempotency_key ? String(t.idempotency_key) : null,
        createdAt: String(t.created_at),
      }));

      res.json({
        balancePiasters,
        transactions,
        items: transactions,
        nextCursor,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load wallet.', logWriter);
    }
  });

  app.post(
    '/api/wallet/withdraw',
    requireAuth,
    requireRole('citizen'),
    walletWithdrawRateLimit,
    requireIdempotencyKey,
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const idempotencyKey = req.idempotencyKey!;

      try {
        const result = runIdempotentTransaction(
          db,
          {
            key: idempotencyKey,
            userId,
            route: 'POST /api/wallet/withdraw',
            requestBody: req.body,
          },
          () => {
            const amountPiasters = assertValidPiasters(req.body?.amountPiasters, {
              minPiasters: 1000, // 10 EGP minimum
            });
            const method = ['cash', 'vodafone_cash', 'instapay'].includes(String(req.body?.method))
              ? String(req.body.method)
              : 'vodafone_cash';

            const calc = calculateWithdrawalPiasters(amountPiasters);
            const now = new Date().toISOString();
            const txId = newId('wtx');

            // Never persist raw phone/handle PII inside the append-only ledger note
            const entry = appendWalletLedgerEntry(db, {
              id: txId,
              userId,
              type: 'withdrawal',
              amountPiasters: -calc.grossPiasters,
              commissionPiasters: calc.commissionPiasters,
              netAmountPiasters: calc.netPiasters,
              method,
              status: 'completed',
              note: `Withdraw via ${method}`,
              reference: null,
              idempotencyKey,
              createdAt: now,
            });

            return {
              status: 201,
              body: {
                balancePiasters: entry.balanceAfterPiasters,
                withdrawal: {
                  id: txId,
                  grossPiasters: calc.grossPiasters,
                  commissionPiasters: calc.commissionPiasters,
                  netPiasters: calc.netPiasters,
                  method,
                  createdAt: now,
                },
              },
            };
          }
        );

        res.status(result.status).json(result.body);
      } catch (err: unknown) {
        sendRouteError(req, res, err, 'Withdrawal failed.', logWriter);
      }
    }
  );

  // Simulated wallet top-up so citizens can also add funds to pay for store items via wallet
  app.post(
    '/api/wallet/topup',
    requireAuth,
    requireRole('citizen'),
    walletTopupRateLimit,
    requireIdempotencyKey,
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const idempotencyKey = req.idempotencyKey!;

      try {
        const result = runIdempotentTransaction(
          db,
          {
            key: idempotencyKey,
            userId,
            route: 'POST /api/wallet/topup',
            requestBody: req.body,
          },
          () => {
            const amountPiasters = assertValidPiasters(req.body?.amountPiasters, {
              minPiasters: 1000, // 10 EGP
              maxPiasters: 2_000_000, // 20,000 EGP
            });
            const method = ['vodafone_cash', 'instapay', 'cash'].includes(String(req.body?.method))
              ? String(req.body.method)
              : 'instapay';
            const now = new Date().toISOString();

            const entry = appendWalletLedgerEntry(db, {
              userId,
              type: 'topup',
              amountPiasters,
              commissionPiasters: 0,
              netAmountPiasters: amountPiasters,
              method,
              status: 'completed',
              note: 'Wallet deposit (simulated)',
              reference: null,
              idempotencyKey,
              createdAt: now,
            });

            return {
              status: 201,
              body: {
                balancePiasters: entry.balanceAfterPiasters,
                creditedPiasters: amountPiasters,
                transactionId: entry.id,
              },
            };
          }
        );

        res.status(result.status).json(result.body);
      } catch (err: unknown) {
        sendRouteError(req, res, err, 'Top-up failed.', logWriter);
      }
    }
  );

  // Live points & vouchers endpoint: NEVER cached, cursor-paginated ledger
  app.get('/api/points', requireAuth, requireRole('citizen'), (req: AuthedRequest, res) => {
    try {
      const userId = req.user!.id;
      const limit = parsePageLimit(req.query.limit);
      const cursor = decodeCursor(req.query.cursor);
      const balance = getUserPointsBalance(userId);

      let sql = 'SELECT * FROM points_ledger WHERE user_id = ?';
      const params: Array<string | number> = [userId];
      if (cursor) {
        sql += ' AND (created_at < ? OR (created_at = ? AND id < ?))';
        params.push(String(cursor.v), String(cursor.v), cursor.id);
      }
      sql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
      params.push(limit + 1);

      const ledgerRows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
      const { pageRows, nextCursor } = sliceCursorPage(ledgerRows, limit, (r) => ({
        v: String(r.created_at),
        id: String(r.id),
      }));

      const vouchers = db
        .prepare('SELECT * FROM vouchers WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
        .all(userId) as Array<Record<string, unknown>>;

      const ledger = pageRows.map((r) => ({
        id: String(r.id),
        delta: Number(r.delta),
        reason: String(r.reason),
        refId: r.ref_id ? String(r.ref_id) : null,
        createdAt: String(r.created_at),
      }));

      res.json({
        balance,
        discountMultiplier: POINTS_DISCOUNT_MULTIPLIER,
        ledger,
        items: ledger,
        nextCursor,
        vouchers: vouchers.map((v) => ({
          id: String(v.id),
          code: String(v.code),
          pointsSpent: Number(v.points_spent),
          valuePiasters: Math.trunc(Number(v.value_piasters)),
          status: String(v.status),
          usedDealId: v.used_deal_id ? String(v.used_deal_id) : null,
          createdAt: String(v.created_at),
        })),
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load points.', logWriter);
    }
  });

  app.post(
    '/api/points/redeem',
    requireAuth,
    requireRole('citizen'),
    pointsRedeemRateLimit,
    requireIdempotencyKey,
    (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      const idempotencyKey = req.idempotencyKey!;

      try {
        const result = runIdempotentTransaction<Record<string, unknown>>(
          db,
          {
            key: idempotencyKey,
            userId,
            route: 'POST /api/points/redeem',
            requestBody: req.body,
          },
          () => {
            const rawPointsInput = req.body?.points;
            if (
              typeof rawPointsInput !== 'number' ||
              !Number.isSafeInteger(rawPointsInput) ||
              rawPointsInput < 100 ||
              rawPointsInput % 100 !== 0 ||
              rawPointsInput > 10_000_000
            ) {
              throw Object.assign(
                new Error(
                  'يجب أن تكون النقاط من مضاعفات 100 (بحد أدنى 100 نقطة). | Points must be an integer multiple of 100 (min 100 points).'
                ),
                { statusCode: 400 }
              );
            }
            const rawPoints = rawPointsInput;
            const mode = req.body?.mode === 'discount' ? 'discount' : 'cash';

            const curPoints = getUserPointsBalance(userId);
            if (curPoints < rawPoints) {
              throw Object.assign(
                new Error('رصيد النقاط غير كافٍ. | Not enough points balance.'),
                { statusCode: 400 }
              );
            }

            const conv = calculatePointsConversionPiasters(rawPoints, POINTS_DISCOUNT_MULTIPLIER);
            const now = new Date().toISOString();

            if (mode === 'cash') {
              const txId = newId('wtx');
              const entry = appendWalletLedgerEntry(db, {
                id: txId,
                userId,
                type: 'points_cash',
                amountPiasters: conv.cashPiasters,
                commissionPiasters: 0,
                netAmountPiasters: conv.cashPiasters,
                method: 'points',
                status: 'completed',
                note: `Redeemed ${rawPoints} points to wallet`,
                reference: null,
                idempotencyKey,
                createdAt: now,
              });

              db.prepare(
                'INSERT INTO points_ledger (id, user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
              ).run(newId('pts'), userId, -rawPoints, 'redeem_cash', txId, now);

              return {
                status: 201,
                body: {
                  mode: 'cash' as const,
                  pointsSpent: rawPoints,
                  creditedPiasters: conv.cashPiasters,
                  pointsBalance: getUserPointsBalance(userId),
                  walletBalancePiasters: entry.balanceAfterPiasters,
                  voucher: null,
                },
              };
            }

            // Store discount voucher (1.4x higher value!)
            const voucherId = newId('vch');
            const code = `DISC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
            db.prepare(`
              INSERT INTO vouchers (id, user_id, code, points_spent, value_piasters, status, created_at)
              VALUES (?, ?, ?, ?, ?, 'active', ?)
            `).run(voucherId, userId, code, rawPoints, conv.discountPiasters, now);

            db.prepare(
              'INSERT INTO points_ledger (id, user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
            ).run(newId('pts'), userId, -rawPoints, 'redeem_discount_voucher', voucherId, now);

            return {
              status: 201,
              body: {
                mode: 'discount' as const,
                pointsSpent: rawPoints,
                creditedPiasters: 0,
                pointsBalance: getUserPointsBalance(userId),
                walletBalancePiasters: getUserWalletBalancePiasters(userId),
                voucher: {
                  id: voucherId,
                  code,
                  pointsSpent: rawPoints,
                  valuePiasters: conv.discountPiasters,
                  status: 'active',
                  usedDealId: null,
                  createdAt: now,
                },
              },
            };
          }
        );

        res.status(result.status).json(result.body);
      } catch (err: unknown) {
        sendRouteError(req, res, err, 'Redemption failed.', logWriter);
      }
    }
  );

  // Support ticket submission
  app.post(
    '/api/support',
    requireAuth,
    requireRole('citizen', 'restaurant', 'collector', 'admin'),
    (req: AuthedRequest, res) => {
      const subject = String(req.body?.subject ?? '').trim();
      const message = String(req.body?.message ?? '').trim();
      if (subject.length < 3 || message.length < 6) {
        res.status(400).json({ error: 'Please fill in both subject and message.' });
        return;
      }
      const id = newId('sup');
      const now = new Date().toISOString();
      db.prepare(
        'INSERT INTO support_tickets (id, user_id, subject, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(id, req.user!.id, subject.slice(0, 140), message.slice(0, 2000), 'received', now);
      res.status(201).json({ ticket: { id, subject, message, status: 'received', createdAt: now } });
    }
  );

  // =========================================================================
  // 9. RESTAURANTS & SHOPS (BUSINESS) MODULE — Mounted cleanly at /api/v1/business
  // =========================================================================
  app.use(
    '/api/v1/business',
    createBusinessRouter({
      db,
      isProdFn,
      rateLimitStore,
      logWriter,
      requireAuth,
      createSession,
      setSessionCookie,
      clearSessionCookie,
      mapUserRow: (row) => mapUserRow(row) as unknown as Record<string, unknown>,
      validateServiceLocation,
      sendRouteError,
    })
  );

  // =========================================================================
  // 10. COLLECTION ORGANISATIONS MODULE — Mounted cleanly at /api/v1/collector
  // =========================================================================
  app.use(
    '/api/v1/collector',
    createCollectorRouter({
      db,
      isProdFn,
      rateLimitStore,
      logWriter,
      requireAuth,
      createSession,
      setSessionCookie,
      clearSessionCookie,
      mapUserRow: (row) => mapUserRow(row) as unknown as Record<string, unknown>,
      validateServiceLocation,
      sendRouteError,
    })
  );

  // Safe Express error handler: logs with requestId and never returns stack traces
  app.use(createSafeErrorHandler(logWriter));

  return { app, rateLimitStore, cache };
}

async function startServer() {
  const { app } = createApiApp();

  // =========================================================================
  // VITE MIDDLEWARE (DEV) OR STATIC DIST (PRODUCTION)
  // =========================================================================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output missing. Run npm run build.');
      }
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  const httpServer = app.listen(port, '0.0.0.0', () => {
    console.log(`MUGAWER server listening on http://0.0.0.0:${port}`);
  });
  httpServer.requestTimeout = 15_000;
  httpServer.headersTimeout = 10_000;
  httpServer.keepAliveTimeout = 65_000;

  // Graceful shutdown for containers and process managers (docker stop, pm2,
  // systemd all send SIGTERM): stop accepting connections, finish in-flight
  // requests, close SQLite cleanly so the WAL is flushed, then exit.
  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] ${signal} received — closing HTTP server...`);
    httpServer.close(() => {
      try {
        db.close();
      } catch {
        /* already closed */
      }
      console.log('[server] Closed cleanly.');
      process.exit(0);
    });
    // Hard stop if a request refuses to finish in time.
    setTimeout(() => {
      console.error('[server] Forced exit after 10s.');
      process.exit(1);
    }, 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  console.log(
    `[server] NODE_ENV=${process.env.NODE_ENV ?? 'development'} PORT=${port} DB=${process.env.MUGAWER_DB_PATH?.trim() || 'data/mugawer.sqlite'}`
  );
}

const isDirectEntry =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('Failed to start MUGAWER server:', err);
    process.exit(1);
  });
}
