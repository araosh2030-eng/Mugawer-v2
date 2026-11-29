/**
 * Express Router for `/api/v1/collector/*` — Collection Organisations (Companies & Shops) section.
 *
 * Mounted cleanly in `server.ts` via `app.use('/api/v1/collector', createCollectorRouter(...))`.
 * Strictly enforces:
 * - Role boundary: `requireRole('collector_org')` on every authenticated route (citizens & businesses -> 403).
 * - Cross-org isolation: single-record IDs owned by another org return 404.
 * - No daily-route endpoint: `/route` requires an explicit `district` or `requestId`.
 * - No captain registration or captain subscription endpoints.
 * - Idempotency-Key required on all money & state-changing dispatch mutations.
 */

import { Router, type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { COLLECTOR_CONFIG, COLLECTOR_MATERIALS, EGYPT_DISTRICTS, ORG_KIND_LABELS, VEHICLE_TYPE_LABELS } from '../../../src/config/collectorConfig.ts';
import { validateStrongPassword } from '../../../src/lib/citizenRules.ts';
import { buildManualRoundRoute } from '../../../src/lib/collectorRules.ts';
import { RATE_LIMITS } from '../../config/rateLimits.ts';
import { newId } from '../../db.ts';
import { getWalletBalancePiasters } from '../../ledger.ts';
import { requireIdempotencyKey, type IdempotentRequest } from '../../middleware/idempotency.ts';
import { createRateLimitMiddleware, getClientIp, type RateLimitStore } from '../../middleware/rateLimit.ts';
import type { LogWriter, RequestWithId } from '../../middleware/requestLogger.ts';
import { requireRole } from '../../middleware/security.ts';
import {
  getActiveRoundForOrg,
  getCollectorDashboardSummary,
  getCollectorOrgByUserId,
  getCollectorReportData,
  getDriverByIdForOrg,
  getUnifiedRequestForOrg,
  listCollectorWalletTransactions,
  listDriversPaginated,
  listOpenAreas,
  listOpenRequestsPaginated,
  listOrgJobsPaginated,
  listRoundsForOrg,
  type CollectorOrgProfileDTO,
} from './queries.ts';
import {
  acceptCollectionRequest,
  assignDriverToJob,
  buildCollectorReportCsv,
  changeCollectorPassword,
  computeOnDemandCollectorRoute,
  confirmJobPickupOrComplete,
  createDriver,
  deleteCollectorAccount,
  pullWholeArea,
  registerCollectorOrg,
  startOrUpdateRound,
  topupCollectorWallet,
  updateCollectorOrgProfile,
  updateDriver,
  withdrawCollectorWallet,
} from './service.ts';
import {
  CollectorValidationError,
  validateActualQuantities,
  validateCollectorRegistration,
  validateCollectorTopupInput,
  validateCollectorWithdrawInput,
  validateDriverInput,
  validatePeriodMonth,
  validateRoundStops,
} from './validation.ts';

export interface CollectorAuthedRequest extends IdempotentRequest, RequestWithId {
  user?: {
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
  };
  sessionTokenHash?: string;
  collectorOrg?: CollectorOrgProfileDTO;
}

export interface CollectorRouterDeps {
  db: DatabaseSync;
  isProdFn: () => boolean;
  rateLimitStore: RateLimitStore;
  logWriter?: LogWriter;
  requireAuth: RequestHandler;
  createSession: (userId: string) => string;
  setSessionCookie: (req: Request, res: Response, rawToken: string) => void;
  clearSessionCookie: (req: Request, res: Response) => void;
  mapUserRow: (row: Record<string, unknown>) => Record<string, unknown>;
  validateServiceLocation: (params: {
    addressText: string;
    governorate?: unknown;
    countryCode?: unknown;
    lat?: number | null;
    lng?: number | null;
    lang?: 'ar' | 'en';
  }) => { ok: true } | { ok: false; error: string };
  sendRouteError: (
    req: CollectorAuthedRequest,
    res: Response,
    err: unknown,
    fallbackMessage: string,
    logWriter?: LogWriter
  ) => void;
}

export function createCollectorRouter(deps: CollectorRouterDeps): Router {
  const {
    db,
    rateLimitStore,
    logWriter,
    requireAuth,
    createSession,
    setSessionCookie,
    clearSessionCookie,
    mapUserRow,
    validateServiceLocation,
    sendRouteError,
  } = deps;

  const router = Router();
  const userKey = (req: Request) => (req as CollectorAuthedRequest).user?.id ?? null;
  const ipKey = (req: Request) => getClientIp(req);

  const registerRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.registerIp, keyFn: ipKey },
  ]);
  const acceptRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.collectorAcceptUser, keyFn: userKey },
    { rule: RATE_LIMITS.collectorAcceptIp, keyFn: ipKey },
  ]);
  const pullAreaRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.collectorPullAreaUser, keyFn: userKey },
    { rule: RATE_LIMITS.collectorPullAreaIp, keyFn: ipKey },
  ]);
  const writeRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.collectorWriteUser, keyFn: userKey },
    { rule: RATE_LIMITS.collectorWriteIp, keyFn: ipKey },
  ]);
  const walletWithdrawRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.walletWithdrawUser, keyFn: userKey },
    { rule: RATE_LIMITS.walletWithdrawIp, keyFn: ipKey },
  ]);
  const walletTopupRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.walletTopupUser, keyFn: userKey },
    { rule: RATE_LIMITS.walletTopupIp, keyFn: ipKey },
  ]);
  const changePasswordRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.changePasswordUser, keyFn: userKey },
    { rule: RATE_LIMITS.changePasswordIp, keyFn: ipKey },
  ]);

  const attachCollectorOrg: RequestHandler = (
    req: CollectorAuthedRequest,
    res: Response,
    next: NextFunction
  ) => {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required. | يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const org = getCollectorOrgByUserId(db, userId);
    if (!org) {
      res.status(404).json({
        error: 'ملف جهة الجمع غير موجود. | Collection organisation profile not found.',
        code: 'ORG_NOT_FOUND',
      });
      return;
    }
    req.collectorOrg = org;
    next();
  };

  const collectorGuard: RequestHandler[] = [
    requireAuth,
    requireRole('collector_org'),
    attachCollectorOrg,
  ];

  // =========================================================================
  // PUBLIC META & REGISTRATION
  // =========================================================================

  router.get('/config', (_req, res) => {
    res.json({
      config: {
        monthlyFeePiasters: COLLECTOR_CONFIG.monthlyFeePiasters,
        perDealCommissionBps: COLLECTOR_CONFIG.perDealCommissionBps,
        withdrawalCommissionRate: COLLECTOR_CONFIG.withdrawalCommissionRate,
        minWithdrawPiasters: COLLECTOR_CONFIG.minWithdrawPiasters,
        minTopupPiasters: COLLECTOR_CONFIG.minTopupPiasters,
        orgKinds: COLLECTOR_CONFIG.orgKinds,
        vehicleTypes: COLLECTOR_CONFIG.vehicleTypes,
      },
      orgKindLabels: ORG_KIND_LABELS,
      vehicleTypeLabels: VEHICLE_TYPE_LABELS,
      materials: Object.values(COLLECTOR_MATERIALS),
      districts: EGYPT_DISTRICTS.map((d) => ({
        key: d.key,
        nameAr: d.nameAr,
        nameEn: d.nameEn,
        lat: d.lat,
        lng: d.lng,
      })),
    });
  });

  router.post('/register', registerRateLimit, (req: CollectorAuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const input = validateCollectorRegistration(body);

      const locCheck = validateServiceLocation({
        addressText: input.address,
        governorate: body.governorate,
        countryCode: body.countryCode,
        lat: input.lat,
        lng: input.lng,
        lang: input.language,
      });
      if (!locCheck.ok) {
        res.status(400).json({ error: locCheck.error, code: 'OUTSIDE_SERVICE_AREA' });
        return;
      }

      const result = registerCollectorOrg(db, input, createSession);
      setSessionCookie(req, res, result.token);
      res.status(201).json({
        token: result.token,
        user: mapUserRow(result.userRow),
        org: result.org,
        walletBalancePiasters: result.walletBalancePiasters,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not register collection organisation.', logWriter);
    }
  });

  // =========================================================================
  // AUTHENTICATED COLLECTOR ORG PROFILE & DASHBOARD
  // =========================================================================

  router.get('/me', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const org = req.collectorOrg!;
      const walletBalancePiasters = getWalletBalancePiasters(db, req.user!.id);
      res.json({
        user: req.user,
        org,
        walletBalancePiasters,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load organisation profile.', logWriter);
    }
  });

  router.get('/dashboard', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const org = req.collectorOrg!;
      const walletBalancePiasters = getWalletBalancePiasters(db, req.user!.id);
      const summary = getCollectorDashboardSummary(db, org, walletBalancePiasters);
      res.json(summary);
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load collector dashboard.', logWriter);
    }
  });

  // =========================================================================
  // AREAS MAP, QUANTITIES & UNIFIED REQUESTS FEED
  // =========================================================================

  router.get('/areas', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const org = req.collectorOrg!;
      const material = typeof req.query.material === 'string' ? req.query.material : undefined;
      const minQtyRaw = Number(req.query.minQuantity);
      const minQuantity = Number.isFinite(minQtyRaw) && minQtyRaw > 0 ? minQtyRaw : undefined;
      const areas = listOpenAreas(db, { lat: org.lat, lng: org.lng }, { material, minQuantity });
      res.json({ areas });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load open areas.', logWriter);
    }
  });

  router.get('/requests', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const org = req.collectorOrg!;
      const minQtyRaw = Number(req.query.minQuantity);
      const result = listOpenRequestsPaginated(db, {
        orgCoords: { lat: org.lat, lng: org.lng },
        material: typeof req.query.material === 'string' ? req.query.material : undefined,
        district: typeof req.query.district === 'string' ? req.query.district : undefined,
        minQuantity: Number.isFinite(minQtyRaw) && minQtyRaw > 0 ? minQtyRaw : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        limit: req.query.limit,
        cursor: req.query.cursor,
      });
      res.json(result);
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load open collection requests.', logWriter);
    }
  });

  router.get('/requests/:id', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const org = req.collectorOrg!;
      const item = getUnifiedRequestForOrg(db, org.id, String(req.params.id), {
        lat: org.lat,
        lng: org.lng,
      });
      if (!item) {
        res.status(404).json({ error: 'الطلب غير موجود. | Request not found.', code: 'NOT_FOUND' });
        return;
      }
      res.json({ request: item });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load request detail.', logWriter);
    }
  });

  router.post(
    '/requests/:id/accept',
    ...collectorGuard,
    acceptRateLimit,
    requireIdempotencyKey,
    (req: CollectorAuthedRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const driverId = typeof body.driverId === 'string' && body.driverId.trim() ? body.driverId.trim() : null;
        const result = acceptCollectionRequest(db, {
          org: req.collectorOrg!,
          requestId: String(req.params.id),
          driverId,
          idempotencyKey: req.idempotencyKey!,
          requestBody: body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not accept collection request.', logWriter);
      }
    }
  );

  router.post(
    '/areas/:district/pull',
    ...collectorGuard,
    pullAreaRateLimit,
    requireIdempotencyKey,
    (req: CollectorAuthedRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const driverId = typeof body.driverId === 'string' && body.driverId.trim() ? body.driverId.trim() : null;
        const result = pullWholeArea(db, {
          org: req.collectorOrg!,
          districtParam: String(req.params.district),
          driverId,
          idempotencyKey: req.idempotencyKey!,
          requestBody: body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not pull area requests.', logWriter);
      }
    }
  );

  router.post(
    '/requests/:id/assign-driver',
    ...collectorGuard,
    writeRateLimit,
    requireIdempotencyKey,
    (req: CollectorAuthedRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const driverId =
          typeof body.driverId === 'string' && body.driverId.trim() ? body.driverId.trim() : null;
        const result = assignDriverToJob(db, {
          org: req.collectorOrg!,
          requestId: String(req.params.id),
          driverId,
          idempotencyKey: req.idempotencyKey!,
          requestBody: body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not assign driver.', logWriter);
      }
    }
  );

  router.post(
    '/requests/:id/collect',
    ...collectorGuard,
    writeRateLimit,
    requireIdempotencyKey,
    (req: CollectorAuthedRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const actualQuantities = validateActualQuantities(body.actualItems);
        const result = confirmJobPickupOrComplete(db, {
          org: req.collectorOrg!,
          requestId: String(req.params.id),
          targetStatus: 'collected',
          actualQuantities,
          idempotencyKey: req.idempotencyKey!,
          requestBody: body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not mark request as collected.', logWriter);
      }
    }
  );

  router.post(
    '/requests/:id/complete',
    ...collectorGuard,
    writeRateLimit,
    requireIdempotencyKey,
    (req: CollectorAuthedRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const actualQuantities = validateActualQuantities(body.actualItems);
        const result = confirmJobPickupOrComplete(db, {
          org: req.collectorOrg!,
          requestId: String(req.params.id),
          targetStatus: 'completed',
          actualQuantities,
          idempotencyKey: req.idempotencyKey!,
          requestBody: body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not complete collection request.', logWriter);
      }
    }
  );

  // =========================================================================
  // MY JOBS (OWNED BY THIS ORG)
  // =========================================================================

  router.get('/my-jobs', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const org = req.collectorOrg!;
      const result = listOrgJobsPaginated(db, {
        orgId: org.id,
        orgCoords: { lat: org.lat, lng: org.lng },
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        driverId: typeof req.query.driverId === 'string' ? req.query.driverId : undefined,
        limit: req.query.limit,
        cursor: req.query.cursor,
      });
      res.json(result);
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load accepted jobs.', logWriter);
    }
  });

  // =========================================================================
  // ON-DEMAND ROUTE ONLY (NO DAILY ROUTE ENDPOINT)
  // =========================================================================

  router.get('/route', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const district = typeof req.query.district === 'string' ? req.query.district.trim() : undefined;
      const requestId = typeof req.query.requestId === 'string' ? req.query.requestId.trim() : undefined;
      const result = computeOnDemandCollectorRoute(db, req.collectorOrg!, {
        district: district || undefined,
        requestId: requestId || undefined,
      });
      res.json(result);
    } catch (err) {
      sendRouteError(req, res, err, 'Could not calculate on-demand route.', logWriter);
    }
  });

  // =========================================================================
  // OPTIONAL MANUAL ROUND DISPATCH TOOL
  // =========================================================================

  router.get('/rounds', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const org = req.collectorOrg!;
      const activeRound = getActiveRoundForOrg(db, org.id);
      const rounds = listRoundsForOrg(db, org.id);
      const activeRoute = activeRound
        ? buildManualRoundRoute({ lat: org.lat ?? 30.0444, lng: org.lng ?? 31.2357 }, activeRound.stops)
        : null;
      res.json({ activeRound, activeRoute, rounds });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load rounds.', logWriter);
    }
  });

  router.post(
    '/rounds',
    ...collectorGuard,
    writeRateLimit,
    requireIdempotencyKey,
    (req: CollectorAuthedRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const stops = validateRoundStops(body.stops ?? []);
        const result = startOrUpdateRound(db, {
          org: req.collectorOrg!,
          title: typeof body.title === 'string' ? body.title : undefined,
          stops,
          idempotencyKey: req.idempotencyKey!,
          requestBody: body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not start manual round.', logWriter);
      }
    }
  );

  router.patch(
    '/rounds/:id',
    ...collectorGuard,
    writeRateLimit,
    requireIdempotencyKey,
    (req: CollectorAuthedRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const stops = validateRoundStops(body.stops ?? []);
        const statusRaw = typeof body.status === 'string' ? body.status : undefined;
        const status =
          statusRaw === 'active' || statusRaw === 'completed' || statusRaw === 'cancelled'
            ? statusRaw
            : undefined;
        const result = startOrUpdateRound(db, {
          org: req.collectorOrg!,
          roundId: String(req.params.id),
          title: typeof body.title === 'string' ? body.title : undefined,
          stops,
          status,
          idempotencyKey: req.idempotencyKey!,
          requestBody: body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not update manual round.', logWriter);
      }
    }
  );

  // =========================================================================
  // FLEET (DRIVERS & VEHICLES)
  // =========================================================================

  router.get('/drivers', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const result = listDriversPaginated(db, {
        orgId: req.collectorOrg!.id,
        activeOnly: req.query.activeOnly === 'true',
        limit: req.query.limit,
        cursor: req.query.cursor,
      });
      res.json(result);
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load drivers.', logWriter);
    }
  });

  router.get('/drivers/:id', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const driver = getDriverByIdForOrg(db, req.collectorOrg!.id, String(req.params.id));
      if (!driver) {
        res.status(404).json({ error: 'السائق غير موجود. | Driver not found.', code: 'NOT_FOUND' });
        return;
      }
      res.json({ driver });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load driver.', logWriter);
    }
  });

  router.post('/drivers', ...collectorGuard, writeRateLimit, (req: CollectorAuthedRequest, res) => {
    try {
      const input = validateDriverInput((req.body ?? {}) as Record<string, unknown>);
      const driver = createDriver(db, req.collectorOrg!.id, input);
      res.status(201).json({ driver });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not add driver.', logWriter);
    }
  });

  router.patch('/drivers/:id', ...collectorGuard, writeRateLimit, (req: CollectorAuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const existing = getDriverByIdForOrg(db, req.collectorOrg!.id, String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'السائق غير موجود. | Driver not found.', code: 'NOT_FOUND' });
        return;
      }
      const patch: Record<string, unknown> = {};
      if (body.name !== undefined || body.mobile !== undefined || body.vehicleType !== undefined || body.vehiclePlate !== undefined) {
        const validated = validateDriverInput({
          name: body.name ?? existing.name,
          mobile: body.mobile ?? existing.mobile,
          vehicleType: body.vehicleType ?? existing.vehicleType,
          vehiclePlate: body.vehiclePlate !== undefined ? body.vehiclePlate : existing.vehiclePlate,
        });
        Object.assign(patch, validated);
      }
      if (typeof body.active === 'boolean') {
        patch.active = body.active;
      }
      const driver = updateDriver(db, req.collectorOrg!.id, existing.id, patch);
      res.json({ driver });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not update driver.', logWriter);
    }
  });

  // =========================================================================
  // WALLET
  // =========================================================================

  router.get('/wallet', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const balancePiasters = getWalletBalancePiasters(db, req.user!.id);
      const txPage = listCollectorWalletTransactions(db, {
        userId: req.user!.id,
        limit: req.query.limit,
        cursor: req.query.cursor,
      });
      res.json({
        balancePiasters,
        withdrawalCommissionRate: COLLECTOR_CONFIG.withdrawalCommissionRate,
        perDealCommissionBps: COLLECTOR_CONFIG.perDealCommissionBps,
        transactions: txPage.items,
        items: txPage.items,
        nextCursor: txPage.nextCursor,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load wallet.', logWriter);
    }
  });

  router.post(
    '/wallet/withdraw',
    ...collectorGuard,
    walletWithdrawRateLimit,
    requireIdempotencyKey,
    (req: CollectorAuthedRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const input = validateCollectorWithdrawInput(body);
        const result = withdrawCollectorWallet(db, {
          userId: req.user!.id,
          amountPiasters: input.amountPiasters,
          method: input.method,
          idempotencyKey: req.idempotencyKey!,
          requestBody: body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not process withdrawal.', logWriter);
      }
    }
  );

  router.post(
    '/wallet/topup',
    ...collectorGuard,
    walletTopupRateLimit,
    requireIdempotencyKey,
    (req: CollectorAuthedRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const input = validateCollectorTopupInput(body);
        const result = topupCollectorWallet(db, {
          userId: req.user!.id,
          amountPiasters: input.amountPiasters,
          method: input.method,
          idempotencyKey: req.idempotencyKey!,
          requestBody: body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not process wallet top-up.', logWriter);
      }
    }
  );

  // =========================================================================
  // REPORTS & CSV DOWNLOAD
  // =========================================================================

  router.get('/reports', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const month = validatePeriodMonth(req.query.month);
      const report = getCollectorReportData(db, req.collectorOrg!, month);
      res.json(report);
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load collection reports.', logWriter);
    }
  });

  router.get('/reports.csv', ...collectorGuard, (req: CollectorAuthedRequest, res) => {
    try {
      const month = validatePeriodMonth(req.query.month);
      const lang = req.query.lang === 'en' ? 'en' : 'ar';
      const csv = buildCollectorReportCsv(db, req.collectorOrg!, month, lang);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="mugawer-collector-report-${month}.csv"`
      );
      res.send(csv);
    } catch (err) {
      sendRouteError(req, res, err, 'Could not generate report CSV.', logWriter);
    }
  });

  // =========================================================================
  // ACCOUNT, PASSWORD, SUPPORT & ONE-TAP DELETE
  // =========================================================================

  router.patch('/account', ...collectorGuard, writeRateLimit, (req: CollectorAuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const kindRaw = body.kind !== undefined ? String(body.kind).trim().toLowerCase() : undefined;
      if (kindRaw && kindRaw !== 'company' && kindRaw !== 'shop') {
        throw new CollectorValidationError(
          'نوع الجهة يجب أن يكون شركة أو محل.',
          'Organisation kind must be company or shop.'
        );
      }

      let orgName: string | undefined;
      if (body.orgName !== undefined) {
        orgName = String(body.orgName).trim();
        if (orgName.length < 2 || orgName.length > 100) {
          throw new CollectorValidationError(
            'اسم الشركة أو المحل يجب أن يكون بين 2 و100 حرف.',
            'Organisation name must be between 2 and 100 characters.'
          );
        }
      }

      let responsibleName: string | undefined;
      if (body.responsibleName !== undefined) {
        responsibleName = String(body.responsibleName).trim();
        if (responsibleName.length < 2 || responsibleName.length > 80) {
          throw new CollectorValidationError(
            'اسم الشخص المسؤول يجب أن يكون بين 2 و80 حرفاً.',
            'Responsible person name must be between 2 and 80 characters.'
          );
        }
      }

      let address: string | undefined;
      if (body.address !== undefined) {
        address = String(body.address).trim();
        if (address.length < 4 || address.length > 240) {
          throw new CollectorValidationError(
            'أدخل عنواناً صالحاً (من 4 إلى 240 حرفاً).',
            'Address must be between 4 and 240 characters.'
          );
        }
      }

      const lat =
        typeof body.lat === 'number' && Number.isFinite(body.lat) && body.lat >= -90 && body.lat <= 90
          ? Number(body.lat.toFixed(6))
          : undefined;
      const lng =
        typeof body.lng === 'number' && Number.isFinite(body.lng) && body.lng >= -180 && body.lng <= 180
          ? Number(body.lng.toFixed(6))
          : undefined;

      if (address) {
        const locCheck = validateServiceLocation({
          addressText: address,
          lat: lat ?? req.collectorOrg!.lat,
          lng: lng ?? req.collectorOrg!.lng,
          lang: body.language === 'en' ? 'en' : 'ar',
        });
        if (!locCheck.ok) {
          res.status(400).json({ error: locCheck.error, code: 'OUTSIDE_SERVICE_AREA' });
          return;
        }
      }

      const org = updateCollectorOrgProfile(db, req.collectorOrg!, {
        orgName,
        kind: kindRaw as 'company' | 'shop' | undefined,
        responsibleName,
        commercialRegister:
          body.commercialRegister !== undefined
            ? String(body.commercialRegister ?? '').trim().slice(0, 60) || null
            : undefined,
        address,
        lat,
        lng,
        language: body.language === 'en' ? 'en' : body.language === 'ar' ? 'ar' : undefined,
      });
      res.json({ org });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not update organisation account.', logWriter);
    }
  });

  router.post(
    '/account/password',
    ...collectorGuard,
    changePasswordRateLimit,
    (req: CollectorAuthedRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const currentPassword = String(body.currentPassword ?? '');
        const newPassword = String(body.newPassword ?? '');
        const confirmPassword = String(body.confirmPassword ?? '');
        if (newPassword !== confirmPassword) {
          throw new CollectorValidationError(
            'كلمتا المرور الجديدتان غير متطابقتين.',
            'New passwords do not match.'
          );
        }
        if (!validateStrongPassword(newPassword).valid) {
          throw new CollectorValidationError(
            'كلمة المرور الجديدة يجب أن لا تقل عن 8 أحرف وتحتوي على رمز.',
            'New password must be at least 8 characters with at least one symbol.'
          );
        }
        changeCollectorPassword(
          db,
          req.user!.id,
          currentPassword,
          newPassword,
          req.sessionTokenHash
        );
        res.json({ ok: true });
      } catch (err) {
        sendRouteError(req, res, err, 'Could not change password.', logWriter);
      }
    }
  );

  router.delete('/account', ...collectorGuard, writeRateLimit, (req: CollectorAuthedRequest, res) => {
    try {
      deleteCollectorAccount(db, req.collectorOrg!);
      clearSessionCookie(req, res);
      res.json({ ok: true, deleted: true });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not delete account.', logWriter);
    }
  });

  router.post('/support', ...collectorGuard, writeRateLimit, (req: CollectorAuthedRequest, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const subject = String(body.subject ?? '').trim();
      const message = String(body.message ?? '').trim();
      if (subject.length < 3 || message.length < 5) {
        throw new CollectorValidationError(
          'أدخل عنوان الرسالة وتفاصيلها بشكل واضح.',
          'Please provide a clear subject and message.'
        );
      }
      const id = newId('sup');
      const now = new Date().toISOString();
      db.prepare(
        'INSERT INTO support_tickets (id, user_id, subject, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(id, req.user!.id, subject.slice(0, 140), message.slice(0, 2000), 'received', now);
      res.status(201).json({
        ticket: { id, subject, message, status: 'received', createdAt: now },
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not submit support ticket.', logWriter);
    }
  });

  return router;
}
