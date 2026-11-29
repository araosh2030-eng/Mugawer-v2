/**
 * Core business logic & transactional services for the Restaurants & Shops (Business) module.
 *
 * All money operations use integer piasters via `appendWalletLedgerEntry` inside
 * atomic SQLite `BEGIN IMMEDIATE` transactions (or `runIdempotentTransaction`).
 */

import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  BUSINESS_MATERIALS,
  BUSINESS_PER_REQUEST_FEE_PIASTERS,
  BUSINESS_PLANS,
  hasBusinessFeature,
  type BusinessPlanCode,
} from '../../../src/config/businessPlans.ts';
import {
  addOneMonthIso,
  buildUtf8BomCsv,
  calculateBusinessDisposalTotals,
  calculateBusinessEnvironmentalImpact,
  calculateProRataUpgradePiasters,
  computeSchedulePeriodKey,
  generateDeterministicTrackingPoints,
  isValidBusinessTransition,
  type BusinessDisposalLineInput,
  type BusinessDisposalStatus,
} from '../../../src/lib/businessRules.ts';
import { calculateWithdrawalPiasters } from '../../../src/lib/citizenRules.ts';
import { formatEgp } from '../../../src/lib/money.ts';
import { hashPassword, newId, runInTransaction, verifyPassword } from '../../db.ts';
import { appendWalletLedgerEntry, getWalletBalancePiasters } from '../../ledger.ts';
import { runIdempotentTransaction } from '../../middleware/idempotency.ts';
import {
  getBranchByIdForBusiness,
  getBusinessById,
  getBusinessByUserId,
  getCatalogPriceMap,
  getImpactByRequestIdForBusiness,
  getInvoiceByRequestIdForBusiness,
  getMonthlyReportData,
  getRequestByIdForBusiness,
  getScheduleByIdForBusiness,
  getTrackingPointsCapped,
  listBranchesForBusiness,
  type BusinessBranchDTO,
  type BusinessDisposalRequestDTO,
  type BusinessImpactReceiptDTO,
  type BusinessInvoiceDTO,
  type BusinessProfileDTO,
  type BusinessScheduleDTO,
  type DisposalStatusStep,
} from './queries.ts';
import { transitionBusinessDisposal } from '../collectionTransition.ts';
import type {
  ValidatedBranchInput,
  ValidatedBusinessRegistration,
  ValidatedDisposalItemInput,
  ValidatedScheduleInput,
} from './validation.ts';

function serviceError(
  statusCode: number,
  messageAr: string,
  messageEn: string,
  code: string,
  extra?: Record<string, unknown>
): Error & { statusCode: number; code: string } {
  return Object.assign(new Error(`${messageAr} | ${messageEn}`), {
    statusCode,
    code,
    ...(extra ?? {}),
  });
}

const DEMO_COLLECTORS = [
  { nameAr: 'أحمد محمود', nameEn: 'Ahmed Mahmoud', phoneMasked: '010••••4821' },
  { nameAr: 'كريم حسن', nameEn: 'Karim Hassan', phoneMasked: '011••••7394' },
  { nameAr: 'محمود سعيد', nameEn: 'Mahmoud Saeed', phoneMasked: '012••••2158' },
] as const;

function pickDemoCollector(requestId: string) {
  let sum = 0;
  for (let i = 0; i < requestId.length; i += 1) {
    sum = (sum + requestId.charCodeAt(i)) % 997;
  }
  return DEMO_COLLECTORS[sum % DEMO_COLLECTORS.length];
}

function buildLineInputs(
  conn: DatabaseSync,
  items: ReadonlyArray<ValidatedDisposalItemInput>
): BusinessDisposalLineInput[] {
  const priceMap = getCatalogPriceMap(conn);
  return items.map((item) => {
    const meta = BUSINESS_MATERIALS[item.material];
    const unitPricePiasters = priceMap.get(meta.catalogItemId) ?? 500;
    return {
      material: item.material,
      unit: item.unit,
      quantity: item.quantity,
      unitPricePiasters,
    };
  });
}

/**
 * Enforces branch freeze/unfreeze limits whenever a business's plan changes.
 * Excess non-main branches are FROZEN (never deleted so history stays intact).
 */
export function enforceBranchLimitsForPlan(
  conn: DatabaseSync,
  businessId: string,
  planCode: BusinessPlanCode
): void {
  const maxBranches = BUSINESS_PLANS[planCode].maxBranches;
  const now = new Date().toISOString();
  const branches = conn
    .prepare(`
      SELECT id, is_main, active, frozen
      FROM business_branches
      WHERE business_id = ? AND active = 1
      ORDER BY is_main DESC, created_at ASC
    `)
    .all(businessId) as Array<{ id: string; is_main: number; active: number; frozen: number }>;

  branches.forEach((b, idx) => {
    const shouldFreeze = idx >= maxBranches ? 1 : 0;
    if (Number(b.frozen) !== shouldFreeze) {
      conn
        .prepare('UPDATE business_branches SET frozen = ?, updated_at = ? WHERE id = ?')
        .run(shouldFreeze, now, b.id);
    }
  });
}

/**
 * Checks if a scheduled cancellation/downgrade period has elapsed and applies it cleanly.
 */
export function syncBusinessSubscriptionState(
  conn: DatabaseSync,
  businessId: string,
  nowDate = new Date()
): BusinessProfileDTO | null {
  const biz = getBusinessById(conn, businessId);
  if (!biz) return null;

  if (
    biz.subscriptionStatus === 'cancelling' &&
    biz.renewsAt &&
    Date.parse(biz.renewsAt) <= nowDate.getTime()
  ) {
    const nowIso = nowDate.toISOString();
    const targetPlan: BusinessPlanCode = biz.pendingPlanCode ?? 'none';

    if (targetPlan === 'none') {
      conn
        .prepare(`
          UPDATE businesses
          SET plan_code = 'none', subscription_status = 'none', pending_plan_code = NULL,
              renews_at = NULL, updated_at = ?
          WHERE id = ?
        `)
        .run(nowIso, businessId);
      conn
        .prepare(
          "UPDATE business_schedules SET status = 'paused', updated_at = ? WHERE business_id = ? AND status = 'active'"
        )
        .run(nowIso, businessId);
      enforceBranchLimitsForPlan(conn, businessId, 'none');
    } else {
      conn
        .prepare(`
          UPDATE businesses
          SET plan_code = ?, subscription_status = 'active', pending_plan_code = NULL,
              subscription_started_at = ?, renews_at = ?, updated_at = ?
          WHERE id = ?
        `)
        .run(targetPlan, nowIso, addOneMonthIso(nowDate), nowIso, businessId);
      enforceBranchLimitsForPlan(conn, businessId, targetPlan);
    }
    return getBusinessById(conn, businessId);
  }

  return biz;
}

/**
 * Registers a new business user + business profile + main branch + zero-balance wallet in ONE transaction.
 */
export function registerBusiness(
  conn: DatabaseSync,
  input: ValidatedBusinessRegistration,
  createSessionFn: (userId: string) => string
): {
  token: string;
  userRow: Record<string, unknown>;
  business: BusinessProfileDTO;
  mainBranch: BusinessBranchDTO;
  walletBalancePiasters: number;
} {
  return runInTransaction(() => {
    const existingMobile = conn
      .prepare('SELECT id FROM users WHERE mobile = ?')
      .get(input.mobile);
    if (existingMobile) {
      throw serviceError(
        409,
        'رقم الموبايل مسجل بالفعل في مُجاور.',
        'Mobile number is already registered.',
        'MOBILE_TAKEN'
      );
    }

    const existingUsername = conn
      .prepare('SELECT id FROM users WHERE LOWER(username) = ?')
      .get(input.username);
    if (existingUsername) {
      throw serviceError(
        409,
        'اسم المستخدم محجوز بالفعل.',
        'Username is already taken.',
        'USERNAME_TAKEN'
      );
    }

    if (input.email) {
      const existingEmail = conn
        .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
        .get(input.email);
      if (existingEmail) {
        throw serviceError(
          409,
          'البريد الإلكتروني مسجل بالفعل.',
          'Email is already registered.',
          'EMAIL_TAKEN'
        );
      }
    }

    const now = new Date().toISOString();
    const userId = newId('usr');
    const businessId = newId('biz');
    const branchId = newId('brn');
    const nameParts = input.responsibleName.split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] ?? input.businessName;
    const secondName = nameParts.slice(1).join(' ') || input.businessName;

    conn
      .prepare(`
        INSERT INTO users
        (id, first_name, second_name, mobile, email, username, password_hash, role, lat, lng, address, language, photo, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'business', ?, ?, ?, ?, '', ?)
      `)
      .run(
        userId,
        firstName,
        secondName,
        input.mobile,
        input.email,
        input.username,
        hashPassword(input.password),
        input.lat,
        input.lng,
        input.address,
        input.language,
        now
      );

    conn
      .prepare(`
        INSERT INTO businesses
        (id, user_id, business_name, activity_type, responsible_name, commercial_register, free_trial_used, plan_code, subscription_status, pending_plan_code, subscription_started_at, renews_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, 'none', 'none', NULL, NULL, NULL, ?, ?)
      `)
      .run(
        businessId,
        userId,
        input.businessName,
        input.activityType,
        input.responsibleName,
        input.commercialRegister,
        now,
        now
      );

    const mainBranchName = input.language === 'en' ? 'Main Branch' : 'الفرع الرئيسي';
    conn
      .prepare(`
        INSERT INTO business_branches
        (id, business_id, name, address, lat, lng, working_hours, is_main, active, frozen, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, '09:00 - 22:00', 1, 1, 0, ?, ?)
      `)
      .run(branchId, businessId, mainBranchName, input.address, input.lat, input.lng, now, now);

    conn
      .prepare('INSERT INTO wallets (user_id, balance_piasters, updated_at) VALUES (?, 0, ?)')
      .run(userId, now);

    const token = createSessionFn(userId);
    const userRow = conn.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<
      string,
      unknown
    >;
    const business = getBusinessById(conn, businessId)!;
    const mainBranch = getBranchByIdForBusiness(conn, businessId, branchId)!;

    return {
      token,
      userRow,
      business,
      mainBranch,
      walletBalancePiasters: 0,
    };
  }, conn);
}

/**
 * Server-side price & fee preview for a disposal request (used before submit).
 */
export function estimateDisposalRequest(
  conn: DatabaseSync,
  businessId: string,
  userId: string,
  items: ReadonlyArray<ValidatedDisposalItemInput>
) {
  const biz = syncBusinessSubscriptionState(conn, businessId);
  if (!biz) {
    throw serviceError(404, 'حساب النشاط غير موجود.', 'Business profile not found.', 'NOT_FOUND');
  }
  const lineInputs = buildLineInputs(conn, items);
  const totals = calculateBusinessDisposalTotals(lineInputs);
  const walletBalancePiasters = getWalletBalancePiasters(conn, userId);

  const isSubscriber = biz.effectivePlanCode === 'pro' || biz.effectivePlanCode === 'premium';
  const willUseFreeTrial = !isSubscriber && !biz.freeTrialUsed;
  const feePiasters = isSubscriber || willUseFreeTrial ? 0 : BUSINESS_PER_REQUEST_FEE_PIASTERS;
  const canAffordFee = walletBalancePiasters >= feePiasters;

  return {
    lines: totals.lines,
    estimatedValuePiasters: totals.totalValuePiasters,
    totalWeightKg: totals.totalWeightKg,
    feePiasters,
    willUseFreeTrial,
    isPriority: biz.effectivePlanCode === 'premium',
    walletBalancePiasters,
    canAffordFee,
    shortfallPiasters: canAffordFee ? 0 : feePiasters - walletBalancePiasters,
  };
}

/**
 * Creates a business disposal request atomically inside `runIdempotentTransaction`.
 * Strictly enforces:
 * - First request free ONCE per business (serialized via BEGIN IMMEDIATE + WHERE free_trial_used = 0)
 * - Subscribers (Pro/Premium) pay 0 fee; Premium sets is_priority = 1
 * - Non-subscribers after free trial pay 1000 piasters (10 EGP) via append-only wallet ledger
 * - Wallet < 1000 piasters blocks the request with 400 INSUFFICIENT_BALANCE
 */
export function createDisposalRequest(
  conn: DatabaseSync,
  params: {
    businessId: string;
    userId: string;
    idempotencyKey: string;
    branchId: string;
    items: ReadonlyArray<ValidatedDisposalItemInput>;
    photos: string[];
    preferredWindow: string;
    notes: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.userId,
      route: 'POST /api/v1/business/requests',
      requestBody: params.requestBody,
    },
    () => {
      const biz = syncBusinessSubscriptionState(conn, params.businessId);
      if (!biz) {
        throw serviceError(404, 'حساب النشاط غير موجود.', 'Business profile not found.', 'NOT_FOUND');
      }

      const branch = getBranchByIdForBusiness(conn, params.businessId, params.branchId);
      if (!branch) {
        throw serviceError(404, 'الفرع غير موجود.', 'Branch not found.', 'BRANCH_NOT_FOUND');
      }
      if (!branch.active || branch.frozen) {
        throw serviceError(
          400,
          'هذا الفرع غير نشط أو مجمد حالياً. اختر الفرع الرئيسي أو قم بترقية الباقة.',
          'This branch is inactive or frozen. Choose your main branch or upgrade your plan.',
          'BRANCH_INACTIVE'
        );
      }

      const lineInputs = buildLineInputs(conn, params.items);
      const totals = calculateBusinessDisposalTotals(lineInputs);
      const now = new Date().toISOString();
      const requestId = newId('breq');

      const isSubscriber = biz.effectivePlanCode === 'pro' || biz.effectivePlanCode === 'premium';
      const isPriority = biz.effectivePlanCode === 'premium' ? 1 : 0;

      let feePiasters = 0;
      let usedFreeTrial = 0;

      if (!isSubscriber) {
        // Atomic first-request-free claim inside BEGIN IMMEDIATE transaction
        const claim = conn
          .prepare(
            'UPDATE businesses SET free_trial_used = 1, updated_at = ? WHERE id = ? AND free_trial_used = 0'
          )
          .run(now, params.businessId);

        if (claim.changes === 1) {
          feePiasters = 0;
          usedFreeTrial = 1;
        } else {
          feePiasters = BUSINESS_PER_REQUEST_FEE_PIASTERS;
          // Debit 10 EGP (1000 piasters) from wallet ledger — throws 400 INSUFFICIENT_BALANCE if wallet < 1000
          const avail = getWalletBalancePiasters(conn, params.userId);
          if (avail < feePiasters) {
            throw serviceError(
              400,
              `رصيد المحفظة غير كافٍ لدفع رسوم الطلب (${formatEgp(feePiasters)} ج.م). المتاح ${formatEgp(avail)} ج.م. اشحن محفظتك بحد أدنى 30 ج.م أو اشترك في باقة برو.`,
              `Insufficient wallet balance for the ${formatEgp(feePiasters)} EGP request fee (available ${formatEgp(avail)} EGP). Top up at least 30 EGP or subscribe to Pro.`,
              'INSUFFICIENT_BALANCE'
            );
          }

          appendWalletLedgerEntry(conn, {
            userId: params.userId,
            type: 'disposal_fee',
            amountPiasters: -feePiasters,
            commissionPiasters: 0,
            netAmountPiasters: -feePiasters,
            method: 'wallet',
            status: 'completed',
            note: `Disposal request fee (${requestId})`,
            reference: requestId,
            idempotencyKey: params.idempotencyKey,
            createdAt: now,
          });
        }
      }

      const history: DisposalStatusStep[] = [{ status: 'requested', at: now }];
      conn
        .prepare(`
          INSERT INTO business_disposal_requests
          (id, business_id, branch_id, branch_name_snapshot, branch_address_snapshot, branch_lat, branch_lng,
           items_json, actual_items_json, photos_json, preferred_window, notes, status, status_history_json,
           is_priority, fee_piasters, used_free_trial, fee_refunded, estimated_value_piasters, actual_value_piasters,
           schedule_id, schedule_period_key, collector_name, collector_phone_masked, tracking_started_at,
           created_at, confirmed_at, collected_at, completed_at, cancelled_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 'requested', ?, ?, ?, ?, 0, ?, NULL, NULL, NULL, NULL, NULL, NULL, ?, NULL, NULL, NULL, NULL)
        `)
        .run(
          requestId,
          params.businessId,
          branch.id,
          branch.name,
          branch.address,
          branch.lat,
          branch.lng,
          JSON.stringify(totals.lines),
          JSON.stringify(params.photos),
          params.preferredWindow.slice(0, 80) || '10:00 - 14:00',
          params.notes.slice(0, 500),
          JSON.stringify(history),
          isPriority,
          feePiasters,
          usedFreeTrial,
          totals.totalValuePiasters,
          now
        );

      const created = getRequestByIdForBusiness(conn, params.businessId, requestId)!;
      return {
        status: 201,
        body: {
          request: created,
          walletBalancePiasters: getWalletBalancePiasters(conn, params.userId),
          freeTrialUsed: true,
        },
      };
    }
  );
}

/**
 * Cancels a disposal request (allowed ONLY in `requested` or `confirmed`).
 * Refunds the 10 EGP fee via a compensating `disposal_fee_refund` ledger row ONLY if cancelled while still `requested`.
 */
export function cancelDisposalRequest(
  conn: DatabaseSync,
  params: {
    businessId: string;
    userId: string;
    requestId: string;
    idempotencyKey: string;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.userId,
      route: `POST /api/v1/business/requests/${params.requestId}/cancel`,
      requestBody: { requestId: params.requestId },
    },
    () => {
      const req = getRequestByIdForBusiness(conn, params.businessId, params.requestId);
      if (!req) {
        throw serviceError(404, 'الطلب غير موجود.', 'Disposal request not found.', 'NOT_FOUND');
      }
      if (!isValidBusinessTransition(req.status, 'cancelled')) {
        throw serviceError(
          400,
          'لا يمكن إلغاء هذا الطلب في مرحلته الحالية.',
          `Cannot cancel a request in "${req.status}" status.`,
          'INVALID_TRANSITION'
        );
      }

      const now = new Date().toISOString();
      const shouldRefund = req.status === 'requested' && req.feePiasters > 0 && !req.feeRefunded;
      let refundedPiasters = 0;

      if (shouldRefund) {
        appendWalletLedgerEntry(conn, {
          userId: params.userId,
          type: 'disposal_fee_refund',
          amountPiasters: req.feePiasters,
          commissionPiasters: 0,
          netAmountPiasters: req.feePiasters,
          method: 'wallet',
          status: 'completed',
          note: `Refund disposal request fee (${req.id})`,
          reference: req.id,
          idempotencyKey: params.idempotencyKey,
          createdAt: now,
        });
        refundedPiasters = req.feePiasters;
      }

      const nextHistory: DisposalStatusStep[] = [
        ...req.statusHistory,
        { status: 'cancelled', at: now },
      ];

      conn
        .prepare(`
          UPDATE business_disposal_requests
          SET status = 'cancelled', cancelled_at = ?, fee_refunded = ?, status_history_json = ?
          WHERE id = ? AND business_id = ?
        `)
        .run(
          now,
          shouldRefund || req.feeRefunded ? 1 : 0,
          JSON.stringify(nextHistory),
          req.id,
          params.businessId
        );

      return {
        status: 200,
        body: {
          request: getRequestByIdForBusiness(conn, params.businessId, req.id)!,
          refundedPiasters,
          walletBalancePiasters: getWalletBalancePiasters(conn, params.userId),
        },
      };
    }
  );
}

/**
 * REAL collector transition engine — delegated to the shared `collectionTransition.ts` service
 * used by both the dev-only business collector simulator and the real Collection Organisations app.
 */
export function transitionDisposalRequest(
  conn: DatabaseSync,
  params: {
    businessId: string;
    requestId: string;
    targetStatus: Exclude<BusinessDisposalStatus, 'requested'>;
    actualItems?: ReadonlyArray<ValidatedDisposalItemInput>;
  }
): {
  request: BusinessDisposalRequestDTO;
  invoice: BusinessInvoiceDTO | null;
  impactReceipt: BusinessImpactReceiptDTO | null;
  walletBalancePiasters: number;
  alreadyCompleted: boolean;
} {
  const result = transitionBusinessDisposal(conn, params);
  return {
    request: result.request,
    invoice: result.invoice,
    impactReceipt: result.impactReceipt,
    walletBalancePiasters: result.walletBalancePiasters,
    alreadyCompleted: result.alreadyCompleted,
  };
}

/**
 * Computes live tracking state for a request.
 * Pro/Premium receive capped deterministic route points + elapsed-time position/ETA;
 * non-subscribers receive status timeline only (no map points).
 */
export function getDisposalTracking(
  conn: DatabaseSync,
  business: BusinessProfileDTO,
  requestId: string,
  nowMs = Date.now()
) {
  const req = getRequestByIdForBusiness(conn, business.id, requestId);
  if (!req) {
    throw serviceError(404, 'الطلب غير موجود.', 'Disposal request not found.', 'NOT_FOUND');
  }

  const canTrackMap = hasBusinessFeature(business.effectivePlanCode, 'basicTracking');
  const points = canTrackMap ? getTrackingPointsCapped(conn, req.id, 60) : [];

  let progress = 0;
  let etaSeconds = 0;
  let collectorStatus: 'waiting' | 'accepted' | 'on_the_way' | 'arrived' | 'completed' = 'waiting';
  let currentPoint = points.length > 0 ? points[0] : null;

  if (req.status === 'completed' || req.status === 'collected') {
    progress = 1;
    etaSeconds = 0;
    collectorStatus = req.status === 'completed' ? 'completed' : 'arrived';
    currentPoint = points.length > 0 ? points[points.length - 1] : null;
  } else if (req.status === 'confirmed' && points.length >= 2) {
    const startMs = Date.parse(points[0].ts);
    const endMs = Date.parse(points[points.length - 1].ts);
    const durationMs = Math.max(1000, endMs - startMs);
    const elapsedMs = Math.max(0, nowMs - startMs);
    progress = Math.max(0, Math.min(1, elapsedMs / durationMs));
    etaSeconds = Math.max(0, Math.ceil((durationMs - elapsedMs) / 1000));

    if (progress < 0.08) {
      collectorStatus = 'accepted';
    } else if (progress < 0.99) {
      collectorStatus = 'on_the_way';
    } else {
      collectorStatus = 'arrived';
    }

    const exactIdx = progress * (points.length - 1);
    const lo = Math.min(points.length - 1, Math.floor(exactIdx));
    const hi = Math.min(points.length - 1, lo + 1);
    const frac = exactIdx - lo;
    const pLo = points[lo];
    const pHi = points[hi];
    currentPoint = {
      seq: lo,
      lat: Number((pLo.lat + (pHi.lat - pLo.lat) * frac).toFixed(6)),
      lng: Number((pLo.lng + (pHi.lng - pLo.lng) * frac).toFixed(6)),
      heading: pLo.heading,
      ts: new Date(nowMs).toISOString(),
      distanceRemainingMeters: Math.round(
        pLo.distanceRemainingMeters + (pHi.distanceRemainingMeters - pLo.distanceRemainingMeters) * frac
      ),
    };
  } else if (req.status === 'confirmed') {
    collectorStatus = 'accepted';
  }

  return {
    requestId: req.id,
    status: req.status,
    statusHistory: req.statusHistory,
    trackingEnabled: canTrackMap,
    requiredPlan: canTrackMap ? null : 'pro',
    isSimulated: true,
    collector: req.collectorOrgName || req.collectorName
      ? {
          name: req.collectorOrgName ?? req.collectorName!,
          orgKind: req.collectorOrgKind,
          phoneMasked: req.collectorPhoneMasked,
        }
      : null,
    branch: {
      name: req.branchName,
      address: req.branchAddress,
      lat: req.branchLat ?? 30.0444,
      lng: req.branchLng ?? 31.2357,
    },
    startedAt: req.trackingStartedAt,
    serverNow: new Date(nowMs).toISOString(),
    progress,
    etaSeconds,
    collectorStatus,
    currentPoint,
    points,
  };
}

/**
 * Helper to charge a subscription fee from either wallet balance or simulated test card
 * while keeping `reconcileWallets()` 100% balanced (0 mismatches, non-negative wallet).
 */
function chargeSubscriptionLedger(
  conn: DatabaseSync,
  params: {
    userId: string;
    amountPiasters: number;
    paymentSource: 'wallet' | 'test_card';
    note: string;
    reference: string;
    idempotencyKey?: string;
    createdAt: string;
  }
) {
  if (params.amountPiasters <= 0) return;

  if (params.paymentSource === 'test_card') {
    // Simulated test card settlement: fund exact charge via test_card then record subscription_fee debit
    appendWalletLedgerEntry(conn, {
      userId: params.userId,
      type: 'topup',
      amountPiasters: params.amountPiasters,
      commissionPiasters: 0,
      netAmountPiasters: params.amountPiasters,
      method: 'test_card',
      status: 'completed',
      note: 'Simulated test card settlement',
      reference: params.reference,
      idempotencyKey: params.idempotencyKey ?? null,
      createdAt: params.createdAt,
    });
  }

  appendWalletLedgerEntry(conn, {
    userId: params.userId,
    type: 'subscription_fee',
    amountPiasters: -params.amountPiasters,
    commissionPiasters: 0,
    netAmountPiasters: -params.amountPiasters,
    method: params.paymentSource,
    status: 'completed',
    note: params.note,
    reference: params.reference,
    idempotencyKey: params.idempotencyKey ?? null,
    createdAt: params.createdAt,
  });
}

export function subscribeToPlan(
  conn: DatabaseSync,
  params: {
    businessId: string;
    userId: string;
    planCode: 'pro' | 'premium';
    paymentSource: 'wallet' | 'test_card';
    idempotencyKey: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.userId,
      route: 'POST /api/v1/business/subscription/subscribe',
      requestBody: params.requestBody,
    },
    () => {
      const biz = syncBusinessSubscriptionState(conn, params.businessId);
      if (!biz) {
        throw serviceError(404, 'حساب النشاط غير موجود.', 'Business not found.', 'NOT_FOUND');
      }

      if (biz.effectivePlanCode === params.planCode && biz.subscriptionStatus === 'active') {
        throw serviceError(
          400,
          'أنت مشترك بالفعل في هذه الباقة.',
          'You are already subscribed to this plan.',
          'ALREADY_SUBSCRIBED'
        );
      }

      if (biz.effectivePlanCode === 'pro' && params.planCode === 'premium') {
        throw serviceError(
          400,
          'استخدم خيار الترقية الفورية من برو إلى بريميوم لحساب فرق الأيام المتبقية.',
          'Use the Pro-to-Premium upgrade endpoint for pro-rata pricing.',
          'USE_UPGRADE_ENDPOINT'
        );
      }

      const plan = BUSINESS_PLANS[params.planCode];
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const renewsAt = addOneMonthIso(nowDate);

      chargeSubscriptionLedger(conn, {
        userId: params.userId,
        amountPiasters: plan.monthlyFeePiasters,
        paymentSource: params.paymentSource,
        note: `Subscription: ${plan.nameEn} (${params.paymentSource})`,
        reference: `sub_${params.planCode}_${nowIso.slice(0, 10)}`,
        idempotencyKey: params.idempotencyKey,
        createdAt: nowIso,
      });

      conn
        .prepare(`
          UPDATE businesses
          SET plan_code = ?, subscription_status = 'active', pending_plan_code = NULL,
              subscription_started_at = ?, renews_at = ?, updated_at = ?
          WHERE id = ?
        `)
        .run(params.planCode, nowIso, renewsAt, nowIso, params.businessId);

      enforceBranchLimitsForPlan(conn, params.businessId, params.planCode);

      return {
        status: 201,
        body: {
          business: getBusinessById(conn, params.businessId)!,
          chargedPiasters: plan.monthlyFeePiasters,
          walletBalancePiasters: getWalletBalancePiasters(conn, params.userId),
        },
      };
    }
  );
}

export function upgradeProToPremium(
  conn: DatabaseSync,
  params: {
    businessId: string;
    userId: string;
    paymentSource: 'wallet' | 'test_card';
    idempotencyKey: string;
    requestBody: unknown;
    nowMs?: number;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.userId,
      route: 'POST /api/v1/business/subscription/upgrade',
      requestBody: params.requestBody,
    },
    () => {
      const biz = syncBusinessSubscriptionState(conn, params.businessId);
      if (!biz) {
        throw serviceError(404, 'حساب النشاط غير موجود.', 'Business not found.', 'NOT_FOUND');
      }
      if (biz.effectivePlanCode !== 'pro') {
        throw serviceError(
          400,
          'الترقية التناسبية متاحة لمشتركي باقة برو (Pro) فقط.',
          'Pro-rata upgrade is only available for active Pro subscribers.',
          'UPGRADE_NOT_ELIGIBLE'
        );
      }

      const nowMs = params.nowMs ?? Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const preview = calculateProRataUpgradePiasters({
        currentPlan: 'pro',
        targetPlan: 'premium',
        startedAtIso: biz.subscriptionStartedAt,
        renewsAtIso: biz.renewsAt,
        nowMs,
      });

      if (preview.chargePiasters > 0) {
        chargeSubscriptionLedger(conn, {
          userId: params.userId,
          amountPiasters: preview.chargePiasters,
          paymentSource: params.paymentSource,
          note: `Pro-rata upgrade Pro -> Premium (${preview.remainingDays}/${preview.totalDays} days)`,
          reference: `upg_premium_${nowIso.slice(0, 10)}`,
          idempotencyKey: params.idempotencyKey,
          createdAt: nowIso,
        });
      }

      conn
        .prepare(`
          UPDATE businesses
          SET plan_code = 'premium', subscription_status = 'active', pending_plan_code = NULL,
              updated_at = ?
          WHERE id = ?
        `)
        .run(nowIso, params.businessId);

      enforceBranchLimitsForPlan(conn, params.businessId, 'premium');

      return {
        status: 200,
        body: {
          business: getBusinessById(conn, params.businessId)!,
          proRata: preview,
          chargedPiasters: preview.chargePiasters,
          walletBalancePiasters: getWalletBalancePiasters(conn, params.userId),
        },
      };
    }
  );
}

export function scheduleDowngradeOrCancel(
  conn: DatabaseSync,
  params: {
    businessId: string;
    targetPlan: 'none' | 'pro';
  }
): BusinessProfileDTO {
  return runInTransaction(() => {
    const biz = syncBusinessSubscriptionState(conn, params.businessId);
    if (!biz) {
      throw serviceError(404, 'حساب النشاط غير موجود.', 'Business not found.', 'NOT_FOUND');
    }
    if (biz.effectivePlanCode === 'none') {
      throw serviceError(
        400,
        'لا يوجد اشتراك نشط لإلغائه أو تخفيضه.',
        'No active subscription to cancel or downgrade.',
        'NO_ACTIVE_SUBSCRIPTION'
      );
    }
    if (params.targetPlan === 'pro' && biz.effectivePlanCode !== 'premium') {
      throw serviceError(
        400,
        'التخفيض إلى برو متاح فقط لمشتركي باقة بريميوم.',
        'Downgrading to Pro is only available from Premium.',
        'INVALID_DOWNGRADE'
      );
    }

    const now = new Date().toISOString();
    conn
      .prepare(`
        UPDATE businesses
        SET subscription_status = 'cancelling', pending_plan_code = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(params.targetPlan, now, params.businessId);

    return getBusinessById(conn, params.businessId)!;
  }, conn);
}

/**
 * Dev-only renewal simulator so graduation testers can test renewal, scheduled cancel/downgrade,
 * and failed renewal -> lapse (pausing schedules + freezing excess branches) on demand.
 */
export function simulateSubscriptionRenewal(
  conn: DatabaseSync,
  businessId: string,
  nowDate = new Date()
): {
  outcome: 'renewed' | 'cancelled' | 'downgraded' | 'lapsed' | 'noop';
  chargedPiasters: number;
  business: BusinessProfileDTO;
  walletBalancePiasters: number;
} {
  return runInTransaction(() => {
    const biz = getBusinessById(conn, businessId);
    if (!biz) {
      throw serviceError(404, 'حساب النشاط غير موجود.', 'Business not found.', 'NOT_FOUND');
    }
    const nowIso = nowDate.toISOString();

    if (biz.effectivePlanCode === 'none') {
      return {
        outcome: 'noop',
        chargedPiasters: 0,
        business: biz,
        walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
      };
    }

    if (biz.subscriptionStatus === 'cancelling') {
      const target = biz.pendingPlanCode ?? 'none';
      if (target === 'none') {
        conn
          .prepare(`
            UPDATE businesses
            SET plan_code = 'none', subscription_status = 'none', pending_plan_code = NULL,
                renews_at = NULL, updated_at = ?
            WHERE id = ?
          `)
          .run(nowIso, businessId);
        conn
          .prepare(
            "UPDATE business_schedules SET status = 'paused', updated_at = ? WHERE business_id = ? AND status = 'active'"
          )
          .run(nowIso, businessId);
        enforceBranchLimitsForPlan(conn, businessId, 'none');

        return {
          outcome: 'cancelled',
          chargedPiasters: 0,
          business: getBusinessById(conn, businessId)!,
          walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
        };
      }

      // Downgrade Premium -> Pro at renewal: attempt to charge Pro fee from wallet
      const proFee = BUSINESS_PLANS.pro.monthlyFeePiasters;
      const avail = getWalletBalancePiasters(conn, biz.userId);
      if (avail >= proFee) {
        chargeSubscriptionLedger(conn, {
          userId: biz.userId,
          amountPiasters: proFee,
          paymentSource: 'wallet',
          note: 'Subscription renewal after downgrade: Pro',
          reference: `ren_pro_${nowIso.slice(0, 10)}`,
          createdAt: nowIso,
        });
        conn
          .prepare(`
            UPDATE businesses
            SET plan_code = 'pro', subscription_status = 'active', pending_plan_code = NULL,
                subscription_started_at = ?, renews_at = ?, updated_at = ?
            WHERE id = ?
          `)
          .run(nowIso, addOneMonthIso(nowDate), nowIso, businessId);
        enforceBranchLimitsForPlan(conn, businessId, 'pro');

        return {
          outcome: 'downgraded',
          chargedPiasters: proFee,
          business: getBusinessById(conn, businessId)!,
          walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
        };
      }

      // Wallet too short -> lapse
      conn
        .prepare(`
          UPDATE businesses
          SET plan_code = 'none', subscription_status = 'lapsed', pending_plan_code = NULL,
              renews_at = NULL, updated_at = ?
          WHERE id = ?
        `)
        .run(nowIso, businessId);
      conn
        .prepare(
          "UPDATE business_schedules SET status = 'paused', updated_at = ? WHERE business_id = ? AND status = 'active'"
        )
        .run(nowIso, businessId);
      enforceBranchLimitsForPlan(conn, businessId, 'none');

      return {
        outcome: 'lapsed',
        chargedPiasters: 0,
        business: getBusinessById(conn, businessId)!,
        walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
      };
    }

    // Active Pro/Premium renewal
    const fee = BUSINESS_PLANS[biz.effectivePlanCode].monthlyFeePiasters;
    const avail = getWalletBalancePiasters(conn, biz.userId);
    if (avail >= fee) {
      chargeSubscriptionLedger(conn, {
        userId: biz.userId,
        amountPiasters: fee,
        paymentSource: 'wallet',
        note: `Subscription monthly renewal: ${BUSINESS_PLANS[biz.effectivePlanCode].nameEn}`,
        reference: `ren_${biz.effectivePlanCode}_${nowIso.slice(0, 10)}`,
        createdAt: nowIso,
      });
      conn
        .prepare(`
          UPDATE businesses
          SET subscription_started_at = ?, renews_at = ?, updated_at = ?
          WHERE id = ?
        `)
        .run(nowIso, addOneMonthIso(nowDate), nowIso, businessId);

      return {
        outcome: 'renewed',
        chargedPiasters: fee,
        business: getBusinessById(conn, businessId)!,
        walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
      };
    }

    // Insufficient wallet balance on renewal -> lapse cleanly
    conn
      .prepare(`
        UPDATE businesses
        SET plan_code = 'none', subscription_status = 'lapsed', pending_plan_code = NULL,
            renews_at = NULL, updated_at = ?
        WHERE id = ?
      `)
      .run(nowIso, businessId);
    conn
      .prepare(
        "UPDATE business_schedules SET status = 'paused', updated_at = ? WHERE business_id = ? AND status = 'active'"
      )
      .run(nowIso, businessId);
    enforceBranchLimitsForPlan(conn, businessId, 'none');

    return {
      outcome: 'lapsed',
      chargedPiasters: 0,
      business: getBusinessById(conn, businessId)!,
      walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
    };
  }, conn);
}

/**
 * Computes next run ISO timestamp for a schedule.
 */
function computeNextScheduleRunIso(
  frequency: 'weekly' | 'monthly',
  dayOfWeek: number | null,
  dayOfMonth: number | null,
  fromDate: Date
): string {
  const next = new Date(fromDate.getTime());
  if (frequency === 'weekly') {
    const targetDow = dayOfWeek ?? 1;
    const curDow = next.getUTCDay();
    let delta = (targetDow - curDow + 7) % 7;
    if (delta === 0) delta = 7;
    next.setUTCDate(next.getUTCDate() + delta);
    next.setUTCHours(9, 0, 0, 0);
    return next.toISOString();
  }
  const targetDom = Math.max(1, Math.min(28, dayOfMonth ?? 1));
  next.setUTCMonth(next.getUTCMonth() + 1, targetDom);
  next.setUTCHours(9, 0, 0, 0);
  return next.toISOString();
}

export function createBusinessBranch(
  conn: DatabaseSync,
  business: BusinessProfileDTO,
  input: ValidatedBranchInput
): BusinessBranchDTO {
  return runInTransaction(() => {
    const maxBranches = BUSINESS_PLANS[business.effectivePlanCode].maxBranches;
    const activeCountRow = conn
      .prepare('SELECT COUNT(*) AS c FROM business_branches WHERE business_id = ? AND active = 1')
      .get(business.id) as { c: number };

    if (Number(activeCountRow.c) >= maxBranches) {
      throw serviceError(
        400,
        `وصلت للحد الأقصى للفروع (${maxBranches} فروع) في باقتك الحالية.`,
        `Branch limit reached (max ${maxBranches} active branches on your current plan).`,
        'BRANCH_LIMIT_REACHED'
      );
    }

    const now = new Date().toISOString();
    const branchId = newId('brn');
    conn
      .prepare(`
        INSERT INTO business_branches
        (id, business_id, name, address, lat, lng, working_hours, is_main, active, frozen, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, 0, ?, ?)
      `)
      .run(
        branchId,
        business.id,
        input.name,
        input.address,
        input.lat,
        input.lng,
        input.workingHours,
        now,
        now
      );

    return getBranchByIdForBusiness(conn, business.id, branchId)!;
  }, conn);
}

export function updateBusinessBranch(
  conn: DatabaseSync,
  businessId: string,
  branchId: string,
  input: Partial<ValidatedBranchInput> & { active?: boolean }
): BusinessBranchDTO {
  return runInTransaction(() => {
    const existing = getBranchByIdForBusiness(conn, businessId, branchId);
    if (!existing) {
      throw serviceError(404, 'الفرع غير موجود.', 'Branch not found.', 'NOT_FOUND');
    }
    if (existing.isMain && input.active === false) {
      throw serviceError(
        400,
        'لا يمكن تعطيل الفرع الرئيسي.',
        'Cannot deactivate the main branch.',
        'CANNOT_DEACTIVATE_MAIN_BRANCH'
      );
    }

    const now = new Date().toISOString();
    conn
      .prepare(`
        UPDATE business_branches
        SET name = ?, address = ?, lat = ?, lng = ?, working_hours = ?, active = ?, updated_at = ?
        WHERE id = ? AND business_id = ?
      `)
      .run(
        input.name ?? existing.name,
        input.address ?? existing.address,
        input.lat !== undefined ? input.lat : existing.lat,
        input.lng !== undefined ? input.lng : existing.lng,
        input.workingHours ?? existing.workingHours,
        input.active !== undefined ? (input.active ? 1 : 0) : existing.active ? 1 : 0,
        now,
        branchId,
        businessId
      );

    return getBranchByIdForBusiness(conn, businessId, branchId)!;
  }, conn);
}

export function createBusinessSchedule(
  conn: DatabaseSync,
  business: BusinessProfileDTO,
  input: ValidatedScheduleInput
): BusinessScheduleDTO {
  return runInTransaction(() => {
    const branch = getBranchByIdForBusiness(conn, business.id, input.branchId);
    if (!branch) {
      throw serviceError(404, 'الفرع غير موجود.', 'Branch not found.', 'BRANCH_NOT_FOUND');
    }
    if (!branch.active || branch.frozen) {
      throw serviceError(
        400,
        'لا يمكن جدولة طلب على فرع غير نشط أو مجمد.',
        'Cannot schedule pickups for an inactive or frozen branch.',
        'BRANCH_INACTIVE'
      );
    }

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const nextRunAt = computeNextScheduleRunIso(
      input.frequency,
      input.dayOfWeek,
      input.dayOfMonth,
      nowDate
    );
    const id = newId('sch');

    conn
      .prepare(`
        INSERT INTO business_schedules
        (id, business_id, branch_id, material, quantity, unit, frequency, day_of_week, day_of_month,
         preferred_time, status, last_run_period_key, next_run_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NULL, ?, ?, ?)
      `)
      .run(
        id,
        business.id,
        branch.id,
        input.material,
        input.quantity,
        input.unit,
        input.frequency,
        input.dayOfWeek,
        input.dayOfMonth,
        input.preferredTime,
        nextRunAt,
        nowIso,
        nowIso
      );

    return getScheduleByIdForBusiness(conn, business.id, id)!;
  }, conn);
}

export function updateBusinessScheduleStatus(
  conn: DatabaseSync,
  businessId: string,
  scheduleId: string,
  status: 'active' | 'paused'
): BusinessScheduleDTO {
  const existing = getScheduleByIdForBusiness(conn, businessId, scheduleId);
  if (!existing) {
    throw serviceError(404, 'الجدولة غير موجودة.', 'Schedule not found.', 'NOT_FOUND');
  }
  const now = new Date().toISOString();
  conn
    .prepare('UPDATE business_schedules SET status = ?, updated_at = ? WHERE id = ? AND business_id = ?')
    .run(status, now, scheduleId, businessId);
  return getScheduleByIdForBusiness(conn, businessId, scheduleId)!;
}

export function deleteBusinessSchedule(
  conn: DatabaseSync,
  businessId: string,
  scheduleId: string
): void {
  const res = conn
    .prepare('DELETE FROM business_schedules WHERE id = ? AND business_id = ?')
    .run(scheduleId, businessId);
  if (Number(res.changes) === 0) {
    throw serviceError(404, 'الجدولة غير موجودة.', 'Schedule not found.', 'NOT_FOUND');
  }
}

/**
 * Runs all due active schedules (or forced for dev "Run schedules now" button).
 * Strictly idempotent per `(schedule_id, period_key)`: running twice in the same
 * week/month creates AT MOST ONE disposal request.
 */
export function runDueBusinessSchedules(
  conn: DatabaseSync,
  options: { businessId?: string; force?: boolean; nowDate?: Date } = {}
): { createdCount: number; skippedCount: number; createdRequestIds: string[] } {
  const nowDate = options.nowDate ?? new Date();
  const nowIso = nowDate.toISOString();

  let sql = `
    SELECT s.*, b.plan_code, b.subscription_status
    FROM business_schedules s
    JOIN businesses b ON b.id = s.business_id
    WHERE s.status = 'active'
      AND b.plan_code IN ('pro', 'premium')
      AND b.subscription_status IN ('active', 'cancelling')
  `;
  const binds: Array<string | number> = [];

  if (options.businessId) {
    sql += ' AND s.business_id = ?';
    binds.push(options.businessId);
  }
  if (!options.force) {
    sql += ' AND s.next_run_at <= ?';
    binds.push(nowIso);
  }

  const rows = conn.prepare(sql).all(...binds) as Array<Record<string, unknown>>;
  let createdCount = 0;
  let skippedCount = 0;
  const createdRequestIds: string[] = [];

  for (const row of rows) {
    const scheduleId = String(row.id);
    const businessId = String(row.business_id);
    const branchId = String(row.branch_id);
    const frequency = String(row.frequency) === 'monthly' ? 'monthly' : 'weekly';
    const periodKey = computeSchedulePeriodKey(frequency, nowDate);
    const planCode = String(row.plan_code) as BusinessPlanCode;

    const didCreate = runInTransaction(() => {
      // Idempotency check by (schedule_id, period_key)
      const exists = conn
        .prepare(
          'SELECT id FROM business_disposal_requests WHERE schedule_id = ? AND schedule_period_key = ?'
        )
        .get(scheduleId, periodKey);
      if (exists || String(row.last_run_period_key ?? '') === periodKey) {
        return null;
      }

      let branch = getBranchByIdForBusiness(conn, businessId, branchId);
      if (!branch || !branch.active || branch.frozen) {
        const allBranches = listBranchesForBusiness(conn, businessId);
        branch = allBranches.find((b) => b.active && !b.frozen) ?? null;
      }
      if (!branch) return null;

      const material = String(row.material) as ValidatedDisposalItemInput['material'];
      const unit = (String(row.unit) === 'liter' ? 'liter' : 'kg') as 'kg' | 'liter';
      const quantity = Number(row.quantity);
      const totals = calculateBusinessDisposalTotals(
        buildLineInputs(conn, [{ material, unit, quantity }])
      );

      const requestId = newId('breq');
      const history: DisposalStatusStep[] = [
        { status: 'requested', at: nowIso, note: 'Created automatically by recurring schedule' },
      ];

      conn
        .prepare(`
          INSERT INTO business_disposal_requests
          (id, business_id, branch_id, branch_name_snapshot, branch_address_snapshot, branch_lat, branch_lng,
           items_json, actual_items_json, photos_json, preferred_window, notes, status, status_history_json,
           is_priority, fee_piasters, used_free_trial, fee_refunded, estimated_value_piasters, actual_value_piasters,
           schedule_id, schedule_period_key, collector_name, collector_phone_masked, tracking_started_at,
           created_at, confirmed_at, collected_at, completed_at, cancelled_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, '[]', ?, ?, 'requested', ?, ?, 0, 0, 0, ?, NULL, ?, ?, NULL, NULL, NULL, ?, NULL, NULL, NULL, NULL)
        `)
        .run(
          requestId,
          businessId,
          branch.id,
          branch.name,
          branch.address,
          branch.lat,
          branch.lng,
          JSON.stringify(totals.lines),
          String(row.preferred_time ?? '10:00 - 14:00'),
          'طلب دوري تلقائي | Recurring scheduled pickup',
          JSON.stringify(history),
          planCode === 'premium' ? 1 : 0,
          totals.totalValuePiasters,
          scheduleId,
          periodKey,
          nowIso
        );

      const nextRunAt = computeNextScheduleRunIso(
        frequency,
        row.day_of_week !== null ? Number(row.day_of_week) : null,
        row.day_of_month !== null ? Number(row.day_of_month) : null,
        nowDate
      );
      conn
        .prepare(
          'UPDATE business_schedules SET last_run_period_key = ?, next_run_at = ?, updated_at = ? WHERE id = ?'
        )
        .run(periodKey, nextRunAt, nowIso, scheduleId);

      return requestId;
    }, conn);

    if (didCreate) {
      createdCount += 1;
      createdRequestIds.push(didCreate);
    } else {
      skippedCount += 1;
    }
  }

  return { createdCount, skippedCount, createdRequestIds };
}

/**
 * Starts the background recurring schedule timer (unref'd so it never blocks shutdown or tests).
 */
export function startBusinessScheduleRunner(
  conn: DatabaseSync,
  intervalMs = 5 * 60 * 1000
): NodeJS.Timeout {
  const timer = setInterval(() => {
    try {
      runDueBusinessSchedules(conn);
    } catch {
      // Non-fatal background schedule tick
    }
  }, intervalMs);
  timer.unref();
  return timer;
}

/**
 * Builds UTF-8 BOM CSV for a business's monthly report so Arabic opens cleanly in Excel.
 */
export function buildMonthlyReportCsv(
  conn: DatabaseSync,
  business: BusinessProfileDTO,
  month: string
): { filename: string; csv: string } {
  const report = getMonthlyReportData(conn, business, month);
  const headers = [
    'التاريخ / Date',
    'رقم الطلب / Request ID',
    'رقم الفاتورة / Invoice #',
    'الفرع / Branch',
    'الخامة (عربي) / Material (AR)',
    'Material (EN)',
    'الكمية / Quantity',
    'الوحدة / Unit',
    'الوزن (كجم) / Weight (kg)',
    'القيمة (ج.م) / Value (EGP)',
    'الرسوم (ج.م) / Fee (EGP)',
    'CO2 Saved (kg)',
  ];

  const rows = report.rows.map((r) => [
    r.date,
    r.requestId,
    r.invoiceNumber,
    r.branchName,
    r.materialAr,
    r.materialEn,
    r.quantity,
    r.unit,
    r.weightKg,
    formatEgp(r.valuePiasters),
    formatEgp(r.feePiasters),
    r.co2Kg,
  ]);

  // Append totals footer row
  rows.push([
    'الإجمالي / Total',
    String(report.summary.completedRequests),
    '',
    '',
    '',
    '',
    '',
    '',
    report.summary.totalWeightKg,
    formatEgp(report.summary.totalEarnedPiasters),
    formatEgp(report.summary.totalFeesPiasters),
    report.summary.co2Kg,
  ]);

  const safeSlug = month.replace(/[^0-9-]/g, '');
  return {
    filename: `mugawer-business-report-${safeSlug}.csv`,
    csv: buildUtf8BomCsv(headers, rows),
  };
}

export function topupBusinessWallet(
  conn: DatabaseSync,
  params: {
    userId: string;
    amountPiasters: number;
    method: string;
    idempotencyKey: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.userId,
      route: 'POST /api/v1/business/wallet/topup',
      requestBody: params.requestBody,
    },
    () => {
      const now = new Date().toISOString();
      const entry = appendWalletLedgerEntry(conn, {
        userId: params.userId,
        type: 'topup',
        amountPiasters: params.amountPiasters,
        commissionPiasters: 0,
        netAmountPiasters: params.amountPiasters,
        method: params.method,
        status: 'completed',
        note: `Business wallet deposit via ${params.method} (simulated)`,
        reference: null,
        idempotencyKey: params.idempotencyKey,
        createdAt: now,
      });

      return {
        status: 201,
        body: {
          balancePiasters: entry.balanceAfterPiasters,
          creditedPiasters: params.amountPiasters,
          transactionId: entry.id,
        },
      };
    }
  );
}

export function withdrawBusinessWallet(
  conn: DatabaseSync,
  params: {
    userId: string;
    amountPiasters: number;
    method: string;
    idempotencyKey: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.userId,
      route: 'POST /api/v1/business/wallet/withdraw',
      requestBody: params.requestBody,
    },
    () => {
      const calc = calculateWithdrawalPiasters(params.amountPiasters);
      const now = new Date().toISOString();
      const txId = newId('wtx');

      const entry = appendWalletLedgerEntry(conn, {
        id: txId,
        userId: params.userId,
        type: 'withdrawal',
        amountPiasters: -calc.grossPiasters,
        commissionPiasters: calc.commissionPiasters,
        netAmountPiasters: calc.netPiasters,
        method: params.method,
        status: 'completed',
        note: `Business withdraw via ${params.method}`,
        reference: null,
        idempotencyKey: params.idempotencyKey,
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
            method: params.method,
            createdAt: now,
          },
        },
      };
    }
  );
}

export function changeBusinessPassword(
  conn: DatabaseSync,
  userId: string,
  currentPassword: string,
  newPassword: string,
  keepSessionTokenHash?: string
): void {
  const row = conn
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(userId) as { password_hash: string } | undefined;
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    throw serviceError(
      400,
      'كلمة المرور الحالية غير صحيحة.',
      'Current password is incorrect.',
      'WRONG_PASSWORD'
    );
  }
  runInTransaction(() => {
    conn
      .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .run(hashPassword(newPassword), userId);
    if (keepSessionTokenHash) {
      conn
        .prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
        .run(userId, keepSessionTokenHash);
    } else {
      conn.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    }
  }, conn);
}

/**
 * Deletes a business account and removes all personal data while preserving anonymized
 * append-only ledger rows (via the trigger-permitted one-way `anon_*` user_id update)
 * so accounting history is preserved without PII and ledger reconciliation stays at 0 mismatches.
 */
export function deleteBusinessAccount(
  conn: DatabaseSync,
  userId: string,
  businessId: string
): void {
  const anonRef = `anon_${crypto
    .createHash('sha256')
    .update(`${userId}:${crypto.randomBytes(16).toString('hex')}`)
    .digest('hex')
    .slice(0, 16)}`;

  runInTransaction(() => {
    // 1. Preserve & anonymize financial ledger rows (permitted by trg_wallet_transactions_no_update)
    conn
      .prepare(`
        UPDATE wallet_transactions
        SET user_id = ?,
            note = CASE WHEN type = 'withdrawal' THEN 'Business withdrawal (anonymized)' ELSE note END
        WHERE user_id = ?
      `)
      .run(anonRef, userId);

    // 2. Remove cached idempotency snapshots (which may contain business/personal PII) and personal rows
    conn.prepare('DELETE FROM idempotency_keys WHERE user_id = ?').run(userId);
    conn.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    conn.prepare('DELETE FROM support_tickets WHERE user_id = ?').run(userId);
    conn.prepare('DELETE FROM businesses WHERE id = ?').run(businessId);
    conn.prepare('DELETE FROM wallets WHERE user_id = ?').run(userId);
    conn.prepare('DELETE FROM users WHERE id = ?').run(userId);
  }, conn);
}
