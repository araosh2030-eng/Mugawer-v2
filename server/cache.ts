/**
 * Small in-memory TTL cache for rarely-changing PUBLIC reference data ONLY.
 *
 * STRICT RULE:
 * - Allowed: public catalog items, public offers, active governorates list.
 * - FORBIDDEN: user-specific data, wallets, wallet_transactions, points_ledger,
 *   balances, vouchers, deals, chats, or anything money-related.
 */

export const DEFAULT_CACHE_TTL_MS = 60_000; // 60 seconds

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class TtlCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly defaultTtlMs: number;
  private readonly nowFn: () => number;

  constructor(options: { defaultTtlMs?: number; nowFn?: () => number } = {}) {
    this.defaultTtlMs = options.defaultTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.nowFn = options.nowFn ?? (() => Date.now());
  }

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (this.nowFn() >= entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    const safeTtl = Math.max(0, ttlMs);
    this.store.set(key, {
      value,
      expiresAt: this.nowFn() + safeTtl,
    });
  }

  getOrSet<T>(key: string, loader: () => T, ttlMs = this.defaultTtlMs): T {
    const existing = this.get<T>(key);
    if (existing !== undefined) {
      return existing;
    }
    const fresh = loader();
    this.set(key, fresh, ttlMs);
    return fresh;
  }

  invalidate(key: string): boolean {
    return this.store.delete(key);
  }

  invalidatePrefix(prefix: string): number {
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    const now = this.nowFn();
    for (const [key, entry] of this.store.entries()) {
      if (now >= entry.expiresAt) {
        this.store.delete(key);
      }
    }
    return this.store.size;
  }
}

export const PUBLIC_CACHE_KEYS = {
  catalogActive: 'public:catalog:active',
  offersActive: 'public:offers:active',
} as const;

export const appCache = new TtlCache({ defaultTtlMs: DEFAULT_CACHE_TTL_MS });

export function invalidateCatalogCache(cache: TtlCache = appCache): void {
  cache.invalidatePrefix('public:catalog:');
}

export function invalidateOffersCache(cache: TtlCache = appCache): void {
  cache.invalidatePrefix('public:offers:');
}
