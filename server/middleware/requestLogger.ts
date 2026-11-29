import crypto from 'node:crypto';
import type { Request, Response, NextFunction, RequestHandler, ErrorRequestHandler } from 'express';

export type LogWriter = (line: string) => void;

export interface RequestWithId extends Request {
  requestId?: string;
  user?: { id?: string; role?: string };
}

/**
 * Strips secrets, tokens, QR tokens, idempotency keys, and phone numbers from any logged string.
 */
export function sanitizeLogString(input: string): string {
  return (
    input
      // Bearer tokens
      .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
      // Sale QR tokens (MGW-...)
      .replace(/\bMGW-[A-Za-z0-9_-]{6,}\b/gi, '[REDACTED_QR]')
      // Discount voucher codes
      .replace(/\bDISC-[A-Za-z0-9]{4,}\b/gi, '[REDACTED_VOUCHER]')
      // UUIDs (often used as Idempotency-Key)
      .replace(
        /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
        '[REDACTED_KEY]'
      )
      // Long hex tokens (>= 32 chars: session tokens, CSRF tokens)
      .replace(/\b[0-9a-f]{32,}\b/gi, '[REDACTED_TOKEN]')
      // Egyptian mobile numbers (010/011/012/015 + 8 digits, optional +20/20 prefix)
      .replace(/(?:\+?20)?01[0125]\d{8}\b/g, '[REDACTED_PHONE]')
  );
}

/**
 * Normalizes a request URL to a clean path WITHOUT query string values,
 * and scrubs any accidental token/phone segments from the path.
 */
export function sanitizeRequestPath(rawUrl: string): string {
  const qIndex = rawUrl.indexOf('?');
  const pathOnly = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);
  return sanitizeLogString(pathOnly);
}

function defaultWriter(line: string): void {
  process.stdout.write(`${line}\n`);
}

const DEV_OR_STATIC_ASSET_RE =
  /^\/(?:src\/|node_modules\/|@vite\/|@fs\/|@id\/|@react-refresh|assets\/|favicon\.ico$)|\.(?:tsx?|jsx?|css|mjs|cjs|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf)$/i;

/**
 * Returns true for Vite dev module fetches and static asset requests that should
 * not clutter structured API logs when served normally (status < 400).
 */
export function isQuietStaticPath(cleanPath: string): boolean {
  if (cleanPath.startsWith('/api/')) return false;
  return DEV_OR_STATIC_ASSET_RE.test(cleanPath);
}

/**
 * Structured single-line JSON request logger.
 * - Assigns a unique `requestId` per request and echoes `X-Request-Id`.
 * - Logs ONLY safe metadata: requestId, method, sanitized path (no query params),
 *   status, durationMs, and userId (if authenticated).
 * - Skips successful (status < 400) Vite dev-module and static asset requests to keep logs clean.
 * - NEVER logs headers, bodies, cookies, passwords, tokens, QR tokens,
 *   Idempotency-Key, or phone numbers.
 */
export function createRequestLoggerMiddleware(
  logWriter: LogWriter = defaultWriter
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const r = req as RequestWithId;
    const incomingId =
      typeof req.headers['x-request-id'] === 'string' &&
      /^[a-zA-Z0-9_-]{8,64}$/.test(req.headers['x-request-id'].trim())
        ? req.headers['x-request-id'].trim()
        : null;
    const requestId = incomingId ?? `req_${crypto.randomBytes(8).toString('hex')}`;
    r.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const startedAt = process.hrtime.bigint();

    res.on('finish', () => {
      const cleanPath = sanitizeRequestPath(req.originalUrl || req.url || '/');
      if (res.statusCode < 400 && isQuietStaticPath(cleanPath)) {
        return;
      }

      const elapsedNs = process.hrtime.bigint() - startedAt;
      const durationMs = Number((Number(elapsedNs) / 1_000_000).toFixed(2));

      const record: Record<string, unknown> = {
        ts: new Date().toISOString(),
        level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
        type: 'http_request',
        requestId,
        method: req.method,
        path: cleanPath,
        status: res.statusCode,
        durationMs,
      };

      if (r.user?.id) {
        record.userId = r.user.id;
      }

      logWriter(JSON.stringify(record));
    });

    next();
  };
}

/**
 * Logs a server error in structured JSON with the requestId while redacting any sensitive strings.
 */
export function logServerError(
  req: Request,
  err: unknown,
  context: string,
  logWriter: LogWriter = defaultWriter
): void {
  const r = req as RequestWithId;
  const e = err as Error & { statusCode?: number; code?: string };
  const record: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level: 'error',
    type: 'server_error',
    requestId: r.requestId ?? 'unknown',
    method: req.method,
    path: sanitizeRequestPath(req.originalUrl || req.url || '/'),
    context,
    code: e?.code ?? 'INTERNAL_ERROR',
    message: sanitizeLogString(String(e?.message ?? 'Unexpected error')),
  };
  if (r.user?.id) {
    record.userId = r.user.id;
  }
  logWriter(JSON.stringify(record));
}

/**
 * Express final error handler: logs with requestId and returns clean JSON without stack traces.
 */
export function createSafeErrorHandler(
  logWriter: LogWriter = defaultWriter
): ErrorRequestHandler {
  return (err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const r = req as RequestWithId;
    const e = err as Error & { statusCode?: number; status?: number; code?: string; type?: string };
    const status = e?.statusCode ?? e?.status ?? 500;

    if (status >= 500) {
      logServerError(req, err, 'unhandled_route_error', logWriter);
    }

    if (res.headersSent) {
      return;
    }

    if (e?.type === 'entity.too.large') {
      res.status(413).json({
        error: 'حجم الطلب أكبر من المسموح. | Request payload is too large.',
        code: 'PAYLOAD_TOO_LARGE',
        requestId: r.requestId,
      });
      return;
    }

    if (e?.type === 'entity.parse.failed') {
      res.status(400).json({
        error: 'صيغة البيانات غير صالحة. | Invalid JSON body.',
        code: 'INVALID_JSON',
        requestId: r.requestId,
      });
      return;
    }

    res.status(status).json({
      error:
        status >= 500
          ? 'حدث خطأ مؤقت في الخادم. حاول مرة أخرى. | Temporary server error. Please try again.'
          : e?.message || 'Request failed.',
      code: e?.code ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
      requestId: r.requestId,
    });
  };
}
