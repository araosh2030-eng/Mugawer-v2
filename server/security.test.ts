import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { MemoryRateLimitStore } from './middleware/rateLimit';
import { reconcileWallets } from './ledger';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugawer-sec-test-'));
const tempDbPath = path.join(tempDir, 'test.sqlite');
process.env.MUGAWER_DB_PATH = tempDbPath;

let server: Server;
let baseUrl = '';
let db: DatabaseSync;
let prodFlag = false;
let rateLimitStore: MemoryRateLimitStore;

interface ApiResult<T = Record<string, unknown>> {
  status: number;
  headers: Headers;
  body: T;
  cookies: Record<string, string>;
}

function parseSetCookies(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  const list =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : headers.get('set-cookie')
        ? [headers.get('set-cookie') as string]
        : [];
  for (const entry of list) {
    const first = entry.split(';')[0];
    const eq = first.indexOf('=');
    if (eq > 0) {
      const k = first.slice(0, eq).trim();
      const v = decodeURIComponent(first.slice(eq + 1).trim());
      out[k] = v;
    }
  }
  return out;
}

async function api<T = Record<string, unknown>>(
  route: string,
  options: {
    method?: string;
    token?: string;
    cookie?: string;
    origin?: string | null;
    csrfToken?: string;
    forwardedFor?: string;
    idempotencyKey?: string;
    body?: unknown;
  } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'MugawerApp',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.cookie) {
    headers['Cookie'] = options.cookie;
  }
  if (options.origin !== undefined && options.origin !== null) {
    headers['Origin'] = options.origin;
  } else if (options.origin === undefined) {
    headers['Origin'] = baseUrl;
  }
  if (options.csrfToken) {
    headers['X-CSRF-Token'] = options.csrfToken;
  }
  if (options.forwardedFor) {
    headers['X-Forwarded-For'] = options.forwardedFor;
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text };
  }

  return {
    status: res.status,
    headers: res.headers,
    body: parsed as T,
    cookies: parseSetCookies(res.headers),
  };
}

let userSeq = 1;
async function registerTestUser(overrides: {
  username?: string;
  mobile?: string;
  email?: string;
  password?: string;
  role?: 'citizen' | 'restaurant' | 'collector' | 'admin';
  ip?: string;
} = {}) {
  const seq = userSeq++;
  const username = overrides.username ?? `user_sec_${seq}`;
  const mobile = overrides.mobile ?? `010${String(10000000 + seq).slice(0, 8)}`;
  const password = overrides.password ?? 'Mugawer#2026!';
  const ip = overrides.ip ?? `198.51.100.${(seq % 200) + 1}`;

  const res = await api<{
    token: string;
    user: { id: string; username: string; role: string; mobile: string };
  }>('/api/auth/register', {
    method: 'POST',
    forwardedFor: ip,
    body: {
      firstName: 'Ahmed',
      secondName: `Tester${seq}`,
      mobile,
      email: overrides.email ?? `${username}@example.com`,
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

  assert.equal(res.status, 201, `Register failed: ${JSON.stringify(res.body)}`);

  if (overrides.role && overrides.role !== 'citizen') {
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(overrides.role, res.body.user.id);
  }

  return {
    id: res.body.user.id,
    username,
    mobile,
    password,
    token: res.body.token,
    sessionCookie: res.cookies['mugawer_session'],
    csrfCookie: res.cookies['mugawer_csrf'],
  };
}

before(async () => {
  const dbMod = await import('./db');
  db = dbMod.db;
  const serverMod = await import('../server');
  rateLimitStore = new MemoryRateLimitStore();
  const { app } = serverMod.createApiApp({
    isProd: () => prodFlag,
    rateLimitStore,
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
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  try {
    db?.close();
  } catch {
    // ignore close errors
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Prompt 04 — Security Core (Batch 1a)', () => {
  it('1. Rate limiting returns 429 with Arabic/English message and Retry-After on login and chat', async () => {
    const user = await registerTestUser({ ip: '203.0.113.10' });

    // 5 failed login attempts allowed, 6th must be 429
    for (let i = 0; i < 5; i++) {
      const attempt = await api('/api/auth/login', {
        method: 'POST',
        forwardedFor: '203.0.113.11',
        body: {
          method: 'phone',
          identifier: user.mobile,
          password: 'WrongPassword#1',
        },
      });
      assert.equal(attempt.status, 401, `Attempt ${i + 1} should return 401`);
    }

    const blocked = await api<{
      code: string;
      error: string;
      errorAr: string;
      errorEn: string;
      retryAfterSeconds: number;
    }>('/api/auth/login', {
      method: 'POST',
      forwardedFor: '203.0.113.11',
      body: {
        method: 'phone',
        identifier: user.mobile,
        password: 'WrongPassword#1',
      },
    });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.code, 'RATE_LIMITED');
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
    assert.ok(blocked.body.retryAfterSeconds > 0);
    assert.match(blocked.body.errorAr, /محاولات|انتظر/);
    assert.match(blocked.body.errorEn, /Too many/i);

    // Registration rate limit: 5 per hour per IP
    const regIp = '203.0.113.25';
    for (let i = 0; i < 5; i++) {
      const r = await api('/api/auth/register', {
        method: 'POST',
        forwardedFor: regIp,
        body: { firstName: 'A' }, // invalid payload still counts against register IP budget
      });
      assert.equal(r.status, 400);
    }
    const regBlocked = await api('/api/auth/register', {
      method: 'POST',
      forwardedFor: regIp,
      body: { firstName: 'A' },
    });
    assert.equal(regBlocked.status, 429);

    // Chat send rate limit: 30 per minute
    const seller = await registerTestUser({ ip: '203.0.113.30' });
    const buyer = await registerTestUser({ ip: '203.0.113.31' });
    const listingRes = await api<{ listing: { id: string } }>('/api/listings', {
      method: 'POST',
      token: seller.token,
      forwardedFor: '203.0.113.30',
      body: {
        title: 'Rate Limit Lamp',
        category: 'home',
        pricePiasters: 15000,
        condition: 'good',
        description: 'Clean lamp',
        area: 'Maadi',
        meetingPlace: 'Maadi Metro',
        type: 'sale',
        photos: [],
      },
    });
    assert.equal(listingRes.status, 201);

    const chatRes = await api<{ chatId: string }>('/api/chats', {
      method: 'POST',
      token: buyer.token,
      forwardedFor: '203.0.113.31',
      body: { listingId: listingRes.body.listing.id, message: 'Hello' },
    });
    assert.equal(chatRes.status, 201);

    // Initial startChat message counts as #1; 29 more bring total to 30/min
    for (let i = 0; i < 29; i++) {
      const msg = await api(`/api/chats/${chatRes.body.chatId}/messages`, {
        method: 'POST',
        token: buyer.token,
        forwardedFor: '203.0.113.31',
        body: { body: `Ping ${i + 2}` },
      });
      assert.equal(msg.status, 201, `Chat message ${i + 2} should succeed`);
    }
    const chatBlocked = await api(`/api/chats/${chatRes.body.chatId}/messages`, {
      method: 'POST',
      token: buyer.token,
      forwardedFor: '203.0.113.31',
      body: { body: 'Ping 31' },
    });
    assert.equal(chatBlocked.status, 429);
  });

  it('2. Roles & authorization: citizen cannot advance own sell request or set finalTotal; assigned collector/admin can; ownership enforced', async () => {
    const citizenA = await registerTestUser();
    const citizenB = await registerTestUser();
    const assignedCollector = await registerTestUser({ role: 'collector' });
    const otherCollector = await registerTestUser({ role: 'collector' });
    const admin = await registerTestUser({ role: 'admin' });

    const catalogRes = await api<{ items: Array<{ id: string; unit: 'kg' | 'piece' }> }>('/api/catalog');
    assert.equal(catalogRes.status, 200);
    const firstCatalogItem = catalogRes.body.items[0];
    assert.ok(firstCatalogItem?.id, 'Catalog should have at least one item');

    // Citizen A creates a sell request
    const createRes = await api<{ request: { id: string; estimatedTotalPiasters: number } }>(
      '/api/sell-requests',
      {
        method: 'POST',
        token: citizenA.token,
        idempotencyKey: crypto.randomUUID(),
        body: {
          items: [
            {
              catalogItemId: firstCatalogItem.id,
              quantity: 2,
              inputUnit: firstCatalogItem.unit === 'piece' ? 'piece' : 'kg',
            },
          ],
          addressSnapshot: 'Maadi, Cairo, Egypt',
          lat: 29.9602,
          lng: 31.2569,
          governorate: 'Cairo',
          countryCode: 'EG',
          paymentPreference: 'wallet',
        },
      }
    );
    assert.equal(createRes.status, 201, `Create sell request failed: ${JSON.stringify(createRes.body)}`);
    const reqId = createRes.body.request.id;

    // Citizen A tries to advance their own request -> MUST be 403
    const citizenAdvance = await api(`/api/sell-requests/${reqId}/advance`, {
      method: 'POST',
      token: citizenA.token,
      body: { finalTotalPiasters: 999999 },
    });
    assert.equal(citizenAdvance.status, 403);

    // Citizen B cannot read Citizen A's sell request -> 403
    const crossRead = await api(`/api/sell-requests/${reqId}`, {
      token: citizenB.token,
    });
    assert.equal(crossRead.status, 403);

    // Assign collector in DB
    db.prepare('UPDATE sell_requests SET assigned_collector_id = ? WHERE id = ?').run(
      assignedCollector.id,
      reqId
    );

    // Unassigned collector cannot advance -> 403
    const wrongCollectorRes = await api(`/api/sell-requests/${reqId}/advance`, {
      method: 'POST',
      token: otherCollector.token,
      body: {},
    });
    assert.equal(wrongCollectorRes.status, 403);

    // Assigned collector advances requested -> confirmed -> collected -> completed with collector finalTotalPiasters
    const step1 = await api<{ status: string }>(`/api/sell-requests/${reqId}/advance`, {
      method: 'POST',
      token: assignedCollector.token,
      body: {},
    });
    assert.equal(step1.status, 200);
    assert.equal(step1.body.status, 'confirmed');

    const step2 = await api<{ status: string }>(`/api/sell-requests/${reqId}/advance`, {
      method: 'POST',
      token: assignedCollector.token,
      body: {},
    });
    assert.equal(step2.status, 200);
    assert.equal(step2.body.status, 'collected');

    const step3 = await api<{
      status: string;
      finalTotalPiasters: number;
      walletBalancePiasters: number;
    }>(`/api/sell-requests/${reqId}/advance`, {
      method: 'POST',
      token: assignedCollector.token,
      body: { finalTotalPiasters: 17500 },
    });
    assert.equal(step3.status, 200);
    assert.equal(step3.body.status, 'completed');
    assert.equal(step3.body.finalTotalPiasters, 17500);

    // Verify Citizen A (owner) received the 175 EGP (17500 piasters) + 30 points, NOT the collector
    const citizenWallet = await api<{ balancePiasters: number }>('/api/wallet', {
      token: citizenA.token,
    });
    assert.equal(citizenWallet.body.balancePiasters, 17500);
    const collectorWallet = db
      .prepare('SELECT balance_piasters FROM wallets WHERE user_id = ?')
      .get(assignedCollector.id) as { balance_piasters: number };
    assert.equal(collectorWallet.balance_piasters, 0);

    // Verify Admin can advance a second request too
    const createRes2 = await api<{ request: { id: string } }>('/api/sell-requests', {
      method: 'POST',
      token: citizenA.token,
      idempotencyKey: crypto.randomUUID(),
      body: {
        items: [
          {
            catalogItemId: firstCatalogItem.id,
            quantity: 1,
            inputUnit: firstCatalogItem.unit === 'piece' ? 'piece' : 'kg',
          },
        ],
        addressSnapshot: 'Maadi, Cairo, Egypt',
        lat: 29.9602,
        lng: 31.2569,
        governorate: 'Cairo',
        countryCode: 'EG',
        paymentPreference: 'cash',
      },
    });
    const req2Id = createRes2.body.request.id;
    const adminAdvance = await api<{ status: string }>(`/api/sell-requests/${req2Id}/advance`, {
      method: 'POST',
      token: admin.token,
      body: {},
    });
    assert.equal(adminAdvance.status, 200);
    assert.equal(adminAdvance.body.status, 'confirmed');

    // Dev demo-advance works for owning citizen in dev, ignores finalTotalPiasters, and returns 404 in prod
    prodFlag = false;
    const devDemoOther = await api(`/api/dev/sell-requests/${req2Id}/demo-advance`, {
      method: 'POST',
      token: citizenB.token,
      body: {},
    });
    assert.equal(devDemoOther.status, 403);

    const devDemoOwn = await api<{ status: string }>(`/api/dev/sell-requests/${req2Id}/demo-advance`, {
      method: 'POST',
      token: citizenA.token,
      body: { finalTotalPiasters: 9999900 },
    });
    assert.equal(devDemoOwn.status, 200);
    assert.equal(devDemoOwn.body.status, 'collected');

    prodFlag = true;
    const prodDemo = await api(`/api/dev/sell-requests/${req2Id}/demo-advance`, {
      method: 'POST',
      token: citizenA.token,
      body: {},
    });
    assert.equal(prodDemo.status, 404);
    prodFlag = false;

    // Ownership checks on listings, chats, and addresses
    const addrRes = await api<{ address: { id: string } }>('/api/addresses', {
      method: 'POST',
      token: citizenA.token,
      body: {
        label: 'Home',
        text: 'Maadi, Cairo, Egypt',
        lat: 29.9602,
        lng: 31.2569,
        governorate: 'Cairo',
        countryCode: 'EG',
      },
    });
    const delAddrOther = await api(`/api/addresses/${addrRes.body.address.id}`, {
      method: 'DELETE',
      token: citizenB.token,
    });
    assert.equal(delAddrOther.status, 403);

    const listingRes = await api<{ listing: { id: string } }>('/api/listings', {
      method: 'POST',
      token: citizenA.token,
      body: {
        title: 'Owner Desk',
        category: 'furniture',
        pricePiasters: 40000,
        condition: 'good',
        description: 'Wood desk',
        area: 'Maadi',
        meetingPlace: 'Maadi Metro',
        type: 'sale',
        photos: [],
      },
    });
    const listingId = listingRes.body.listing.id;

    const patchOther = await api(`/api/listings/${listingId}`, {
      method: 'PATCH',
      token: citizenB.token,
      body: { pricePiasters: 100 },
    });
    assert.equal(patchOther.status, 403);

    const deleteOther = await api(`/api/listings/${listingId}`, {
      method: 'DELETE',
      token: citizenB.token,
    });
    assert.equal(deleteOther.status, 403);

    const issueQrOther = await api(`/api/listings/${listingId}/qr`, {
      method: 'POST',
      token: citizenB.token,
      body: {},
    });
    assert.equal(issueQrOther.status, 403);
  });

  it('3. QR tokens: >=16 random bytes, single-use, 15-min expiry, bound to two users, and demo QR hidden in prod', async () => {
    const seller = await registerTestUser();
    const buyer1 = await registerTestUser();
    const buyer2 = await registerTestUser();

    const listingRes = await api<{ listing: { id: string; qrToken: string } }>('/api/listings', {
      method: 'POST',
      token: seller.token,
      body: {
        title: 'Vintage Chair',
        category: 'furniture',
        pricePiasters: 30000,
        condition: 'good',
        description: 'Solid wood',
        area: 'Maadi',
        meetingPlace: 'Degla Square',
        type: 'sale',
        photos: [],
      },
    });
    assert.equal(listingRes.status, 201);
    const listingId = listingRes.body.listing.id;

    // Issue fresh QR token and verify >= 16 bytes (32 hex chars) entropy
    const qrRes = await api<{ qrToken: string; expiresAt: string }>(
      `/api/listings/${listingId}/qr`,
      {
        method: 'POST',
        token: seller.token,
        body: {},
      }
    );
    assert.equal(qrRes.status, 201);
    assert.match(qrRes.body.qrToken, /^MGW-[0-9A-F]{32}$/);

    // Verify expiry is ~15 minutes from now
    const msLeft = new Date(qrRes.body.expiresAt).getTime() - Date.now();
    assert.ok(msLeft > 13 * 60 * 1000 && msLeft <= 15 * 60 * 1000 + 5000);

    // Buyer 1 looks up token -> binds token to Buyer 1
    const lookup1 = await api<{ listing: { id: string } }>(
      `/api/deals/lookup?qrToken=${encodeURIComponent(qrRes.body.qrToken)}`,
      { token: buyer1.token }
    );
    assert.equal(lookup1.status, 200);
    assert.equal(lookup1.body.listing.id, listingId);

    // Buyer 2 attempting lookup or confirm on Buyer 1's bound token -> MUST be rejected (403)
    const lookup2 = await api<{ code: string }>(
      `/api/deals/lookup?qrToken=${encodeURIComponent(qrRes.body.qrToken)}`,
      { token: buyer2.token }
    );
    assert.equal(lookup2.status, 403);
    assert.equal(lookup2.body.code, 'QR_BOUND_TO_OTHER_BUYER');

    const confirm2 = await api<{ code: string }>('/api/deals/confirm', {
      method: 'POST',
      token: buyer2.token,
      idempotencyKey: crypto.randomUUID(),
      body: { qrToken: qrRes.body.qrToken, paymentMethod: 'cash' },
    });
    assert.equal(confirm2.status, 403);
    assert.equal(confirm2.body.code, 'QR_BOUND_TO_OTHER_BUYER');

    // Backdate token to test expiry rejection
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    db.prepare('UPDATE qr_tokens SET expires_at = ? WHERE token = ?').run(pastIso, qrRes.body.qrToken);

    const expiredLookup = await api<{ code: string }>(
      `/api/deals/lookup?qrToken=${encodeURIComponent(qrRes.body.qrToken)}`,
      { token: buyer1.token }
    );
    assert.equal(expiredLookup.status, 400);
    assert.equal(expiredLookup.body.code, 'QR_EXPIRED');

    const expiredConfirm = await api<{ code: string }>('/api/deals/confirm', {
      method: 'POST',
      token: buyer1.token,
      idempotencyKey: crypto.randomUUID(),
      body: { qrToken: qrRes.body.qrToken, paymentMethod: 'cash' },
    });
    assert.equal(expiredConfirm.status, 400);
    assert.equal(expiredConfirm.body.code, 'QR_EXPIRED');

    // Issue a brand new token, confirm once with buyer1, then attempt replay with a new idempotency key -> rejected as already used
    const freshQr = await api<{ qrToken: string }>(`/api/listings/${listingId}/qr`, {
      method: 'POST',
      token: seller.token,
      body: { buyerId: buyer1.id },
    });
    assert.equal(freshQr.status, 201);
    assert.notEqual(freshQr.body.qrToken, qrRes.body.qrToken);

    const confirm1 = await api('/api/deals/confirm', {
      method: 'POST',
      token: buyer1.token,
      idempotencyKey: crypto.randomUUID(),
      body: { qrToken: freshQr.body.qrToken, paymentMethod: 'cash' },
    });
    assert.equal(confirm1.status, 201);

    // Replay same QR token with a fresh idempotency key -> rejected as already used
    const replayConfirm = await api<{ code: string }>('/api/deals/confirm', {
      method: 'POST',
      token: buyer1.token,
      idempotencyKey: crypto.randomUUID(),
      body: { qrToken: freshQr.body.qrToken, paymentMethod: 'cash' },
    });
    assert.equal(replayConfirm.status, 400);
    assert.equal(replayConfirm.body.code, 'QR_ALREADY_USED');

    // Demo neighbor listing must NOT expose qrToken to buyers when isProd === true
    prodFlag = true;
    const prodListings = await api<{
      listings: Array<{ isDemoNeighbor: boolean; qrToken?: string }>;
    }>('/api/listings', { token: buyer1.token });
    assert.equal(prodListings.status, 200);
    for (const item of prodListings.body.listings) {
      if (item.isDemoNeighbor) {
        assert.equal(item.qrToken, undefined, 'Demo QR must not be exposed in production');
      }
    }
    prodFlag = false;
  });

  it('4. Soft-deleted listings are hidden from all queries, cart, and QR lookup', async () => {
    const seller = await registerTestUser();
    const buyer = await registerTestUser();

    const listingRes = await api<{ listing: { id: string; qrToken: string } }>('/api/listings', {
      method: 'POST',
      token: seller.token,
      body: {
        title: 'Soft Delete Bike',
        category: 'mobility',
        pricePiasters: 120000,
        condition: 'good',
        description: 'City bike',
        area: 'Nasr City',
        meetingPlace: 'City Stars',
        type: 'sale',
        photos: [],
      },
    });
    assert.equal(listingRes.status, 201);
    const { id: listingId, qrToken } = listingRes.body.listing;

    // Buyer adds listing to cart
    const addCart = await api('/api/cart', {
      method: 'POST',
      token: buyer.token,
      body: { listingId },
    });
    assert.equal(addCart.status, 201);

    // Seller deletes listing -> must soft-delete
    const delRes = await api('/api/listings/' + listingId, {
      method: 'DELETE',
      token: seller.token,
    });
    assert.equal(delRes.status, 200);

    // Verify DB row still exists with status='deleted' and deleted_at set
    const dbRow = db
      .prepare('SELECT status, deleted_at FROM listings WHERE id = ?')
      .get(listingId) as { status: string; deleted_at: string | null } | undefined;
    assert.ok(dbRow, 'Listing row should be preserved for soft delete');
    assert.equal(dbRow.status, 'deleted');
    assert.ok(dbRow.deleted_at);

    // Hidden from public list, mine=true list, single GET, buyer cart, and QR lookup
    const allList = await api<{ listings: Array<{ id: string }> }>('/api/listings', {
      token: buyer.token,
    });
    assert.equal(
      allList.body.listings.some((l) => l.id === listingId),
      false
    );

    const mineList = await api<{ listings: Array<{ id: string }> }>('/api/listings?mine=true', {
      token: seller.token,
    });
    assert.equal(
      mineList.body.listings.some((l) => l.id === listingId),
      false
    );

    const singleGet = await api(`/api/listings/${listingId}`, { token: seller.token });
    assert.equal(singleGet.status, 404);

    const buyerCart = await api<{ items: Array<{ listing: { id: string } }> }>('/api/cart', {
      token: buyer.token,
    });
    assert.equal(
      buyerCart.body.items.some((c) => c.listing.id === listingId),
      false
    );

    const qrLookup = await api(`/api/deals/lookup?qrToken=${encodeURIComponent(qrToken)}`, {
      token: buyer.token,
    });
    assert.ok(qrLookup.status === 400 || qrLookup.status === 404);

    const qrConfirm = await api('/api/deals/confirm', {
      method: 'POST',
      token: buyer.token,
      idempotencyKey: crypto.randomUUID(),
      body: { qrToken, paymentMethod: 'cash' },
    });
    assert.ok(qrConfirm.status === 400 || qrConfirm.status === 404);
  });

  it('5. Account deletion removes personal data while preserving anonymized wallet_transactions, points_ledger, and vouchers', async () => {
    const user = await registerTestUser();

    // Seed financial records: topup + withdrawal (with PII destination) + points + voucher
    const topup = await api('/api/wallet/topup', {
      method: 'POST',
      token: user.token,
      idempotencyKey: crypto.randomUUID(),
      body: { amountPiasters: 20000, method: 'instapay' },
    });
    assert.equal(topup.status, 201);

    const withdraw = await api('/api/wallet/withdraw', {
      method: 'POST',
      token: user.token,
      idempotencyKey: crypto.randomUUID(),
      body: { amountPiasters: 5000, method: 'vodafone_cash', destination: '01099887766' },
    });
    assert.equal(withdraw.status, 201);

    // Give user 200 points so they can redeem a discount voucher
    db.prepare('INSERT INTO points_ledger (id, user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      `pts_test_${Date.now()}`,
      user.id,
      200,
      'sell_request_completed',
      'req_test',
      new Date().toISOString()
    );
    const redeem = await api<{ voucher: { id: string } }>('/api/points/redeem', {
      method: 'POST',
      token: user.token,
      idempotencyKey: crypto.randomUUID(),
      body: { points: 100, mode: 'discount' },
    });
    assert.equal(redeem.status, 201);
    const voucherId = redeem.body.voucher.id;

    // Snapshot transaction & ledger IDs before deletion
    const txIdsBefore = (
      db
        .prepare('SELECT id FROM wallet_transactions WHERE user_id = ?')
        .all(user.id) as Array<{ id: string }>
    ).map((r) => r.id);
    const ptsIdsBefore = (
      db
        .prepare('SELECT id FROM points_ledger WHERE user_id = ?')
        .all(user.id) as Array<{ id: string }>
    ).map((r) => r.id);
    assert.ok(txIdsBefore.length >= 2);
    assert.ok(ptsIdsBefore.length >= 2);

    // Delete account
    const delRes = await api<{ ok: boolean }>('/api/account', {
      method: 'DELETE',
      token: user.token,
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.ok, true);

    // Personal data must be gone
    const userRow = db.prepare('SELECT id FROM users WHERE id = ?').get(user.id);
    assert.equal(userRow, undefined);
    const addrRows = db.prepare('SELECT id FROM addresses WHERE user_id = ?').all(user.id);
    assert.equal(addrRows.length, 0);
    const sessRows = db.prepare('SELECT token_hash FROM sessions WHERE user_id = ?').all(user.id);
    assert.equal(sessRows.length, 0);

    // Financial records MUST remain, anonymized, and without withdrawal destination PII
    for (const txId of txIdsBefore) {
      const tx = db
        .prepare('SELECT user_id, note FROM wallet_transactions WHERE id = ?')
        .get(txId) as { user_id: string; note: string } | undefined;
      assert.ok(tx, `wallet_transaction ${txId} must be preserved`);
      assert.notEqual(tx.user_id, user.id);
      assert.match(tx.user_id, /^anon_/);
      assert.equal(tx.note.includes('01099887766'), false, 'PII destination must be scrubbed');
    }

    for (const ptsId of ptsIdsBefore) {
      const pts = db
        .prepare('SELECT user_id FROM points_ledger WHERE id = ?')
        .get(ptsId) as { user_id: string } | undefined;
      assert.ok(pts, `points_ledger ${ptsId} must be preserved`);
      assert.notEqual(pts.user_id, user.id);
      assert.match(pts.user_id, /^anon_/);
    }

    const voucher = db
      .prepare('SELECT user_id, status FROM vouchers WHERE id = ?')
      .get(voucherId) as { user_id: string; status: string } | undefined;
    assert.ok(voucher, 'voucher record must be preserved');
    assert.match(voucher.user_id, /^anon_/);
    assert.equal(voucher.status, 'revoked');
  });

  it('6. Security headers and strict CSRF/Origin checks (including requests without Origin)', async () => {
    // Check security headers in dev and prod
    prodFlag = true;
    const hdrRes = await api('/api/catalog');
    assert.equal(hdrRes.status, 200);
    assert.ok(hdrRes.headers.get('content-security-policy')?.includes("default-src 'self'"));
    assert.equal(hdrRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(hdrRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.ok(hdrRes.headers.get('permissions-policy')?.includes('camera=(self)'));
    assert.ok(hdrRes.headers.get('strict-transport-security')?.includes('max-age='));
    assert.equal(hdrRes.headers.get('x-powered-by'), null);
    prodFlag = false;

    const user = await registerTestUser();

    // Cross-origin Origin header must be rejected with 403
    const evilOrigin = await api<{ code: string }>('/api/support', {
      method: 'POST',
      cookie: `mugawer_session=${user.sessionCookie}; mugawer_csrf=${user.csrfCookie}`,
      origin: 'https://evil-site.example',
      csrfToken: user.csrfCookie,
      body: { subject: 'Hi', message: 'Cross-origin attempt' },
    });
    assert.equal(evilOrigin.status, 403);
    assert.equal(evilOrigin.body.code, 'CSRF_ORIGIN_MISMATCH');

    // Missing Origin AND missing CSRF/Bearer token on cookie-authed POST must be rejected (403)
    const missingOriginNoCsrf = await api<{ code: string }>('/api/support', {
      method: 'POST',
      cookie: `mugawer_session=${user.sessionCookie}`,
      origin: null,
      body: { subject: 'Hi', message: 'No origin and no CSRF token' },
    });
    assert.equal(missingOriginNoCsrf.status, 403);
    assert.equal(missingOriginNoCsrf.body.code, 'CSRF_TOKEN_REQUIRED');

    // Missing Origin WITH valid double-submit CSRF cookie + X-CSRF-Token header succeeds
    const validDoubleSubmit = await api('/api/support', {
      method: 'POST',
      cookie: `mugawer_session=${user.sessionCookie}; mugawer_csrf=${user.csrfCookie}`,
      origin: null,
      csrfToken: user.csrfCookie,
      body: { subject: 'Valid', message: 'Double submit CSRF works without Origin' },
    });
    assert.equal(validDoubleSubmit.status, 201);

    // Spoofed/invalid Authorization: Bearer header without Origin or CSRF MUST be rejected (403)
    const spoofedBearerLogin = await api<{ code: string }>('/api/auth/login', {
      method: 'POST',
      origin: null,
      token: 'fake-bearer-token-0000000000000000',
      body: { method: 'phone', identifier: user.mobile, password: user.password },
    });
    assert.equal(spoofedBearerLogin.status, 403);
    assert.equal(spoofedBearerLogin.body.code, 'CSRF_TOKEN_REQUIRED');

    const spoofedBearerSupport = await api<{ code: string }>('/api/support', {
      method: 'POST',
      origin: null,
      cookie: `mugawer_session=${user.sessionCookie}`,
      token: 'fake-bearer-token-0000000000000000',
      body: { subject: 'Spoof', message: 'Trying to bypass CSRF with fake bearer' },
    });
    assert.equal(spoofedBearerSupport.status, 403);
    assert.equal(spoofedBearerSupport.body.code, 'CSRF_TOKEN_REQUIRED');
  });

  it('7. Hardening: foreign addressId blocked, soft-deleted listing hides chats, password change revokes other sessions, business deletion anonymizes ledger', async () => {
    const owner = await registerTestUser();
    const other = await registerTestUser();

    // Foreign addressId on POST /api/sell-requests must return 403
    const ownerAddrs = await api<{ addresses: Array<{ id: string }> }>('/api/addresses', {
      token: owner.token,
    });
    const ownerAddrId = ownerAddrs.body.addresses[0]?.id;
    assert.ok(ownerAddrId);

    const foreignAddrReq = await api('/api/sell-requests', {
      method: 'POST',
      token: other.token,
      idempotencyKey: crypto.randomUUID(),
      body: {
        items: [{ catalogItemId: 'plastic_pet', quantity: 2, inputUnit: 'kg' }],
        addressId: ownerAddrId,
        addressSnapshot: 'المعادي، القاهرة',
        paymentPreference: 'cash',
      },
    });
    assert.equal(foreignAddrReq.status, 403);

    // Soft-deleted listing must hide its chat on direct /api/chats/:chatId & messages routes
    const lstRes = await api<{ listing: { id: string } }>('/api/listings', {
      method: 'POST',
      token: owner.token,
      body: {
        title: 'مروحة مكتب نظيفة',
        category: 'appliances',
        pricePiasters: 35000,
        condition: 'جيدة',
        description: 'تعمل بكفاءة',
        area: 'المعادي، القاهرة',
        meetingPlace: 'مترو المعادي',
        type: 'sale',
      },
    });
    assert.equal(lstRes.status, 201);
    const listingId = lstRes.body.listing.id;

    const chatRes = await api<{ chatId: string }>('/api/chats', {
      method: 'POST',
      token: other.token,
      body: { listingId, message: 'هل ما زالت متاحة؟' },
    });
    assert.equal(chatRes.status, 201);
    const chatId = chatRes.body.chatId;

    const softDel = await api(`/api/listings/${listingId}`, {
      method: 'DELETE',
      token: owner.token,
    });
    assert.equal(softDel.status, 200);

    const directChat = await api(`/api/chats/${chatId}`, { token: other.token });
    assert.equal(directChat.status, 404);
    const directMsgs = await api(`/api/chats/${chatId}/messages`, { token: other.token });
    assert.equal(directMsgs.status, 404);
    const postAfterDel = await api(`/api/chats/${chatId}/messages`, {
      method: 'POST',
      token: other.token,
      body: { body: 'رسالة بعد الحذف' },
    });
    assert.equal(postAfterDel.status, 404);

    // Changing password must revoke other active sessions while keeping current session valid
    const secondLogin = await api<{ token: string }>('/api/auth/login', {
      method: 'POST',
      origin: baseUrl,
      body: { method: 'phone', identifier: owner.mobile, password: owner.password },
    });
    assert.equal(secondLogin.status, 200);
    const secondToken = secondLogin.body.token;

    const chPwd = await api('/api/account/change-password', {
      method: 'POST',
      token: owner.token,
      body: {
        currentPassword: owner.password,
        newPassword: 'NewStrong!456',
        confirmPassword: 'NewStrong!456',
      },
    });
    assert.equal(chPwd.status, 200);

    const currentStillValid = await api<{ authenticated: boolean }>('/api/auth/me', {
      token: owner.token,
    });
    assert.equal(currentStillValid.body.authenticated, true);
    const otherRevoked = await api<{ authenticated: boolean }>('/api/auth/me', {
      token: secondToken,
    });
    assert.equal(otherRevoked.body.authenticated, false);

    // Business account deletion must preserve anonymized wallet_transactions, purge idempotency_keys, and keep reconciliation at 0 mismatches
    const bizSeq = ++userSeq;
    const bizReg = await api<{ token: string; user: { id: string } }>('/api/v1/business/register', {
      method: 'POST',
      origin: baseUrl,
      forwardedFor: `10.1.0.${bizSeq}`,
      body: {
        businessName: 'مطعم النيل التجريبي',
        activityType: 'restaurant',
        responsibleName: 'محمود علي',
        mobile: `010${String(20000000 + bizSeq).slice(0, 8)}`,
        email: `biz${bizSeq}@example.com`,
        username: `bizuser_${bizSeq}`,
        password: 'BizPass!123',
        confirmPassword: 'BizPass!123',
        address: 'شارع 9، المعادي، القاهرة',
        governorate: 'Cairo',
        countryCode: 'eg',
        lat: 29.96,
        lng: 31.25,
        language: 'ar',
      },
    });
    assert.equal(bizReg.status, 201);
    const bizUserId = bizReg.body.user.id;
    const bizToken = bizReg.body.token;

    const bizTopup = await api('/api/v1/business/wallet/topup', {
      method: 'POST',
      token: bizToken,
      idempotencyKey: crypto.randomUUID(),
      body: { amountPiasters: 10000, method: 'instapay' },
    });
    assert.equal(bizTopup.status, 201);

    const bizTxBefore = (
      db
        .prepare('SELECT id FROM wallet_transactions WHERE user_id = ?')
        .all(bizUserId) as Array<{ id: string }>
    ).map((r) => r.id);
    assert.ok(bizTxBefore.length >= 1);

    const bizDel = await api<{ ok: boolean }>('/api/v1/business/account', {
      method: 'DELETE',
      token: bizToken,
    });
    assert.equal(bizDel.status, 200);
    assert.equal(bizDel.body.ok, true);

    assert.equal(db.prepare('SELECT id FROM users WHERE id = ?').get(bizUserId), undefined);
    assert.equal(db.prepare('SELECT id FROM businesses WHERE user_id = ?').get(bizUserId), undefined);
    assert.equal(
      (db.prepare('SELECT key FROM idempotency_keys WHERE user_id = ?').all(bizUserId) as unknown[]).length,
      0
    );

    for (const txId of bizTxBefore) {
      const tx = db
        .prepare('SELECT user_id FROM wallet_transactions WHERE id = ?')
        .get(txId) as { user_id: string } | undefined;
      assert.ok(tx, `business wallet_transaction ${txId} must be preserved`);
      assert.notEqual(tx.user_id, bizUserId);
      assert.match(tx.user_id, /^anon_/);
    }

    const recon = reconcileWallets(db);
    assert.equal(recon.ok, true, `Expected 0 reconciliation mismatches, got ${JSON.stringify(recon.mismatches)}`);
  });

  it('8. Malformed Cookie header does not crash and leftmost X-Forwarded-For spoofing cannot bypass rate limits', async () => {
    const malformed = await api<{ authenticated: boolean }>('/api/auth/me', {
      cookie: 'broken=%E0%A4%A; mugawer_session=%ZZinvalid',
    });
    assert.equal(malformed.status, 200);
    assert.equal(malformed.body.authenticated, false);

    rateLimitStore.reset();
    const targetUsername = `spoof_target_${++userSeq}`;
    let lastStatus = 0;
    let lastCode: unknown = '';

    for (let i = 1; i <= 6; i += 1) {
      const attempt = await api<{ code?: string }>('/api/auth/login', {
        method: 'POST',
        origin: baseUrl,
        forwardedFor: `1.1.1.${i}, 203.0.113.99`,
        body: {
          username: targetUsername,
          password: 'WrongPassword!123',
        },
      });
      lastStatus = attempt.status;
      lastCode = attempt.body.code;
      if (i <= 5) {
        assert.equal(attempt.status, 401, `Attempt ${i} should fail auth before rate limit`);
      }
    }

    assert.equal(lastStatus, 429, '6th login attempt from same proxy hop must be rate limited even with spoofed leftmost IP');
    assert.equal(lastCode, 'RATE_LIMITED');
  });
});

