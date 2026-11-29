import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Request, Response, NextFunction } from 'express';

export const IDEMPOTENCY_KEY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

export interface IdempotentRequest extends Request {
  idempotencyKey?: string;
}

export interface IdempotentExecutionResult<T> {
  replayed: boolean;
  status: number;
  body: T;
}

/**
 * Recursively sorts object keys so semantically identical JSON payloads produce
 * the exact same SHA-256 request hash regardless of property order.
 */
function canonicalizeValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  const obj = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort()) {
    if (obj[key] !== undefined) {
      sorted[key] = canonicalizeValue(obj[key]);
    }
  }
  return sorted;
}

export function hashRequestPayload(payload: unknown): string {
  const canonical = JSON.stringify(canonicalizeValue(payload ?? {}));
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Express middleware that enforces presence & valid format of the `Idempotency-Key` header.
 * Returns HTTP 400 with a clear bilingual Arabic + English message if missing or malformed.
 */
export function requireIdempotencyKey(
  req: IdempotentRequest,
  res: Response,
  next: NextFunction
): void {
  const raw = req.header(IDEMPOTENCY_HEADER);
  const key = typeof raw === 'string' ? raw.trim() : '';

  if (!key || key.length < 8 || key.length > 128 || /[\s\r\n]/.test(key)) {
    res.status(400).json({
      error:
        'مفتاح منع التكرار (Idempotency-Key) مطلوب لهذه العملية. | Missing or invalid Idempotency-Key header (8–128 non-whitespace chars required).',
      code: 'IDEMPOTENCY_KEY_REQUIRED',
    });
    return;
  }

  req.idempotencyKey = key;
  next();
}

/**
 * Runs a state-changing financial/business mutation inside ONE SQLite `BEGIN IMMEDIATE` transaction
 * guarded by `(key, user_id, route)` in `idempotency_keys`:
 *
 * - Same key + same user + same route + same body -> returns stored response WITHOUT re-running `workFn`.
 * - Same key + same user + same route + DIFFERENT body -> throws 409 Conflict (Arabic + English).
 * - Expired key (> 24h) -> removed and treated as fresh.
 * - New key -> executes `workFn`, stores response in `idempotency_keys`, commits atomically.
 */
export function runIdempotentTransaction<T>(
  conn: DatabaseSync,
  params: {
    key: string;
    userId: string;
    route: string;
    requestBody: unknown;
    ttlMs?: number;
  },
  workFn: () => { status: number; body: T }
): IdempotentExecutionResult<T> {
  const requestHash = hashRequestPayload(params.requestBody);
  const ttlMs = params.ttlMs ?? IDEMPOTENCY_KEY_TTL_MS;

  conn.exec('BEGIN IMMEDIATE');
  try {
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();

    // Clean up if this specific key has expired
    conn
      .prepare(
        'DELETE FROM idempotency_keys WHERE key = ? AND user_id = ? AND route = ? AND expires_at <= ?'
      )
      .run(params.key, params.userId, params.route, nowIso);

    const existing = conn
      .prepare(
        'SELECT request_hash, response_status, response_body FROM idempotency_keys WHERE key = ? AND user_id = ? AND route = ?'
      )
      .get(params.key, params.userId, params.route) as
      | { request_hash: string; response_status: number; response_body: string }
      | undefined;

    if (existing) {
      if (existing.request_hash !== requestHash) {
        conn.exec('ROLLBACK');
        throw Object.assign(
          new Error(
            'تم استخدام نفس مفتاح منع التكرار (Idempotency-Key) مع بيانات مختلفة. | This Idempotency-Key was already used with a different request body.'
          ),
          { statusCode: 409, code: 'IDEMPOTENCY_CONFLICT' }
        );
      }

      conn.exec('COMMIT');
      return {
        replayed: true,
        status: Number(existing.response_status),
        body: JSON.parse(String(existing.response_body)) as T,
      };
    }

    const result = workFn();
    const expiresAt = new Date(nowDate.getTime() + ttlMs).toISOString();

    conn
      .prepare(`
        INSERT INTO idempotency_keys
        (key, user_id, route, request_hash, response_status, response_body, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        params.key,
        params.userId,
        params.route,
        requestHash,
        result.status,
        JSON.stringify(result.body),
        nowIso,
        expiresAt
      );

    conn.exec('COMMIT');
    return {
      replayed: false,
      status: result.status,
      body: result.body,
    };
  } catch (err) {
    try {
      conn.exec('ROLLBACK');
    } catch {
      // Already rolled back (e.g., conflict branch)
    }
    throw err;
  }
}

/**
 * Deletes all expired idempotency keys (older than 24 hours).
 * Returns the number of deleted rows.
 */
export function cleanupExpiredIdempotencyKeys(conn: DatabaseSync, nowIso?: string): number {
  const cutoff = nowIso ?? new Date().toISOString();
  const res = conn
    .prepare('DELETE FROM idempotency_keys WHERE expires_at <= ?')
    .run(cutoff);
  return Number(res.changes ?? 0);
}

/**
 * Starts a background cleanup timer (unref'd so it never blocks shutdown or tests).
 */
export function startIdempotencyCleanupJob(
  conn: DatabaseSync,
  intervalMs = 60 * 60 * 1000
): NodeJS.Timeout {
  cleanupExpiredIdempotencyKeys(conn);
  const timer = setInterval(() => {
    try {
      cleanupExpiredIdempotencyKeys(conn);
    } catch {
      // Non-fatal background maintenance
    }
  }, intervalMs);
  timer.unref();
  return timer;
}
