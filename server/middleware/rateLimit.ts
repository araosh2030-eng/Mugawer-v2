import type { Request, Response, NextFunction, RequestHandler } from 'express';
import type { RateLimitRule } from '../config/rateLimits.ts';

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Swappable rate-limit store interface.
 * Currently in-memory for single-instance SQLite deployment; can be swapped to Redis
 * without changing any route middleware when scaling horizontally.
 */
export interface RateLimitStore {
  hit(key: string, windowMs: number, now?: number): { count: number; resetAt: number };
  reset(): void;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, Bucket>();
  private readonly cleanupTimer: ReturnType<typeof setInterval>;

  constructor() {
    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [k, b] of this.buckets.entries()) {
        if (b.resetAt <= now) {
          this.buckets.delete(k);
        }
      }
    }, 5 * 60 * 1000);
    // Never prevent Node test runner or graceful shutdown from exiting
    this.cleanupTimer.unref();
  }

  hit(key: string, windowMs: number, now = Date.now()): { count: number; resetAt: number } {
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      const next: Bucket = { count: 1, resetAt: now + windowMs };
      this.buckets.set(key, next);
      return next;
    }
    existing.count += 1;
    return existing;
  }

  reset(): void {
    this.buckets.clear();
  }
}

export function getClientIp(req: Request): string {
  // Rely on Express req.ip (configured via app.set('trust proxy', 1)) so attacker-supplied
  // leftmost X-Forwarded-For values cannot spoof client IPs and bypass rate limits.
  if (typeof req.ip === 'string' && req.ip.trim()) {
    return req.ip.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function formatRetryDuration(seconds: number): { ar: string; en: string } {
  if (seconds < 60) {
    return {
      ar: `${seconds} ثانية`,
      en: `${seconds} second${seconds === 1 ? '' : 's'}`,
    };
  }
  const mins = Math.ceil(seconds / 60);
  return {
    ar: `${mins} دقيقة`,
    en: `${mins} minute${mins === 1 ? '' : 's'}`,
  };
}

export interface RateLimitCheck {
  rule: RateLimitRule;
  keyFn: (req: Request) => string | null;
}

/**
 * Creates a rate-limiting Express middleware supporting one or more layered buckets
 * (e.g. per-IP AND per-user or per-IP+username).
 */
export function createRateLimitMiddleware(
  store: RateLimitStore,
  checks: RateLimitCheck[]
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();

    for (const check of checks) {
      const subject = check.keyFn(req);
      if (!subject) continue;

      const bucketKey = `${check.rule.id}:${subject}`;
      const state = store.hit(bucketKey, check.rule.windowMs, now);
      const remaining = Math.max(0, check.rule.max - state.count);
      const retryAfterSeconds = Math.max(1, Math.ceil((state.resetAt - now) / 1000));

      res.setHeader('X-RateLimit-Limit', String(check.rule.max));
      res.setHeader('X-RateLimit-Remaining', String(remaining));

      if (state.count > check.rule.max) {
        const wait = formatRetryDuration(retryAfterSeconds);
        const errorAr = `تجاوزت الحد المسموح لمحاولات ${check.rule.actionAr}. يرجى المحاولة مرة أخرى بعد ${wait.ar}.`;
        const errorEn = `Too many ${check.rule.actionEn}. Please try again in ${wait.en}.`;

        res.setHeader('Retry-After', String(retryAfterSeconds));
        res.status(429).json({
          error: `${errorAr} | ${errorEn}`,
          errorAr,
          errorEn,
          code: 'RATE_LIMITED',
          retryAfterSeconds,
        });
        return;
      }
    }

    next();
  };
}
