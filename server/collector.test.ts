import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { COLLECTOR_CONFIG } from '../src/config/collectorConfig';
import {
  aggregateRequestsByArea,
  buildManualRoundRoute,
  buildOnDemandRoute,
  calculateCollectorEarningPiasters,
  extractDistrictFromAddress,
} from '../src/lib/collectorRules';
import { MemoryRateLimitStore } from './middleware/rateLimit';
import { reconcileWallets } from './ledger';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugawer-collector-test-'));
const tempDbPath = path.join(tempDir, 'collector-test.sqlite');
process.env.MUGAWER_DB_PATH = tempDbPath;

let server: Server;
let baseUrl = '';
let db: DatabaseSync;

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

let ipCounter = 10;
function nextIp() {
  ipCounter += 1;
  return `10.99.0.${ipCounter}`;
}

function idemKey() {
  return `idem_${crypto.randomBytes(8).toString('hex')}`;
}

before(async () => {
  const [{ createApiApp }, dbMod] = await Promise.all([
    import('../server.ts'),
    import('./db.ts'),
  ]);
  db = dbMod.db;
  const { app } = createApiApp({
    isProd: () => false,
    rateLimitStore: new MemoryRateLimitStore(),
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
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Collection Organisations Pure Rules', () => {
  it('extracts canonical Egyptian districts & aggregates areas by priority and quantity', () => {
    const d1 = extractDistrictFromAddress('شارع 9، المعادي، القاهرة', 29.9602, 31.2569);
    assert.equal(d1.key, 'maadi');
    const d2 = extractDistrictFromAddress('ميدان المساحة، الدقي، الجيزة', 30.0394, 31.2118);
    assert.equal(d2.key, 'dokki');

    const areas = aggregateRequestsByArea(
      [
        {
          id: 'r1',
          source: 'business',
          districtKey: 'maadi',
          districtNameAr: 'المعادي',
          districtNameEn: 'Maadi',
          lat: 29.9602,
          lng: 31.2569,
          isPriority: true,
          estimatedValuePiasters: 50000,
          items: [
            {
              materialKey: 'oil',
              nameAr: 'زيت',
              nameEn: 'Oil',
              quantity: 20,
              unit: 'liter',
              weightKg: 18.4,
              unitPricePiasters: 2500,
              lineTotalPiasters: 50000,
            },
          ],
        },
        {
          id: 'r2',
          source: 'citizen',
          districtKey: 'dokki',
          districtNameAr: 'الدقي',
          districtNameEn: 'Dokki',
          lat: 30.0394,
          lng: 31.2118,
          isPriority: false,
          estimatedValuePiasters: 18000,
          items: [
            {
              materialKey: 'metals',
              nameAr: 'حديد',
              nameEn: 'Iron',
              quantity: 10,
              unit: 'kg',
              weightKg: 10,
              unitPricePiasters: 1800,
              lineTotalPiasters: 18000,
            },
          ],
        },
      ],
      { lat: 29.961, lng: 31.257 }
    );

    assert.equal(areas.length, 2);
    assert.equal(areas[0].districtKey, 'maadi');
    assert.equal(areas[0].priorityRequestCount, 1);
    assert.equal(areas[0].totalWeightKg, 18.4);
  });

  it('computes on-demand straight-line route and manual round route accurately', () => {
    const route = buildOnDemandRoute(
      { lat: 29.9602, lng: 31.2569, label: 'HQ' },
      { lat: 30.0394, lng: 31.2118, label: 'Dokki' }
    );
    assert.equal(route.mode, 'on_demand_straight_line');
    assert.equal(route.polyline.length, 2);
    assert.ok(route.distanceKm > 8 && route.distanceKm < 12);
    assert.ok(route.estimatedMinutes >= 4);

    const roundRoute = buildManualRoundRoute(
      { lat: 29.9602, lng: 31.2569 },
      [
        { lat: 30.0394, lng: 31.2118 },
        { lat: 30.0911, lng: 31.3228 },
      ]
    );
    assert.equal(roundRoute.polyline.length, 3);
    assert.equal(roundRoute.legDistancesKm.length, 2);
    assert.ok(roundRoute.totalDistanceKm > 18);
  });

  it('computes collector earnings in integer piasters with 0 per-deal commission', () => {
    assert.equal(COLLECTOR_CONFIG.monthlyFeePiasters, 0);
    assert.equal(COLLECTOR_CONFIG.perDealCommissionBps, 0);
    const earning = calculateCollectorEarningPiasters([
      { quantity: 10.5, unitPricePiasters: 2500 },
      { quantity: 12, unitPricePiasters: 700 },
    ]);
    assert.equal(earning, 26250 + 8400);
  });
});

describe('Collection Organisations API — Security, Isolation, Race & Ledger Integrity', () => {
  let citizenToken = '';
  let bizToken = '';
  let orgAToken = '';
  let orgBToken = '';
  let orgADriverId = '';
  let bizReqId1 = '';
  let bizReqId2 = '';
  let citReqId1 = '';
  let citReqId2 = '';

  it('1. Role boundary: rejects captain registration and allows company/shop orgs only', async () => {
    const captainAttempt = await api('/api/v1/collector/register', {
      method: 'POST',
      forwardedFor: nextIp(),
      body: {
        kind: 'captain',
        role: 'captain',
        orgName: 'فرد روبابيكيا',
        responsibleName: 'كابتن علي',
        mobile: '01099110000',
        username: 'cap_fail',
        password: 'Password#1',
        confirmPassword: 'Password#1',
        address: 'شارع 9، المعادي، القاهرة',
        lat: 29.9602,
        lng: 31.2569,
      },
    });
    assert.equal(captainAttempt.status, 400);
    assert.equal(captainAttempt.body.code, 'INVALID_ORG_KIND');

    // No captain subscription or daily-route endpoints exist
    const subCheck = await api('/api/v1/collector/subscription');
    assert.equal(subCheck.status, 404);
    const dailyRouteCheck = await api('/api/v1/collector/daily-route');
    assert.equal(dailyRouteCheck.status, 404);

    // Register Org A (company)
    const regA = await api<{ token: string; org: { id: string; kind: string; monthlyFeePiasters: number } }>(
      '/api/v1/collector/register',
      {
        method: 'POST',
        forwardedFor: nextIp(),
        body: {
          kind: 'company',
          orgName: 'شركة الدلتا للتدوير',
          responsibleName: 'خالد منصور',
          commercialRegister: 'CR-DLT-101',
          mobile: '01099110001',
          username: 'delta_company',
          password: 'Password#1',
          confirmPassword: 'Password#1',
          address: 'شارع 9، المعادي، القاهرة',
          lat: 29.961,
          lng: 31.257,
        },
      }
    );
    assert.equal(regA.status, 201);
    assert.equal(regA.body.org.kind, 'company');
    assert.equal(regA.body.org.monthlyFeePiasters, 0);
    orgAToken = regA.body.token;

    // Register Org B (shop)
    const regB = await api<{ token: string; org: { id: string; kind: string } }>(
      '/api/v1/collector/register',
      {
        method: 'POST',
        forwardedFor: nextIp(),
        body: {
          kind: 'shop',
          orgName: 'محل النور للخامات',
          responsibleName: 'حسن سلامة',
          mobile: '01099110002',
          username: 'noor_shop',
          password: 'Password#1',
          confirmPassword: 'Password#1',
          address: 'ميدان المساحة، الدقي، الجيزة',
          lat: 30.0394,
          lng: 31.2118,
        },
      }
    );
    assert.equal(regB.status, 201);
    assert.equal(regB.body.org.kind, 'shop');
    orgBToken = regB.body.token;
  });

  it('2. Role isolation: citizens & businesses get 403 on /api/v1/collector/*, collector_org gets 403 on /api/v1/business/*', async () => {
    const regCit = await api<{ token: string }>('/api/auth/register', {
      method: 'POST',
      forwardedFor: nextIp(),
      body: {
        firstName: 'أحمد',
        secondName: 'سامي',
        mobile: '01099110003',
        username: 'cit_iso_test',
        password: 'Password#1',
        confirmPassword: 'Password#1',
        address: 'شارع 9، المعادي، القاهرة',
        lat: 29.9602,
        lng: 31.2569,
      },
    });
    assert.equal(regCit.status, 201);
    citizenToken = regCit.body.token;

    const regBiz = await api<{ token: string; mainBranch: { id: string } }>(
      '/api/v1/business/register',
      {
        method: 'POST',
        forwardedFor: nextIp(),
        body: {
          businessName: 'مطعم المعادي التجريبي',
          activityType: 'restaurant',
          responsibleName: 'عمرو علي',
          mobile: '01099110004',
          username: 'biz_iso_test',
          password: 'Password#1',
          confirmPassword: 'Password#1',
          address: 'شارع 9، المعادي، القاهرة',
          lat: 29.9605,
          lng: 31.2572,
        },
      }
    );
    assert.equal(regBiz.status, 201);
    bizToken = regBiz.body.token;

    // Citizen & Business blocked from collector endpoints
    assert.equal((await api('/api/v1/collector/dashboard', { token: citizenToken })).status, 403);
    assert.equal((await api('/api/v1/collector/dashboard', { token: bizToken })).status, 403);
    assert.equal((await api('/api/v1/collector/requests', { token: bizToken })).status, 403);

    // Collector org blocked from business & citizen-only endpoints
    assert.equal((await api('/api/v1/business/dashboard', { token: orgAToken })).status, 403);
    assert.equal((await api('/api/sell-requests', { token: orgAToken })).status, 403);

    // Create 2 business requests (1 free trial, 1 paid via wallet topup) + 2 citizen requests
    const topupBiz = await api('/api/v1/business/wallet/topup', {
      method: 'POST',
      token: bizToken,
      idempotencyKey: idemKey(),
      body: { amountPiasters: 20000, method: 'test_card' },
    });
    assert.equal(topupBiz.status, 201);

    // Subscribe business to Pro so tracking map endpoint is active for verification
    const subBiz = await api('/api/v1/business/subscription/subscribe', {
      method: 'POST',
      token: bizToken,
      idempotencyKey: idemKey(),
      body: { planCode: 'pro', paymentSource: 'wallet' },
    });
    assert.equal(subBiz.status, 201);

    const b1 = await api<{ request: { id: string } }>('/api/v1/business/requests', {
      method: 'POST',
      token: bizToken,
      idempotencyKey: idemKey(),
      body: {
        branchId: regBiz.body.mainBranch.id,
        items: [{ material: 'used_frying_oil', unit: 'liter', quantity: 20 }],
        preferredWindow: '10:00 - 14:00',
        notes: 'زيت مستعمل جاهز',
      },
    });
    assert.equal(b1.status, 201);
    bizReqId1 = b1.body.request.id;

    const b2 = await api<{ request: { id: string } }>('/api/v1/business/requests', {
      method: 'POST',
      token: bizToken,
      idempotencyKey: idemKey(),
      body: {
        branchId: regBiz.body.mainBranch.id,
        items: [{ material: 'cardboard', unit: 'kg', quantity: 30 }],
        preferredWindow: '12:00 - 16:00',
        notes: 'كرتون مطبخ',
      },
    });
    assert.equal(b2.status, 201);
    bizReqId2 = b2.body.request.id;

    const c1 = await api<{ request: { id: string } }>('/api/sell-requests', {
      method: 'POST',
      token: citizenToken,
      idempotencyKey: idemKey(),
      body: {
        items: [
          {
            catalogItemId: 'cat_pet',
            quantity: 5,
            inputUnit: 'kg',
          },
        ],
        addressSnapshot: 'شارع 9، المعادي، القاهرة',
        paymentPreference: 'wallet',
      },
    });
    assert.equal(c1.status, 201);
    citReqId1 = c1.body.request.id;

    const c2 = await api<{ request: { id: string } }>('/api/sell-requests', {
      method: 'POST',
      token: citizenToken,
      idempotencyKey: idemKey(),
      body: {
        items: [
          {
            catalogItemId: 'cat_iron',
            quantity: 8,
            inputUnit: 'kg',
          },
        ],
        addressSnapshot: 'ميدان المساحة، الدقي، الجيزة',
        paymentPreference: 'wallet',
      },
    });
    assert.equal(c2.status, 201);
    citReqId2 = c2.body.request.id;
  });

  it('3. Fleet & cross-org isolation: Org B gets 404 on Org A drivers and accepted requests', async () => {
    const addDrv = await api<{ driver: { id: string } }>('/api/v1/collector/drivers', {
      method: 'POST',
      token: orgAToken,
      body: {
        name: 'سائق دلتا 1',
        mobile: '01099118888',
        vehicleType: 'pickup',
        vehiclePlate: 'أ ب 1234',
      },
    });
    assert.equal(addDrv.status, 201);
    orgADriverId = addDrv.body.driver.id;

    // Org B cannot read or patch Org A's driver
    assert.equal(
      (await api(`/api/v1/collector/drivers/${orgADriverId}`, { token: orgBToken })).status,
      404
    );
    assert.equal(
      (
        await api(`/api/v1/collector/drivers/${orgADriverId}`, {
          method: 'PATCH',
          token: orgBToken,
          body: { name: 'Hacked' },
        })
      ).status,
      404
    );
  });

  it('4. Accept race & idempotency + business tracking shows real org name and kind', async () => {
    const acceptKey = idemKey();
    const a1 = await api<{ request: { id: string; status: string }; route: { mode: string } }>(
      `/api/v1/collector/requests/${bizReqId1}/accept`,
      {
        method: 'POST',
        token: orgAToken,
        idempotencyKey: acceptKey,
        body: { driverId: orgADriverId },
      }
    );
    assert.equal(a1.status, 200);
    assert.equal(a1.body.request.status, 'confirmed');
    assert.equal(a1.body.route.mode, 'on_demand_straight_line');

    // Double-click with same Idempotency-Key replays cleanly
    const a1Replay = await api(`/api/v1/collector/requests/${bizReqId1}/accept`, {
      method: 'POST',
      token: orgAToken,
      idempotencyKey: acceptKey,
      body: { driverId: orgADriverId },
    });
    assert.equal(a1Replay.status, 200);

    // Org B racing to accept the exact same request gets 409 ALREADY_TAKEN
    const bRace = await api(`/api/v1/collector/requests/${bizReqId1}/accept`, {
      method: 'POST',
      token: orgBToken,
      idempotencyKey: idemKey(),
      body: {},
    });
    assert.equal(bRace.status, 409);
    assert.equal(bRace.body.code, 'ALREADY_TAKEN');

    // Org B trying to read Org A's accepted request gets 404
    assert.equal(
      (await api(`/api/v1/collector/requests/${bizReqId1}`, { token: orgBToken })).status,
      404
    );

    // Business tracking page now shows Org A's REAL name & orgKind ('company')
    const track = await api<{
      collector: { name: string; orgKind: string | null } | null;
      points: unknown[];
    }>(`/api/v1/business/requests/${bizReqId1}/tracking`, { token: bizToken });
    assert.equal(track.status, 200);
    assert.equal(track.body.collector?.name, 'شركة الدلتا للتدوير');
    assert.equal(track.body.collector?.orgKind, 'company');
    assert.ok(track.body.points.length > 0);
  });

  it('5. Pull whole area accepts all remaining open requests in district atomically', async () => {
    // In Maadi we still have bizReqId2 + citReqId1 open (bizReqId1 is already accepted)
    const pullRes = await api<{
      acceptedCount: number;
      skippedCount: number;
      acceptedIds: string[];
      route: { mode: string };
    }>('/api/v1/collector/areas/maadi/pull', {
      method: 'POST',
      token: orgAToken,
      idempotencyKey: idemKey(),
      body: { driverId: orgADriverId },
    });
    assert.equal(pullRes.status, 200);
    assert.equal(pullRes.body.acceptedCount, 2);
    assert.ok(pullRes.body.acceptedIds.includes(bizReqId2));
    assert.ok(pullRes.body.acceptedIds.includes(citReqId1));
    assert.equal(pullRes.body.route.mode, 'on_demand_straight_line');

    // Dokki request (citReqId2) is untouched and still open for Org B
    const bPullDokki = await api<{ acceptedCount: number; acceptedIds: string[] }>(
      '/api/v1/collector/areas/dokki/pull',
      {
        method: 'POST',
        token: orgBToken,
        idempotencyKey: idemKey(),
        body: {},
      }
    );
    assert.equal(bPullDokki.status, 200);
    assert.equal(bPullDokki.body.acceptedCount, 1);
    assert.ok(bPullDokki.body.acceptedIds.includes(citReqId2));
  });

  it('6. Route endpoint strictly requires a chosen destination (on-demand only)', async () => {
    const noTarget = await api('/api/v1/collector/route', { token: orgAToken });
    assert.equal(noTarget.status, 400);
    assert.equal(noTarget.body.code, 'TARGET_REQUIRED');

    const byDistrict = await api<{ route: { mode: string; polyline: unknown[] } }>(
      '/api/v1/collector/route?district=dokki',
      { token: orgAToken }
    );
    assert.equal(byDistrict.status, 200);
    assert.equal(byDistrict.body.route.mode, 'on_demand_straight_line');
    assert.equal(byDistrict.body.route.polyline.length, 2);

    const byReq = await api<{ route: { mode: string } }>(
      `/api/v1/collector/route?requestId=${bizReqId1}`,
      { token: orgAToken }
    );
    assert.equal(byReq.status, 200);
    assert.equal(byReq.body.route.mode, 'on_demand_straight_line');
  });

  it('7. Completion idempotency + 0% per-deal commission + 0.5% withdrawal + 0 ledger mismatches', async () => {
    // Complete business request bizReqId1 with actual weight 22 liters oil (22 * 2500 = 55000 piasters = 550 EGP)
    const comp1 = await api<{
      walletBalancePiasters: number;
      invoiceNumber: string;
      alreadyCompleted: boolean;
    }>(`/api/v1/collector/requests/${bizReqId1}/complete`, {
      method: 'POST',
      token: orgAToken,
      idempotencyKey: idemKey(),
      body: {
        actualItems: [{ key: 'used_frying_oil', quantity: 22, unit: 'liter' }],
      },
    });
    assert.equal(comp1.status, 200);
    assert.equal(comp1.body.alreadyCompleted, false);
    assert.equal(comp1.body.walletBalancePiasters, 55000);
    assert.ok(comp1.body.invoiceNumber.startsWith('INV-'));

    // Re-calling complete with a DIFFERENT Idempotency-Key must NOT double credit or duplicate invoice/receipt
    const comp1Again = await api<{
      walletBalancePiasters: number;
      alreadyCompleted: boolean;
    }>(`/api/v1/collector/requests/${bizReqId1}/complete`, {
      method: 'POST',
      token: orgAToken,
      idempotencyKey: idemKey(),
      body: {
        actualItems: [{ key: 'used_frying_oil', quantity: 22, unit: 'liter' }],
      },
    });
    assert.equal(comp1Again.status, 200);
    assert.equal(comp1Again.body.alreadyCompleted, true);
    assert.equal(comp1Again.body.walletBalancePiasters, 55000);

    // Verify exactly 1 invoice, 1 impact receipt, 1 seller disposal_payout, 1 collector collection_earning
    const invCount = (
      db
        .prepare('SELECT COUNT(*) AS c FROM business_invoices WHERE request_id = ?')
        .get(bizReqId1) as { c: number }
    ).c;
    const impCount = (
      db
        .prepare('SELECT COUNT(*) AS c FROM business_impact_receipts WHERE request_id = ?')
        .get(bizReqId1) as { c: number }
    ).c;
    const earnCount = (
      db
        .prepare(
          "SELECT COUNT(*) AS c FROM wallet_transactions WHERE type = 'collection_earning' AND reference = ?"
        )
        .get(bizReqId1) as { c: number }
    ).c;
    assert.equal(invCount, 1);
    assert.equal(impCount, 1);
    assert.equal(earnCount, 1);

    // Complete citizen request citReqId1 with actual weight 6 kg PET (6 * 2500 = 15000 piasters = 150 EGP)
    const compCit = await api<{ walletBalancePiasters: number }>(
      `/api/v1/collector/requests/${citReqId1}/complete`,
      {
        method: 'POST',
        token: orgAToken,
        idempotencyKey: idemKey(),
        body: {
          actualItems: [{ key: 'cat_pet', quantity: 6, unit: 'kg' }],
        },
      }
    );
    assert.equal(compCit.status, 200);
    assert.equal(compCit.body.walletBalancePiasters, 55000 + 15000);

    // Withdraw 200 EGP (20000 piasters): 0.5% commission = 100 piasters (1 EGP), net = 19900 piasters
    const wd = await api<{
      walletBalancePiasters: number;
      withdrawalPreview: { commissionPiasters: number; netPiasters: number };
    }>('/api/v1/collector/wallet/withdraw', {
      method: 'POST',
      token: orgAToken,
      idempotencyKey: idemKey(),
      body: { amount: 200, method: 'vodafone_cash', destination: '01099110001' },
    });
    assert.equal(wd.status, 201);
    assert.equal(wd.body.withdrawalPreview.commissionPiasters, 100);
    assert.equal(wd.body.withdrawalPreview.netPiasters, 19900);
    assert.equal(wd.body.walletBalancePiasters, 50000);

    // CSV report starts with UTF-8 BOM bytes (0xEF 0xBB 0xBF) and contains completed rows
    const ym = new Date().toISOString().slice(0, 7);
    const csvFetch = await fetch(`${baseUrl}/api/v1/collector/reports.csv?month=${ym}&lang=ar`, {
      headers: { Authorization: `Bearer ${orgAToken}` },
    });
    assert.equal(csvFetch.status, 200);
    const csvBuf = Buffer.from(await csvFetch.arrayBuffer());
    assert.equal(csvBuf[0], 0xef);
    assert.equal(csvBuf[1], 0xbb);
    assert.equal(csvBuf[2], 0xbf);
    const csvText = csvBuf.toString('utf8');
    assert.ok(csvText.includes(bizReqId1));
    assert.ok(csvText.includes(citReqId1));

    // Manual round create & edit stops
    const rnd = await api<{ round: { id: string; stops: unknown[] }; route: { polyline: unknown[] } }>(
      '/api/v1/collector/rounds',
      {
        method: 'POST',
        token: orgAToken,
        idempotencyKey: idemKey(),
        body: {
          title: 'جولة المعادي والدقي',
          stops: [
            { id: 's1', type: 'area', labelAr: 'المعادي', labelEn: 'Maadi', lat: 29.9602, lng: 31.2569 },
            { id: 's2', type: 'area', labelAr: 'الدقي', labelEn: 'Dokki', lat: 30.0394, lng: 31.2118 },
          ],
        },
      }
    );
    assert.equal(rnd.status, 201);
    assert.equal(rnd.body.round.stops.length, 2);
    assert.equal(rnd.body.route.polyline.length, 3);

    // Reconcile ALL wallets: strictly 0 mismatches!
    const report = reconcileWallets(db);
    assert.equal(report.ok, true);
    assert.equal(report.mismatches.length, 0);
  });

  it('8. Regression & security hardening: UI modal catalogItemId complete, amountPiasters wallet, cross-org round 404, account bounds, CSV neutralization', async () => {
    // 1. Complete bizReqId2 using catalogItemId/materialKey payload (exact shape from MyJobsPage modal)
    const compBiz2 = await api<{
      walletBalancePiasters: number;
      request: { status: string };
    }>(`/api/v1/collector/requests/${bizReqId2}/complete`, {
      method: 'POST',
      token: orgAToken,
      idempotencyKey: idemKey(),
      body: {
        actualItems: [{ catalogItemId: 'cat_cardboard', materialKey: 'cardboard', quantity: 32, unit: 'kg' }],
      },
    });
    assert.equal(compBiz2.status, 200);
    assert.equal(compBiz2.body.request.status, 'completed');

    // 2. Wallet topup & withdraw with integer amountPiasters (exact shape from CollectorWalletPage)
    const topupRes = await api<{ balancePiasters: number; creditedPiasters: number }>(
      '/api/v1/collector/wallet/topup',
      {
        method: 'POST',
        token: orgAToken,
        idempotencyKey: idemKey(),
        body: { amountPiasters: 5000, method: 'instapay' },
      }
    );
    assert.equal(topupRes.status, 201);
    assert.equal(topupRes.body.creditedPiasters, 5000);
    assert.equal(typeof topupRes.body.balancePiasters, 'number');

    const wdPiastersRes = await api<{
      balancePiasters: number;
      withdrawal: { commissionPiasters: number; netPiasters: number };
    }>('/api/v1/collector/wallet/withdraw', {
      method: 'POST',
      token: orgAToken,
      idempotencyKey: idemKey(),
      body: { amountPiasters: 4000, method: 'instapay', destination: 'delta@instapay' },
    });
    assert.equal(wdPiastersRes.status, 201);
    assert.equal(wdPiastersRes.body.withdrawal.commissionPiasters, 20);
    assert.equal(wdPiastersRes.body.withdrawal.netPiasters, 3980);

    // 3. Cross-org round isolation: Org B gets 404 when trying to PATCH Org A's round
    const listRoundsA = await api<{ activeRound: { id: string } | null }>('/api/v1/collector/rounds', {
      token: orgAToken,
    });
    assert.ok(listRoundsA.body.activeRound?.id);
    const crossPatch = await api(`/api/v1/collector/rounds/${listRoundsA.body.activeRound!.id}`, {
      method: 'PATCH',
      token: orgBToken,
      idempotencyKey: idemKey(),
      body: { title: 'Hijacked', stops: [] },
    });
    assert.equal(crossPatch.status, 404);

    // 4. Account profile rejects oversized orgName (>100 chars)
    const badAcc = await api('/api/v1/collector/account', {
      method: 'PATCH',
      token: orgAToken,
      body: { orgName: 'X'.repeat(140) },
    });
    assert.equal(badAcc.status, 400);

    // 5. CSV formula-injection neutralization check via buildUtf8BomCsv
    const { buildUtf8BomCsv } = await import('../src/lib/businessRules.ts');
    const safeCsv = buildUtf8BomCsv(['Seller'], [['=CMD("calc")'], ['+SUM(A1:A2)'], ['@HYPERLINK']]);
    assert.ok(safeCsv.includes(`"'=CMD(""calc"")"`));
    assert.ok(safeCsv.includes("'+SUM(A1:A2)"));
    assert.ok(safeCsv.includes("'@HYPERLINK"));

    // Final ledger reconciliation across all wallets: 0 mismatches
    const report = reconcileWallets(db);
    assert.equal(report.ok, true);
    assert.equal(report.mismatches.length, 0);
  });
});
