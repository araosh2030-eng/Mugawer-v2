/**
 * Shared Collection Transition Engine
 *
 * Used by BOTH:
 * - The real Collection Organisations module (`/api/v1/collector/*`) for business & citizen pickups
 * - The dev-only Restaurants & Shops collector simulator (`/api/v1/business/requests/:id/simulate-transition`)
 *
 * Money & Ledger guarantees:
 * - All arithmetic uses exact integer piasters (`Round Half Up` once per line from catalog unit prices).
 * - Completing a request is strictly idempotent: 1 seller payout, 1 collector `collection_earning` row,
 *   1 invoice (business), and 1 environmental impact receipt.
 * - Per-deal commission on collectors is 0.
 *
 * NOTE (Demo settlement): In this graduation demo both the seller and the collector organisation
 * are credited by the platform. The real settlement between platform, seller, and collector will
 * be decided when the factories flow is built.
 */

import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { BUSINESS_MATERIALS } from '../../src/config/businessPlans.ts';
import type { CollectorOrgKind } from '../../src/config/collectorConfig.ts';
import {
  calculateBusinessDisposalTotals,
  calculateBusinessEnvironmentalImpact,
  generateDeterministicTrackingPoints,
  isValidBusinessTransition,
  type BusinessDisposalLineInput,
  type BusinessDisposalStatus,
} from '../../src/lib/businessRules.ts';
import {
  POINTS_PER_SELL_REQUEST,
  calculateEnvironmentalImpact,
  calculateSellRequestTotalsPiasters,
  type PaymentPreference,
  type SellItemInput,
  type SellRequestStatus,
} from '../../src/lib/citizenRules.ts';
import { newId, runInTransaction } from '../db.ts';
import { appendWalletLedgerEntry, getWalletBalancePiasters } from '../ledger.ts';
import {
  getBusinessById,
  getCatalogPriceMap,
  getImpactByRequestIdForBusiness,
  getInvoiceByRequestIdForBusiness,
  getRequestByIdForBusiness,
  type BusinessDisposalRequestDTO,
  type BusinessImpactReceiptDTO,
  type BusinessInvoiceDTO,
  type DisposalStatusStep,
} from './business/queries.ts';
import type { ValidatedDisposalItemInput } from './business/validation.ts';

export interface CollectorOrgActor {
  orgId: string;
  userId: string;
  orgName: string;
  orgKind: CollectorOrgKind;
  phoneMasked: string;
  driverId?: string | null;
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

function transitionError(
  statusCode: number,
  messageAr: string,
  messageEn: string,
  code: string
): Error & { statusCode: number; code: string } {
  return Object.assign(new Error(`${messageAr} | ${messageEn}`), { statusCode, code });
}

export function maskPhoneNumber(mobile: string): string {
  const digits = (mobile || '').replace(/\D/g, '');
  if (digits.length < 7) return '010••••0000';
  return `${digits.slice(0, 3)}••••${digits.slice(-4)}`;
}

function buildBusinessLineInputs(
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

function creditCollectorOrgOnceInTx(
  conn: DatabaseSync,
  params: {
    collectorOrgId: string;
    requestId: string;
    amountPiasters: number;
    assignedDriverId?: string | null;
    now: string;
    idempotencyKey?: string | null;
  }
): { creditedPiasters: number; collectorUserId: string | null } {
  if (params.amountPiasters <= 0) {
    return { creditedPiasters: 0, collectorUserId: null };
  }

  const orgRow = conn
    .prepare('SELECT id, user_id, org_name FROM collector_orgs WHERE id = ?')
    .get(params.collectorOrgId) as { id: string; user_id: string; org_name: string } | undefined;
  if (!orgRow) {
    return { creditedPiasters: 0, collectorUserId: null };
  }

  const collectorUserId = String(orgRow.user_id);

  // Idempotent guard: never credit collection_earning twice for the same requestId
  const alreadyCredited = conn
    .prepare(
      "SELECT id FROM wallet_transactions WHERE user_id = ? AND type = 'collection_earning' AND reference = ?"
    )
    .get(collectorUserId, params.requestId);

  if (!alreadyCredited) {
    // NOTE (Demo settlement): In this graduation demo both the seller and the collector organisation
    // are credited by the platform. The real settlement between platform, seller, and collector will
    // be decided when the factories flow is built.
    appendWalletLedgerEntry(conn, {
      userId: collectorUserId,
      type: 'collection_earning',
      amountPiasters: params.amountPiasters,
      commissionPiasters: 0,
      netAmountPiasters: params.amountPiasters,
      method: 'wallet',
      status: 'completed',
      note: `Collection earning (${params.requestId})`,
      reference: params.requestId,
      idempotencyKey: params.idempotencyKey ?? null,
      createdAt: params.now,
    });

    if (params.assignedDriverId) {
      conn
        .prepare(
          'UPDATE collector_drivers SET completed_jobs_count = completed_jobs_count + 1, updated_at = ? WHERE id = ? AND org_id = ?'
        )
        .run(params.now, params.assignedDriverId, params.collectorOrgId);
    }
  }

  return { creditedPiasters: params.amountPiasters, collectorUserId };
}

/**
 * Transitions a `business_disposal_requests` row inside an already-open DB transaction.
 * Called by both the real collector org module and the dev-only business simulator.
 */
export function transitionBusinessDisposalInTx(
  conn: DatabaseSync,
  params: {
    businessId: string;
    requestId: string;
    targetStatus: Exclude<BusinessDisposalStatus, 'requested'>;
    actualItems?: ReadonlyArray<ValidatedDisposalItemInput>;
    collectorOrg?: CollectorOrgActor;
    idempotencyKey?: string | null;
  }
): {
  request: BusinessDisposalRequestDTO;
  invoice: BusinessInvoiceDTO | null;
  impactReceipt: BusinessImpactReceiptDTO | null;
  walletBalancePiasters: number;
  collectorWalletBalancePiasters: number | null;
  alreadyCompleted: boolean;
} {
  const biz = getBusinessById(conn, params.businessId);
  if (!biz) {
    throw transitionError(404, 'حساب النشاط غير موجود.', 'Business not found.', 'NOT_FOUND');
  }
  const req = getRequestByIdForBusiness(conn, params.businessId, params.requestId);
  if (!req) {
    throw transitionError(404, 'الطلب غير موجود.', 'Disposal request not found.', 'NOT_FOUND');
  }

  const effectiveCollectorOrgId = params.collectorOrg?.orgId ?? req.collectorOrgId;

  // Idempotent guard if completion is invoked more than once
  if (req.status === 'completed' && params.targetStatus === 'completed') {
    const collectorWalletBalancePiasters = params.collectorOrg
      ? getWalletBalancePiasters(conn, params.collectorOrg.userId)
      : null;
    return {
      request: req,
      invoice: getInvoiceByRequestIdForBusiness(conn, params.businessId, req.id),
      impactReceipt: getImpactByRequestIdForBusiness(conn, params.businessId, req.id),
      walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
      collectorWalletBalancePiasters,
      alreadyCompleted: true,
    };
  }

  // Allow real collector org to complete directly from `confirmed` (single-step confirm weight & complete)
  // while keeping strict state-machine validation for all other transitions.
  const isDirectConfirmToComplete =
    Boolean(params.collectorOrg) && req.status === 'confirmed' && params.targetStatus === 'completed';

  if (!isDirectConfirmToComplete && !isValidBusinessTransition(req.status, params.targetStatus)) {
    throw transitionError(
      400,
      `لا يمكن الانتقال من حالة "${req.status}" إلى "${params.targetStatus}".`,
      `Invalid status transition from "${req.status}" to "${params.targetStatus}".`,
      'INVALID_TRANSITION'
    );
  }

  const now = new Date().toISOString();
  const nextHistory: DisposalStatusStep[] = isDirectConfirmToComplete
    ? [...req.statusHistory, { status: 'collected', at: now }, { status: 'completed', at: now }]
    : [...req.statusHistory, { status: params.targetStatus, at: now }];

  if (params.targetStatus === 'confirmed') {
    const destLat = req.branchLat ?? 30.0444;
    const destLng = req.branchLng ?? 31.2357;

    if (params.collectorOrg) {
      // Atomic race guard: only succeed if still open & unclaimed
      const claim = conn
        .prepare(`
          UPDATE business_disposal_requests
          SET status = 'confirmed',
              confirmed_at = ?,
              collector_org_id = ?,
              collector_org_name = ?,
              collector_org_kind = ?,
              assigned_driver_id = ?,
              collector_name = ?,
              collector_phone_masked = ?,
              tracking_started_at = ?,
              status_history_json = ?
          WHERE id = ? AND business_id = ? AND status = 'requested' AND collector_org_id IS NULL
        `)
        .run(
          now,
          params.collectorOrg.orgId,
          params.collectorOrg.orgName,
          params.collectorOrg.orgKind,
          params.collectorOrg.driverId ?? null,
          params.collectorOrg.orgName,
          params.collectorOrg.phoneMasked,
          now,
          JSON.stringify(nextHistory),
          req.id,
          params.businessId
        );

      if (claim.changes !== 1) {
        throw transitionError(
          409,
          'تم قبول هذا الطلب بالفعل بواسطة جهة جمع أخرى.',
          'This request has already been accepted by another organisation.',
          'ALREADY_TAKEN'
        );
      }
    } else {
      // Dev-only business simulator fallback (no collectorOrg attached)
      const collector = pickDemoCollector(req.id);
      conn
        .prepare(`
          UPDATE business_disposal_requests
          SET status = 'confirmed', confirmed_at = ?, collector_name = ?, collector_phone_masked = ?,
              tracking_started_at = ?, status_history_json = ?
          WHERE id = ? AND business_id = ?
        `)
        .run(
          now,
          collector.nameAr,
          collector.phoneMasked,
          now,
          JSON.stringify(nextHistory),
          req.id,
          params.businessId
        );
    }

    // Generate deterministic street-like route points for business live tracking (45 points, ~3 min)
    const existingPoints = conn
      .prepare('SELECT COUNT(*) AS c FROM business_tracking_points WHERE request_id = ?')
      .get(req.id) as { c: number };
    if (Number(existingPoints.c) === 0) {
      const points = generateDeterministicTrackingPoints({
        requestId: req.id,
        destLat,
        destLng,
        startedAtIso: now,
        pointCount: 45,
        totalDurationSec: 180,
      });
      const insPt = conn.prepare(`
        INSERT INTO business_tracking_points
        (id, request_id, seq, lat, lng, heading, ts, distance_remaining_m)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of points) {
        insPt.run(
          newId('trk'),
          req.id,
          p.seq,
          p.lat,
          p.lng,
          p.heading,
          p.ts,
          p.distanceRemainingMeters
        );
      }
    }

    return {
      request: getRequestByIdForBusiness(conn, params.businessId, req.id)!,
      invoice: null,
      impactReceipt: null,
      walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
      collectorWalletBalancePiasters: params.collectorOrg
        ? getWalletBalancePiasters(conn, params.collectorOrg.userId)
        : null,
      alreadyCompleted: false,
    };
  }

  if (params.targetStatus === 'collected') {
    const effectiveItems = params.actualItems
      ? calculateBusinessDisposalTotals(buildBusinessLineInputs(conn, params.actualItems)).lines
      : req.items;
    const actualTotalPiasters = effectiveItems.reduce((sum, l) => sum + l.lineTotalPiasters, 0);

    conn
      .prepare(`
        UPDATE business_disposal_requests
        SET status = 'collected', collected_at = ?, actual_items_json = ?,
            actual_value_piasters = ?, status_history_json = ?
        WHERE id = ? AND business_id = ?
      `)
      .run(
        now,
        JSON.stringify(effectiveItems),
        actualTotalPiasters,
        JSON.stringify(nextHistory),
        req.id,
        params.businessId
      );

    return {
      request: getRequestByIdForBusiness(conn, params.businessId, req.id)!,
      invoice: null,
      impactReceipt: null,
      walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
      collectorWalletBalancePiasters: params.collectorOrg
        ? getWalletBalancePiasters(conn, params.collectorOrg.userId)
        : null,
      alreadyCompleted: false,
    };
  }

  if (params.targetStatus === 'cancelled') {
    conn
      .prepare(`
        UPDATE business_disposal_requests
        SET status = 'cancelled', cancelled_at = ?, status_history_json = ?
        WHERE id = ? AND business_id = ?
      `)
      .run(now, JSON.stringify(nextHistory), req.id, params.businessId);

    return {
      request: getRequestByIdForBusiness(conn, params.businessId, req.id)!,
      invoice: null,
      impactReceipt: null,
      walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
      collectorWalletBalancePiasters: params.collectorOrg
        ? getWalletBalancePiasters(conn, params.collectorOrg.userId)
        : null,
      alreadyCompleted: false,
    };
  }

  // Target: 'completed'
  const existingInvoice = getInvoiceByRequestIdForBusiness(conn, params.businessId, req.id);
  if (existingInvoice) {
    return {
      request: getRequestByIdForBusiness(conn, params.businessId, req.id)!,
      invoice: existingInvoice,
      impactReceipt: getImpactByRequestIdForBusiness(conn, params.businessId, req.id),
      walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
      collectorWalletBalancePiasters: params.collectorOrg
        ? getWalletBalancePiasters(conn, params.collectorOrg.userId)
        : null,
      alreadyCompleted: true,
    };
  }

  const lineInputs: BusinessDisposalLineInput[] = params.actualItems
    ? buildBusinessLineInputs(conn, params.actualItems)
    : (req.actualItems && req.actualItems.length > 0 ? req.actualItems : req.items).map((l) => ({
        material: l.material,
        unit: l.unit,
        quantity: l.quantity,
        unitPricePiasters: l.unitPricePiasters,
      }));

  const totals = calculateBusinessDisposalTotals(lineInputs);
  const impact = calculateBusinessEnvironmentalImpact(lineInputs);

  // 1. Credit business wallet via append-only ledger
  if (totals.totalValuePiasters > 0) {
    appendWalletLedgerEntry(conn, {
      userId: biz.userId,
      type: 'disposal_payout',
      amountPiasters: totals.totalValuePiasters,
      commissionPiasters: 0,
      netAmountPiasters: totals.totalValuePiasters,
      method: 'wallet',
      status: 'completed',
      note: `Disposal payout (${req.id})`,
      reference: req.id,
      createdAt: now,
    });
  }

  // 2. Credit collector organisation wallet (`collection_earning`, 0% commission) when a real org completed it
  let collectorUserId: string | null = params.collectorOrg?.userId ?? null;
  if (effectiveCollectorOrgId) {
    const creditRes = creditCollectorOrgOnceInTx(conn, {
      collectorOrgId: effectiveCollectorOrgId,
      requestId: req.id,
      amountPiasters: totals.totalValuePiasters,
      assignedDriverId: req.assignedDriverId,
      now,
      idempotencyKey: params.idempotencyKey,
    });
    collectorUserId = creditRes.collectorUserId ?? collectorUserId;
  }

  // 3. Mark request completed
  conn
    .prepare(`
      UPDATE business_disposal_requests
      SET status = 'completed',
          collected_at = COALESCE(collected_at, ?),
          completed_at = ?,
          actual_items_json = ?,
          actual_value_piasters = ?,
          status_history_json = ?
      WHERE id = ? AND business_id = ?
    `)
    .run(
      now,
      now,
      JSON.stringify(totals.lines),
      totals.totalValuePiasters,
      JSON.stringify(nextHistory),
      req.id,
      params.businessId
    );

  // 4. Create ONE invoice
  const ym = now.slice(0, 7).replace('-', '');
  const invoiceNumber = `INV-${ym}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const invoiceId = newId('inv');
  const appliedFee = req.feeRefunded ? 0 : req.feePiasters;
  conn
    .prepare(`
      INSERT INTO business_invoices
      (id, invoice_number, business_id, request_id, branch_name, business_name, items_json,
       subtotal_piasters, fee_piasters, net_payout_piasters, issued_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      invoiceId,
      invoiceNumber,
      params.businessId,
      req.id,
      req.branchName,
      biz.businessName,
      JSON.stringify(totals.lines),
      totals.totalValuePiasters,
      appliedFee,
      totals.totalValuePiasters,
      now,
      now
    );

  // 5. Create ONE environmental impact receipt
  const impactId = newId('bimp');
  const itemsBreakdown = totals.lines.map((line) => {
    const lineImpact = calculateBusinessEnvironmentalImpact([
      {
        material: line.material,
        unit: line.unit,
        quantity: line.quantity,
        unitPricePiasters: line.unitPricePiasters,
      },
    ]);
    return {
      nameAr: line.nameAr,
      nameEn: line.nameEn,
      weightKg: line.weightKg,
      co2Kg: lineImpact.co2Kg,
    };
  });
  conn
    .prepare(`
      INSERT INTO business_impact_receipts
      (id, business_id, request_id, co2_kg, fuel_liters, trees_equivalent, total_weight_kg, items_breakdown_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      impactId,
      params.businessId,
      req.id,
      impact.co2Kg,
      impact.fuelLiters,
      impact.treesEquivalent,
      impact.totalWeightKg,
      JSON.stringify(itemsBreakdown),
      now
    );

  return {
    request: getRequestByIdForBusiness(conn, params.businessId, req.id)!,
    invoice: getInvoiceByRequestIdForBusiness(conn, params.businessId, req.id)!,
    impactReceipt: getImpactByRequestIdForBusiness(conn, params.businessId, req.id)!,
    walletBalancePiasters: getWalletBalancePiasters(conn, biz.userId),
    collectorWalletBalancePiasters: collectorUserId
      ? getWalletBalancePiasters(conn, collectorUserId)
      : null,
    alreadyCompleted: false,
  };
}

export function transitionBusinessDisposal(
  conn: DatabaseSync,
  params: {
    businessId: string;
    requestId: string;
    targetStatus: Exclude<BusinessDisposalStatus, 'requested'>;
    actualItems?: ReadonlyArray<ValidatedDisposalItemInput>;
    collectorOrg?: CollectorOrgActor;
    idempotencyKey?: string | null;
  }
) {
  return runInTransaction(() => transitionBusinessDisposalInTx(conn, params), conn);
}

/**
 * Transitions a citizen `sell_requests` row inside an already-open DB transaction
 * when handled by a real Collection Organisation (`role = 'collector_org'`).
 */
export function transitionCitizenSellRequestInTx(
  conn: DatabaseSync,
  params: {
    requestId: string;
    targetStatus: Exclude<SellRequestStatus, 'requested'>;
    collectorOrg: CollectorOrgActor;
    actualQuantitiesByCatalogId?: Record<string, number>;
    idempotencyKey?: string | null;
  }
): {
  status: SellRequestStatus;
  finalTotalPiasters: number | null;
  collectorWalletBalancePiasters: number;
  alreadyCompleted: boolean;
} {
  const row = conn
    .prepare('SELECT * FROM sell_requests WHERE id = ?')
    .get(params.requestId) as Record<string, unknown> | undefined;

  if (!row) {
    throw transitionError(404, 'طلب المواطن غير موجود.', 'Sell request not found.', 'NOT_FOUND');
  }

  const currentStatus = String(row.status) as SellRequestStatus;
  const citizenId = String(row.user_id);
  const existingOrgId = row.collector_org_id ? String(row.collector_org_id) : null;

  if (existingOrgId && existingOrgId !== params.collectorOrg.orgId) {
    throw transitionError(404, 'الطلب غير موجود.', 'Request not found.', 'NOT_FOUND');
  }

  if (currentStatus === 'completed' && params.targetStatus === 'completed') {
    return {
      status: 'completed',
      finalTotalPiasters:
        row.final_total_piasters !== null && row.final_total_piasters !== undefined
          ? Math.trunc(Number(row.final_total_piasters))
          : Math.trunc(Number(row.estimated_total_piasters)),
      collectorWalletBalancePiasters: getWalletBalancePiasters(conn, params.collectorOrg.userId),
      alreadyCompleted: true,
    };
  }

  const now = new Date().toISOString();
  let history: Array<{ status: string; at: string }> = [];
  try {
    history = JSON.parse(String(row.status_history_json || '[]'));
  } catch {
    history = [];
  }

  if (params.targetStatus === 'confirmed') {
    if (currentStatus !== 'requested') {
      throw transitionError(
        409,
        'تم قبول هذا الطلب بالفعل.',
        'This request has already been accepted.',
        'ALREADY_TAKEN'
      );
    }

    history.push({ status: 'confirmed', at: now });
    const claim = conn
      .prepare(`
        UPDATE sell_requests
        SET status = 'confirmed',
            assigned_collector_id = ?,
            collector_org_id = ?,
            collector_org_name = ?,
            collector_org_kind = ?,
            assigned_driver_id = ?,
            status_history_json = ?
        WHERE id = ? AND status = 'requested' AND collector_org_id IS NULL
      `)
      .run(
        params.collectorOrg.userId,
        params.collectorOrg.orgId,
        params.collectorOrg.orgName,
        params.collectorOrg.orgKind,
        params.collectorOrg.driverId ?? null,
        JSON.stringify(history),
        params.requestId
      );

    if (claim.changes !== 1) {
      throw transitionError(
        409,
        'تم قبول هذا الطلب بالفعل بواسطة جهة جمع أخرى.',
        'This request has already been accepted by another organisation.',
        'ALREADY_TAKEN'
      );
    }

    return {
      status: 'confirmed',
      finalTotalPiasters: null,
      collectorWalletBalancePiasters: getWalletBalancePiasters(conn, params.collectorOrg.userId),
      alreadyCompleted: false,
    };
  }

  // Must be owned by this org for collected / completed
  if (existingOrgId !== params.collectorOrg.orgId) {
    throw transitionError(404, 'الطلب غير موجود.', 'Request not found.', 'NOT_FOUND');
  }

  let items: SellItemInput[] = [];
  try {
    items = JSON.parse(String(row.items_json || '[]')) as SellItemInput[];
  } catch {
    items = [];
  }

  // Re-price against authoritative catalog_items and apply actual weighed quantities if provided
  const priceMap = getCatalogPriceMap(conn);
  const updatedItems: SellItemInput[] = items.map((item) => {
    const unitPricePiasters =
      priceMap.get(item.catalogItemId) ??
      (typeof item.unitPricePiasters === 'number' ? Math.trunc(item.unitPricePiasters) : 500);
    const overrideQty = params.actualQuantitiesByCatalogId?.[item.catalogItemId];
    const effectiveQty =
      typeof overrideQty === 'number' && Number.isFinite(overrideQty) && overrideQty > 0
        ? overrideQty
        : item.quantity;
    return {
      ...item,
      quantity: effectiveQty,
      inputUnit: overrideQty !== undefined && item.unit === 'kg' ? 'kg' : item.inputUnit,
      unitPricePiasters,
    };
  });

  const totals = calculateSellRequestTotalsPiasters(updatedItems);
  const finalTotalPiasters = totals.estimatedTotalPiasters;

  if (params.targetStatus === 'collected') {
    if (currentStatus !== 'confirmed') {
      throw transitionError(
        400,
        `لا يمكن الانتقال من حالة "${currentStatus}" إلى "collected".`,
        `Invalid transition from "${currentStatus}" to "collected".`,
        'INVALID_TRANSITION'
      );
    }
    history.push({ status: 'collected', at: now });
    conn
      .prepare(`
        UPDATE sell_requests
        SET status = 'collected',
            collected_at = ?,
            items_json = ?,
            final_total_piasters = ?,
            status_history_json = ?
        WHERE id = ? AND collector_org_id = ?
      `)
      .run(
        now,
        JSON.stringify(updatedItems),
        finalTotalPiasters,
        JSON.stringify(history),
        params.requestId,
        params.collectorOrg.orgId
      );

    return {
      status: 'collected',
      finalTotalPiasters,
      collectorWalletBalancePiasters: getWalletBalancePiasters(conn, params.collectorOrg.userId),
      alreadyCompleted: false,
    };
  }

  // Target: 'completed' (allowed from confirmed or collected)
  if (currentStatus !== 'confirmed' && currentStatus !== 'collected') {
    throw transitionError(
      400,
      `لا يمكن إتمام طلب في حالة "${currentStatus}".`,
      `Cannot complete request in "${currentStatus}" status.`,
      'INVALID_TRANSITION'
    );
  }

  // Idempotent guard via impact_receipts
  const existingImpact = conn
    .prepare('SELECT id FROM impact_receipts WHERE request_id = ?')
    .get(params.requestId);
  if (existingImpact) {
    return {
      status: 'completed',
      finalTotalPiasters: Math.trunc(Number(row.final_total_piasters ?? finalTotalPiasters)),
      collectorWalletBalancePiasters: getWalletBalancePiasters(conn, params.collectorOrg.userId),
      alreadyCompleted: true,
    };
  }

  if (currentStatus === 'confirmed') {
    history.push({ status: 'collected', at: now });
  }
  history.push({ status: 'completed', at: now });

  // 1. Update sell_requests row
  conn
    .prepare(`
      UPDATE sell_requests
      SET status = 'completed',
          collected_at = COALESCE(collected_at, ?),
          completed_at = ?,
          items_json = ?,
          final_total_piasters = ?,
          points_earned = ?,
          status_history_json = ?
      WHERE id = ? AND collector_org_id = ?
    `)
    .run(
      now,
      now,
      JSON.stringify(updatedItems),
      finalTotalPiasters,
      POINTS_PER_SELL_REQUEST,
      JSON.stringify(history),
      params.requestId,
      params.collectorOrg.orgId
    );

  // 2. Award 30 citizen points
  conn
    .prepare(`
      INSERT INTO points_ledger (id, user_id, delta, reason, ref_id, created_at)
      VALUES (?, ?, ?, 'sell_request_completed', ?, ?)
    `)
    .run(newId('pts'), citizenId, POINTS_PER_SELL_REQUEST, params.requestId, now);

  // 3. Credit citizen wallet if payment_preference === 'wallet'
  const paymentPreference = String(row.payment_preference) as PaymentPreference;
  if (paymentPreference === 'wallet' && finalTotalPiasters > 0) {
    appendWalletLedgerEntry(conn, {
      userId: citizenId,
      type: 'sell_payout',
      amountPiasters: finalTotalPiasters,
      commissionPiasters: 0,
      netAmountPiasters: finalTotalPiasters,
      method: 'wallet',
      status: 'completed',
      note: 'Recyclables doorstep payout',
      reference: params.requestId,
      createdAt: now,
    });
  }

  // 4. Issue ONE citizen impact receipt
  const impact = calculateEnvironmentalImpact(updatedItems);
  conn
    .prepare(`
      INSERT INTO impact_receipts
      (id, request_id, user_id, co2_kg, fuel_liters, trees_eq, total_weight_kg, items_breakdown_json, amount_received_piasters, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      newId('imp'),
      params.requestId,
      citizenId,
      impact.co2Kg,
      impact.fuelLiters,
      impact.treesEquivalent,
      impact.totalWeightKg,
      JSON.stringify(updatedItems),
      finalTotalPiasters,
      now
    );

  // 5. Credit collector organisation wallet (`collection_earning`, 0% commission)
  creditCollectorOrgOnceInTx(conn, {
    collectorOrgId: params.collectorOrg.orgId,
    requestId: params.requestId,
    amountPiasters: finalTotalPiasters,
    assignedDriverId: row.assigned_driver_id ? String(row.assigned_driver_id) : null,
    now,
    idempotencyKey: params.idempotencyKey,
  });

  return {
    status: 'completed',
    finalTotalPiasters,
    collectorWalletBalancePiasters: getWalletBalancePiasters(conn, params.collectorOrg.userId),
    alreadyCompleted: false,
  };
}
