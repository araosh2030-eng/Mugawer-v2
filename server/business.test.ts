import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { MemoryRateLimitStore } from './middleware/rateLimit';
import { reconcileWallets } from './ledger';
import {
  BUSINESS_MIN_TOPUP_PIASTERS,
  BUSINESS_PER_REQUEST_FEE_PIASTERS,
  BUSINESS_PLANS,
} from '../src/config/businessPlans';
import {
  calculateBusinessDisposalTotals,
  calculateProRataUpgradePiasters,
  escapeCsvCell,
  generateDeterministicTrackingPoints,
  isValidBusinessTransition,
} from '../src/lib/businessRules';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugawer-business-test-'));
const tempDbPath = path.join(tempDir, 'business-test.sqlite');
process.env.MUGAWER_DB_PATH = tempDbPath;

let server: Server;
let baseUrl = '';
let db: DatabaseSync;
let simulateProd = false;

interface ApiResult<T = Record<string, unknown>> {
  status: number;
  headers: Headers;
  body: T;
  rawText: string;
}

async function api<T = Record<string, unknown>>(
  route: string,
  options: {
    method?: string;
    token?: string;
    idempotencyKey?: string;
    forwardedFor?: string;
    body?: unknown;
  } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'MugawerApp',
    Origin: baseUrl,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }
  if (options.forwardedFor) {
    headers['X-Forwarded-For'] = options.forwardedFor;
  }

  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const rawText = await res.text();
  let parsed: unknown = {};
  try {
    parsed = rawText ? JSON.parse(rawText) : {};
  } catch {
    parsed = { raw: rawText };
  }

  return {
    status: res.status,
    headers: res.headers,
    body: parsed as T,
    rawText,
  };
}

let seqCounter = 1;

async function registerCitizenAccount() {
  const seq = seqCounter++;
  const username = `biztest_cit_${seq}`;
  const mobile = `010${String(61000000 + seq).slice(0, 8)}`;
  const password = 'CitUser#2026!';
  const ip = `198.51.110.${(seq % 200) + 1}`;
  const res = await api<{ token: string; user: { id: string; role: string } }>('/api/auth/register', {
    method: 'POST',
    forwardedFor: ip,
    body: {
      firstName: 'Heba',
      secondName: `Cit${seq}`,
      mobile,
      email: `${username}@example.com`,
      username,
      password,
      confirmPassword: password,
      address: 'Maadi, Cairo, Egypt',
      lat: 29.9602,
      lng: 31.2569,
      governorate: 'Cairo',
      countryCode: 'EG',
      language: 'ar',
    },
  });
  assert.equal(res.status, 201, `Citizen register failed: ${res.rawText}`);
  return { userId: res.body.user.id, token: res.body.token, ip };
}

async function registerBusinessAccount(customName?: string) {
  const seq = seqCounter++;
  const username = `biztest_shop_${seq}`;
  const mobile = `011${String(72000000 + seq).slice(0, 8)}`;
  const password = 'BizOwner#2026!';
  const ip = `198.51.111.${(seq % 200) + 1}`;

  const res = await api<{
    token: string;
    user: { id: string; role: string; username: string };
    business: { id: string; businessName: string; planCode: string; freeTrialUsed: boolean };
    mainBranch: { id: string; name: string };
    walletBalancePiasters: number;
  }>('/api/v1/business/register', {
    method: 'POST',
    forwardedFor: ip,
    body: {
      businessName: customName ?? `مطعم الاختبار ${seq}`,
      activityType: 'restaurant',
      responsibleName: `كريم محمود ${seq}`,
      mobile,
      email: `${username}@example.com`,
      username,
      password,
      confirmPassword: password,
      address: 'شارع 9، المعادي، القاهرة',
      lat: 29.9602,
      lng: 31.2569,
      governorate: 'Cairo',
      countryCode: 'EG',
      language: 'ar',
    },
  });

  assert.equal(res.status, 201, `Business register failed: ${res.rawText}`);
  assert.equal(res.body.user.role, 'business');
  return {
    userId: res.body.user.id,
    businessId: res.body.business.id,
    mainBranchId: res.body.mainBranch.id,
    username,
    password,
    token: res.body.token,
    ip,
  };
}

before(async () => {
  const dbMod = await import('./db');
  db = dbMod.db;
  const serverMod = await import('../server');
  const { app } = serverMod.createApiApp({
    isProd: () => simulateProd,
    rateLimitStore: new MemoryRateLimitStore(),
    logWriter: () => {
      // suppress test log noise
    },
  });

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
  try {
    db?.close();
  } catch {
    // ignore
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Business Pure Rules & Plan Config', () => {
  it('calculates integer-piaster disposal totals with Round Half Up and pro-rata upgrades accurately', () => {
    const totals = calculateBusinessDisposalTotals([
      { material: 'used_frying_oil', unit: 'liter', quantity: 10, unitPricePiasters: 3000 },
      { material: 'cardboard', unit: 'kg', quantity: 5.5, unitPricePiasters: 550 },
    ]);
    // 10 * 3000 = 30000; 5.5 * 550 = 3025 -> total = 33025 piasters
    assert.equal(totals.totalValuePiasters, 33025);
    assert.equal(totals.lines.length, 2);

    const proRata = calculateProRataUpgradePiasters({
      currentPlan: 'pro',
      targetPlan: 'premium',
      startedAtIso: '2026-06-01T00:00:00.000Z',
      renewsAtIso: '2026-07-01T00:00:00.000Z',
      nowMs: Date.parse('2026-06-16T00:00:00.000Z'),
    });
    // Half of 30 days remaining => half of (10000 - 5000) = 2500 piasters
    assert.equal(proRata.remainingDays, 15);
    assert.equal(proRata.totalDays, 30);
    assert.equal(proRata.chargePiasters, 2500);
  });

  it('enforces valid state machine transitions and neutralizes CSV formula injection', () => {
    assert.equal(isValidBusinessTransition('requested', 'confirmed'), true);
    assert.equal(isValidBusinessTransition('requested', 'cancelled'), true);
    assert.equal(isValidBusinessTransition('requested', 'completed'), false);
    assert.equal(isValidBusinessTransition('completed', 'cancelled'), false);

    assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
    assert.equal(escapeCsvCell('+SUM(A1)'), "'+SUM(A1)");
    assert.equal(escapeCsvCell('زيت قلي مستعمل'), 'زيت قلي مستعمل');
  });
});

describe('1. Role & Tenant Isolation', () => {
  it('blocks citizens with 403 and isolates Business B from Business A resources with 404', async () => {
    const citizen = await registerCitizenAccount();
    const bizA = await registerBusinessAccount('مطعم أ');
    const bizB = await registerBusinessAccount('مطعم ب');

    // Citizen receives 403 on business endpoints
    const citDash = await api('/api/v1/business/dashboard', { token: citizen.token });
    assert.equal(citDash.status, 403);
    const citReq = await api('/api/v1/business/requests', { token: citizen.token });
    assert.equal(citReq.status, 403);

    // Business A creates a disposal request (first request free)
    const createRes = await api<{ request: { id: string } }>('/api/v1/business/requests', {
      method: 'POST',
      token: bizA.token,
      idempotencyKey: crypto.randomUUID(),
      body: {
        branchId: bizA.mainBranchId,
        items: [{ material: 'used_frying_oil', unit: 'liter', quantity: 12 }],
        preferredWindow: '10:00 - 13:00',
      },
    });
    assert.equal(createRes.status, 201, createRes.rawText);
    const reqId = createRes.body.request.id;

    // Advance A's request to completed to create an invoice
    await api(`/api/v1/business/requests/${reqId}/simulate-transition`, {
      method: 'POST',
      token: bizA.token,
      body: { targetStatus: 'confirmed' },
    });
    await api(`/api/v1/business/requests/${reqId}/simulate-transition`, {
      method: 'POST',
      token: bizA.token,
      body: { targetStatus: 'collected' },
    });
    const compRes = await api<{ invoice: { id: string } }>(
      `/api/v1/business/requests/${reqId}/simulate-transition`,
      {
        method: 'POST',
        token: bizA.token,
        body: { targetStatus: 'completed' },
      }
    );
    assert.equal(compRes.status, 200);
    const invoiceId = compRes.body.invoice.id;

    // Business B gets 404 on A's request, tracking, cancel, invoice, and branch
    const bGetReq = await api(`/api/v1/business/requests/${reqId}`, { token: bizB.token });
    assert.equal(bGetReq.status, 404);

    const bGetTrack = await api(`/api/v1/business/requests/${reqId}/tracking`, { token: bizB.token });
    assert.equal(bGetTrack.status, 404);

    // Subscribe Business B to Premium so invoicesHistory & multiBranch are unlocked, then verify 404 tenant isolation
    await api('/api/v1/business/subscription/subscribe', {
      method: 'POST',
      token: bizB.token,
      idempotencyKey: crypto.randomUUID(),
      body: { planCode: 'premium', paymentSource: 'test_card' },
    });

    const bGetInv = await api(`/api/v1/business/invoices/${invoiceId}`, { token: bizB.token });
    assert.equal(bGetInv.status, 404);

    const bPatchBranch = await api(`/api/v1/business/branches/${bizA.mainBranchId}`, {
      method: 'PATCH',
      token: bizB.token,
      body: { name: 'Hacked Branch' },
    });
    assert.equal(bPatchBranch.status, 404);
  });
});

describe('2. Plan Config Enforcement & Multi-Branch Cap', () => {
  it('enforces 403 FEATURE_LOCKED on locked plans and caps Premium at 5 active branches', async () => {
    const biz = await registerBusinessAccount('مطعم الباقات');

    // Non-subscriber blocked on Pro/Premium features
    const schedDenied = await api<{ code: string }>('/api/v1/business/schedules', {
      method: 'POST',
      token: biz.token,
      body: {
        branchId: biz.mainBranchId,
        material: 'used_frying_oil',
        unit: 'liter',
        quantity: 20,
        frequency: 'weekly',
        dayOfWeek: 1,
        preferredTime: '11:00',
      },
    });
    assert.equal(schedDenied.status, 403);
    assert.equal(schedDenied.body.code, 'FEATURE_LOCKED');

    const reportDenied = await api<{ code: string }>('/api/v1/business/reports/monthly?month=2026-11', {
      token: biz.token,
    });
    assert.equal(reportDenied.status, 403);
    assert.equal(reportDenied.body.code, 'FEATURE_LOCKED');

    // Subscribe to Pro (test_card) -> still blocked on Premium-only routes
    const proSub = await api('/api/v1/business/subscription/subscribe', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: { planCode: 'pro', paymentSource: 'test_card' },
    });
    assert.equal(proSub.status, 201, proSub.rawText);

    const proReportDenied = await api<{ code: string }>(
      '/api/v1/business/reports/monthly.csv?month=2026-11',
      { token: biz.token }
    );
    assert.equal(proReportDenied.status, 403);
    assert.equal(proReportDenied.body.code, 'FEATURE_LOCKED');

    const proBranchDenied = await api<{ code: string }>('/api/v1/business/branches', {
      method: 'POST',
      token: biz.token,
      body: {
        name: 'فرع 2',
        address: 'الزمالك، القاهرة',
        lat: 30.0609,
        lng: 31.2197,
        workingHours: '09:00 - 23:00',
      },
    });
    assert.equal(proBranchDenied.status, 403);
    assert.equal(proBranchDenied.body.code, 'FEATURE_LOCKED');

    // Upgrade to Premium (test_card) -> can add 4 more branches (total 5), 6th rejected with BRANCH_LIMIT_REACHED
    const upg = await api('/api/v1/business/subscription/upgrade', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: { paymentSource: 'test_card' },
    });
    assert.equal(upg.status, 200, upg.rawText);

    for (let i = 2; i <= 5; i++) {
      const bRes = await api('/api/v1/business/branches', {
        method: 'POST',
        token: biz.token,
        body: {
          name: `فرع ${i}`,
          address: `العنوان ${i}، القاهرة`,
          lat: 30.0444,
          lng: 31.2357,
          workingHours: '09:00 - 22:00',
        },
      });
      assert.equal(bRes.status, 201, `Branch ${i} failed: ${bRes.rawText}`);
    }

    const sixthBranch = await api<{ code: string }>('/api/v1/business/branches', {
      method: 'POST',
      token: biz.token,
      body: {
        name: 'فرع 6',
        address: 'مدينة نصر، القاهرة',
        lat: 30.0511,
        lng: 31.3656,
        workingHours: '09:00 - 22:00',
      },
    });
    assert.equal(sixthBranch.status, 400);
    assert.equal(sixthBranch.body.code, 'BRANCH_LIMIT_REACHED');
  });
});

describe('3. Fee Rules, Concurrency Guard on Free Trial & Min Top-up', () => {
  it('grants free trial to at most ONE concurrent first request, enforces 30 EGP min topup, and 0 fee for subscribers', async () => {
    const biz = await registerBusinessAccount('مطعم السباق');

    // Fire 2 simultaneous first requests on 0 balance with distinct Idempotency-Keys
    const [r1, r2] = await Promise.all([
      api<{ request?: { feePiasters: number; usedFreeTrial: boolean }; code?: string }>(
        '/api/v1/business/requests',
        {
          method: 'POST',
          token: biz.token,
          idempotencyKey: crypto.randomUUID(),
          body: {
            branchId: biz.mainBranchId,
            items: [{ material: 'cardboard', unit: 'kg', quantity: 10 }],
            preferredWindow: '10:00 - 12:00',
          },
        }
      ),
      api<{ request?: { feePiasters: number; usedFreeTrial: boolean }; code?: string }>(
        '/api/v1/business/requests',
        {
          method: 'POST',
          token: biz.token,
          idempotencyKey: crypto.randomUUID(),
          body: {
            branchId: biz.mainBranchId,
            items: [{ material: 'cardboard', unit: 'kg', quantity: 10 }],
            preferredWindow: '10:00 - 12:00',
          },
        }
      ),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 400], `Expected exactly one 201 and one 400, got ${JSON.stringify([r1, r2])}`);
    const winner = r1.status === 201 ? r1 : r2;
    const loser = r1.status === 400 ? r1 : r2;
    assert.equal(winner.body.request?.feePiasters, 0);
    assert.equal(winner.body.request?.usedFreeTrial, true);
    assert.equal(loser.body.code, 'INSUFFICIENT_BALANCE');

    // Top-up below 3000 piasters rejected
    const smallTopup = await api('/api/v1/business/wallet/topup', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: { amountPiasters: BUSINESS_MIN_TOPUP_PIASTERS - 100, method: 'instapay' },
    });
    assert.equal(smallTopup.status, 400);

    // Top-up 3000 piasters succeeds
    const validTopup = await api<{ balancePiasters: number }>('/api/v1/business/wallet/topup', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: { amountPiasters: BUSINESS_MIN_TOPUP_PIASTERS, method: 'instapay' },
    });
    assert.equal(validTopup.status, 201);
    assert.equal(validTopup.body.balancePiasters, 3000);

    // Second disposal request charges exactly 1000 piasters
    const paidReq = await api<{
      request: { id: string; feePiasters: number; usedFreeTrial: boolean };
      walletBalancePiasters: number;
    }>('/api/v1/business/requests', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: {
        branchId: biz.mainBranchId,
        items: [{ material: 'plastic', unit: 'kg', quantity: 15 }],
        preferredWindow: '14:00 - 16:00',
      },
    });
    assert.equal(paidReq.status, 201, paidReq.rawText);
    assert.equal(paidReq.body.request.feePiasters, BUSINESS_PER_REQUEST_FEE_PIASTERS);
    assert.equal(paidReq.body.request.usedFreeTrial, false);
    assert.equal(paidReq.body.walletBalancePiasters, 2000);

    // Subscribe to Pro -> next request fee is 0
    await api('/api/v1/business/subscription/subscribe', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: { planCode: 'pro', paymentSource: 'test_card' },
    });

    const proReq = await api<{ request: { feePiasters: number } }>('/api/v1/business/requests', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: {
        branchId: biz.mainBranchId,
        items: [{ material: 'glass', unit: 'kg', quantity: 8 }],
        preferredWindow: '15:00 - 17:00',
      },
    });
    assert.equal(proReq.status, 201);
    assert.equal(proReq.body.request.feePiasters, 0);
  });
});

describe('4. Money Integrity, Refund, Pro-rata Upgrade, Idempotency & Reconciliation', () => {
  it('refunds 1000 piasters on requested cancel, computes exact completion payout, deduplicates idempotency keys, and reconciles cleanly', async () => {
    const biz = await registerBusinessAccount('مطعم الدقة المالية');

    // Use free trial first
    const freeReq = await api<{ request: { id: string } }>('/api/v1/business/requests', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: {
        branchId: biz.mainBranchId,
        items: [{ material: 'used_frying_oil', unit: 'liter', quantity: 5 }],
        preferredWindow: '09:00 - 11:00',
      },
    });
    assert.equal(freeReq.status, 201);

    // Top-up 5000 piasters with idempotency double-click test
    const topupKey = crypto.randomUUID();
    const t1 = await api<{ balancePiasters: number }>('/api/v1/business/wallet/topup', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: topupKey,
      body: { amountPiasters: 5000, method: 'instapay' },
    });
    const t2 = await api<{ balancePiasters: number }>('/api/v1/business/wallet/topup', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: topupKey,
      body: { amountPiasters: 5000, method: 'instapay' },
    });
    assert.equal(t1.status, 201);
    assert.equal(t2.status, 201);
    assert.equal(t2.body.balancePiasters, 5000, 'Duplicate idempotency key must not credit twice');

    // Paid request (charges 1000 -> balance 4000), then cancel in requested -> refunds 1000 -> balance 5000
    const paidReq = await api<{ request: { id: string }; walletBalancePiasters: number }>(
      '/api/v1/business/requests',
      {
        method: 'POST',
        token: biz.token,
        idempotencyKey: crypto.randomUUID(),
        body: {
          branchId: biz.mainBranchId,
          items: [{ material: 'cardboard', unit: 'kg', quantity: 20 }],
          preferredWindow: '12:00 - 14:00',
        },
      }
    );
    assert.equal(paidReq.status, 201);
    assert.equal(paidReq.body.walletBalancePiasters, 4000);

    const cancelRes = await api<{ refundedPiasters: number; walletBalancePiasters: number }>(
      `/api/v1/business/requests/${paidReq.body.request.id}/cancel`,
      {
        method: 'POST',
        token: biz.token,
        idempotencyKey: crypto.randomUUID(),
      }
    );
    assert.equal(cancelRes.status, 200, cancelRes.rawText);
    assert.equal(cancelRes.body.refundedPiasters, 1000);
    assert.equal(cancelRes.body.walletBalancePiasters, 5000);

    // Complete first request with actual quantity 10L cooking oil -> verify payout matches catalog price * 10
    const catRow = db
      .prepare('SELECT price_piasters FROM catalog_items WHERE id = ?')
      .get('cat_cooking_oil') as { price_piasters: number };
    const expectedPayout = catRow.price_piasters * 10;

    await api(`/api/v1/business/requests/${freeReq.body.request.id}/simulate-transition`, {
      method: 'POST',
      token: biz.token,
      body: { targetStatus: 'confirmed' },
    });
    await api(`/api/v1/business/requests/${freeReq.body.request.id}/simulate-transition`, {
      method: 'POST',
      token: biz.token,
      body: { targetStatus: 'collected' },
    });
    const comp = await api<{
      walletBalancePiasters: number;
      invoice: { subtotalPiasters: number; netPayoutPiasters: number };
    }>(`/api/v1/business/requests/${freeReq.body.request.id}/simulate-transition`, {
      method: 'POST',
      token: biz.token,
      body: {
        targetStatus: 'completed',
        actualItems: [{ material: 'used_frying_oil', unit: 'liter', quantity: 10 }],
      },
    });
    assert.equal(comp.status, 200, comp.rawText);
    assert.equal(comp.body.invoice.subtotalPiasters, expectedPayout);
    assert.equal(comp.body.walletBalancePiasters, 5000 + expectedPayout);

    // Reconcile wallets: MUST be 0 mismatches
    const recon = reconcileWallets(db);
    assert.equal(recon.mismatches.length, 0, `Wallet reconciliation mismatches: ${JSON.stringify(recon.mismatches)}`);
  });
});

describe('5. State Machine & Idempotent Completion + 6. Prod Simulator Block', () => {
  it('rejects invalid transitions, makes completion strictly idempotent, and blocks simulator in production', async () => {
    const biz = await registerBusinessAccount('مطعم الحالات');

    const created = await api<{ request: { id: string } }>('/api/v1/business/requests', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: {
        branchId: biz.mainBranchId,
        items: [{ material: 'plastic', unit: 'kg', quantity: 10 }],
        preferredWindow: '10:00 - 12:00',
      },
    });
    const reqId = created.body.request.id;

    // Invalid jump requested -> completed
    const badJump = await api<{ code: string }>(
      `/api/v1/business/requests/${reqId}/simulate-transition`,
      {
        method: 'POST',
        token: biz.token,
        body: { targetStatus: 'completed' },
      }
    );
    assert.equal(badJump.status, 400);
    assert.equal(badJump.body.code, 'INVALID_TRANSITION');

    // Valid flow -> completed
    await api(`/api/v1/business/requests/${reqId}/simulate-transition`, {
      method: 'POST',
      token: biz.token,
      body: { targetStatus: 'confirmed' },
    });
    await api(`/api/v1/business/requests/${reqId}/simulate-transition`, {
      method: 'POST',
      token: biz.token,
      body: { targetStatus: 'collected' },
    });
    const c1 = await api<{ alreadyCompleted: boolean; walletBalancePiasters: number }>(
      `/api/v1/business/requests/${reqId}/simulate-transition`,
      {
        method: 'POST',
        token: biz.token,
        body: { targetStatus: 'completed' },
      }
    );
    assert.equal(c1.status, 200);
    assert.equal(c1.body.alreadyCompleted, false);

    // Calling completed a second time must be idempotent (1 invoice, 1 impact, 1 payout)
    const c2 = await api<{ alreadyCompleted: boolean; walletBalancePiasters: number }>(
      `/api/v1/business/requests/${reqId}/simulate-transition`,
      {
        method: 'POST',
        token: biz.token,
        body: { targetStatus: 'completed' },
      }
    );
    assert.equal(c2.status, 200);
    assert.equal(c2.body.alreadyCompleted, true);
    assert.equal(c2.body.walletBalancePiasters, c1.body.walletBalancePiasters);

    const invCount = (
      db.prepare('SELECT COUNT(*) AS cnt FROM business_invoices WHERE request_id = ?').get(reqId) as { cnt: number }
    ).cnt;
    const impCount = (
      db.prepare('SELECT COUNT(*) AS cnt FROM business_impact_receipts WHERE request_id = ?').get(reqId) as { cnt: number }
    ).cnt;
    const payoutCount = (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM wallet_transactions WHERE type = 'disposal_payout' AND reference = ?")
        .get(reqId) as { cnt: number }
    ).cnt;
    assert.equal(invCount, 1);
    assert.equal(impCount, 1);
    assert.equal(payoutCount, 1);

    // Invalid transition completed -> cancelled
    const cancelAfterDone = await api<{ code: string }>(
      `/api/v1/business/requests/${reqId}/cancel`,
      {
        method: 'POST',
        token: biz.token,
        idempotencyKey: crypto.randomUUID(),
      }
    );
    assert.equal(cancelAfterDone.status, 400);

    // Simulator strictly blocked when NODE_ENV === 'production' (isProd() === true)
    simulateProd = true;
    try {
      const blocked = await api<{ code: string }>(
        `/api/v1/business/requests/${reqId}/simulate-transition`,
        {
          method: 'POST',
          token: biz.token,
          body: { targetStatus: 'completed' },
        }
      );
      assert.equal(blocked.status, 403);
      assert.equal(blocked.body.code, 'SIMULATOR_DISABLED_IN_PRODUCTION');
    } finally {
      simulateProd = false;
    }
  });
});

describe('7. Recurring Schedules Idempotency & Subscription Lapse Behavior', () => {
  it('creates at most 1 request per schedule period and lapses cleanly on zero wallet renewal', async () => {
    const biz = await registerBusinessAccount('مطعم الجدولة');

    // Subscribe to Premium via test_card (wallet remains 0)
    await api('/api/v1/business/subscription/subscribe', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: { planCode: 'premium', paymentSource: 'test_card' },
    });

    // Add 2nd branch
    const branch2 = await api<{ branch: { id: string } }>('/api/v1/business/branches', {
      method: 'POST',
      token: biz.token,
      body: {
        name: 'فرع مدينة نصر',
        address: 'عباس العقاد، القاهرة',
        lat: 30.0561,
        lng: 31.3301,
        workingHours: '10:00 - 22:00',
      },
    });
    assert.equal(branch2.status, 201);

    // Create weekly schedule
    const sched = await api<{ schedule: { id: string } }>('/api/v1/business/schedules', {
      method: 'POST',
      token: biz.token,
      body: {
        branchId: biz.mainBranchId,
        material: 'used_frying_oil',
        unit: 'liter',
        quantity: 25,
        frequency: 'weekly',
        dayOfWeek: 2,
        preferredTime: '11:00',
      },
    });
    assert.equal(sched.status, 201, sched.rawText);

    // Force schedule to be due right now and run twice
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    db.prepare('UPDATE business_schedules SET next_run_at = ? WHERE id = ?').run(
      pastIso,
      sched.body.schedule.id
    );

    const run1 = await api<{ createdCount: number; skippedCount: number }>(
      '/api/v1/business/schedules/run-now',
      { method: 'POST', token: biz.token }
    );
    assert.equal(run1.status, 200);
    assert.equal(run1.body.createdCount, 1);

    // Force due again in the SAME period -> must be skipped (0 duplicates)
    db.prepare('UPDATE business_schedules SET next_run_at = ? WHERE id = ?').run(
      pastIso,
      sched.body.schedule.id
    );
    const run2 = await api<{ createdCount: number; skippedCount: number }>(
      '/api/v1/business/schedules/run-now',
      { method: 'POST', token: biz.token }
    );
    assert.equal(run2.status, 200);
    assert.equal(run2.body.createdCount, 0);

    // Simulate renewal on 0 wallet -> transitions to lapsed, pauses schedules, freezes extra branch
    const renew = await api<{ outcome: string; business: { subscriptionStatus: string } }>(
      '/api/v1/business/subscription/simulate-renewal',
      { method: 'POST', token: biz.token }
    );
    assert.equal(renew.status, 200);
    assert.equal(renew.body.outcome, 'lapsed');
    assert.equal(renew.body.business.subscriptionStatus, 'lapsed');

    const schedRow = db
      .prepare('SELECT status FROM business_schedules WHERE id = ?')
      .get(sched.body.schedule.id) as { status: string };
    assert.equal(schedRow.status, 'paused');

    const brRow = db
      .prepare('SELECT frozen FROM business_branches WHERE id = ?')
      .get(branch2.body.branch.id) as { frozen: number };
    assert.equal(brRow.frozen, 1);
  });
});

describe('8. Deterministic Tracking & 9. Monthly Report CSV with UTF-8 BOM', () => {
  it('returns deterministic capped tracking points and valid UTF-8 BOM Arabic CSV reports', async () => {
    const biz = await registerBusinessAccount('مطعم التقارير والتتبع');

    await api('/api/v1/business/subscription/subscribe', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: { planCode: 'premium', paymentSource: 'test_card' },
    });

    const created = await api<{ request: { id: string } }>('/api/v1/business/requests', {
      method: 'POST',
      token: biz.token,
      idempotencyKey: crypto.randomUUID(),
      body: {
        branchId: biz.mainBranchId,
        items: [{ material: 'used_frying_oil', unit: 'liter', quantity: 20 }],
        preferredWindow: '10:00 - 12:00',
      },
    });
    const reqId = created.body.request.id;

    // Confirm to start tracking
    await api(`/api/v1/business/requests/${reqId}/simulate-transition`, {
      method: 'POST',
      token: biz.token,
      body: { targetStatus: 'confirmed' },
    });

    // Shift tracking_started_at 60s into the past to verify reload/elapsed progress
    const started60sAgo = new Date(Date.now() - 60_000).toISOString();
    db.prepare('UPDATE business_disposal_requests SET tracking_started_at = ? WHERE id = ?').run(
      started60sAgo,
      reqId
    );

    const track1 = await api<{
      trackingEnabled: boolean;
      progress: number;
      points: Array<{ seq: number; lat: number; lng: number }>;
    }>(`/api/v1/business/requests/${reqId}/tracking`, { token: biz.token });
    assert.equal(track1.status, 200, track1.rawText);
    assert.equal(track1.body.trackingEnabled, true);
    assert.ok(track1.body.points.length > 5 && track1.body.points.length <= 60);
    assert.ok(track1.body.progress > 0 && track1.body.progress <= 1);

    // Pure determinism check
    const ptsA = generateDeterministicTrackingPoints({
      requestId: 'req_same_seed',
      destLat: 29.96,
      destLng: 31.25,
      startedAtIso: started60sAgo,
    });
    const ptsB = generateDeterministicTrackingPoints({
      requestId: 'req_same_seed',
      destLat: 29.96,
      destLng: 31.25,
      startedAtIso: started60sAgo,
    });
    assert.deepEqual(ptsA, ptsB);

    // Complete request and check monthly report JSON + CSV
    await api(`/api/v1/business/requests/${reqId}/simulate-transition`, {
      method: 'POST',
      token: biz.token,
      body: { targetStatus: 'collected' },
    });
    await api(`/api/v1/business/requests/${reqId}/simulate-transition`, {
      method: 'POST',
      token: biz.token,
      body: { targetStatus: 'completed' },
    });

    const month = new Date().toISOString().slice(0, 7);
    const reportJson = await api<{
      summary: { completedRequests: number; totalEarnedPiasters: number };
      byMaterial: Array<{ material: string }>;
    }>(`/api/v1/business/reports/monthly?month=${month}`, { token: biz.token });
    assert.equal(reportJson.status, 200, reportJson.rawText);
    assert.equal(reportJson.body.summary.completedRequests, 1);
    assert.ok(reportJson.body.summary.totalEarnedPiasters > 0);
    assert.equal(reportJson.body.byMaterial[0]?.material, 'used_frying_oil');

    const rawCsvFetch = await fetch(`${baseUrl}/api/v1/business/reports/monthly.csv?month=${month}`, {
      headers: {
        Authorization: `Bearer ${biz.token}`,
        Origin: baseUrl,
      },
    });
    assert.equal(rawCsvFetch.status, 200);
    const bytes = new Uint8Array(await rawCsvFetch.arrayBuffer());
    assert.equal(bytes[0], 0xef, 'CSV byte 0 must be UTF-8 BOM 0xEF');
    assert.equal(bytes[1], 0xbb, 'CSV byte 1 must be UTF-8 BOM 0xBB');
    assert.equal(bytes[2], 0xbf, 'CSV byte 2 must be UTF-8 BOM 0xBF');
    const decodedCsv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
    assert.ok(decodedCsv.startsWith('\uFEFF'), 'CSV decoded with ignoreBOM must start with UTF-8 BOM');
    assert.ok(decodedCsv.includes('زيت قلي مستعمل'), 'CSV must preserve Arabic material names');

    // Final wallet reconciliation across all tests
    const recon = reconcileWallets(db);
    assert.equal(recon.mismatches.length, 0);
  });
});
