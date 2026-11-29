/**
 * Keyset (cursor-based) pagination helpers for Mugawer list endpoints.
 *
 * Rules (per /docs/ENGINEERING.md & Prompt 06):
 * - Default page size: 20, maximum allowed: 50.
 * - Never use SQL OFFSET (breaks under concurrent inserts and degrades linearly).
 * - Cursors encode the primary sort value + unique tie-breaker ID in base64url JSON.
 */

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 50;

export interface CursorPayload {
  v: string | number;
  id: string;
}

export class InvalidCursorError extends Error {
  readonly statusCode = 400;
  readonly code = 'INVALID_CURSOR';

  constructor(message = 'Invalid pagination cursor.') {
    super(message);
    this.name = 'InvalidCursorError';
  }
}

export function parsePageLimit(
  raw: unknown,
  defaultLimit = DEFAULT_PAGE_LIMIT,
  maxLimit = MAX_PAGE_LIMIT
): number {
  if (raw === undefined || raw === null || raw === '') {
    return defaultLimit;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return defaultLimit;
  }
  return Math.min(Math.floor(parsed), maxLimit);
}

export function encodeCursor(v: string | number, id: string): string {
  const payload: CursorPayload = { v, id };
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(raw: unknown): CursorPayload | null {
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim();
  if (!str) return null;

  try {
    const decoded = Buffer.from(str, 'base64url').toString('utf8');
    const parsed = JSON.parse(decoded) as Record<string, unknown>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.id !== 'string' ||
      parsed.id.length === 0 ||
      (typeof parsed.v !== 'string' && typeof parsed.v !== 'number')
    ) {
      throw new InvalidCursorError();
    }
    if (typeof parsed.v === 'number' && !Number.isFinite(parsed.v)) {
      throw new InvalidCursorError();
    }
    return { v: parsed.v, id: parsed.id };
  } catch (err) {
    if (err instanceof InvalidCursorError) throw err;
    throw new InvalidCursorError();
  }
}

/**
 * Given rows fetched with `LIMIT (limit + 1)`, trims to `limit` and builds `nextCursor`.
 */
export function sliceCursorPage<T>(
  fetchedRows: T[],
  limit: number,
  getCursorParts: (row: T) => { v: string | number; id: string }
): { pageRows: T[]; nextCursor: string | null } {
  const hasMore = fetchedRows.length > limit;
  const pageRows = hasMore ? fetchedRows.slice(0, limit) : fetchedRows;
  if (!hasMore || pageRows.length === 0) {
    return { pageRows, nextCursor: null };
  }
  const last = pageRows[pageRows.length - 1];
  const { v, id } = getCursorParts(last);
  return {
    pageRows,
    nextCursor: encodeCursor(v, id),
  };
}
