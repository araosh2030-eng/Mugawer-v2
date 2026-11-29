/**
 * Outgoing HTTP client wrapper with strict AbortController timeouts.
 *
 * Ensures any future or current server-side external HTTP call (geocoding,
 * notifications, gateways) fails fast with a clean 504/503 JSON error
 * instead of hanging a request worker indefinitely.
 */

export const DEFAULT_EXTERNAL_TIMEOUT_MS = 6_000;

export class UpstreamTimeoutError extends Error {
  readonly statusCode = 504;
  readonly code = 'UPSTREAM_TIMEOUT';

  constructor(serviceName = 'External service') {
    super(
      `انتهت مهلة الاتصال بالخدمة الخارجية (${serviceName}). حاول مرة أخرى. | ${serviceName} timed out. Please try again.`
    );
    this.name = 'UpstreamTimeoutError';
  }
}

export class UpstreamUnavailableError extends Error {
  readonly statusCode = 503;
  readonly code = 'UPSTREAM_UNAVAILABLE';

  constructor(serviceName = 'External service') {
    super(
      `الخدمة الخارجية (${serviceName}) غير متاحة حالياً. | ${serviceName} is temporarily unavailable.`
    );
    this.name = 'UpstreamUnavailableError';
  }
}

export async function fetchExternalWithTimeout(
  url: string,
  options: RequestInit & { timeoutMs?: number; serviceName?: string; fetchImpl?: typeof fetch } = {}
): Promise<Response> {
  const {
    timeoutMs = DEFAULT_EXTERNAL_TIMEOUT_MS,
    serviceName = 'External service',
    signal: callerSignal,
    fetchImpl = fetch,
    ...fetchInit
  } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  try {
    return await fetchImpl(url, {
      ...fetchInit,
      signal: controller.signal,
    });
  } catch (err: unknown) {
    if (controller.signal.aborted) {
      throw new UpstreamTimeoutError(serviceName);
    }
    throw new UpstreamUnavailableError(serviceName);
  } finally {
    clearTimeout(timer);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }
}
