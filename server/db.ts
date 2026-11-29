import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { RECYCLABLES_CATALOG } from '../src/config/recyclablesCatalog.ts';
import { egpToPiasters } from '../src/lib/money.ts';
import { reconcileWallets } from './ledger.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = process.env.MUGAWER_DB_PATH?.trim() || path.join(DATA_DIR, 'mugawer.sqlite');
if (DB_PATH !== ':memory:') {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export const QR_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

export interface MoneyMigrationReport {
  migrated: boolean;
  convertedRows: {
    catalog_items: number;
    wallets: number;
    wallet_transactions: number;
    opening_balance_rows: number;
    sell_requests: number;
    impact_receipts: number;
    listings: number;
    deals: number;
    vouchers: number;
  };
  reconciliation: {
    checkedWallets: number;
    mismatches: number;
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

/**
 * Generates a cryptographically random (>= 16 bytes / 128-bit) sale QR token,
 * collision-checked against existing tokens in qr_tokens and listings.
 */
export function newQrToken(): string {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `MGW-${crypto.randomBytes(16).toString('hex').toUpperCase()}`;
    const inTokens = db
      .prepare('SELECT 1 FROM qr_tokens WHERE token = ?')
      .get(candidate);
    const inListings = db
      .prepare('SELECT 1 FROM listings WHERE qr_token = ?')
      .get(candidate);
    if (!inTokens && !inListings) {
      return candidate;
    }
  }
  throw new Error('Failed to generate unique QR token after collision checks.');
}

export interface IssuedQrToken {
  token: string;
  listingId: string;
  sellerId: string;
  buyerId: string | null;
  expiresAt: string;
  createdAt: string;
}

/**
 * Issues a single-use, 15-minute expiring QR token tied to a listing, seller, and optional buyer.
 */
export function issueSaleQrToken(params: {
  listingId: string;
  sellerId: string;
  buyerId?: string | null;
  ttlMs?: number;
  invalidatePrevious?: boolean;
}): IssuedQrToken {
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const ttl = params.ttlMs ?? QR_TOKEN_TTL_MS;
  const expiresAt = new Date(nowDate.getTime() + ttl).toISOString();
  const token = newQrToken();
  const buyerId = params.buyerId ?? null;

  if (params.invalidatePrevious !== false) {
    db.prepare(
      'UPDATE qr_tokens SET expires_at = ? WHERE listing_id = ? AND used_at IS NULL AND expires_at > ?'
    ).run(now, params.listingId, now);
  }

  db.prepare(`
    INSERT INTO qr_tokens (token, listing_id, seller_id, buyer_id, expires_at, used_at, used_by_buyer_id, created_at)
    VALUES (?, ?, ?, ?, ?, NULL, NULL, ?)
  `).run(token, params.listingId, params.sellerId, buyerId, expiresAt, now);

  db.prepare('UPDATE listings SET qr_token = ? WHERE id = ?').run(token, params.listingId);

  return {
    token,
    listingId: params.listingId,
    sellerId: params.sellerId,
    buyerId,
    expiresAt,
    createdAt: now,
  };
}

export function getActiveQrTokenForListing(listingId: string): {
  token: string;
  expiresAt: string;
  buyerId: string | null;
} | null {
  const now = new Date().toISOString();
  const row = db
    .prepare(`
      SELECT token, expires_at, buyer_id
      FROM qr_tokens
      WHERE listing_id = ? AND used_at IS NULL AND expires_at > ?
      ORDER BY created_at DESC
      LIMIT 1
    `)
    .get(listingId, now) as { token: string; expires_at: string; buyer_id: string | null } | undefined;

  if (!row) return null;
  return {
    token: String(row.token),
    expiresAt: String(row.expires_at),
    buyerId: row.buyer_id ? String(row.buyer_id) : null,
  };
}

/**
 * Batch-fetches the latest active (unused, unexpired) QR token for a set of listing IDs
 * in ONE SQL query, avoiding N+1 lookups on paginated listing / cart endpoints.
 */
export function getActiveQrTokensForListings(
  listingIds: string[],
  conn: DatabaseSync = db
): Map<string, { token: string; expiresAt: string; buyerId: string | null }> {
  const result = new Map<string, { token: string; expiresAt: string; buyerId: string | null }>();
  const uniqueIds = Array.from(new Set(listingIds.filter(Boolean)));
  if (uniqueIds.length === 0) return result;

  const now = new Date().toISOString();
  const placeholders = uniqueIds.map(() => '?').join(', ');
  const rows = conn
    .prepare(`
      SELECT listing_id, token, expires_at, buyer_id
      FROM qr_tokens
      WHERE listing_id IN (${placeholders}) AND used_at IS NULL AND expires_at > ?
      ORDER BY created_at DESC
    `)
    .all(...uniqueIds, now) as Array<{
    listing_id: string;
    token: string;
    expires_at: string;
    buyer_id: string | null;
  }>;

  for (const row of rows) {
    const lid = String(row.listing_id);
    if (!result.has(lid)) {
      result.set(lid, {
        token: String(row.token),
        expiresAt: String(row.expires_at),
        buyerId: row.buyer_id ? String(row.buyer_id) : null,
      });
    }
  }
  return result;
}

export function runInTransaction<T>(fn: () => T, conn: DatabaseSync = db): T {
  conn.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    conn.exec('COMMIT');
    return result;
  } catch (err) {
    conn.exec('ROLLBACK');
    throw err;
  }
}

/**
 * Enforces append-only immutability on `wallet_transactions` via SQLite triggers.
 * - DELETE is unconditionally forbidden.
 * - UPDATE is forbidden EXCEPT for one-way account-deletion PII anonymization
 *   (changing user_id from a real ID to `anon_*` while keeping EVERY financial
 *   and ledger metadata column bit-for-bit identical).
 */
export function ensureAppendOnlyLedgerTriggers(conn: DatabaseSync): void {
  conn.exec(`
    DROP TRIGGER IF EXISTS trg_wallet_transactions_no_delete;
    DROP TRIGGER IF EXISTS trg_wallet_transactions_no_update;

    CREATE TRIGGER trg_wallet_transactions_no_delete
    BEFORE DELETE ON wallet_transactions
    BEGIN
      SELECT RAISE(ABORT, 'wallet_transactions is append-only: DELETE is forbidden');
    END;

    CREATE TRIGGER trg_wallet_transactions_no_update
    BEFORE UPDATE ON wallet_transactions
    WHEN NOT (
      OLD.user_id NOT LIKE 'anon_%'
      AND NEW.user_id LIKE 'anon_%'
      AND NEW.id = OLD.id
      AND NEW.type = OLD.type
      AND NEW.amount_piasters = OLD.amount_piasters
      AND NEW.balance_after_piasters = OLD.balance_after_piasters
      AND NEW.commission_piasters = OLD.commission_piasters
      AND NEW.net_amount_piasters = OLD.net_amount_piasters
      AND NEW.method = OLD.method
      AND NEW.status = OLD.status
      AND ((NEW.reference IS NULL AND OLD.reference IS NULL) OR NEW.reference = OLD.reference)
      AND ((NEW.idempotency_key IS NULL AND OLD.idempotency_key IS NULL) OR NEW.idempotency_key = OLD.idempotency_key)
      AND NEW.created_at = OLD.created_at
    )
    BEGIN
      SELECT RAISE(ABORT, 'wallet_transactions is append-only: UPDATE is forbidden');
    END;
  `);
}

function getColumnNames(conn: DatabaseSync, tableName: string): Set<string> {
  const rows = conn.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function realEgpToPiasters(value: unknown): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid legacy money value during migration: ${String(value)}`);
  }
  // Clean IEEE-754 float noise before Math.round(value * 100) — never truncate
  const scaled = Number((num * 100).toPrecision(15));
  return Math.round(scaled);
}

function convertItemsJsonToPiasters(rawJson: string): string {
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return rawJson;
    const converted = parsed.map((item: Record<string, unknown>) => {
      if (
        typeof item.unitPricePiasters === 'number' &&
        Number.isSafeInteger(item.unitPricePiasters)
      ) {
        const copy = { ...item };
        delete copy.unitPrice;
        return copy;
      }
      const copy: Record<string, unknown> = { ...item };
      const unitPricePiasters = realEgpToPiasters(item.unitPrice ?? 0);
      copy.unitPricePiasters = unitPricePiasters;
      delete copy.unitPrice;
      return copy;
    });
    return JSON.stringify(converted);
  } catch {
    return rawJson;
  }
}

/**
 * Safely migrates a legacy REAL-EGP SQLite database to integer piasters (`*_piasters`)
 * and append-only ledger structure inside ONE atomic transaction.
 * If ANY step fails, the entire transaction rolls back and the DB keeps its old data.
 */
export function migrateDatabaseToPiasters(
  conn: DatabaseSync,
  options: { silent?: boolean } = {}
): MoneyMigrationReport {
  const catalogCols = getColumnNames(conn, 'catalog_items');
  const sellReqCols = getColumnNames(conn, 'sell_requests');
  const impactCols = getColumnNames(conn, 'impact_receipts');
  const listingCols = getColumnNames(conn, 'listings');
  const dealsCols = getColumnNames(conn, 'deals');
  const walletCols = getColumnNames(conn, 'wallets');
  const wtxCols = getColumnNames(conn, 'wallet_transactions');
  const voucherCols = getColumnNames(conn, 'vouchers');

  const needsCatalog = catalogCols.has('price') && !catalogCols.has('price_piasters');
  const needsSellReq = sellReqCols.has('estimated_total') && !sellReqCols.has('estimated_total_piasters');
  const needsImpact = impactCols.has('amount_received') && !impactCols.has('amount_received_piasters');
  const needsListings = listingCols.has('price') && !listingCols.has('price_piasters');
  const needsDeals = dealsCols.has('amount') && !dealsCols.has('amount_piasters');
  const needsWallets = walletCols.has('balance') && !walletCols.has('balance_piasters');
  const needsWtx =
    (wtxCols.has('amount') && !wtxCols.has('amount_piasters')) ||
    !wtxCols.has('balance_after_piasters') ||
    !wtxCols.has('reference') ||
    !wtxCols.has('idempotency_key');
  const needsVouchers = voucherCols.has('value_egp') && !voucherCols.has('value_piasters');

  const needsAnyMoneyMigration =
    needsCatalog ||
    needsSellReq ||
    needsImpact ||
    needsListings ||
    needsDeals ||
    needsWallets ||
    needsWtx ||
    needsVouchers;

  const convertedRows = {
    catalog_items: 0,
    wallets: 0,
    wallet_transactions: 0,
    opening_balance_rows: 0,
    sell_requests: 0,
    impact_receipts: 0,
    listings: 0,
    deals: 0,
    vouchers: 0,
  };

  if (!needsAnyMoneyMigration) {
    // Still ensure idempotency table, indexes, and append-only triggers exist
    conn.exec(`
      CREATE TABLE IF NOT EXISTS idempotency_keys (
        key TEXT NOT NULL,
        user_id TEXT NOT NULL,
        route TEXT NOT NULL,
        request_hash TEXT NOT NULL,
        response_status INTEGER NOT NULL,
        response_body TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        PRIMARY KEY (key, user_id, route)
      );
      CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at ON idempotency_keys(expires_at);
      CREATE INDEX IF NOT EXISTS idx_wallet_transactions_user_created ON wallet_transactions(user_id, created_at);
    `);
    ensureAppendOnlyLedgerTriggers(conn);
    const check = reconcileWallets(conn);
    return {
      migrated: false,
      convertedRows,
      reconciliation: {
        checkedWallets: check.checkedWallets,
        mismatches: check.mismatches.length,
      },
    };
  }

  conn.exec('PRAGMA foreign_keys = OFF;');
  try {
    conn.exec('BEGIN IMMEDIATE;');

    // Drop any existing ledger triggers during table rebuild
    conn.exec(`
      DROP TRIGGER IF EXISTS trg_wallet_transactions_no_delete;
      DROP TRIGGER IF EXISTS trg_wallet_transactions_no_update;
    `);

    // 1. catalog_items: price (REAL) -> price_piasters (INTEGER)
    if (needsCatalog) {
      const rows = conn.prepare('SELECT * FROM catalog_items').all() as Array<Record<string, unknown>>;
      conn.exec(`
        CREATE TABLE catalog_items_new (
          id TEXT PRIMARY KEY,
          name_ar TEXT NOT NULL,
          name_en TEXT NOT NULL,
          unit TEXT NOT NULL,
          price_piasters INTEGER NOT NULL,
          category TEXT NOT NULL,
          icon TEXT NOT NULL,
          image_url TEXT NOT NULL DEFAULT '',
          is_cutout INTEGER NOT NULL DEFAULT 0,
          active INTEGER NOT NULL DEFAULT 1
        );
      `);
      const ins = conn.prepare(`
        INSERT INTO catalog_items_new
        (id, name_ar, name_en, unit, price_piasters, category, icon, image_url, is_cutout, active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        ins.run(
          String(r.id),
          String(r.name_ar),
          String(r.name_en),
          String(r.unit),
          realEgpToPiasters(r.price),
          String(r.category),
          String(r.icon),
          String(r.image_url ?? ''),
          Number(r.is_cutout ?? 0),
          Number(r.active ?? 1)
        );
        convertedRows.catalog_items += 1;
      }
      conn.exec('DROP TABLE catalog_items; ALTER TABLE catalog_items_new RENAME TO catalog_items;');
    }

    // 2. sell_requests: estimated_total / final_total -> *_piasters + items_json unitPricePiasters
    if (needsSellReq) {
      const rows = conn.prepare('SELECT * FROM sell_requests').all() as Array<Record<string, unknown>>;
      conn.exec(`
        CREATE TABLE sell_requests_new (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          assigned_collector_id TEXT,
          items_json TEXT NOT NULL,
          estimated_total_piasters INTEGER NOT NULL,
          final_total_piasters INTEGER,
          address_id TEXT,
          address_snapshot TEXT NOT NULL,
          payment_preference TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'requested',
          status_history_json TEXT NOT NULL,
          points_earned INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          completed_at TEXT,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
      `);
      const ins = conn.prepare(`
        INSERT INTO sell_requests_new
        (id, user_id, assigned_collector_id, items_json, estimated_total_piasters, final_total_piasters, address_id, address_snapshot, payment_preference, status, status_history_json, points_earned, created_at, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        ins.run(
          String(r.id),
          String(r.user_id),
          r.assigned_collector_id != null ? String(r.assigned_collector_id) : null,
          convertItemsJsonToPiasters(String(r.items_json ?? '[]')),
          realEgpToPiasters(r.estimated_total),
          r.final_total != null ? realEgpToPiasters(r.final_total) : null,
          r.address_id != null ? String(r.address_id) : null,
          String(r.address_snapshot),
          String(r.payment_preference),
          String(r.status),
          String(r.status_history_json),
          Number(r.points_earned ?? 0),
          String(r.created_at),
          r.completed_at != null ? String(r.completed_at) : null
        );
        convertedRows.sell_requests += 1;
      }
      conn.exec('DROP TABLE sell_requests; ALTER TABLE sell_requests_new RENAME TO sell_requests;');
    }

    // 3. impact_receipts: amount_received -> amount_received_piasters + items_breakdown_json
    if (needsImpact) {
      const rows = conn.prepare('SELECT * FROM impact_receipts').all() as Array<Record<string, unknown>>;
      conn.exec(`
        CREATE TABLE impact_receipts_new (
          id TEXT PRIMARY KEY,
          request_id TEXT UNIQUE NOT NULL,
          user_id TEXT NOT NULL,
          co2_kg REAL NOT NULL,
          fuel_liters REAL NOT NULL,
          trees_eq REAL NOT NULL,
          total_weight_kg REAL NOT NULL,
          items_breakdown_json TEXT NOT NULL,
          amount_received_piasters INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          FOREIGN KEY (request_id) REFERENCES sell_requests(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
      `);
      const ins = conn.prepare(`
        INSERT INTO impact_receipts_new
        (id, request_id, user_id, co2_kg, fuel_liters, trees_eq, total_weight_kg, items_breakdown_json, amount_received_piasters, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        ins.run(
          String(r.id),
          String(r.request_id),
          String(r.user_id),
          Number(r.co2_kg),
          Number(r.fuel_liters),
          Number(r.trees_eq),
          Number(r.total_weight_kg),
          convertItemsJsonToPiasters(String(r.items_breakdown_json ?? '[]')),
          realEgpToPiasters(r.amount_received),
          String(r.created_at)
        );
        convertedRows.impact_receipts += 1;
      }
      conn.exec('DROP TABLE impact_receipts; ALTER TABLE impact_receipts_new RENAME TO impact_receipts;');
    }

    // 4. listings: price -> price_piasters (no ON DELETE CASCADE, preserving Prompt 04 anonymization)
    if (needsListings) {
      const rows = conn.prepare('SELECT * FROM listings').all() as Array<Record<string, unknown>>;
      conn.exec(`
        CREATE TABLE listings_new (
          id TEXT PRIMARY KEY,
          seller_id TEXT NOT NULL,
          seller_name TEXT NOT NULL,
          title TEXT NOT NULL,
          category TEXT NOT NULL,
          price_piasters INTEGER NOT NULL,
          condition TEXT NOT NULL,
          description TEXT NOT NULL,
          photos_json TEXT NOT NULL,
          area TEXT NOT NULL,
          lat REAL,
          lng REAL,
          meeting_place TEXT NOT NULL,
          phone_visible INTEGER NOT NULL DEFAULT 0,
          seller_phone TEXT NOT NULL DEFAULT '',
          type TEXT NOT NULL DEFAULT 'sale',
          status TEXT NOT NULL DEFAULT 'active',
          qr_token TEXT UNIQUE NOT NULL,
          is_demo_neighbor INTEGER NOT NULL DEFAULT 0,
          deleted_at TEXT,
          created_at TEXT NOT NULL
        );
      `);
      const ins = conn.prepare(`
        INSERT INTO listings_new
        (id, seller_id, seller_name, title, category, price_piasters, condition, description, photos_json, area, lat, lng, meeting_place, phone_visible, seller_phone, type, status, qr_token, is_demo_neighbor, deleted_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        ins.run(
          String(r.id),
          String(r.seller_id),
          String(r.seller_name),
          String(r.title),
          String(r.category),
          realEgpToPiasters(r.price),
          String(r.condition),
          String(r.description),
          String(r.photos_json),
          String(r.area),
          typeof r.lat === 'number' ? r.lat : null,
          typeof r.lng === 'number' ? r.lng : null,
          String(r.meeting_place),
          Number(r.phone_visible ?? 0),
          String(r.seller_phone ?? ''),
          String(r.type ?? 'sale'),
          String(r.status ?? 'active'),
          String(r.qr_token),
          Number(r.is_demo_neighbor ?? 0),
          r.deleted_at != null ? String(r.deleted_at) : null,
          String(r.created_at)
        );
        convertedRows.listings += 1;
      }
      conn.exec('DROP TABLE listings; ALTER TABLE listings_new RENAME TO listings;');
    }

    // 5. deals: discount_applied / amount / buyer_paid / seller_credited -> *_piasters
    if (needsDeals) {
      const rows = conn.prepare('SELECT * FROM deals').all() as Array<Record<string, unknown>>;
      conn.exec(`
        CREATE TABLE deals_new (
          id TEXT PRIMARY KEY,
          listing_id TEXT NOT NULL,
          listing_title TEXT NOT NULL,
          buyer_id TEXT NOT NULL,
          seller_id TEXT NOT NULL,
          payment_method TEXT NOT NULL,
          voucher_id TEXT,
          discount_applied_piasters INTEGER NOT NULL DEFAULT 0,
          amount_piasters INTEGER NOT NULL,
          buyer_paid_piasters INTEGER NOT NULL,
          seller_credited_piasters INTEGER NOT NULL,
          confirmed_at TEXT NOT NULL
        );
      `);
      const ins = conn.prepare(`
        INSERT INTO deals_new
        (id, listing_id, listing_title, buyer_id, seller_id, payment_method, voucher_id, discount_applied_piasters, amount_piasters, buyer_paid_piasters, seller_credited_piasters, confirmed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        ins.run(
          String(r.id),
          String(r.listing_id),
          String(r.listing_title),
          String(r.buyer_id),
          String(r.seller_id),
          String(r.payment_method),
          r.voucher_id != null ? String(r.voucher_id) : null,
          realEgpToPiasters(r.discount_applied),
          realEgpToPiasters(r.amount),
          realEgpToPiasters(r.buyer_paid),
          realEgpToPiasters(r.seller_credited),
          String(r.confirmed_at)
        );
        convertedRows.deals += 1;
      }
      conn.exec('DROP TABLE deals; ALTER TABLE deals_new RENAME TO deals;');
    }

    // 6. vouchers: value_egp -> value_piasters
    if (needsVouchers) {
      const rows = conn.prepare('SELECT * FROM vouchers').all() as Array<Record<string, unknown>>;
      conn.exec(`
        CREATE TABLE vouchers_new (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          code TEXT UNIQUE NOT NULL,
          points_spent INTEGER NOT NULL,
          value_piasters INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'active',
          used_deal_id TEXT,
          created_at TEXT NOT NULL
        );
      `);
      const ins = conn.prepare(`
        INSERT INTO vouchers_new
        (id, user_id, code, points_spent, value_piasters, status, used_deal_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        ins.run(
          String(r.id),
          String(r.user_id),
          String(r.code),
          Number(r.points_spent),
          realEgpToPiasters(r.value_egp),
          String(r.status),
          r.used_deal_id != null ? String(r.used_deal_id) : null,
          String(r.created_at)
        );
        convertedRows.vouchers += 1;
      }
      conn.exec('DROP TABLE vouchers; ALTER TABLE vouchers_new RENAME TO vouchers;');
    }

    // 7. wallets: balance -> balance_piasters
    if (needsWallets) {
      const rows = conn.prepare('SELECT * FROM wallets').all() as Array<Record<string, unknown>>;
      conn.exec(`
        CREATE TABLE wallets_new (
          user_id TEXT PRIMARY KEY,
          balance_piasters INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
      `);
      const ins = conn.prepare(`
        INSERT INTO wallets_new (user_id, balance_piasters, updated_at)
        VALUES (?, ?, ?)
      `);
      for (const r of rows) {
        ins.run(String(r.user_id), realEgpToPiasters(r.balance), String(r.updated_at));
        convertedRows.wallets += 1;
      }
      conn.exec('DROP TABLE wallets; ALTER TABLE wallets_new RENAME TO wallets;');
    }

    // 8. wallet_transactions -> append-only integer piaster ledger + opening_balance rows
    if (needsWtx || needsWallets) {
      const oldTxRows = conn
        .prepare('SELECT rowid, * FROM wallet_transactions ORDER BY created_at ASC, rowid ASC')
        .all() as Array<Record<string, unknown>>;
      const walletRows = conn
        .prepare('SELECT user_id, balance_piasters, updated_at FROM wallets ORDER BY user_id ASC')
        .all() as Array<{ user_id: string; balance_piasters: number; updated_at: string }>;

      const hasLegacyAmount = wtxCols.has('amount') && !wtxCols.has('amount_piasters');

      type NormalizedTx = {
        id: string;
        user_id: string;
        type: string;
        amount_piasters: number;
        commission_piasters: number;
        net_amount_piasters: number;
        method: string;
        status: string;
        note: string;
        reference: string | null;
        idempotency_key: string | null;
        created_at: string;
      };

      const txByUser = new Map<string, NormalizedTx[]>();
      for (const r of oldTxRows) {
        const userId = String(r.user_id);
        const type = String(r.type);
        const method = String(r.method);
        const rawNote = String(r.note ?? '');
        // Never keep raw phone/handle PII inside immutable withdrawal notes
        const safeNote =
          type === 'withdrawal' && rawNote.startsWith('Withdraw to ')
            ? `Withdraw via ${method}`
            : rawNote;

        const amountPiasters = hasLegacyAmount
          ? realEgpToPiasters(r.amount)
          : Math.trunc(Number(r.amount_piasters));
        const commissionPiasters = hasLegacyAmount
          ? realEgpToPiasters(r.commission ?? 0)
          : Math.trunc(Number(r.commission_piasters ?? 0));
        const netAmountPiasters = hasLegacyAmount
          ? realEgpToPiasters(r.net_amount ?? r.amount)
          : Math.trunc(Number(r.net_amount_piasters ?? amountPiasters));
        const reference =
          r.reference != null
            ? String(r.reference)
            : r.ref_id != null
              ? String(r.ref_id)
              : null;

        const entry: NormalizedTx = {
          id: String(r.id),
          user_id: userId,
          type,
          amount_piasters: amountPiasters,
          commission_piasters: commissionPiasters,
          net_amount_piasters: netAmountPiasters,
          method,
          status: String(r.status ?? 'completed'),
          note: safeNote,
          reference,
          idempotency_key: r.idempotency_key != null ? String(r.idempotency_key) : null,
          created_at: String(r.created_at),
        };
        const list = txByUser.get(userId) ?? [];
        list.push(entry);
        txByUser.set(userId, list);
        convertedRows.wallet_transactions += 1;
      }

      // Insert opening_balance row for EVERY wallet where cached balance != sum of ledger
      for (const w of walletRows) {
        const userId = String(w.user_id);
        const targetBalance = Math.trunc(Number(w.balance_piasters));
        const userTxs = txByUser.get(userId) ?? [];
        const currentSum = userTxs.reduce((acc, t) => acc + t.amount_piasters, 0);
        const diff = targetBalance - currentSum;

        if (diff !== 0) {
          const earliestIso = userTxs.length > 0 ? userTxs[0].created_at : String(w.updated_at);
          const earliestMs = Date.parse(earliestIso);
          const openingIso = Number.isFinite(earliestMs)
            ? new Date(earliestMs - 1000).toISOString()
            : new Date().toISOString();
          const openingId = `wtx_open_${crypto
            .createHash('sha256')
            .update(`opening:${userId}`)
            .digest('hex')
            .slice(0, 12)}`;

          const openingRow: NormalizedTx = {
            id: openingId,
            user_id: userId,
            type: 'opening_balance',
            amount_piasters: diff,
            commission_piasters: 0,
            net_amount_piasters: diff,
            method: 'migration',
            status: 'completed',
            note: 'Opening balance migration',
            reference: 'migration_opening_balance',
            idempotency_key: null,
            created_at: openingIso,
          };
          txByUser.set(userId, [openingRow, ...userTxs]);
          convertedRows.opening_balance_rows += 1;
        }
      }

      conn.exec(`
        CREATE TABLE wallet_transactions_new (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          type TEXT NOT NULL,
          amount_piasters INTEGER NOT NULL,
          balance_after_piasters INTEGER NOT NULL,
          commission_piasters INTEGER NOT NULL DEFAULT 0,
          net_amount_piasters INTEGER NOT NULL,
          method TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'completed',
          note TEXT NOT NULL DEFAULT '',
          reference TEXT,
          idempotency_key TEXT,
          created_at TEXT NOT NULL
        );
      `);

      const insTx = conn.prepare(`
        INSERT INTO wallet_transactions_new
        (id, user_id, type, amount_piasters, balance_after_piasters, commission_piasters, net_amount_piasters, method, status, note, reference, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const [, userTxs] of txByUser.entries()) {
        let runningBalance = 0;
        for (const tx of userTxs) {
          runningBalance += tx.amount_piasters;
          insTx.run(
            tx.id,
            tx.user_id,
            tx.type,
            tx.amount_piasters,
            runningBalance,
            tx.commission_piasters,
            tx.net_amount_piasters,
            tx.method,
            tx.status,
            tx.note,
            tx.reference,
            tx.idempotency_key,
            tx.created_at
          );
        }
      }

      conn.exec(
        'DROP TABLE wallet_transactions; ALTER TABLE wallet_transactions_new RENAME TO wallet_transactions;'
      );
      conn.exec(
        'CREATE INDEX IF NOT EXISTS idx_wallet_transactions_user_created ON wallet_transactions(user_id, created_at);'
      );
    }

    // 9. Ensure idempotency_keys table exists
    conn.exec(`
      CREATE TABLE IF NOT EXISTS idempotency_keys (
        key TEXT NOT NULL,
        user_id TEXT NOT NULL,
        route TEXT NOT NULL,
        request_hash TEXT NOT NULL,
        response_status INTEGER NOT NULL,
        response_body TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        PRIMARY KEY (key, user_id, route)
      );
      CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at ON idempotency_keys(expires_at);
    `);

    // 10. Verify zero ledger mismatches BEFORE committing
    const reconciliation = reconcileWallets(conn);
    if (!reconciliation.ok) {
      throw new Error(
        `Migration reconciliation failed with ${reconciliation.mismatches.length} mismatch(es): ${JSON.stringify(
          reconciliation.mismatches
        )}`
      );
    }

    // 11. Install append-only triggers atomically before commit
    ensureAppendOnlyLedgerTriggers(conn);

    conn.exec('COMMIT;');

    if (!options.silent) {
      console.log(
        '[db:migrate] Converted REAL EGP columns to integer piasters in ONE atomic transaction:',
        convertedRows
      );
      console.log(
        `[db:migrate] Reconciliation OK: ${reconciliation.checkedWallets} wallets checked, 0 mismatches.`
      );
    }

    return {
      migrated: true,
      convertedRows,
      reconciliation: {
        checkedWallets: reconciliation.checkedWallets,
        mismatches: 0,
      },
    };
  } catch (err) {
    try {
      conn.exec('ROLLBACK;');
    } catch {
      // ignore if already rolled back
    }
    throw err;
  } finally {
    conn.exec('PRAGMA foreign_keys = ON;');
  }
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      first_name TEXT NOT NULL,
      second_name TEXT NOT NULL,
      mobile TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'citizen',
      lat REAL,
      lng REAL,
      address TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'ar',
      photo TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      label TEXT NOT NULL,
      text TEXT NOT NULL,
      lat REAL,
      lng REAL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS catalog_items (
      id TEXT PRIMARY KEY,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      unit TEXT NOT NULL,
      price_piasters INTEGER NOT NULL,
      category TEXT NOT NULL,
      icon TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      is_cutout INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS suggested_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      quantity TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      photo TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'suggested',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sell_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      assigned_collector_id TEXT,
      items_json TEXT NOT NULL,
      estimated_total_piasters INTEGER NOT NULL,
      final_total_piasters INTEGER,
      address_id TEXT,
      address_snapshot TEXT NOT NULL,
      payment_preference TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'requested',
      status_history_json TEXT NOT NULL,
      points_earned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      completed_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS impact_receipts (
      id TEXT PRIMARY KEY,
      request_id TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      co2_kg REAL NOT NULL,
      fuel_liters REAL NOT NULL,
      trees_eq REAL NOT NULL,
      total_weight_kg REAL NOT NULL,
      items_breakdown_json TEXT NOT NULL,
      amount_received_piasters INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (request_id) REFERENCES sell_requests(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS listings (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      price_piasters INTEGER NOT NULL,
      condition TEXT NOT NULL,
      description TEXT NOT NULL,
      photos_json TEXT NOT NULL,
      area TEXT NOT NULL,
      lat REAL,
      lng REAL,
      meeting_place TEXT NOT NULL,
      phone_visible INTEGER NOT NULL DEFAULT 0,
      seller_phone TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL DEFAULT 'sale',
      status TEXT NOT NULL DEFAULT 'active',
      qr_token TEXT UNIQUE NOT NULL,
      is_demo_neighbor INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS qr_tokens (
      token TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL,
      seller_id TEXT NOT NULL,
      buyer_id TEXT,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      used_by_buyer_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      listing_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (user_id, listing_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL,
      buyer_id TEXT NOT NULL,
      seller_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (listing_id, buyer_id, seller_id),
      FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_read_state (
      chat_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      last_read_at TEXT NOT NULL,
      PRIMARY KEY (chat_id, user_id),
      FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS deals (
      id TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL,
      listing_title TEXT NOT NULL,
      buyer_id TEXT NOT NULL,
      seller_id TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      voucher_id TEXT,
      discount_applied_piasters INTEGER NOT NULL DEFAULT 0,
      amount_piasters INTEGER NOT NULL,
      buyer_paid_piasters INTEGER NOT NULL,
      seller_credited_piasters INTEGER NOT NULL,
      confirmed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallets (
      user_id TEXT PRIMARY KEY,
      balance_piasters INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      amount_piasters INTEGER NOT NULL,
      balance_after_piasters INTEGER NOT NULL,
      commission_piasters INTEGER NOT NULL DEFAULT 0,
      net_amount_piasters INTEGER NOT NULL,
      method TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      note TEXT NOT NULL DEFAULT '',
      reference TEXT,
      idempotency_key TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS points_ledger (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      ref_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      points_spent INTEGER NOT NULL,
      value_piasters INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      used_deal_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT NOT NULL,
      user_id TEXT NOT NULL,
      route TEXT NOT NULL,
      request_hash TEXT NOT NULL,
      response_status INTEGER NOT NULL,
      response_body TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      PRIMARY KEY (key, user_id, route)
    );

    CREATE TABLE IF NOT EXISTS offers (
      id TEXT PRIMARY KEY,
      title_ar TEXT NOT NULL,
      title_en TEXT NOT NULL,
      details_ar TEXT NOT NULL,
      details_en TEXT NOT NULL,
      validity_ar TEXT NOT NULL,
      validity_en TEXT NOT NULL,
      target_route TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'received',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invitations (
      id TEXT PRIMARY KEY,
      inviter_user_id TEXT NOT NULL,
      invitee_user_id TEXT UNIQUE NOT NULL,
      points_awarded INTEGER NOT NULL DEFAULT 10,
      created_at TEXT NOT NULL,
      FOREIGN KEY (inviter_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (invitee_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at ON idempotency_keys(expires_at);
  `);

  // Safe column additions for older pre-Prompt-04 databases before running money migration
  const catalogCols = getColumnNames(db, 'catalog_items');
  if (!catalogCols.has('image_url')) {
    db.exec("ALTER TABLE catalog_items ADD COLUMN image_url TEXT NOT NULL DEFAULT ''");
  }
  if (!catalogCols.has('is_cutout')) {
    db.exec('ALTER TABLE catalog_items ADD COLUMN is_cutout INTEGER NOT NULL DEFAULT 0');
  }

  const sellReqCols = getColumnNames(db, 'sell_requests');
  if (!sellReqCols.has('assigned_collector_id')) {
    db.exec('ALTER TABLE sell_requests ADD COLUMN assigned_collector_id TEXT');
  }

  const listingCols = getColumnNames(db, 'listings');
  if (!listingCols.has('deleted_at')) {
    db.exec('ALTER TABLE listings ADD COLUMN deleted_at TEXT');
  }

  // Safely detach ON DELETE CASCADE from points_ledger if pre-existing
  const pointsMeta = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'points_ledger'")
    .get() as { sql?: string } | undefined;
  if (pointsMeta?.sql && /ON DELETE CASCADE/i.test(pointsMeta.sql)) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.exec('BEGIN IMMEDIATE;');
      db.exec(`
        CREATE TABLE points_ledger_new (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          delta INTEGER NOT NULL,
          reason TEXT NOT NULL,
          ref_id TEXT,
          created_at TEXT NOT NULL
        );
        INSERT INTO points_ledger_new (id, user_id, delta, reason, ref_id, created_at)
        SELECT id, user_id, delta, reason, ref_id, created_at FROM points_ledger;
        DROP TABLE points_ledger;
        ALTER TABLE points_ledger_new RENAME TO points_ledger;
      `);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Run one-transaction REAL -> INTEGER piasters + append-only ledger migration (idempotent)
  migrateDatabaseToPiasters(db);

  // Run one-transaction scale migration (chat_read_state + all query-serving indexes)
  runScaleMigrations(db);

  // Run one-transaction business (Restaurants & Shops) schema + index migration
  runBusinessMigrations(db);

  // Run one-transaction collection organisations (Companies & Shops) schema + index migration
  runCollectorMigrations(db);
}

/**
 * Repeatable, transactional schema & index migration for Prompt 06 (Scale & Reliability).
 * Every index created here directly serves an active WHERE / JOIN / ORDER BY query in server code.
 */
export function runScaleMigrations(conn: DatabaseSync = db): void {
  runInTransaction(() => {
    conn.exec(`
      CREATE TABLE IF NOT EXISTS chat_read_state (
        chat_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        last_read_at TEXT NOT NULL,
        PRIMARY KEY (chat_id, user_id),
        FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
      );

      -- Exchange Store listings: browse, district/area filter, category filter, price sort, seller listings
      CREATE INDEX IF NOT EXISTS idx_listings_status_deleted_created
        ON listings(status, deleted_at, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_listings_status_deleted_area_created
        ON listings(status, deleted_at, area, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_listings_status_deleted_category_created
        ON listings(status, deleted_at, category, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_listings_status_deleted_price
        ON listings(status, deleted_at, price_piasters, id);
      CREATE INDEX IF NOT EXISTS idx_listings_seller_deleted_created
        ON listings(seller_id, deleted_at, status, created_at DESC, id DESC);

      -- Sell requests: citizen history + collector assignment & status checks
      CREATE INDEX IF NOT EXISTS idx_sell_requests_user_created
        ON sell_requests(user_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_sell_requests_collector_status
        ON sell_requests(assigned_collector_id, status);

      -- Chats, messages, and per-user read state (eliminates N+1 and powers unread badges)
      CREATE INDEX IF NOT EXISTS idx_chats_buyer_updated
        ON chats(buyer_id, updated_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_chats_seller_updated
        ON chats(seller_id, updated_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_chat_messages_chat_created
        ON chat_messages(chat_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_chat_read_state_user_chat
        ON chat_read_state(user_id, chat_id);

      -- Wallet & points ledgers, vouchers, and deals
      CREATE INDEX IF NOT EXISTS idx_wallet_transactions_user_created_id
        ON wallet_transactions(user_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_points_ledger_user_created
        ON points_ledger(user_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_vouchers_user_status_created
        ON vouchers(user_id, status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_deals_buyer_confirmed
        ON deals(buyer_id, confirmed_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_deals_seller_confirmed
        ON deals(seller_id, confirmed_at DESC, id DESC);

      -- QR tokens & idempotency keys
      CREATE INDEX IF NOT EXISTS idx_qr_tokens_listing_active
        ON qr_tokens(listing_id, used_at, expires_at DESC, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_qr_tokens_expires_at
        ON qr_tokens(expires_at);
      CREATE INDEX IF NOT EXISTS idx_idempotency_keys_created_at
        ON idempotency_keys(created_at);

      -- Sessions, addresses, cart, suggested items, catalog, invitations, impact receipts
      CREATE INDEX IF NOT EXISTS idx_sessions_user_expires
        ON sessions(user_id, expires_at);
      CREATE INDEX IF NOT EXISTS idx_addresses_user_default_created
        ON addresses(user_id, is_default DESC, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_cart_items_user_created
        ON cart_items(user_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_cart_items_listing
        ON cart_items(listing_id);
      CREATE INDEX IF NOT EXISTS idx_suggested_items_user_created
        ON suggested_items(user_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_catalog_items_active_category_name
        ON catalog_items(active, category, name_en, id);
      CREATE INDEX IF NOT EXISTS idx_invitations_inviter
        ON invitations(inviter_user_id);
      CREATE INDEX IF NOT EXISTS idx_impact_receipts_user
        ON impact_receipts(user_id);
    `);
  }, conn);
}

/**
 * Repeatable, transactional schema & index migration for Prompt 07 (Restaurants & Shops / Business).
 * If any statement fails, the entire transaction rolls back cleanly.
 */
export function runBusinessMigrations(conn: DatabaseSync = db): void {
  runInTransaction(() => {
    conn.exec(`
      CREATE TABLE IF NOT EXISTS businesses (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL UNIQUE,
        business_name TEXT NOT NULL,
        activity_type TEXT NOT NULL DEFAULT 'restaurant',
        responsible_name TEXT NOT NULL,
        commercial_register TEXT,
        free_trial_used INTEGER NOT NULL DEFAULT 0,
        plan_code TEXT NOT NULL DEFAULT 'none',
        subscription_status TEXT NOT NULL DEFAULT 'none',
        pending_plan_code TEXT,
        subscription_started_at TEXT,
        renews_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS business_branches (
        id TEXT PRIMARY KEY,
        business_id TEXT NOT NULL,
        name TEXT NOT NULL,
        address TEXT NOT NULL,
        lat REAL,
        lng REAL,
        working_hours TEXT NOT NULL DEFAULT '09:00 - 22:00',
        is_main INTEGER NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1,
        frozen INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS business_disposal_requests (
        id TEXT PRIMARY KEY,
        business_id TEXT NOT NULL,
        branch_id TEXT NOT NULL,
        branch_name_snapshot TEXT NOT NULL,
        branch_address_snapshot TEXT NOT NULL,
        branch_lat REAL,
        branch_lng REAL,
        items_json TEXT NOT NULL,
        actual_items_json TEXT,
        photos_json TEXT NOT NULL DEFAULT '[]',
        preferred_window TEXT NOT NULL DEFAULT '10:00 - 14:00',
        notes TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'requested',
        status_history_json TEXT NOT NULL DEFAULT '[]',
        is_priority INTEGER NOT NULL DEFAULT 0,
        fee_piasters INTEGER NOT NULL DEFAULT 0,
        used_free_trial INTEGER NOT NULL DEFAULT 0,
        fee_refunded INTEGER NOT NULL DEFAULT 0,
        estimated_value_piasters INTEGER NOT NULL DEFAULT 0,
        actual_value_piasters INTEGER,
        schedule_id TEXT,
        schedule_period_key TEXT,
        collector_name TEXT,
        collector_phone_masked TEXT,
        tracking_started_at TEXT,
        created_at TEXT NOT NULL,
        confirmed_at TEXT,
        collected_at TEXT,
        completed_at TEXT,
        cancelled_at TEXT,
        FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS business_invoices (
        id TEXT PRIMARY KEY,
        invoice_number TEXT NOT NULL UNIQUE,
        business_id TEXT NOT NULL,
        request_id TEXT NOT NULL UNIQUE,
        branch_name TEXT NOT NULL,
        business_name TEXT NOT NULL,
        items_json TEXT NOT NULL,
        subtotal_piasters INTEGER NOT NULL,
        fee_piasters INTEGER NOT NULL DEFAULT 0,
        net_payout_piasters INTEGER NOT NULL,
        issued_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
        FOREIGN KEY (request_id) REFERENCES business_disposal_requests(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS business_impact_receipts (
        id TEXT PRIMARY KEY,
        business_id TEXT NOT NULL,
        request_id TEXT NOT NULL UNIQUE,
        co2_kg REAL NOT NULL,
        fuel_liters REAL NOT NULL,
        trees_equivalent REAL NOT NULL,
        total_weight_kg REAL NOT NULL,
        items_breakdown_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
        FOREIGN KEY (request_id) REFERENCES business_disposal_requests(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS business_tracking_points (
        id TEXT PRIMARY KEY,
        request_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        heading REAL NOT NULL DEFAULT 0,
        ts TEXT NOT NULL,
        distance_remaining_m INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (request_id) REFERENCES business_disposal_requests(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS business_schedules (
        id TEXT PRIMARY KEY,
        business_id TEXT NOT NULL,
        branch_id TEXT NOT NULL,
        material TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL,
        frequency TEXT NOT NULL,
        day_of_week INTEGER,
        day_of_month INTEGER,
        preferred_time TEXT NOT NULL DEFAULT '10:00 - 14:00',
        status TEXT NOT NULL DEFAULT 'active',
        last_run_period_key TEXT,
        next_run_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
      );

      -- Business profile & renewal lookups
      CREATE INDEX IF NOT EXISTS idx_businesses_user_id
        ON businesses(user_id);
      CREATE INDEX IF NOT EXISTS idx_businesses_plan_renews
        ON businesses(subscription_status, renews_at);

      -- Branches per business (main first, active filter)
      CREATE INDEX IF NOT EXISTS idx_business_branches_biz_active
        ON business_branches(business_id, active, is_main DESC, created_at ASC);

      -- Disposal requests: paginated history, priority collector sorting, branch relation, idempotent schedules
      CREATE INDEX IF NOT EXISTS idx_biz_requests_biz_created
        ON business_disposal_requests(business_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_biz_requests_priority_status
        ON business_disposal_requests(status, is_priority DESC, created_at ASC);
      CREATE INDEX IF NOT EXISTS idx_biz_requests_branch
        ON business_disposal_requests(branch_id, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_biz_requests_schedule_period
        ON business_disposal_requests(schedule_id, schedule_period_key)
        WHERE schedule_id IS NOT NULL AND schedule_period_key IS NOT NULL;

      -- Invoices & impact receipts: paginated history + 1-per-request lookup
      CREATE INDEX IF NOT EXISTS idx_biz_invoices_biz_issued
        ON business_invoices(business_id, issued_at DESC, id DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_biz_invoices_request
        ON business_invoices(request_id);
      CREATE INDEX IF NOT EXISTS idx_biz_impact_biz_created
        ON business_impact_receipts(business_id, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_biz_impact_request
        ON business_impact_receipts(request_id);

      -- Simulated live tracking points ordered by sequence
      CREATE INDEX IF NOT EXISTS idx_biz_tracking_request_seq
        ON business_tracking_points(request_id, seq ASC);

      -- Recurring schedules: per-business list & due-job runner
      CREATE INDEX IF NOT EXISTS idx_biz_schedules_biz_created
        ON business_schedules(business_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_biz_schedules_due
        ON business_schedules(status, next_run_at);
    `);
  }, conn);
}

/**
 * Repeatable, transactional schema & index migration for Prompt 11
 * (Collection Organisations: recycling companies & collection shops).
 * If any statement fails, the entire transaction rolls back cleanly.
 */
export function runCollectorMigrations(conn: DatabaseSync = db): void {
  runInTransaction(() => {
    conn.exec(`
      CREATE TABLE IF NOT EXISTS collector_orgs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL UNIQUE,
        org_name TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'company',
        responsible_name TEXT NOT NULL,
        commercial_register TEXT,
        address TEXT NOT NULL DEFAULT '',
        district TEXT NOT NULL DEFAULT 'cairo_center',
        lat REAL,
        lng REAL,
        rating_score REAL NOT NULL DEFAULT 5.0,
        rating_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS collector_drivers (
        id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        vehicle_type TEXT NOT NULL DEFAULT 'pickup',
        vehicle_plate TEXT NOT NULL DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1,
        completed_jobs_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (org_id) REFERENCES collector_orgs(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS collector_rounds (
        id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        stops_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (org_id) REFERENCES collector_orgs(id) ON DELETE CASCADE
      );
    `);

    // Safe column additions on business_disposal_requests for real collector org assignment
    const bizReqCols = getColumnNames(conn, 'business_disposal_requests');
    if (!bizReqCols.has('collector_org_id')) {
      conn.exec('ALTER TABLE business_disposal_requests ADD COLUMN collector_org_id TEXT');
    }
    if (!bizReqCols.has('collector_org_name')) {
      conn.exec('ALTER TABLE business_disposal_requests ADD COLUMN collector_org_name TEXT');
    }
    if (!bizReqCols.has('collector_org_kind')) {
      conn.exec('ALTER TABLE business_disposal_requests ADD COLUMN collector_org_kind TEXT');
    }
    if (!bizReqCols.has('assigned_driver_id')) {
      conn.exec('ALTER TABLE business_disposal_requests ADD COLUMN assigned_driver_id TEXT');
    }

    // Safe column additions on sell_requests for collector org assignment, location & notes
    const sellReqCols = getColumnNames(conn, 'sell_requests');
    if (!sellReqCols.has('collector_org_id')) {
      conn.exec('ALTER TABLE sell_requests ADD COLUMN collector_org_id TEXT');
    }
    if (!sellReqCols.has('collector_org_name')) {
      conn.exec('ALTER TABLE sell_requests ADD COLUMN collector_org_name TEXT');
    }
    if (!sellReqCols.has('collector_org_kind')) {
      conn.exec('ALTER TABLE sell_requests ADD COLUMN collector_org_kind TEXT');
    }
    if (!sellReqCols.has('assigned_driver_id')) {
      conn.exec('ALTER TABLE sell_requests ADD COLUMN assigned_driver_id TEXT');
    }
    if (!sellReqCols.has('lat')) {
      conn.exec('ALTER TABLE sell_requests ADD COLUMN lat REAL');
    }
    if (!sellReqCols.has('lng')) {
      conn.exec('ALTER TABLE sell_requests ADD COLUMN lng REAL');
    }
    if (!sellReqCols.has('district')) {
      conn.exec("ALTER TABLE sell_requests ADD COLUMN district TEXT NOT NULL DEFAULT ''");
    }
    if (!sellReqCols.has('notes')) {
      conn.exec("ALTER TABLE sell_requests ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
    }
    if (!sellReqCols.has('preferred_window')) {
      conn.exec("ALTER TABLE sell_requests ADD COLUMN preferred_window TEXT NOT NULL DEFAULT '10:00 - 14:00'");
    }
    if (!sellReqCols.has('photos_json')) {
      conn.exec("ALTER TABLE sell_requests ADD COLUMN photos_json TEXT NOT NULL DEFAULT '[]'");
    }
    if (!sellReqCols.has('collected_at')) {
      conn.exec('ALTER TABLE sell_requests ADD COLUMN collected_at TEXT');
    }

    // Query-serving indexes for every WHERE / JOIN / ORDER BY column used by /api/v1/collector/*
    conn.exec(`
      CREATE INDEX IF NOT EXISTS idx_collector_orgs_user_id
        ON collector_orgs(user_id);
      CREATE INDEX IF NOT EXISTS idx_collector_drivers_org_active
        ON collector_drivers(org_id, active DESC, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_collector_rounds_org_status
        ON collector_rounds(org_id, status, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_biz_requests_collector_org_status
        ON business_disposal_requests(collector_org_id, status, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_biz_requests_driver
        ON business_disposal_requests(assigned_driver_id, status);
      CREATE INDEX IF NOT EXISTS idx_sell_requests_collector_org_status
        ON sell_requests(collector_org_id, status, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_sell_requests_status_created
        ON sell_requests(status, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_sell_requests_driver
        ON sell_requests(assigned_driver_id, status);
    `);
  }, conn);
}

function seedDatabase() {
  // 1. Sync 20 household recyclable catalog items (integer piasters)
  const upsertCatalog = db.prepare(`
    INSERT INTO catalog_items (id, name_ar, name_en, unit, price_piasters, category, icon, image_url, is_cutout, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(id) DO UPDATE SET
      name_ar = excluded.name_ar,
      name_en = excluded.name_en,
      unit = excluded.unit,
      price_piasters = excluded.price_piasters,
      category = excluded.category,
      icon = excluded.icon,
      image_url = excluded.image_url,
      is_cutout = excluded.is_cutout,
      active = 1
  `);
  for (const item of RECYCLABLES_CATALOG) {
    upsertCatalog.run(
      item.id,
      item.nameAr,
      item.nameEn,
      item.unit,
      egpToPiasters(item.price),
      item.category,
      item.icon,
      item.imageUrl,
      item.isCutout ? 1 : 0
    );
  }

  // 2. Seed Offers
  const offerCount = (db.prepare('SELECT COUNT(*) as c FROM offers').get() as { c: number }).c;
  if (offerCount === 0) {
    const offers: Array<[string, string, string, string, string, string, string, string]> = [
      [
        'offer_oil_bonus',
        'سعر مميز لزيت القلي المستعمل (25 ج.م / كيلو)',
        'Top rate for used cooking oil (25 EGP / kg)',
        'صفّي زيت المطبخ في إزازة مقفولة واحجز استلام مجاني من باب بيتك + 30 نقطة مع كل طلب مكتمل.',
        'Strain kitchen oil in a sealed bottle and book free doorstep pickup + 30 points on every completed request.',
        'ساري طوال الشهر الحالي',
        'Valid all month',
        '/b/sell',
      ],
      [
        'offer_discount_multiplier',
        'قيمة أعلى 1.4× عند تحويل النقاط لخصم في متجر التبادل',
        '1.4x higher value when redeeming points as a Store Discount',
        'بدل ما تحوّل 2000 نقطة إلى 100 ج.م كاش، حوّلهم لقسيمة خصم بقيمة 140 ج.م عند الشراء بـ QR في متجر التبادل.',
        'Instead of 100 EGP cash for 2,000 points, redeem a 140 EGP discount voucher for QR-confirmed store deals.',
        'متاح دائماً لأعضاء مُجاور',
        'Always available for citizens',
        '/b/points',
      ],
      [
        'offer_qr_points',
        '40 نقطة لكل طرف في كل صفقة متجر مؤكدّة بالـ QR',
        '40 points for BOTH buyer & seller on every QR store deal',
        'تأكيد التسليم بمسح رمز الـ QR يضمن حقك، ويضيف 40 نقطة للبائع و40 نقطة للمشتري فوراً.',
        'Confirming handover via QR secures your trade and awards 40 points to both buyer and seller instantly.',
        'مستمر على جميع الصفقات',
        'Ongoing on all QR deals',
        '/b/store',
      ],
      [
        'offer_free_pickup',
        'الاستلام من باب البيت مجاني بدون حد أدنى للوزن',
        'Free doorstep collection with zero minimum weight',
        'بيع بالجرام أو بالكيلو بدون أي مصاريف جمع، واختر كاش عند الباب أو إضافة للمحفظة.',
        'Sell by gram or kilo with zero collection fee—choose cash at the door or wallet balance.',
        'مجاناً لجميع المواطنين',
        'Free for all citizens',
        '/b/sell',
      ],
    ];
    const stmt = db.prepare(
      'INSERT INTO offers (id, title_ar, title_en, details_ar, details_en, validity_ar, validity_en, target_route, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)'
    );
    for (const row of offers) {
      stmt.run(...row);
    }
  }

  // Platform reference data only (catalog + offers).
  // Demo neighbors and demo listings are NOT auto-seeded on startup — run `npm run db:seed` in dev.
}

initSchema();
seedDatabase();
