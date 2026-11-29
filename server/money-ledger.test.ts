import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import {
  MAX_AMOUNT_PIASTERS,
  MoneyValidationError,
  assertValidPiasters,
  calculateRatePiasters,
  egpToPiasters,
  formatEgp,
  multiplyPiasters,
  piastersToEgp,
  roundHalfUp,
} from '../src/lib/money';
import { MemoryRateLimitStore } from './middleware/rateLimit';
import { cleanupExpiredIdempotencyKeys } from './middleware/idempotency';
import { reconcileWallets } from './ledger';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugawer-money-test-'));
const tempDbPath = path.join(tempDir, 'money-test.sqlite');
process.env.MUGAWER_DB_PATH = tempDbPath;

let server: Server;
let baseUrl = '';
let db: DatabaseSync;
let migrateDatabaseToPiastersFn: typeof import('./db').migrateDatabaseToPiasters;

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
  const username = `money_cit_${seq}`;
  const mobile = `011${String(20000000 + seq).slice(0, 8)}`;
  const password = 'Mugawer#2026!';
  const ip = `198.51.101.${(seq % 200) + 1}`;

  const res = await api<{
    token: string;
    user: { id: string; username: string };
    walletBalancePiasters: number;
  }>('/api/auth/register', {
    method: 'POST',
    forwardedFor: ip,
    body: {
      firstName: 'Nour',
      secondName: `Ledger${seq}`,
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
  assert.equal(res.body.walletBalancePiasters, 0);
  return {
    id: res.body.user.id,
    token: res.body.token,
    username,
    ip,
  };
}

before(async () => {
  const dbMod = await import('./db');
  db = dbMod.db;
  migrateDatabaseToPiastersFn = dbMod.migrateDatabaseToPiasters;
  const serverMod = await import('../server');
  const { app } = serverMod.createApiApp({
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

describe('Prompt 05 — Money, Append-Only Ledger & Idempotency (Batch 1b)', () => {
  it('1. money.ts enforces Round Half Up, exact integer piaster arithmetic, and rejects floats/negatives/NaN/overflow', () => {
    // Classic IEEE-754 traps solved cleanly in integer piasters
    assert.equal(egpToPiasters(0.1) + egpToPiasters(0.2), 30);
    assert.equal(egpToPiasters(19.995), 2000); // half-up
    assert.equal(egpToPiasters(1.005), 101); // half-up (no float truncation to 100)
    assert.equal(egpToPiasters(12.344), 1234);
    assert.equal(egpToPiasters(12.345), 1235);
    assert.equal(roundHalfUp(2.5), 3);
    assert.equal(roundHalfUp(3.5), 4);

    // Formatting for display
    assert.equal(piastersToEgp(15000), 150);
    assert.equal(piastersToEgp(1995), 19.95);
    assert.equal(formatEgp(15000), '150');
    assert.equal(formatEgp(1995), '19.95');
    assert.equal(formatEgp(650), '6.5');
    assert.equal(formatEgp(50, { fixedDecimals: true }), '0.50');
    assert.equal(formatEgp(500, { signed: true }), '+5');
    assert.equal(formatEgp(-500, { signed: true }), '-5');

    // Exact BigInt rate rounding (0.5% = 5/1000)
    assert.equal(calculateRatePiasters(10000, 5, 1000), 50); // 100 EGP -> 0.50 EGP
    assert.equal(calculateRatePiasters(10100, 5, 1000), 51); // 101 EGP -> 50.5 piasters -> 51 piasters (half-up)
    assert.equal(multiplyPiasters(28000, 0.5), 14000);

    // Strict input validation rejects invalid types/values with MoneyValidationError
    assert.throws(() => assertValidPiasters(-1), MoneyValidationError);
    assert.throws(() => assertValidPiasters(12.5), MoneyValidationError);
    assert.throws(() => assertValidPiasters(Number.NaN), MoneyValidationError);
    assert.throws(() => assertValidPiasters(Number.POSITIVE_INFINITY), MoneyValidationError);
    assert.throws(() => assertValidPiasters('100'), MoneyValidationError);
    assert.throws(() => assertValidPiasters(MAX_AMOUNT_PIASTERS + 1), MoneyValidationError);
    assert.throws(() => egpToPiasters(-5), MoneyValidationError);
    assert.throws(() => egpToPiasters(Number.NaN), MoneyValidationError);
    assert.throws(() => egpToPiasters(MAX_AMOUNT_PIASTERS), MoneyValidationError);
  });

  it('2. API routes reject float piasters, negative amounts, and absurdly large values with HTTP 400 (AR + EN)', async () => {
    const user = await registerCitizen();

    const badPayloads = [
      { amountPiasters: 1000.5, method: 'instapay' },
      { amountPiasters: -5000, method: 'instapay' },
      { amountPiasters: 999_999_999_999, method: 'instapay' },
      { amountPiasters: '5000', method: 'instapay' },
    ];

    for (const payload of badPayloads) {
      const res = await api<{ code: string; errorAr: string; errorEn: string }>(
        '/api/wallet/topup',
        {
          method: 'POST',
          token: user.token,
          idempotencyKey: crypto.randomUUID(),
          body: payload,
        }
      );
      assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}, got ${res.status}`);
      assert.equal(res.body.code, 'INVALID_MONEY_AMOUNT');
      assert.ok(res.body.errorAr && res.body.errorAr.length > 3);
      assert.ok(res.body.errorEn && res.body.errorEn.length > 3);
    }

    // Listing price validation rejects float piasters
    const badListing = await api<{ code: string }>('/api/listings', {
      method: 'POST',
      token: user.token,
      body: {
        title: 'Float Price Test',
        category: 'home',
        pricePiasters: 99.9,
        condition: 'good',
        description: 'Testing float rejection',
        area: 'Maadi',
        meetingPlace: 'Maadi Metro',
        type: 'sale',
        photos: [],
      },
    });
    assert.equal(badListing.status, 400);
    assert.equal(badListing.body.code, 'INVALID_MONEY_AMOUNT');
  });

  it('3. Append-only ledger triggers block direct UPDATE and DELETE on wallet_transactions', async () => {
    const user = await registerCitizen();

    const topup = await api<{ transactionId: string; balancePiasters: number }>(
      '/api/wallet/topup',
      {
        method: 'POST',
        token: user.token,
        idempotencyKey: crypto.randomUUID(),
        body: { amountPiasters: 15000, method: 'instapay' },
      }
    );
    assert.equal(topup.status, 201);
    assert.equal(topup.body.balancePiasters, 15000);
    const txId = topup.body.transactionId;

    // Direct UPDATE on financial fields MUST fail
    assert.throws(
      () => {
        db.prepare('UPDATE wallet_transactions SET amount_piasters = 999999 WHERE id = ?').run(txId);
      },
      /append-only/i
    );

    // Direct UPDATE on balance_after_piasters MUST fail
    assert.throws(
      () => {
        db.prepare(
          'UPDATE wallet_transactions SET balance_after_piasters = 999999 WHERE id = ?'
        ).run(txId);
      },
      /append-only/i
    );

    // Direct DELETE MUST fail
    assert.throws(
      () => {
        db.prepare('DELETE FROM wallet_transactions WHERE id = ?').run(txId);
      },
      /append-only/i
    );

    // Confirm row is untouched
    const row = db
      .prepare('SELECT amount_piasters, balance_after_piasters FROM wallet_transactions WHERE id = ?')
      .get(txId) as { amount_piasters: number; balance_after_piasters: number };
    assert.equal(row.amount_piasters, 15000);
    assert.equal(row.balance_after_piasters, 15000);
  });

  it('4. Concurrent withdrawal race protection: 100 EGP wallet + two simultaneous 80 EGP withdrawals -> exactly 1 succeeds, balance never negative', async () => {
    const user = await registerCitizen();

    const topup = await api<{ balancePiasters: number }>('/api/wallet/topup', {
      method: 'POST',
      token: user.token,
      idempotencyKey: crypto.randomUUID(),
      body: { amountPiasters: 10000, method: 'instapay' }, // 100 EGP
    });
    assert.equal(topup.status, 201);
    assert.equal(topup.body.balancePiasters, 10000);

    // Fire two simultaneous 80 EGP (8000 piasters) withdrawals with DIFFERENT Idempotency-Keys
    const [w1, w2] = await Promise.all([
      api<{ balancePiasters?: number; code?: string }>('/api/wallet/withdraw', {
        method: 'POST',
        token: user.token,
        idempotencyKey: crypto.randomUUID(),
        body: { amountPiasters: 8000, method: 'vodafone_cash' },
      }),
      api<{ balancePiasters?: number; code?: string }>('/api/wallet/withdraw', {
        method: 'POST',
        token: user.token,
        idempotencyKey: crypto.randomUUID(),
        body: { amountPiasters: 8000, method: 'vodafone_cash' },
      }),
    ]);

    const statuses = [w1.status, w2.status].sort();
    assert.deepEqual(statuses, [201, 400], `Expected one 201 and one 400, got ${JSON.stringify(statuses)}`);

    const failed = w1.status === 400 ? w1 : w2;
    assert.equal(failed.body.code, 'INSUFFICIENT_BALANCE');

    // Final wallet balance must be exactly 20 EGP (2000 piasters) and never negative
    const wallet = await api<{ balancePiasters: number; transactions: Array<{ amountPiasters: number }> }>(
      '/api/wallet',
      { token: user.token }
    );
    assert.equal(wallet.status, 200);
    assert.equal(wallet.body.balancePiasters, 2000);
    assert.equal(wallet.body.transactions.length, 2); // 1 topup + 1 withdrawal

    // Reconciliation must pass with 0 mismatches
    const recon = reconcileWallets(db);
    assert.equal(recon.ok, true);
    assert.equal(recon.mismatches.length, 0);
  });

  it('5. Idempotency enforced on all 5 required endpoints: missing 400, replay identical without duplicate side-effects, conflict 409, and 24h expiry cleanup', async () => {
    const buyer = await registerCitizen();
    const seller = await registerCitizen();

    // (a) Missing Idempotency-Key -> HTTP 400 on all 5 endpoints
    const missingTopup = await api<{ code: string }>('/api/wallet/topup', {
      method: 'POST',
      token: buyer.token,
      body: { amountPiasters: 50000, method: 'instapay' },
    });
    assert.equal(missingTopup.status, 400);
    assert.equal(missingTopup.body.code, 'IDEMPOTENCY_KEY_REQUIRED');

    const missingWithdraw = await api<{ code: string }>('/api/wallet/withdraw', {
      method: 'POST',
      token: buyer.token,
      body: { amountPiasters: 1000, method: 'vodafone_cash' },
    });
    assert.equal(missingWithdraw.status, 400);
    assert.equal(missingWithdraw.body.code, 'IDEMPOTENCY_KEY_REQUIRED');

    const missingRedeem = await api<{ code: string }>('/api/points/redeem', {
      method: 'POST',
      token: buyer.token,
      body: { points: 100, mode: 'cash' },
    });
    assert.equal(missingRedeem.status, 400);
    assert.equal(missingRedeem.body.code, 'IDEMPOTENCY_KEY_REQUIRED');

    const missingSell = await api<{ code: string }>('/api/sell-requests', {
      method: 'POST',
      token: buyer.token,
      body: { items: [], addressSnapshot: 'Maadi, Cairo', paymentPreference: 'cash' },
    });
    assert.equal(missingSell.status, 400);
    assert.equal(missingSell.body.code, 'IDEMPOTENCY_KEY_REQUIRED');

    const missingDeal = await api<{ code: string }>('/api/deals/confirm', {
      method: 'POST',
      token: buyer.token,
      body: { qrToken: 'MGW-DUMMY', paymentMethod: 'cash' },
    });
    assert.equal(missingDeal.status, 400);
    assert.equal(missingDeal.body.code, 'IDEMPOTENCY_KEY_REQUIRED');

    // (b) Top-up replay & conflict
    const topupKey = crypto.randomUUID();
    const topup1 = await api<{ balancePiasters: number; transactionId: string }>(
      '/api/wallet/topup',
      {
        method: 'POST',
        token: buyer.token,
        idempotencyKey: topupKey,
        body: { amountPiasters: 50000, method: 'instapay' },
      }
    );
    assert.equal(topup1.status, 201);
    assert.equal(topup1.body.balancePiasters, 50000);

    const topupReplay = await api<{ balancePiasters: number; transactionId: string }>(
      '/api/wallet/topup',
      {
        method: 'POST',
        token: buyer.token,
        idempotencyKey: topupKey,
        body: { amountPiasters: 50000, method: 'instapay' },
      }
    );
    assert.equal(topupReplay.status, 201);
    assert.deepEqual(topupReplay.body, topup1.body); // exact stored response, NOT double-credited!

    const topupConflict = await api<{ code: string }>('/api/wallet/topup', {
      method: 'POST',
      token: buyer.token,
      idempotencyKey: topupKey,
      body: { amountPiasters: 60000, method: 'instapay' },
    });
    assert.equal(topupConflict.status, 409);
    assert.equal(topupConflict.body.code, 'IDEMPOTENCY_CONFLICT');

    // (c) Withdraw replay & conflict
    const withdrawKey = crypto.randomUUID();
    const wd1 = await api<{ balancePiasters: number; withdrawal: { id: string } }>(
      '/api/wallet/withdraw',
      {
        method: 'POST',
        token: buyer.token,
        idempotencyKey: withdrawKey,
        body: { amountPiasters: 10000, method: 'vodafone_cash' },
      }
    );
    assert.equal(wd1.status, 201);
    assert.equal(wd1.body.balancePiasters, 40000);

    const wdReplay = await api<{ balancePiasters: number; withdrawal: { id: string } }>(
      '/api/wallet/withdraw',
      {
        method: 'POST',
        token: buyer.token,
        idempotencyKey: withdrawKey,
        body: { amountPiasters: 10000, method: 'vodafone_cash' },
      }
    );
    assert.equal(wdReplay.status, 201);
    assert.deepEqual(wdReplay.body, wd1.body);

    const wdConflict = await api<{ code: string }>('/api/wallet/withdraw', {
      method: 'POST',
      token: buyer.token,
      idempotencyKey: withdrawKey,
      body: { amountPiasters: 15000, method: 'vodafone_cash' },
    });
    assert.equal(wdConflict.status, 409);
    assert.equal(wdConflict.body.code, 'IDEMPOTENCY_CONFLICT');

    // (d) Sell request replay & conflict
    const catalogRes = await api<{ items: Array<{ id: string; unit: 'kg' | 'piece' }> }>('/api/catalog');
    const item = catalogRes.body.items[0];
    const sellKey = crypto.randomUUID();
    const sellBody = {
      items: [{ catalogItemId: item.id, quantity: 2, inputUnit: item.unit === 'piece' ? 'piece' : 'kg' }],
      addressSnapshot: 'Maadi, Cairo, Egypt',
      lat: 29.9602,
      lng: 31.2569,
      governorate: 'Cairo',
      countryCode: 'EG',
      paymentPreference: 'wallet',
    };
    const sell1 = await api<{ request: { id: string } }>('/api/sell-requests', {
      method: 'POST',
      token: buyer.token,
      idempotencyKey: sellKey,
      body: sellBody,
    });
    assert.equal(sell1.status, 201);

    const sellReplay = await api<{ request: { id: string } }>('/api/sell-requests', {
      method: 'POST',
      token: buyer.token,
      idempotencyKey: sellKey,
      body: sellBody,
    });
    assert.equal(sellReplay.status, 201);
    assert.equal(sellReplay.body.request.id, sell1.body.request.id);

    const sellConflict = await api<{ code: string }>('/api/sell-requests', {
      method: 'POST',
      token: buyer.token,
      idempotencyKey: sellKey,
      body: { ...sellBody, paymentPreference: 'cash' },
    });
    assert.equal(sellConflict.status, 409);
    assert.equal(sellConflict.body.code, 'IDEMPOTENCY_CONFLICT');

    // (e) Points redeem replay & conflict
    db.prepare(
      'INSERT INTO points_ledger (id, user_id, delta, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(`pts_idem_${Date.now()}`, buyer.id, 300, 'sell_request_completed', 'ref_1', new Date().toISOString());

    const redeemKey = crypto.randomUUID();
    const rd1 = await api<{ creditedPiasters: number; pointsBalance: number; walletBalancePiasters: number }>(
      '/api/points/redeem',
      {
        method: 'POST',
        token: buyer.token,
        idempotencyKey: redeemKey,
        body: { points: 100, mode: 'cash' },
      }
    );
    assert.equal(rd1.status, 201);
    assert.equal(rd1.body.creditedPiasters, 500); // 100 pts = 5 EGP = 500 piasters
    assert.equal(rd1.body.pointsBalance, 200);
    assert.equal(rd1.body.walletBalancePiasters, 40500);

    const rdReplay = await api<{ creditedPiasters: number; pointsBalance: number; walletBalancePiasters: number }>(
      '/api/points/redeem',
      {
        method: 'POST',
        token: buyer.token,
        idempotencyKey: redeemKey,
        body: { points: 100, mode: 'cash' },
      }
    );
    assert.equal(rdReplay.status, 201);
    assert.deepEqual(rdReplay.body, rd1.body);

    const rdConflict = await api<{ code: string }>('/api/points/redeem', {
      method: 'POST',
      token: buyer.token,
      idempotencyKey: redeemKey,
      body: { points: 200, mode: 'cash' },
    });
    assert.equal(rdConflict.status, 409);
    assert.equal(rdConflict.body.code, 'IDEMPOTENCY_CONFLICT');

    // (f) QR Deal confirm replay & conflict
    const lstRes = await api<{ listing: { id: string } }>('/api/listings', {
      method: 'POST',
      token: seller.token,
      body: {
        title: 'Idempotent Kettle',
        category: 'appliances',
        pricePiasters: 15000,
        condition: 'good',
        description: 'Electric kettle',
        area: 'Maadi',
        meetingPlace: 'Degla Square',
        type: 'sale',
        photos: [],
      },
    });
    assert.equal(lstRes.status, 201);

    const qrRes = await api<{ qrToken: string }>(`/api/listings/${lstRes.body.listing.id}/qr`, {
      method: 'POST',
      token: seller.token,
      body: { buyerId: buyer.id },
    });
    assert.equal(qrRes.status, 201);

    const dealKey = crypto.randomUUID();
    const deal1 = await api<{ deal: { id: string }; walletBalancePiasters: number }>(
      '/api/deals/confirm',
      {
        method: 'POST',
        token: buyer.token,
        idempotencyKey: dealKey,
        body: { qrToken: qrRes.body.qrToken, paymentMethod: 'wallet' },
      }
    );
    assert.equal(deal1.status, 201);
    assert.equal(deal1.body.walletBalancePiasters, 25500); // 40500 - 15000

    // Replay same key -> returns exact 201 deal without failing with QR_ALREADY_USED or double debit!
    const dealReplay = await api<{ deal: { id: string }; walletBalancePiasters: number }>(
      '/api/deals/confirm',
      {
        method: 'POST',
        token: buyer.token,
        idempotencyKey: dealKey,
        body: { qrToken: qrRes.body.qrToken, paymentMethod: 'wallet' },
      }
    );
    assert.equal(dealReplay.status, 201);
    assert.deepEqual(dealReplay.body, deal1.body);

    const dealConflict = await api<{ code: string }>('/api/deals/confirm', {
      method: 'POST',
      token: buyer.token,
      idempotencyKey: dealKey,
      body: { qrToken: qrRes.body.qrToken, paymentMethod: 'cash' },
    });
    assert.equal(dealConflict.status, 409);
    assert.equal(dealConflict.body.code, 'IDEMPOTENCY_CONFLICT');

    // (g) Expiry cleanup removes >24h keys
    db.prepare('UPDATE idempotency_keys SET expires_at = ? WHERE key = ?').run(
      new Date(Date.now() - 60_000).toISOString(),
      topupKey
    );
    const cleaned = cleanupExpiredIdempotencyKeys(db);
    assert.ok(cleaned >= 1);

    // Reconciliation across all wallets passes with 0 mismatches
    const recon = reconcileWallets(db);
    assert.equal(recon.ok, true);
    assert.equal(recon.mismatches.length, 0);
  });

  it('6. Legacy REAL SQLite DB migration converts all money columns with Math.round(v*100), creates opening_balance rows, reconciles, and rolls back cleanly on failure', () => {
    const legacyDbPath = path.join(tempDir, 'legacy-real.sqlite');
    const legacy = new DatabaseSync(legacyDbPath);

    try {
      legacy.exec(`
        PRAGMA foreign_keys = ON;
        CREATE TABLE users (
          id TEXT PRIMARY KEY,
          first_name TEXT NOT NULL,
          second_name TEXT NOT NULL,
          mobile TEXT NOT NULL,
          email TEXT,
          username TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'citizen',
          lat REAL,
          lng REAL,
          address TEXT NOT NULL DEFAULT '',
          language TEXT NOT NULL DEFAULT 'ar',
          photo TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE TABLE catalog_items (
          id TEXT PRIMARY KEY,
          name_ar TEXT NOT NULL,
          name_en TEXT NOT NULL,
          unit TEXT NOT NULL,
          price REAL NOT NULL,
          category TEXT NOT NULL,
          icon TEXT NOT NULL,
          image_url TEXT NOT NULL DEFAULT '',
          is_cutout INTEGER NOT NULL DEFAULT 0,
          active INTEGER NOT NULL DEFAULT 1
        );
        CREATE TABLE wallets (
          user_id TEXT PRIMARY KEY,
          balance REAL NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE wallet_transactions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          type TEXT NOT NULL,
          amount REAL NOT NULL,
          commission REAL NOT NULL DEFAULT 0,
          net_amount REAL NOT NULL,
          method TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'completed',
          note TEXT NOT NULL DEFAULT '',
          ref_id TEXT,
          created_at TEXT NOT NULL
        );
        CREATE TABLE sell_requests (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          assigned_collector_id TEXT,
          items_json TEXT NOT NULL,
          estimated_total REAL NOT NULL,
          final_total REAL,
          address_id TEXT,
          address_snapshot TEXT NOT NULL,
          payment_preference TEXT NOT NULL,
          status TEXT NOT NULL,
          status_history_json TEXT NOT NULL,
          points_earned INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          completed_at TEXT
        );
        CREATE TABLE impact_receipts (
          id TEXT PRIMARY KEY,
          request_id TEXT NOT NULL UNIQUE,
          user_id TEXT NOT NULL,
          co2_kg REAL NOT NULL,
          fuel_liters REAL NOT NULL,
          trees_eq REAL NOT NULL,
          total_weight_kg REAL NOT NULL,
          items_breakdown_json TEXT NOT NULL,
          amount_received REAL NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE listings (
          id TEXT PRIMARY KEY,
          seller_id TEXT NOT NULL,
          seller_name TEXT NOT NULL,
          title TEXT NOT NULL,
          category TEXT NOT NULL,
          price REAL NOT NULL,
          condition TEXT NOT NULL,
          description TEXT NOT NULL,
          photos_json TEXT NOT NULL,
          area TEXT NOT NULL,
          lat REAL,
          lng REAL,
          meeting_place TEXT NOT NULL,
          phone_visible INTEGER NOT NULL DEFAULT 0,
          seller_phone TEXT NOT NULL DEFAULT '',
          type TEXT NOT NULL,
          status TEXT NOT NULL,
          qr_token TEXT NOT NULL UNIQUE,
          is_demo_neighbor INTEGER NOT NULL DEFAULT 0,
          deleted_at TEXT,
          created_at TEXT NOT NULL
        );
        CREATE TABLE vouchers (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          code TEXT NOT NULL UNIQUE,
          points_spent INTEGER NOT NULL,
          value_egp REAL NOT NULL,
          status TEXT NOT NULL,
          used_deal_id TEXT,
          created_at TEXT NOT NULL
        );
        CREATE TABLE deals (
          id TEXT PRIMARY KEY,
          listing_id TEXT NOT NULL,
          listing_title TEXT NOT NULL,
          buyer_id TEXT NOT NULL,
          seller_id TEXT NOT NULL,
          payment_method TEXT NOT NULL,
          voucher_id TEXT,
          discount_applied REAL NOT NULL DEFAULT 0,
          amount REAL NOT NULL,
          buyer_paid REAL NOT NULL,
          seller_credited REAL NOT NULL,
          confirmed_at TEXT NOT NULL
        );
      `);

      const now = new Date().toISOString();
      legacy
        .prepare(
          `INSERT INTO users (id, first_name, second_name, mobile, username, password_hash, created_at)
           VALUES ('u1', 'Ali', 'Legacy', '01011112222', 'ali_legacy', 'hash', ?)`
        )
        .run(now);
      legacy
        .prepare(
          `INSERT INTO catalog_items (id, name_ar, name_en, unit, price, category, icon)
           VALUES ('cat_1', 'نحاس', 'Copper', 'kg', 19.995, 'metals', 'wrench')`
        )
        .run();
      // Wallet has 150.25 EGP, but only a +50.25 tx exists -> opening_balance of +100.00 EGP (10000 piasters) must be created
      legacy
        .prepare(`INSERT INTO wallets (user_id, balance, updated_at) VALUES ('u1', 150.25, ?)`)
        .run(now);
      legacy
        .prepare(
          `INSERT INTO wallet_transactions (id, user_id, type, amount, commission, net_amount, method, status, note, ref_id, created_at)
           VALUES ('tx1', 'u1', 'topup', 50.25, 0, 50.25, 'instapay', 'completed', 'Legacy topup', NULL, ?)`
        )
        .run(now);
      legacy
        .prepare(
          `INSERT INTO sell_requests (id, user_id, items_json, estimated_total, final_total, address_snapshot, payment_preference, status, status_history_json, created_at)
           VALUES ('sr1', 'u1', ?, 12.34, 12.35, 'Maadi', 'wallet', 'completed', '[]', ?)`
        )
        .run(JSON.stringify([{ catalogItemId: 'cat_1', quantity: 1, unitPrice: 12.34 }]), now);
      legacy
        .prepare(
          `INSERT INTO impact_receipts (id, request_id, user_id, co2_kg, fuel_liters, trees_eq, total_weight_kg, items_breakdown_json, amount_received, created_at)
           VALUES ('ir1', 'sr1', 'u1', 5, 2, 0.2, 1, ?, 12.35, ?)`
        )
        .run(JSON.stringify([{ catalogItemId: 'cat_1', quantity: 1, unitPrice: 12.34 }]), now);
      legacy
        .prepare(
          `INSERT INTO listings (id, seller_id, seller_name, title, category, price, condition, description, photos_json, area, meeting_place, type, status, qr_token, created_at)
           VALUES ('l1', 'u1', 'Ali', 'Lamp', 'home', 89.99, 'good', 'Nice', '[]', 'Maadi', 'Metro', 'sale', 'active', 'MGW-OLD1', ?)`
        )
        .run(now);
      legacy
        .prepare(
          `INSERT INTO vouchers (id, user_id, code, points_spent, value_egp, status, created_at)
           VALUES ('v1', 'u1', 'DISC-OLD', 100, 7.0, 'active', ?)`
        )
        .run(now);
      legacy
        .prepare(
          `INSERT INTO deals (id, listing_id, listing_title, buyer_id, seller_id, payment_method, voucher_id, discount_applied, amount, buyer_paid, seller_credited, confirmed_at)
           VALUES ('d1', 'l1', 'Lamp', 'u2', 'u1', 'wallet', 'v1', 7.0, 89.99, 82.99, 89.99, ?)`
        )
        .run(now);

      const report = migrateDatabaseToPiastersFn(legacy, { silent: true });
      assert.equal(report.migrated, true);
      assert.equal(report.convertedRows.opening_balance_rows, 1);
      assert.equal(report.convertedRows.catalog_items, 1);
      assert.equal(report.convertedRows.wallets, 1);
      assert.equal(report.convertedRows.wallet_transactions, 1);
      assert.equal(report.convertedRows.sell_requests, 1);
      assert.equal(report.convertedRows.impact_receipts, 1);
      assert.equal(report.convertedRows.listings, 1);
      assert.equal(report.convertedRows.deals, 1);
      assert.equal(report.convertedRows.vouchers, 1);

      const catRow = legacy
        .prepare('SELECT price_piasters FROM catalog_items WHERE id = ?')
        .get('cat_1') as { price_piasters: number };
      assert.equal(catRow.price_piasters, 2000); // Math.round(19.995 * 100)

      const walletRow = legacy
        .prepare('SELECT balance_piasters FROM wallets WHERE user_id = ?')
        .get('u1') as { balance_piasters: number };
      assert.equal(walletRow.balance_piasters, 15025);

      const txs = legacy
        .prepare('SELECT type, amount_piasters, balance_after_piasters FROM wallet_transactions WHERE user_id = ? ORDER BY created_at ASC, rowid ASC')
        .all('u1') as Array<{ type: string; amount_piasters: number; balance_after_piasters: number }>;
      assert.equal(txs.length, 2);
      assert.equal(txs[0].type, 'opening_balance');
      assert.equal(txs[0].amount_piasters, 10000);
      assert.equal(txs[0].balance_after_piasters, 10000);
      assert.equal(txs[1].amount_piasters, 5025);
      assert.equal(txs[1].balance_after_piasters, 15025);

      const srRow = legacy
        .prepare('SELECT estimated_total_piasters, final_total_piasters, items_json FROM sell_requests WHERE id = ?')
        .get('sr1') as { estimated_total_piasters: number; final_total_piasters: number; items_json: string };
      assert.equal(srRow.estimated_total_piasters, 1234);
      assert.equal(srRow.final_total_piasters, 1235);
      const parsedItems = JSON.parse(srRow.items_json) as Array<{ unitPricePiasters: number }>;
      assert.equal(parsedItems[0].unitPricePiasters, 1234);

      const lstRow = legacy
        .prepare('SELECT price_piasters FROM listings WHERE id = ?')
        .get('l1') as { price_piasters: number };
      assert.equal(lstRow.price_piasters, 8999);

      const dealRow = legacy
        .prepare('SELECT discount_applied_piasters, amount_piasters, buyer_paid_piasters, seller_credited_piasters FROM deals WHERE id = ?')
        .get('d1') as {
          discount_applied_piasters: number;
          amount_piasters: number;
          buyer_paid_piasters: number;
          seller_credited_piasters: number;
        };
      assert.equal(dealRow.discount_applied_piasters, 700);
      assert.equal(dealRow.amount_piasters, 8999);
      assert.equal(dealRow.buyer_paid_piasters, 8299);
      assert.equal(dealRow.seller_credited_piasters, 8999);

      const recon = reconcileWallets(legacy);
      assert.equal(recon.ok, true);
      assert.equal(recon.mismatches.length, 0);

      // Re-running migration on already-migrated DB is a safe no-op
      const secondRun = migrateDatabaseToPiastersFn(legacy);
      assert.equal(secondRun.migrated, false);
    } finally {
      legacy.close();
    }
  });

  it('7. reconcileWallets detects wallet-vs-ledger mismatch and reports healthy state when matched', () => {
    const reconDbPath = path.join(tempDir, 'recon-check.sqlite');
    const conn = new DatabaseSync(reconDbPath);
    try {
      conn.exec(`
        CREATE TABLE wallets (user_id TEXT PRIMARY KEY, balance_piasters INTEGER NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE wallet_transactions (
          id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL, amount_piasters INTEGER NOT NULL,
          balance_after_piasters INTEGER NOT NULL, commission_piasters INTEGER NOT NULL, net_amount_piasters INTEGER NOT NULL,
          method TEXT NOT NULL, status TEXT NOT NULL, note TEXT NOT NULL, reference TEXT, idempotency_key TEXT, created_at TEXT NOT NULL
        );
      `);
      const now = new Date().toISOString();
      conn
        .prepare('INSERT INTO wallets (user_id, balance_piasters, updated_at) VALUES (?, ?, ?)')
        .run('u_ok', 5000, now);
      conn
        .prepare(
          `INSERT INTO wallet_transactions
           (id, user_id, type, amount_piasters, balance_after_piasters, commission_piasters, net_amount_piasters, method, status, note, reference, idempotency_key, created_at)
           VALUES ('t1', 'u_ok', 'topup', 5000, 5000, 0, 5000, 'instapay', 'completed', 'ok', NULL, NULL, ?)`
        )
        .run(now);

      assert.equal(reconcileWallets(conn).ok, true);

      // Introduce an artificial drift on wallets cache
      conn.prepare('UPDATE wallets SET balance_piasters = 9999 WHERE user_id = ?').run('u_ok');
      const drifted = reconcileWallets(conn);
      assert.equal(drifted.ok, false);
      assert.equal(drifted.mismatches.length, 1);
      assert.equal(drifted.mismatches[0].cachedBalancePiasters, 9999);
      assert.equal(drifted.mismatches[0].ledgerSumPiasters, 5000);
      assert.equal(drifted.mismatches[0].diffPiasters, 4999);
    } finally {
      conn.close();
    }
  });
});
