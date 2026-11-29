import type { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import {
  MAX_AMOUNT_PIASTERS,
  MoneyValidationError,
  assertValidPiasters,
  formatEgp,
} from '../src/lib/money.ts';

export type WalletLedgerType =
  | 'opening_balance'
  | 'sell_payout'
  | 'withdrawal'
  | 'topup'
  | 'points_cash'
  | 'store_purchase'
  | 'store_sale_credit'
  | 'disposal_fee'
  | 'disposal_fee_refund'
  | 'disposal_payout'
  | 'collection_earning'
  | 'subscription_fee'
  | 'adjustment';

export interface AppendLedgerInput {
  id?: string;
  userId: string;
  type: WalletLedgerType;
  /** Signed integer piasters: positive for credits, negative for debits. */
  amountPiasters: number;
  /** Non-negative integer piasters (e.g. 0.5% withdrawal commission). */
  commissionPiasters?: number;
  /** Signed or magnitude net piasters settled for this entry. */
  netAmountPiasters?: number;
  method: string;
  status?: string;
  note?: string;
  reference?: string | null;
  idempotencyKey?: string | null;
  createdAt?: string;
}

export interface AppendLedgerResult {
  id: string;
  userId: string;
  amountPiasters: number;
  balanceAfterPiasters: number;
  commissionPiasters: number;
  netAmountPiasters: number;
  createdAt: string;
}

export interface WalletReconciliationMismatch {
  userId: string;
  cachedBalancePiasters: number;
  ledgerSumPiasters: number;
  diffPiasters: number;
  reason: 'mismatch' | 'negative_balance';
}

export interface WalletReconciliationReport {
  checkedWallets: number;
  mismatches: WalletReconciliationMismatch[];
  ok: boolean;
}

function generateLedgerId(): string {
  return `wtx_${crypto.randomBytes(8).toString('hex')}`;
}

/**
 * Returns the cached wallet balance in integer piasters (0 if wallet does not exist yet).
 */
export function getWalletBalancePiasters(conn: DatabaseSync, userId: string): number {
  const row = conn
    .prepare('SELECT balance_piasters FROM wallets WHERE user_id = ?')
    .get(userId) as { balance_piasters: number } | undefined;
  return row ? Math.trunc(Number(row.balance_piasters)) : 0;
}

/**
 * Computes the authoritative wallet balance directly from the append-only wallet_transactions ledger.
 */
export function getLedgerSumPiasters(conn: DatabaseSync, userId: string): number {
  const row = conn
    .prepare('SELECT COALESCE(SUM(amount_piasters), 0) AS total FROM wallet_transactions WHERE user_id = ?')
    .get(userId) as { total: number } | undefined;
  return row ? Math.trunc(Number(row.total)) : 0;
}

/**
 * Appends one immutable ledger entry to `wallet_transactions` and updates the cached
 * `wallets.balance_piasters` column in the SAME database transaction.
 *
 * Callers MUST execute this inside an active `BEGIN IMMEDIATE` transaction so concurrent
 * debits/withdrawals are strictly serialized and balance can NEVER drop below zero.
 */
export function appendWalletLedgerEntry(
  conn: DatabaseSync,
  input: AppendLedgerInput
): AppendLedgerResult {
  if (
    typeof input.amountPiasters !== 'number' ||
    !Number.isSafeInteger(input.amountPiasters) ||
    input.amountPiasters === 0
  ) {
    throw new MoneyValidationError(
      'قيمة الحركة المالية غير صالحة.',
      'Ledger amount must be a non-zero integer number of piasters.'
    );
  }

  if (Math.abs(input.amountPiasters) > MAX_AMOUNT_PIASTERS) {
    throw new MoneyValidationError(
      'قيمة الحركة المالية تتجاوز الحد الأقصى المسموح.',
      'Ledger amount exceeds the maximum allowed.'
    );
  }

  const commissionPiasters = assertValidPiasters(input.commissionPiasters ?? 0, {
    allowZero: true,
  });

  const netAmountPiasters =
    input.netAmountPiasters !== undefined
      ? Math.trunc(input.netAmountPiasters)
      : input.amountPiasters;
  if (!Number.isSafeInteger(netAmountPiasters)) {
    throw new MoneyValidationError(
      'صافي المبلغ غير صالح.',
      'Net amount must be a safe integer in piasters.'
    );
  }

  // Authoritative balance is the sum of the append-only ledger
  const ledgerBalance = getLedgerSumPiasters(conn, input.userId);
  const cachedRow = conn
    .prepare('SELECT balance_piasters FROM wallets WHERE user_id = ?')
    .get(input.userId) as { balance_piasters: number } | undefined;
  const cachedBalance = cachedRow ? Math.trunc(Number(cachedRow.balance_piasters)) : 0;

  if (cachedRow && cachedBalance !== ledgerBalance) {
    throw Object.assign(
      new Error(
        `Wallet ledger mismatch detected for user ${input.userId} (cache=${cachedBalance}, ledger=${ledgerBalance}).`
      ),
      { statusCode: 500, code: 'LEDGER_MISMATCH' }
    );
  }

  const nextBalance = ledgerBalance + input.amountPiasters;
  if (nextBalance < 0) {
    const neededEgp = formatEgp(Math.abs(input.amountPiasters));
    const availEgp = formatEgp(ledgerBalance);
    throw Object.assign(
      new Error(
        `رصيد المحفظة غير كافٍ. المطلوب ${neededEgp} ج.م والمتاح ${availEgp} ج.م. | Insufficient wallet balance. Needed ${neededEgp} EGP, available ${availEgp} EGP.`
      ),
      { statusCode: 400, code: 'INSUFFICIENT_BALANCE' }
    );
  }

  const id = input.id ?? generateLedgerId();
  const createdAt = input.createdAt ?? new Date().toISOString();
  const status = input.status ?? 'completed';
  const note = (input.note ?? '').slice(0, 240);
  const reference = input.reference ?? null;
  const idempotencyKey = input.idempotencyKey ?? null;

  conn
    .prepare(`
      INSERT INTO wallet_transactions
      (id, user_id, type, amount_piasters, balance_after_piasters, commission_piasters, net_amount_piasters, method, status, note, reference, idempotency_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      id,
      input.userId,
      input.type,
      input.amountPiasters,
      nextBalance,
      commissionPiasters,
      netAmountPiasters,
      input.method,
      status,
      note,
      reference,
      idempotencyKey,
      createdAt
    );

  // Update cached balance in wallets in the exact same transaction
  conn
    .prepare(`
      INSERT INTO wallets (user_id, balance_piasters, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        balance_piasters = excluded.balance_piasters,
        updated_at = excluded.updated_at
    `)
    .run(input.userId, nextBalance, createdAt);

  return {
    id,
    userId: input.userId,
    amountPiasters: input.amountPiasters,
    balanceAfterPiasters: nextBalance,
    commissionPiasters,
    netAmountPiasters,
    createdAt,
  };
}

/**
 * Compares every cached wallet balance (`wallets.balance_piasters`) against the sum
 * of its append-only ledger rows (`SUM(wallet_transactions.amount_piasters)`).
 * Also checks for any orphaned non-anonymized ledger rows or negative balances.
 */
export function reconcileWallets(conn: DatabaseSync): WalletReconciliationReport {
  const walletRows = conn
    .prepare('SELECT user_id, balance_piasters FROM wallets ORDER BY user_id ASC')
    .all() as Array<{ user_id: string; balance_piasters: number }>;

  const ledgerRows = conn
    .prepare(`
      SELECT user_id, COALESCE(SUM(amount_piasters), 0) AS ledger_sum
      FROM wallet_transactions
      WHERE user_id NOT LIKE 'anon_%'
      GROUP BY user_id
    `)
    .all() as Array<{ user_id: string; ledger_sum: number }>;

  const ledgerMap = new Map<string, number>();
  for (const r of ledgerRows) {
    ledgerMap.set(String(r.user_id), Math.trunc(Number(r.ledger_sum)));
  }

  const seenUsers = new Set<string>();
  const mismatches: WalletReconciliationMismatch[] = [];

  for (const w of walletRows) {
    const userId = String(w.user_id);
    seenUsers.add(userId);
    const cached = Math.trunc(Number(w.balance_piasters));
    const sum = ledgerMap.get(userId) ?? 0;

    if (cached !== sum) {
      mismatches.push({
        userId,
        cachedBalancePiasters: cached,
        ledgerSumPiasters: sum,
        diffPiasters: cached - sum,
        reason: 'mismatch',
      });
    } else if (cached < 0 || sum < 0) {
      mismatches.push({
        userId,
        cachedBalancePiasters: cached,
        ledgerSumPiasters: sum,
        diffPiasters: 0,
        reason: 'negative_balance',
      });
    }
  }

  // Detect any non-anonymized ledger entries without a wallet cache row
  for (const [userId, sum] of ledgerMap.entries()) {
    if (!seenUsers.has(userId) && sum !== 0) {
      mismatches.push({
        userId,
        cachedBalancePiasters: 0,
        ledgerSumPiasters: sum,
        diffPiasters: -sum,
        reason: 'mismatch',
      });
    }
  }

  return {
    checkedWallets: walletRows.length,
    mismatches,
    ok: mismatches.length === 0,
  };
}
