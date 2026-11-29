/**
 * Express Router for `/api/v1/business/*` — Restaurants & Shops (Business) section.
 *
 * Mounted cleanly in `server.ts` via `app.use('/api/v1/business', createBusinessRouter(...))`.
 * Reuses existing auth, session cookie, CSRF, rate-limit, idempotency, location, and error helpers.
 */

import { Router, type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  BUSINESS_ACTIVITY_TYPES,
  BUSINESS_PLANS,
  getRequiredPlanForFeature,
  hasBusinessFeature,
  type BusinessActivityType,
  type BusinessFeatureKey,
} from '../../../src/config/businessPlans.ts';
import {
  calculateProRataUpgradePiasters,
  type BusinessDisposalStatus,
} from '../../../src/lib/businessRules.ts';
import { validateStrongPassword } from '../../../src/lib/citizenRules.ts';
import { RATE_LIMITS } from '../../config/rateLimits.ts';
import { newId } from '../../db.ts';
import { getWalletBalancePiasters } from '../../ledger.ts';
import {
  requireIdempotencyKey,
  type IdempotentRequest,
} from '../../middleware/idempotency.ts';
import {
  createRateLimitMiddleware,
  getClientIp,
  type RateLimitStore,
} from '../../middleware/rateLimit.ts';
import type { LogWriter, RequestWithId } from '../../middleware/requestLogger.ts';
import { requireRole } from '../../middleware/security.ts';
import {
  getBranchByIdForBusiness,
  getBusinessByUserId,
  getDashboardSummary,
  getImpactByRequestIdForBusiness,
  getInvoiceByIdForBusiness,
  getInvoiceByRequestIdForBusiness,
  getMaterialPricesResponse,
  getMonthlyReportData,
  getRequestByIdForBusiness,
  listBranchesForBusiness,
  listBusinessWalletTransactions,
  listInvoicesPaginated,
  listRequestsPaginated,
  listSchedulesPaginated,
  type BusinessProfileDTO,
} from './queries.ts';
import {
  buildMonthlyReportCsv,
  cancelDisposalRequest,
  changeBusinessPassword,
  createBusinessBranch,
  createBusinessSchedule,
  createDisposalRequest,
  deleteBusinessAccount,
  deleteBusinessSchedule,
  estimateDisposalRequest,
  getDisposalTracking,
  registerBusiness,
  runDueBusinessSchedules,
  scheduleDowngradeOrCancel,
  simulateSubscriptionRenewal,
  subscribeToPlan,
  syncBusinessSubscriptionState,
  topupBusinessWallet,
  transitionDisposalRequest,
  updateBusinessBranch,
  updateBusinessScheduleStatus,
  upgradeProToPremium,
  withdrawBusinessWallet,
} from './service.ts';
import {
  BusinessValidationError,
  validateBranchInput,
  validateBusinessRegistration,
  validateBusinessTopupInput,
  validateBusinessWithdrawInput,
  validateDisposalItems,
  validateDisposalPhotos,
  validateMonthParam,
  validateScheduleInput,
  validateSubscriptionInput,
} from './validation.ts';

export interface BusinessAuthedRequest extends IdempotentRequest, RequestWithId {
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
  business?: BusinessProfileDTO;
}

export interface BusinessRouterDeps {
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
    req: BusinessAuthedRequest,
    res: Response,
    err: unknown,
    fallbackMessage: string,
    logWriter?: LogWriter
  ) => void;
}

export function createBusinessRouter(deps: BusinessRouterDeps): Router {
  const {
    db,
    isProdFn,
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

  const userKey = (req: Request) => (req as BusinessAuthedRequest).user?.id ?? null;
  const ipKey = (req: Request) => getClientIp(req);

  const registerRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.registerIp, keyFn: ipKey },
  ]);

  const disposalCreateRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.businessDisposalCreateUser, keyFn: userKey },
    { rule: RATE_LIMITS.businessDisposalCreateIp, keyFn: ipKey },
  ]);

  const subscriptionRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.businessSubscriptionUser, keyFn: userKey },
    { rule: RATE_LIMITS.businessSubscriptionIp, keyFn: ipKey },
  ]);

  const businessWriteRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.businessWriteUser, keyFn: userKey },
    { rule: RATE_LIMITS.businessWriteIp, keyFn: ipKey },
  ]);

  const walletTopupRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.walletTopupUser, keyFn: userKey },
    { rule: RATE_LIMITS.walletTopupIp, keyFn: ipKey },
  ]);

  const walletWithdrawRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.walletWithdrawUser, keyFn: userKey },
    { rule: RATE_LIMITS.walletWithdrawIp, keyFn: ipKey },
  ]);

  const changePasswordRateLimit = createRateLimitMiddleware(rateLimitStore, [
    { rule: RATE_LIMITS.changePasswordUser, keyFn: userKey },
    { rule: RATE_LIMITS.changePasswordIp, keyFn: ipKey },
  ]);

  /**
   * Loads the authenticated business profile (and syncs any due scheduled cancellation).
   */
  const attachBusiness: RequestHandler = (req: BusinessAuthedRequest, res: Response, next: NextFunction) => {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const rawBiz = getBusinessByUserId(db, userId);
    if (!rawBiz) {
      res.status(404).json({
        error: 'ملف النشاط التجاري غير موجود. | Business profile not found.',
        code: 'BUSINESS_PROFILE_NOT_FOUND',
      });
      return;
    }
    const biz = syncBusinessSubscriptionState(db, rawBiz.id) ?? rawBiz;
    req.business = biz;
    next();
  };

  /**
   * Enforces subscription plan feature flags strictly on the server (reads single config).
   */
  const requireFeature = (feature: BusinessFeatureKey): RequestHandler => {
    return (req: BusinessAuthedRequest, res: Response, next: NextFunction) => {
      const biz = req.business!;
      if (!hasBusinessFeature(biz.effectivePlanCode, feature)) {
        const requiredPlan = getRequiredPlanForFeature(feature);
        const planMeta = BUSINESS_PLANS[requiredPlan];
        res.status(403).json({
          error: `هذه الميزة متاحة في باقة ${planMeta.nameAr} أو أعلى. | This feature requires the ${planMeta.nameEn} plan.`,
          code: 'FEATURE_LOCKED',
          feature,
          requiredPlan,
          currentPlan: biz.effectivePlanCode,
        });
        return;
      }
      next();
    };
  };

  const guardBusiness: RequestHandler[] = [requireAuth, requireRole('business'), attachBusiness];

  // =========================================================================
  // 1. REGISTRATION (Public)
  // =========================================================================

  router.post('/register', registerRateLimit, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const input = validateBusinessRegistration((req.body ?? {}) as Record<string, unknown>);
      const locCheck = validateServiceLocation({
        addressText: input.address,
        governorate: input.governorate,
        countryCode: input.countryCode,
        lat: input.lat,
        lng: input.lng,
        lang: input.language,
      });
      if (!locCheck.ok) {
        res.status(400).json({ error: locCheck.error, code: 'OUTSIDE_SERVICE_AREA' });
        return;
      }

      const result = registerBusiness(db, input, createSession);
      setSessionCookie(req, res, result.token);

      res.status(201).json({
        token: result.token,
        user: mapUserRow(result.userRow),
        business: result.business,
        mainBranch: result.mainBranch,
        walletBalancePiasters: result.walletBalancePiasters,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not register business account.', logWriter);
    }
  });

  // =========================================================================
  // 2. PROFILE, PLANS, MATERIALS & DASHBOARD
  // =========================================================================

  router.get('/me', ...guardBusiness, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const biz = req.business!;
      const walletBalancePiasters = getWalletBalancePiasters(db, req.user!.id);
      const branches = listBranchesForBusiness(db, biz.id);
      res.json({
        user: req.user,
        business: biz,
        planConfig: BUSINESS_PLANS[biz.effectivePlanCode],
        plans: BUSINESS_PLANS,
        materials: getMaterialPricesResponse(db),
        branches,
        walletBalancePiasters,
        isDevMode: !isProdFn(),
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load business profile.', logWriter);
    }
  });

  router.get('/dashboard', ...guardBusiness, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const biz = req.business!;
      const walletBalancePiasters = getWalletBalancePiasters(db, req.user!.id);
      const summary = getDashboardSummary(db, biz, walletBalancePiasters);
      res.json({
        ...summary,
        materials: getMaterialPricesResponse(db),
        isDevMode: !isProdFn(),
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load business dashboard.', logWriter);
    }
  });

  // =========================================================================
  // 3. DISPOSAL REQUESTS (Estimate, Create, List, Detail, Cancel, Tracking, Dev Simulator)
  // =========================================================================

  router.post('/requests/estimate', ...guardBusiness, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const items = validateDisposalItems(req.body?.items);
      const estimate = estimateDisposalRequest(db, req.business!.id, req.user!.id, items);
      res.json(estimate);
    } catch (err) {
      sendRouteError(req, res, err, 'Could not estimate disposal request.', logWriter);
    }
  });

  router.post(
    '/requests',
    ...guardBusiness,
    disposalCreateRateLimit,
    requireIdempotencyKey,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const items = validateDisposalItems(req.body?.items);
        const photos = validateDisposalPhotos(req.body?.photos);
        const preferredWindow = String(req.body?.preferredWindow ?? '10:00 - 14:00').trim();
        const notes = String(req.body?.notes ?? '').trim();

        let branchId = String(req.body?.branchId ?? '').trim();
        if (!branchId) {
          const branches = listBranchesForBusiness(db, req.business!.id);
          const main = branches.find((b) => b.isMain) ?? branches[0];
          branchId = main?.id ?? '';
        }

        const result = createDisposalRequest(db, {
          businessId: req.business!.id,
          userId: req.user!.id,
          idempotencyKey: req.idempotencyKey!,
          branchId,
          items,
          photos,
          preferredWindow,
          notes,
          requestBody: req.body,
        });

        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not create disposal request.', logWriter);
      }
    }
  );

  router.get('/requests', ...guardBusiness, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const page = listRequestsPaginated(db, {
        businessId: req.business!.id,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        branchId: typeof req.query.branchId === 'string' ? req.query.branchId : undefined,
        limit: req.query.limit,
        cursor: req.query.cursor,
      });
      res.json({ requests: page.items, items: page.items, nextCursor: page.nextCursor });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load disposal requests.', logWriter);
    }
  });

  router.get('/requests/:id', ...guardBusiness, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const requestId = String(req.params.id);
      const request = getRequestByIdForBusiness(db, req.business!.id, requestId);
      if (!request) {
        res.status(404).json({ error: 'الطلب غير موجود. | Disposal request not found.', code: 'NOT_FOUND' });
        return;
      }
      const invoice = getInvoiceByRequestIdForBusiness(db, req.business!.id, requestId);
      const impactReceipt = getImpactByRequestIdForBusiness(db, req.business!.id, requestId);
      res.json({
        request,
        invoice,
        impactReceipt,
        trackingEnabled: hasBusinessFeature(req.business!.effectivePlanCode, 'basicTracking'),
        isDevMode: !isProdFn(),
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load disposal request details.', logWriter);
    }
  });

  router.post(
    '/requests/:id/cancel',
    ...guardBusiness,
    businessWriteRateLimit,
    requireIdempotencyKey,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const result = cancelDisposalRequest(db, {
          businessId: req.business!.id,
          userId: req.user!.id,
          requestId: String(req.params.id),
          idempotencyKey: req.idempotencyKey!,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not cancel disposal request.', logWriter);
      }
    }
  );

  router.get('/requests/:id/tracking', ...guardBusiness, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const tracking = getDisposalTracking(db, req.business!, String(req.params.id));
      res.json(tracking);
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load tracking data.', logWriter);
    }
  });

  // TODO: Remove this dev-only collector simulator route when the Collectors app section is built.
  router.post(
    '/requests/:id/simulate-transition',
    ...guardBusiness,
    businessWriteRateLimit,
    (req: BusinessAuthedRequest, res: Response) => {
      if (isProdFn()) {
        res.status(403).json({
          error: 'محاكي المندوب معطل في بيئة الإنتاج. | Collector simulator is disabled in production.',
          code: 'SIMULATOR_DISABLED_IN_PRODUCTION',
        });
        return;
      }
      try {
        const rawTarget = String(req.body?.targetStatus ?? '').trim() as Exclude<
          BusinessDisposalStatus,
          'requested'
        >;
        if (!['confirmed', 'collected', 'completed', 'cancelled'].includes(rawTarget)) {
          throw new BusinessValidationError(
            'حالة الانتقال المطلوبة غير صالحة.',
            'Invalid targetStatus (expected confirmed, collected, completed, or cancelled).'
          );
        }

        const actualItems =
          req.body?.actualItems !== undefined
            ? validateDisposalItems(req.body.actualItems)
            : undefined;

        const result = transitionDisposalRequest(db, {
          businessId: req.business!.id,
          requestId: String(req.params.id),
          targetStatus: rawTarget,
          actualItems,
        });

        res.json(result);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not simulate collector transition.', logWriter);
      }
    }
  );

  // =========================================================================
  // 4. SUBSCRIPTIONS (Plans, Subscribe, Pro->Premium Upgrade, Downgrade/Cancel, Dev Renewal)
  // =========================================================================

  router.get('/subscription', ...guardBusiness, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const biz = req.business!;
      const upgradePreview =
        biz.effectivePlanCode === 'pro'
          ? calculateProRataUpgradePiasters({
              currentPlan: 'pro',
              targetPlan: 'premium',
              startedAtIso: biz.subscriptionStartedAt,
              renewsAtIso: biz.renewsAt,
            })
          : null;

      res.json({
        business: biz,
        plans: BUSINESS_PLANS,
        upgradePreview,
        walletBalancePiasters: getWalletBalancePiasters(db, req.user!.id),
        isDevMode: !isProdFn(),
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load subscription details.', logWriter);
    }
  });

  router.post(
    '/subscription/subscribe',
    ...guardBusiness,
    subscriptionRateLimit,
    requireIdempotencyKey,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const { planCode, paymentSource } = validateSubscriptionInput(
          (req.body ?? {}) as Record<string, unknown>
        );
        const result = subscribeToPlan(db, {
          businessId: req.business!.id,
          userId: req.user!.id,
          planCode,
          paymentSource,
          idempotencyKey: req.idempotencyKey!,
          requestBody: req.body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not activate subscription.', logWriter);
      }
    }
  );

  router.post(
    '/subscription/upgrade',
    ...guardBusiness,
    subscriptionRateLimit,
    requireIdempotencyKey,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const paymentSource = req.body?.paymentSource === 'test_card' ? 'test_card' : 'wallet';
        const result = upgradeProToPremium(db, {
          businessId: req.business!.id,
          userId: req.user!.id,
          paymentSource,
          idempotencyKey: req.idempotencyKey!,
          requestBody: req.body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not upgrade subscription.', logWriter);
      }
    }
  );

  router.post(
    '/subscription/cancel',
    ...guardBusiness,
    subscriptionRateLimit,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const targetPlan = req.body?.targetPlan === 'pro' ? 'pro' : 'none';
        const updated = scheduleDowngradeOrCancel(db, {
          businessId: req.business!.id,
          targetPlan,
        });
        res.json({ business: updated });
      } catch (err) {
        sendRouteError(req, res, err, 'Could not schedule subscription change.', logWriter);
      }
    }
  );

  // Dev-only renewal trigger for testing renewal, cancellation expiry, and lapse behavior
  router.post(
    '/subscription/simulate-renewal',
    ...guardBusiness,
    subscriptionRateLimit,
    (req: BusinessAuthedRequest, res: Response) => {
      if (isProdFn()) {
        res.status(403).json({
          error: 'محاكي التجديد معطل في بيئة الإنتاج. | Renewal simulator is disabled in production.',
          code: 'SIMULATOR_DISABLED_IN_PRODUCTION',
        });
        return;
      }
      try {
        const result = simulateSubscriptionRenewal(db, req.business!.id);
        res.json(result);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not simulate renewal.', logWriter);
      }
    }
  );

  // =========================================================================
  // 5. RECURRING SCHEDULES (Pro & Premium)
  // =========================================================================

  router.get(
    '/schedules',
    ...guardBusiness,
    requireFeature('recurringSchedule'),
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const page = listSchedulesPaginated(db, {
          businessId: req.business!.id,
          limit: req.query.limit,
          cursor: req.query.cursor,
        });
        res.json({
          schedules: page.items,
          items: page.items,
          nextCursor: page.nextCursor,
          isDevMode: !isProdFn(),
        });
      } catch (err) {
        sendRouteError(req, res, err, 'Could not load schedules.', logWriter);
      }
    }
  );

  router.post(
    '/schedules',
    ...guardBusiness,
    requireFeature('recurringSchedule'),
    businessWriteRateLimit,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const input = validateScheduleInput((req.body ?? {}) as Record<string, unknown>);
        const schedule = createBusinessSchedule(db, req.business!, input);
        res.status(201).json({ schedule });
      } catch (err) {
        sendRouteError(req, res, err, 'Could not create recurring schedule.', logWriter);
      }
    }
  );

  router.patch(
    '/schedules/:id',
    ...guardBusiness,
    requireFeature('recurringSchedule'),
    businessWriteRateLimit,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const status = req.body?.status === 'paused' ? 'paused' : 'active';
        const schedule = updateBusinessScheduleStatus(
          db,
          req.business!.id,
          String(req.params.id),
          status
        );
        res.json({ schedule });
      } catch (err) {
        sendRouteError(req, res, err, 'Could not update schedule.', logWriter);
      }
    }
  );

  router.delete(
    '/schedules/:id',
    ...guardBusiness,
    requireFeature('recurringSchedule'),
    businessWriteRateLimit,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        deleteBusinessSchedule(db, req.business!.id, String(req.params.id));
        res.json({ ok: true });
      } catch (err) {
        sendRouteError(req, res, err, 'Could not delete schedule.', logWriter);
      }
    }
  );

  // Dev-only manual schedule trigger so testers can generate recurring pickups on demand
  router.post(
    '/schedules/run-now',
    ...guardBusiness,
    requireFeature('recurringSchedule'),
    businessWriteRateLimit,
    (req: BusinessAuthedRequest, res: Response) => {
      if (isProdFn()) {
        res.status(403).json({
          error: 'التشغيل الفوري للجدولة معطل في بيئة الإنتاج. | Manual schedule trigger is disabled in production.',
          code: 'SIMULATOR_DISABLED_IN_PRODUCTION',
        });
        return;
      }
      try {
        const result = runDueBusinessSchedules(db, {
          businessId: req.business!.id,
          force: true,
        });
        res.json(result);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not run schedules.', logWriter);
      }
    }
  );

  // =========================================================================
  // 6. INVOICES & HISTORY (Pro & Premium)
  // =========================================================================

  router.get(
    '/invoices',
    ...guardBusiness,
    requireFeature('invoicesHistory'),
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const page = listInvoicesPaginated(db, {
          businessId: req.business!.id,
          month: typeof req.query.month === 'string' ? req.query.month : undefined,
          limit: req.query.limit,
          cursor: req.query.cursor,
        });
        res.json({ invoices: page.items, items: page.items, nextCursor: page.nextCursor });
      } catch (err) {
        sendRouteError(req, res, err, 'Could not load invoices.', logWriter);
      }
    }
  );

  router.get(
    '/invoices/:id',
    ...guardBusiness,
    requireFeature('invoicesHistory'),
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const invoice = getInvoiceByIdForBusiness(db, req.business!.id, String(req.params.id));
        if (!invoice) {
          res.status(404).json({ error: 'الفاتورة غير موجودة. | Invoice not found.', code: 'NOT_FOUND' });
          return;
        }
        const impactReceipt = getImpactByRequestIdForBusiness(db, req.business!.id, invoice.requestId);
        res.json({ invoice, impactReceipt });
      } catch (err) {
        sendRouteError(req, res, err, 'Could not load invoice.', logWriter);
      }
    }
  );

  // =========================================================================
  // 7. MONTHLY REPORTS & UTF-8 BOM CSV EXPORT (Premium only, NEVER cached)
  // =========================================================================

  router.get(
    '/reports/monthly',
    ...guardBusiness,
    requireFeature('monthlyReport'),
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const month = validateMonthParam(req.query.month);
        const report = getMonthlyReportData(db, req.business!, month);
        res.setHeader('Cache-Control', 'no-store');
        res.json(report);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not generate monthly report.', logWriter);
      }
    }
  );

  router.get(
    '/reports/monthly.csv',
    ...guardBusiness,
    requireFeature('monthlyReport'),
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const month = validateMonthParam(req.query.month);
        const { filename, csv } = buildMonthlyReportCsv(db, req.business!, month);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Cache-Control', 'no-store');
        res.status(200).send(csv);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not export monthly CSV.', logWriter);
      }
    }
  );

  // =========================================================================
  // 8. BRANCHES (Read all for main branch selection; Add/Edit/Deactivate Premium only, max 5)
  // =========================================================================

  router.get('/branches', ...guardBusiness, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const branches = listBranchesForBusiness(db, req.business!.id);
      const maxBranches = BUSINESS_PLANS[req.business!.effectivePlanCode].maxBranches;
      res.json({
        branches,
        maxBranches,
        canManageMultiple: hasBusinessFeature(req.business!.effectivePlanCode, 'multiBranch'),
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load branches.', logWriter);
    }
  });

  router.get('/branches/:id', ...guardBusiness, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const branch = getBranchByIdForBusiness(db, req.business!.id, String(req.params.id));
      if (!branch) {
        res.status(404).json({ error: 'الفرع غير موجود. | Branch not found.', code: 'NOT_FOUND' });
        return;
      }
      res.json({ branch });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load branch.', logWriter);
    }
  });

  router.post(
    '/branches',
    ...guardBusiness,
    requireFeature('multiBranch'),
    businessWriteRateLimit,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const input = validateBranchInput((req.body ?? {}) as Record<string, unknown>);
        const locCheck = validateServiceLocation({
          addressText: input.address,
          governorate: input.governorate,
          countryCode: input.countryCode,
          lat: input.lat,
          lng: input.lng,
          lang: req.user?.language === 'en' ? 'en' : 'ar',
        });
        if (!locCheck.ok) {
          res.status(400).json({ error: locCheck.error, code: 'OUTSIDE_SERVICE_AREA' });
          return;
        }
        const branch = createBusinessBranch(db, req.business!, input);
        res.status(201).json({ branch });
      } catch (err) {
        sendRouteError(req, res, err, 'Could not create branch.', logWriter);
      }
    }
  );

  router.patch(
    '/branches/:id',
    ...guardBusiness,
    requireFeature('multiBranch'),
    businessWriteRateLimit,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const patch: Partial<ReturnType<typeof validateBranchInput>> & { active?: boolean } = {};
        if (body.name !== undefined || body.address !== undefined) {
          const existing = getBranchByIdForBusiness(db, req.business!.id, String(req.params.id));
          if (!existing) {
            res.status(404).json({ error: 'الفرع غير موجود. | Branch not found.', code: 'NOT_FOUND' });
            return;
          }
          const validated = validateBranchInput({
            name: body.name ?? existing.name,
            address: body.address ?? existing.address,
            lat: body.lat !== undefined ? body.lat : existing.lat,
            lng: body.lng !== undefined ? body.lng : existing.lng,
            workingHours: body.workingHours ?? existing.workingHours,
            governorate: body.governorate,
            countryCode: body.countryCode,
          });
          Object.assign(patch, validated);
        }
        if (typeof body.workingHours === 'string') {
          patch.workingHours = body.workingHours.trim().slice(0, 80) || '09:00 - 22:00';
        }
        if (typeof body.active === 'boolean') {
          patch.active = body.active;
        }

        const branch = updateBusinessBranch(db, req.business!.id, String(req.params.id), patch);
        res.json({ branch });
      } catch (err) {
        sendRouteError(req, res, err, 'Could not update branch.', logWriter);
      }
    }
  );

  // =========================================================================
  // 9. BUSINESS WALLET (Append-only ledger, min 30 EGP top-up, 0.5% withdrawal)
  // =========================================================================

  router.get('/wallet', ...guardBusiness, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const balancePiasters = getWalletBalancePiasters(db, req.user!.id);
      const page = listBusinessWalletTransactions(db, {
        userId: req.user!.id,
        limit: req.query.limit,
        cursor: req.query.cursor,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        balancePiasters,
        transactions: page.items,
        items: page.items,
        nextCursor: page.nextCursor,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not load business wallet.', logWriter);
    }
  });

  router.post(
    '/wallet/topup',
    ...guardBusiness,
    walletTopupRateLimit,
    requireIdempotencyKey,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const { amountPiasters, method } = validateBusinessTopupInput(
          (req.body ?? {}) as Record<string, unknown>
        );
        const result = topupBusinessWallet(db, {
          userId: req.user!.id,
          amountPiasters,
          method,
          idempotencyKey: req.idempotencyKey!,
          requestBody: req.body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not top up wallet.', logWriter);
      }
    }
  );

  router.post(
    '/wallet/withdraw',
    ...guardBusiness,
    walletWithdrawRateLimit,
    requireIdempotencyKey,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const { amountPiasters, method } = validateBusinessWithdrawInput(
          (req.body ?? {}) as Record<string, unknown>
        );
        const result = withdrawBusinessWallet(db, {
          userId: req.user!.id,
          amountPiasters,
          method,
          idempotencyKey: req.idempotencyKey!,
          requestBody: req.body,
        });
        res.status(result.status).json(result.body);
      } catch (err) {
        sendRouteError(req, res, err, 'Could not withdraw funds.', logWriter);
      }
    }
  );

  // =========================================================================
  // 10. ACCOUNT SETTINGS, PASSWORD, DELETE ACCOUNT & SUPPORT
  // =========================================================================

  router.patch('/account', ...guardBusiness, businessWriteRateLimit, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const biz = req.business!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const businessName =
        body.businessName !== undefined ? String(body.businessName).trim() : biz.businessName;
      if (businessName.length < 2 || businessName.length > 100) {
        throw new BusinessValidationError(
          'اسم النشاط يجب أن يكون من 2 إلى 100 حرف.',
          'Business name must be 2–100 characters.'
        );
      }

      const responsibleName =
        body.responsibleName !== undefined
          ? String(body.responsibleName).trim()
          : biz.responsibleName;
      if (responsibleName.length < 2 || responsibleName.length > 80) {
        throw new BusinessValidationError(
          'اسم المسؤول يجب أن يكون من 2 إلى 80 حرفاً.',
          'Responsible name must be 2–80 characters.'
        );
      }

      const rawActivity =
        body.activityType !== undefined ? String(body.activityType).trim().toLowerCase() : biz.activityType;
      if (!BUSINESS_ACTIVITY_TYPES.includes(rawActivity as BusinessActivityType)) {
        throw new BusinessValidationError('نوع النشاط غير صالح.', 'Invalid business activity type.');
      }

      const commercialRegister =
        body.commercialRegister !== undefined
          ? String(body.commercialRegister).trim().slice(0, 60) || null
          : biz.commercialRegister;

      const language =
        body.language === 'en' ? 'en' : body.language === 'ar' ? 'ar' : req.user!.language;

      const now = new Date().toISOString();
      db.prepare(`
        UPDATE businesses
        SET business_name = ?, activity_type = ?, responsible_name = ?, commercial_register = ?, updated_at = ?
        WHERE id = ?
      `).run(businessName, rawActivity, responsibleName, commercialRegister, now, biz.id);

      db.prepare('UPDATE users SET language = ? WHERE id = ?').run(language, req.user!.id);

      res.json({
        business: getBusinessByUserId(db, req.user!.id),
        language,
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not update account settings.', logWriter);
    }
  });

  router.post(
    '/account/password',
    ...guardBusiness,
    changePasswordRateLimit,
    (req: BusinessAuthedRequest, res: Response) => {
      try {
        const currentPassword = String(req.body?.currentPassword ?? '');
        const newPassword = String(req.body?.newPassword ?? '');
        const confirmPassword = String(req.body?.confirmPassword ?? newPassword);

        const check = validateStrongPassword(newPassword);
        if (!check.valid) {
          throw new BusinessValidationError(
            'كلمة المرور الجديدة ضعيفة (8 أحرف على الأقل وتحتوي على رمز خاص).',
            'New password must be at least 8 characters and include a symbol.'
          );
        }
        if (newPassword !== confirmPassword) {
          throw new BusinessValidationError(
            'كلمتا المرور غير متطابقتين.',
            'Passwords do not match.'
          );
        }

        changeBusinessPassword(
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

  router.delete('/account', ...guardBusiness, businessWriteRateLimit, (req: BusinessAuthedRequest, res: Response) => {
    try {
      deleteBusinessAccount(db, req.user!.id, req.business!.id);
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not delete business account.', logWriter);
    }
  });

  router.post('/support', ...guardBusiness, businessWriteRateLimit, (req: BusinessAuthedRequest, res: Response) => {
    try {
      const subject = String(req.body?.subject ?? '').trim();
      const message = String(req.body?.message ?? '').trim();
      if (subject.length < 3 || message.length < 6) {
        throw new BusinessValidationError(
          'يرجى كتابة العنوان والتفاصيل بشكل واضح.',
          'Please fill in both subject and message.'
        );
      }
      const id = newId('sup');
      const now = new Date().toISOString();
      db.prepare(
        'INSERT INTO support_tickets (id, user_id, subject, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(id, req.user!.id, subject.slice(0, 140), message.slice(0, 2000), 'received', now);
      res.status(201).json({
        ticket: { id, subject: subject.slice(0, 140), message: message.slice(0, 2000), status: 'received', createdAt: now },
      });
    } catch (err) {
      sendRouteError(req, res, err, 'Could not submit support request.', logWriter);
    }
  });

  return router;
}
