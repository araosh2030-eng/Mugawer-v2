import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { TtlCache } from './cache';
import { MemoryRateLimitStore } from './middleware/rateLimit';
import { isQuietStaticPath } from './middleware/requestLogger';
import { appendWalletLedgerEntry, reconcileWallets } from './ledger';
import { fetchExternalWithTimeout, UpstreamTimeoutError } from './httpClient';
import {
  canAutoRetryRequest,
  computeBackoffDelayMs,
  fetchWithTimeoutAndRetry,
  HttpTimeoutError,
} from '../src/lib/httpFetch';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugawer-scale-test-'));
const tempDbPath = path.join(tempDir, 'scale-test.sqlite');
process.env.MUGAWER_DB_PATH = tempDbPath;

let server: Server;
let baseUrl = '';
let db: DatabaseSync;
let seedDemoDataFn: typeof import('./seed').seedDemoData;
let capturedLogs: string[] = [];
let appCacheInstance: TtlCache;
let simulateDbHealthFailure = false;

interface ApiResult<T = Record<string, unknown>> {
  status: number;
  headers: Headers;
  body: T;
}

async function api<T = Record<string, unknown>>(
  route: string,
  options: {
    method?: string;
    token?: string;
    idempotencyKey?: string;
    forwardedFor?: string;
    cookie?: string;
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
  if (options.cookie) {
    headers['Cookie'] = options.cookie;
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
  };
}

let userSeq = 1;
async function registerCitizen() {
  const seq = userSeq++;
  const username = `scale_cit_${seq}`;
  const mobile = `010${String(40000000 + seq).slice(0, 8)}`;
  const password = 'ScaleUser#2026!';
  const ip = `198.51.102.${(seq % 200) + 1}`;

  const res = await api<{
    token: string;
    user: { id: string; username: string; mobile: string };
  }>('/api/auth/register', {
    method: 'POST',
    forwardedFor: ip,
    body: {
      firstName: 'Tarek',
      secondName: `Scale${seq}`,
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

  assert.equal(res.status, 201, `Register failed: ${JSON.stringify(res.body)}`);
  return {
    id: res.body.user.id,
    username,
    mobile,
    password,
    token: res.body.token,
    ip,
  };
}

function countDbPrepareCalls<T>(fn: () => Promise<T>): Promise<{ result: T; queries: number }> {
  const originalPrepare = db.prepare.bind(db);
  let queries = 0;
  (db as unknown as { prepare: typeof db.prepare }).prepare = ((sql: string) => {
    queries += 1;
    return originalPrepare(sql);
  }) as typeof db.prepare;

  return fn()
    .then((result) => ({ result, queries }))
    .finally(() => {
      (db as unknown as { prepare: typeof db.prepare }).prepare = originalPrepare;
    });
}

before(async () => {
  const dbMod = await import('./db');
  db = dbMod.db;
  const seedMod = await import('./seed');
  seedDemoDataFn = seedMod.seedDemoData;
  const serverMod = await import('../server');
  appCacheInstance = new TtlCache({ defaultTtlMs: 60_000 });

  const { app } = serverMod.createApiApp({
    isProd: () => false,
    rateLimitStore: new MemoryRateLimitStore(),
    cache: appCacheInstance,
    logWriter: (line) => {
      capturedLogs.push(line);
    },
    healthDbCheck: () => {
      if (simulateDbHealthFailure) {
        throw new Error('Simulated disk I/O error');
      }
      db.prepare('SELECT 1 AS ok').get();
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
  await new Promise<void>((resolve) => {
    if (server) server.close(() => resolve());
    else resolve();
  });
  try {
    db.close();
  } catch {
    // ignore
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('1. Cursor pagination across list endpoints', () => {
  it('paginates 45 listings with default 20/page, 0 duplicates, 0 gaps, caps limit at 50, rejects bad cursor', async () => {
    const seller = await registerCitizen();
    const baseTime = Date.UTC(2026, 10, 1, 10, 0, 0);
    const insertListing = db.prepare(`
      INSERT INTO listings (
        id, seller_id, seller_name, title, category, price_piasters, condition, description,
        photos_json, area, lat, lng, meeting_place, phone_visible, seller_phone, type, status, qr_token, is_demo_neighbor, deleted_at, created_at
      ) VALUES (?, ?, 'Tarek Scale', ?, 'appliances', ?, 'Good', 'Desc', '["/assets/store/desk.jpg"]', 'Maadi', 29.96, 31.25, 'Square', 0, '01000000000', 'sale', 'active', ?, 0, NULL, ?)
    `);

    const insertedIds: string[] = [];
    for (let i = 0; i < 45; i += 1) {
      const id = `lst_page_${String(i).padStart(3, '0')}`;
      const createdAt = new Date(baseTime + i * 1000).toISOString();
      insertListing.run(id, seller.id, `Item #${i}`, 10000 + i * 500, `tok_pg_${i}`, createdAt);
      insertedIds.push(id);
    }

    // Walk all pages with default limit (20)
    const collected: string[] = [];
    let cursor: string | null = null;
    const pageSizes: number[] = [];

    do {
      const qs: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
      const res: ApiResult<{
        listings: Array<{ id: string }>;
        nextCursor: string | null;
      }> = await api<{
        listings: Array<{ id: string }>;
        nextCursor: string | null;
      }>(`/api/listings${qs}`);
      assert.equal(res.status, 200);
      pageSizes.push(res.body.listings.length);
      for (const item of res.body.listings) {
        collected.push(item.id);
      }
      cursor = res.body.nextCursor;
    } while (cursor);

    assert.deepEqual(pageSizes, [20, 20, 5]);
    assert.equal(collected.length, 45);
    assert.equal(new Set(collected).size, 45, 'Must contain 0 duplicates');
    // Ordered newest first -> reverse of insertion order
    assert.deepEqual(collected, [...insertedIds].reverse());

    // Limit > 50 is capped at 50 (insert 10 more to exceed 50)
    for (let i = 45; i < 55; i += 1) {
      const id = `lst_page_${String(i).padStart(3, '0')}`;
      insertListing.run(
        id,
        seller.id,
        `Item #${i}`,
        10000 + i * 500,
        `tok_pg_${i}`,
        new Date(baseTime + i * 1000).toISOString()
      );
    }
    const cappedRes = await api<{
      listings: Array<{ id: string }>;
      nextCursor: string | null;
    }>('/api/listings?limit=999');
    assert.equal(cappedRes.status, 200);
    assert.equal(cappedRes.body.listings.length, 50);
    assert.ok(cappedRes.body.nextCursor !== null);

    // Malformed cursor returns 400 INVALID_CURSOR
    const badRes = await api<{ code?: string }>('/api/listings?cursor=not-a-valid-cursor');
    assert.equal(badRes.status, 400);
    assert.equal(badRes.body.code, 'INVALID_CURSOR');
  });

  it('paginates sell requests and wallet transactions with 20/page and 0 duplicates/gaps', async () => {
    const user = await registerCitizen();
    const baseTime = Date.UTC(2026, 10, 2, 8, 0, 0);

    // Insert 25 sell requests
    const insertReq = db.prepare(`
      INSERT INTO sell_requests (
        id, user_id, items_json, estimated_total_piasters, address_snapshot,
        payment_preference, status, status_history_json, points_earned, created_at
      ) VALUES (?, ?, '[]', 5000, 'Maadi', 'cash', 'requested', '[]', 0, ?)
    `);
    for (let i = 0; i < 25; i += 1) {
      insertReq.run(
        `req_pg_${String(i).padStart(3, '0')}`,
        user.id,
        new Date(baseTime + i * 1000).toISOString()
      );
    }

    const reqPage1 = await api<{ requests: Array<{ id: string }>; nextCursor: string | null }>(
      '/api/sell-requests',
      { token: user.token }
    );
    assert.equal(reqPage1.status, 200);
    assert.equal(reqPage1.body.requests.length, 20);
    assert.ok(reqPage1.body.nextCursor);

    const reqPage2 = await api<{ requests: Array<{ id: string }>; nextCursor: string | null }>(
      `/api/sell-requests?cursor=${encodeURIComponent(reqPage1.body.nextCursor!)}`,
      { token: user.token }
    );
    assert.equal(reqPage2.status, 200);
    assert.equal(reqPage2.body.requests.length, 5);
    assert.equal(reqPage2.body.nextCursor, null);
    const allReqIds = [...reqPage1.body.requests, ...reqPage2.body.requests].map((r) => r.id);
    assert.equal(new Set(allReqIds).size, 25);

    // Insert 25 wallet ledger entries via appendWalletLedgerEntry
    for (let i = 0; i < 25; i += 1) {
      appendWalletLedgerEntry(db, {
        userId: user.id,
        type: 'topup',
        amountPiasters: 1000,
        method: 'instapay',
        note: `Topup #${i}`,
        createdAt: new Date(baseTime + i * 1000).toISOString(),
      });
    }

    const walPage1 = await api<{
      balancePiasters: number;
      transactions: Array<{ id: string }>;
      nextCursor: string | null;
    }>('/api/wallet', { token: user.token });
    assert.equal(walPage1.status, 200);
    assert.equal(walPage1.body.balancePiasters, 25_000);
    assert.equal(walPage1.body.transactions.length, 20);
    assert.ok(walPage1.body.nextCursor);

    const walPage2 = await api<{
      transactions: Array<{ id: string }>;
      nextCursor: string | null;
    }>(`/api/wallet?cursor=${encodeURIComponent(walPage1.body.nextCursor!)}`, {
      token: user.token,
    });
    assert.equal(walPage2.status, 200);
    assert.equal(walPage2.body.transactions.length, 5);
    assert.equal(walPage2.body.nextCursor, null);
    const allTxIds = [...walPage1.body.transactions, ...walPage2.body.transactions].map((t) => t.id);
    assert.equal(new Set(allTxIds).size, 25);
  });
});

describe('2. Chat N+1 elimination, message pagination, and per-user unread tracking', () => {
  it('executes constant SQL query count for GET /api/chats with 1 vs 30 conversations', async () => {
    const buyer = await registerCitizen();
    const seller = await registerCitizen();
    const baseTime = Date.UTC(2026, 10, 3, 12, 0, 0);

    const insertListing = db.prepare(`
      INSERT INTO listings (
        id, seller_id, seller_name, title, category, price_piasters, condition, description,
        photos_json, area, lat, lng, meeting_place, phone_visible, seller_phone, type, status, qr_token, is_demo_neighbor, deleted_at, created_at
      ) VALUES (?, ?, 'Seller Name', ?, 'furniture', 50000, 'Good', 'Desc', '[]', 'Maadi', 29.96, 31.25, 'Metro', 0, '01000000001', 'sale', 'active', ?, 0, NULL, ?)
    `);
    const insertChat = db.prepare(`
      INSERT INTO chats (id, listing_id, buyer_id, seller_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertMsg = db.prepare(`
      INSERT INTO chat_messages (id, chat_id, sender_id, body, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    // Create 1 conversation
    const l0 = 'lst_n1_0';
    const c0 = 'chat_n1_0';
    const t0 = new Date(baseTime).toISOString();
    insertListing.run(l0, seller.id, 'N+1 Item 0', 'tok_n1_0', t0);
    insertChat.run(c0, l0, buyer.id, seller.id, t0, t0);
    insertMsg.run('msg_n1_0', c0, seller.id, 'Hello from seller 0', t0);

    const run1 = await countDbPrepareCalls(() =>
      api<{ chats: Array<{ id: string; unreadCount: number }>; totalUnread: number }>('/api/chats', {
        token: buyer.token,
      })
    );
    assert.equal(run1.result.status, 200);
    assert.equal(run1.result.body.chats.length, 1);
    assert.equal(run1.result.body.totalUnread, 1);

    // Add 29 more conversations (30 total)
    for (let i = 1; i < 30; i += 1) {
      const lid = `lst_n1_${i}`;
      const cid = `chat_n1_${i}`;
      const ts = new Date(baseTime + i * 1000).toISOString();
      insertListing.run(lid, seller.id, `N+1 Item ${i}`, `tok_n1_${i}`, ts);
      insertChat.run(cid, lid, buyer.id, seller.id, ts, ts);
      insertMsg.run(`msg_n1_${i}`, cid, seller.id, `Hello from seller ${i}`, ts);
    }

    const run30 = await countDbPrepareCalls(() =>
      api<{
        chats: Array<{ id: string; unreadCount: number; lastMessage: { body: string } | null }>;
        totalUnread: number;
        nextCursor: string | null;
      }>('/api/chats', { token: buyer.token })
    );
    assert.equal(run30.result.status, 200);
    assert.equal(run30.result.body.chats.length, 20);
    assert.ok(run30.result.body.nextCursor !== null);
    assert.equal(run30.result.body.totalUnread, 30);
    assert.equal(
      run30.queries,
      run1.queries,
      `Expected constant SQL query count (1 chat: ${run1.queries}, 30 chats: ${run30.queries})`
    );
  });

  it('tracks unread counts per user, paginates messages, and clears unread when opened', async () => {
    const buyer = await registerCitizen();
    const seller = await registerCitizen();
    const baseTime = Date.UTC(2026, 10, 4, 9, 0, 0);

    db.prepare(`
      INSERT INTO listings (
        id, seller_id, seller_name, title, category, price_piasters, condition, description,
        photos_json, area, lat, lng, meeting_place, phone_visible, seller_phone, type, status, qr_token, is_demo_neighbor, deleted_at, created_at
      ) VALUES ('lst_unread_1', ?, 'Seller Lamp', 'Desk Lamp', 'furniture', 20000, 'Like new', 'Lamp', '[]', 'Maadi', 29.96, 31.25, 'Gate 1', 0, '01000000002', 'sale', 'active', 'tok_unread_1', 0, NULL, ?)
    `).run(seller.id, new Date(baseTime).toISOString());

    db.prepare(
      `INSERT INTO chats (id, listing_id, buyer_id, seller_id, created_at, updated_at) VALUES ('chat_unread_1', 'lst_unread_1', ?, ?, ?, ?)`
    ).run(
      buyer.id,
      seller.id,
      new Date(baseTime).toISOString(),
      new Date(baseTime + 25_000).toISOString()
    );

    // Insert 25 messages from seller
    const insMsg = db.prepare(
      `INSERT INTO chat_messages (id, chat_id, sender_id, body, created_at) VALUES (?, 'chat_unread_1', ?, ?, ?)`
    );
    for (let i = 0; i < 25; i += 1) {
      insMsg.run(
        `msg_u_${String(i).padStart(2, '0')}`,
        seller.id,
        `Seller message #${i}`,
        new Date(baseTime + (i + 1) * 1000).toISOString()
      );
    }

    // Buyer sees 25 unread in /api/chats and /api/auth/me
    const beforeChats = await api<{
      chats: Array<{ id: string; unreadCount: number }>;
      totalUnread: number;
    }>('/api/chats', { token: buyer.token });
    assert.equal(beforeChats.status, 200);
    assert.equal(beforeChats.body.totalUnread, 25);
    assert.equal(beforeChats.body.chats[0].unreadCount, 25);

    const meBefore = await api<{ unreadChatsCount: number }>('/api/auth/me', {
      token: buyer.token,
    });
    assert.equal(meBefore.body.unreadChatsCount, 25);

    // Seller sent all messages -> seller has 0 unread
    const sellerChats = await api<{ totalUnread: number }>('/api/chats', { token: seller.token });
    assert.equal(sellerChats.body.totalUnread, 0);

    // Buyer opens chat messages -> page 1 returns latest 20 in chronological order & marks read
    const msgPage1 = await api<{
      messages: Array<{ id: string; body: string }>;
      nextCursor: string | null;
      totalUnread: number;
    }>('/api/chats/chat_unread_1/messages', { token: buyer.token });
    assert.equal(msgPage1.status, 200);
    assert.equal(msgPage1.body.messages.length, 20);
    assert.equal(msgPage1.body.messages[0].id, 'msg_u_05');
    assert.equal(msgPage1.body.messages[19].id, 'msg_u_24');
    assert.ok(msgPage1.body.nextCursor);
    assert.equal(msgPage1.body.totalUnread, 0);

    // Fetch older 5 messages via cursor
    const msgPage2 = await api<{
      messages: Array<{ id: string }>;
      nextCursor: string | null;
    }>(
      `/api/chats/chat_unread_1/messages?cursor=${encodeURIComponent(msgPage1.body.nextCursor!)}`,
      { token: buyer.token }
    );
    assert.equal(msgPage2.status, 200);
    assert.equal(msgPage2.body.messages.length, 5);
    assert.equal(msgPage2.body.messages[0].id, 'msg_u_00');
    assert.equal(msgPage2.body.messages[4].id, 'msg_u_04');
    assert.equal(msgPage2.body.nextCursor, null);

    // Confirm unread count stayed 0 in /api/chats
    const afterChats = await api<{ totalUnread: number }>('/api/chats', { token: buyer.token });
    assert.equal(afterChats.body.totalUnread, 0);
  });
});

describe('3. Health endpoint, structured JSON logs, and secret redaction', () => {
  it('returns 200 healthy and 503 degraded when DB fails, with no secrets or auth required', async () => {
    const okRes = await api<{
      status: string;
      uptimeSeconds: number;
      version: string;
      database: string;
    }>('/api/health');
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.status, 'ok');
    assert.equal(okRes.body.database, 'ok');
    assert.equal(typeof okRes.body.uptimeSeconds, 'number');
    assert.equal(typeof okRes.body.version, 'string');
    assert.ok(okRes.headers.get('x-request-id'));
    assert.equal(Object.keys(okRes.body).sort().join(','), 'database,status,uptimeSeconds,version');

    simulateDbHealthFailure = true;
    try {
      const degradedRes = await api<{ status: string; database: string }>('/api/health');
      assert.equal(degradedRes.status, 503);
      assert.equal(degradedRes.body.status, 'degraded');
      assert.equal(degradedRes.body.database, 'error');
    } finally {
      simulateDbHealthFailure = false;
    }
  });

  it('writes single-line JSON logs without leaking passwords, tokens, QR tokens, idempotency keys, or phones', async () => {
    const user = await registerCitizen();
    capturedLogs = [];

    const secretQr = 'MGW-ABCDEF1234567890ABCDEF1234567890';
    const secretIdemKey = crypto.randomUUID();

    // 1. Login request
    await api('/api/auth/login', {
      method: 'POST',
      forwardedFor: user.ip,
      body: {
        method: 'phone',
        identifier: user.mobile,
        password: user.password,
      },
    });

    // 2. QR lookup with query string token
    await api(`/api/deals/lookup?qrToken=${encodeURIComponent(secretQr)}`, {
      token: user.token,
    });

    // 3. Wallet top-up with Bearer + Idempotency-Key
    await api('/api/wallet/topup', {
      method: 'POST',
      token: user.token,
      idempotencyKey: secretIdemKey,
      body: { amountPiasters: 5000, method: 'instapay' },
    });

    assert.ok(capturedLogs.length >= 3, 'Expected at least 3 structured log lines');
    for (const line of capturedLogs) {
      assert.equal(line.includes('\n'), false, 'Each log entry must be a single line');
      const parsed = JSON.parse(line) as Record<string, unknown>;
      assert.equal(typeof parsed.requestId, 'string');
      assert.equal(typeof parsed.method, 'string');
      assert.equal(typeof parsed.path, 'string');
      assert.equal(typeof parsed.status, 'number');
      assert.equal(typeof parsed.durationMs, 'number');
      assert.equal(String(parsed.path).includes('?'), false, 'Log path must strip query params');

      // Secret redaction checks
      assert.equal(line.includes(user.password), false, 'Password must never appear in logs');
      assert.equal(line.includes(user.token), false, 'Bearer token must never appear in logs');
      assert.equal(line.includes(user.mobile), false, 'Phone number must never appear in logs');
      assert.equal(line.includes(secretQr), false, 'QR token must never appear in logs');
      assert.equal(line.includes(secretIdemKey), false, 'Idempotency key must never appear in logs');
    }

    // Static / Vite dev assets stay quiet on 2xx/3xx while /api/* is always logged
    assert.equal(isQuietStaticPath('/src/components/PageErrorBoundary.tsx'), true);
    assert.equal(isQuietStaticPath('/@vite/client'), true);
    assert.equal(isQuietStaticPath('/assets/logo.png'), true);
    assert.equal(isQuietStaticPath('/api/health'), false);
    assert.equal(isQuietStaticPath('/api/listings'), false);
  });
});

describe('4. TTL cache behavior (public read cache only, never money/user data)', () => {
  it('caches and expires deterministically and supports invalidate/invalidatePrefix', () => {
    let now = 1_000_000;
    const cache = new TtlCache({ defaultTtlMs: 60_000, nowFn: () => now });

    cache.set('catalog:v1:20:first', { items: [1, 2, 3] });
    cache.set('catalog:v1:50:first', { items: [1, 2, 3, 4] });
    cache.set('offers:v1:20:first', { offers: ['a'] });

    assert.deepEqual(cache.get('catalog:v1:20:first'), { items: [1, 2, 3] });

    // Advance 59s -> still valid
    now += 59_000;
    assert.ok(cache.get('catalog:v1:20:first') !== undefined);

    // Advance 2s more -> expired
    now += 2_000;
    assert.equal(cache.get('catalog:v1:20:first'), undefined);

    // Prefix invalidation
    cache.set('catalog:v1:20:first', { items: [1] });
    cache.set('offers:v1:20:first', { offers: ['b'] });
    cache.invalidatePrefix('catalog:v1:');
    assert.equal(cache.get('catalog:v1:20:first'), undefined);
    assert.deepEqual(cache.get('offers:v1:20:first'), { offers: ['b'] });
  });

  it('serves repeat GET /api/catalog from TTL cache (0 DB queries) while GET /api/wallet stays live', async () => {
    appCacheInstance.clear();

    const firstCat = await countDbPrepareCalls(() =>
      api<{ items: unknown[] }>('/api/catalog?limit=20')
    );
    assert.equal(firstCat.result.status, 200);
    assert.ok(firstCat.queries >= 1);

    const secondCat = await countDbPrepareCalls(() =>
      api<{ items: unknown[] }>('/api/catalog?limit=20')
    );
    assert.equal(secondCat.result.status, 200);
    assert.equal(secondCat.queries, 0, 'Repeat catalog fetch must hit TTL cache with 0 DB queries');

    // Wallet must never be cached — top-up is reflected immediately
    const user = await registerCitizen();
    const w1 = await api<{ balancePiasters: number }>('/api/wallet', { token: user.token });
    assert.equal(w1.body.balancePiasters, 0);

    const topup = await api('/api/wallet/topup', {
      method: 'POST',
      token: user.token,
      idempotencyKey: crypto.randomUUID(),
      body: { amountPiasters: 15000, method: 'instapay' },
    });
    assert.equal(topup.status, 201);

    const w2 = await api<{ balancePiasters: number }>('/api/wallet', { token: user.token });
    assert.equal(w2.body.balancePiasters, 15000);
  });
});

describe('5. Dev-only seeding refuses production and preserves ledger integrity', () => {
  it('refuses to run scripts/db-seed.ts when NODE_ENV=production', () => {
    let failed = false;
    let stderr = '';
    try {
      execFileSync(process.execPath, ['--import', 'tsx', 'scripts/db-seed.ts'], {
        cwd: process.cwd(),
        env: { ...process.env, NODE_ENV: 'production', MUGAWER_DB_PATH: tempDbPath },
        stdio: 'pipe',
      });
    } catch (err: unknown) {
      failed = true;
      const e = err as { stderr?: Buffer; stdout?: Buffer };
      stderr = `${e.stderr?.toString('utf8') ?? ''}${e.stdout?.toString('utf8') ?? ''}`;
    }
    assert.equal(failed, true, 'Seed script must exit non-zero in production');
    assert.match(stderr, /Refusing to run demo seed script in NODE_ENV=production/i);
  });

  it('seeds demo data in development mode with 0 ledger reconciliation mismatches', () => {
    const summary = seedDemoDataFn(db, { bulkListings: 25, env: 'development' });
    assert.equal(summary.seededUsers, 4);
    assert.equal(summary.seededListings, 4);
    assert.equal(summary.seededBulkListings, 25);

    const rec = reconcileWallets(db);
    assert.equal(rec.mismatches.length, 0, `Ledger mismatches: ${JSON.stringify(rec.mismatches)}`);
  });
});

describe('6. Client & server fetch timeouts and safe retry rules', () => {
  it('retries GET on 503 with backoff, never retries POST without Idempotency-Key, retries POST with Idempotency-Key', async () => {
    // Pure helper checks
    assert.equal(canAutoRetryRequest('GET', new Headers()), true);
    assert.equal(canAutoRetryRequest('POST', new Headers()), false);
    assert.equal(
      canAutoRetryRequest('POST', new Headers({ 'Idempotency-Key': 'idem-key-12345678' })),
      true
    );
    assert.ok(computeBackoffDelayMs(0, 200, () => 0) === 200);
    assert.ok(computeBackoffDelayMs(2, 200, () => 0) === 800);

    // 1) GET retries 3 times on 503 then succeeds on attempt 4
    let getAttempts = 0;
    const getRes = await fetchWithTimeoutAndRetry('https://example.test/items', {
      method: 'GET',
      maxRetries: 3,
      baseDelayMs: 5,
      fetchImpl: async () => {
        getAttempts += 1;
        if (getAttempts <= 3) return new Response('{}', { status: 503 });
        return new Response('{"ok":true}', { status: 200 });
      },
    });
    assert.equal(getRes.status, 200);
    assert.equal(getAttempts, 4);

    // 2) POST without Idempotency-Key NEVER retries even on 503
    let postNoKeyAttempts = 0;
    const postNoKeyRes = await fetchWithTimeoutAndRetry('https://example.test/submit', {
      method: 'POST',
      maxRetries: 3,
      baseDelayMs: 5,
      fetchImpl: async () => {
        postNoKeyAttempts += 1;
        return new Response('{}', { status: 503 });
      },
    });
    assert.equal(postNoKeyRes.status, 503);
    assert.equal(postNoKeyAttempts, 1, 'POST without Idempotency-Key must NEVER auto-retry');

    // 3) POST WITH Idempotency-Key retries and preserves exact Idempotency-Key header
    const seenKeys: Array<string | null> = [];
    const idemKey = crypto.randomUUID();
    const postWithKeyRes = await fetchWithTimeoutAndRetry('https://example.test/wallet/topup', {
      method: 'POST',
      headers: { 'Idempotency-Key': idemKey },
      maxRetries: 2,
      baseDelayMs: 5,
      fetchImpl: async (_input, init) => {
        const hdrs = new Headers(init?.headers);
        seenKeys.push(hdrs.get('Idempotency-Key'));
        if (seenKeys.length < 2) return new Response('{}', { status: 503 });
        return new Response('{"ok":true}', { status: 200 });
      },
    });
    assert.equal(postWithKeyRes.status, 200);
    assert.deepEqual(seenKeys, [idemKey, idemKey]);

    // 4) Client timeout throws HttpTimeoutError
    await assert.rejects(
      () =>
        fetchWithTimeoutAndRetry('https://example.test/slow', {
          method: 'POST',
          timeoutMs: 30,
          fetchImpl: (_input, init) =>
            new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => {
                reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
              });
            }),
        }),
      HttpTimeoutError
    );

    // 5) Server external fetch helper throws UpstreamTimeoutError on timeout
    await assert.rejects(
      () =>
        fetchExternalWithTimeout('https://example.test/slow-upstream', {
          timeoutMs: 30,
          fetchImpl: (_input, init) =>
            new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => {
                reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
              });
            }),
        }),
      UpstreamTimeoutError
    );
  });
});
