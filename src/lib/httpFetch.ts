/**
 * Resilient HTTP fetch helper with AbortController timeout and exponential backoff + jitter.
 *
 * Rules:
 * - Every attempt has a strict timeout (default 10s).
 * - GET requests auto-retry up to 3 times on network failure, timeout, 408, 429, or 5xx.
 * - POST (and other mutating methods) are NEVER auto-retried UNLESS the request carries
 *   an explicit `Idempotency-Key` header — in which case retries reuse the EXACT same key.
 * - Never retries deterministic 4xx client errors (400, 401, 403, 404, 409, 422, etc.).
 */

export const DEFAULT_FETCH_TIMEOUT_MS = 10_000;
export const DEFAULT_MAX_RETRIES = 3;
export const DEFAULT_BASE_BACKOFF_MS = 250;

export class HttpTimeoutError extends Error {
  readonly code = 'REQUEST_TIMEOUT';
  readonly isTimeout = true;

  constructor(message = 'Request timed out') {
    super(message);
    this.name = 'HttpTimeoutError';
  }
}

export interface ResilientFetchOptions extends RequestInit {
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
  randomFn?: () => number;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

function hasIdempotencyKeyHeader(headers?: HeadersInit): boolean {
  if (!headers) return false;
  const normalized = new Headers(headers);
  const key = normalized.get('Idempotency-Key');
  return Boolean(key && key.trim().length >= 8);
}

export function canAutoRetryRequest(method: string, headers?: HeadersInit): boolean {
  const upper = method.toUpperCase();
  if (upper === 'GET' || upper === 'HEAD') return true;
  if (upper === 'POST' && hasIdempotencyKeyHeader(headers)) return true;
  return false;
}

export function computeBackoffDelayMs(
  attemptIndex: number,
  baseDelayMs: number,
  randomFn: () => number
): number {
  const exponential = baseDelayMs * Math.pow(2, attemptIndex);
  const jitter = Math.floor(randomFn() * Math.max(1, Math.floor(baseDelayMs * 0.5)));
  return Math.min(exponential + jitter, 5_000);
}

export async function fetchWithTimeoutAndRetry(
  url: string,
  options: ResilientFetchOptions = {}
): Promise<Response> {
  const {
    timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
    baseDelayMs = DEFAULT_BASE_BACKOFF_MS,
    fetchImpl = fetch,
    sleepFn = defaultSleep,
    randomFn = Math.random,
    signal: callerSignal,
    ...fetchInit
  } = options;

  const method = (fetchInit.method ?? 'GET').toUpperCase();
  const retryAllowed = canAutoRetryRequest(method, fetchInit.headers);
  const allowedRetries = retryAllowed ? Math.max(0, maxRetries) : 0;

  let lastError: unknown;

  for (let attempt = 0; attempt <= allowedRetries; attempt += 1) {
    if (callerSignal?.aborted) {
      throw new HttpTimeoutError('Request aborted');
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onCallerAbort = () => controller.abort();
    if (callerSignal) {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }

    try {
      const response = await fetchImpl(url, {
        ...fetchInit,
        method,
        signal: controller.signal,
      });

      if (response.ok || !isRetryableStatus(response.status) || attempt === allowedRetries) {
        return response;
      }

      // Respect Retry-After header (seconds) if present and bounded, else exponential backoff + jitter
      const retryAfterSec = Number(response.headers.get('Retry-After'));
      const waitMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0 && retryAfterSec <= 5
          ? retryAfterSec * 1000
          : computeBackoffDelayMs(attempt, baseDelayMs, randomFn);
      await sleepFn(waitMs);
    } catch (err: unknown) {
      lastError = timedOut ? new HttpTimeoutError('Request timed out') : err;
      if (callerSignal?.aborted || attempt === allowedRetries) {
        throw lastError;
      }
      const waitMs = computeBackoffDelayMs(attempt, baseDelayMs, randomFn);
      await sleepFn(waitMs);
    } finally {
      clearTimeout(timer);
      if (callerSignal) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }
    }
  }

  throw lastError ?? new Error('Network request failed');
}
