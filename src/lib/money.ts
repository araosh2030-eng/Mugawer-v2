/**
 * Integer-piaster monetary arithmetic for MUGAWER (مُجاور).
 * 1 EGP = 100 piasters.
 *
 * Explicit rounding rule: ROUND HALF UP (applied ONCE at the end of a calculation).
 * All server-side accounting and API contracts use integer piasters only;
 * EGP conversion is strictly for display at the UI edge.
 */

export const PIASTERS_PER_EGP = 100;

/**
 * Maximum single monetary amount allowed: 1,000,000 EGP = 100,000,000 piasters.
 * Rejects absurdly large values and prevents precision or overflow issues.
 */
export const MAX_AMOUNT_PIASTERS = 100_000_000;

export class MoneyValidationError extends Error {
  public readonly statusCode = 400;
  public readonly code = 'INVALID_MONEY_AMOUNT';
  public readonly errorAr: string;
  public readonly errorEn: string;

  constructor(errorAr: string, errorEn: string) {
    super(`${errorAr} | ${errorEn}`);
    this.name = 'MoneyValidationError';
    this.errorAr = errorAr;
    this.errorEn = errorEn;
  }
}

/**
 * Explicit Round Half Up for non-negative decimal values, with IEEE-754 decimal
 * noise cleanup (e.g. 19.995 * 100 -> 1999.5 -> 2000; (0.1 + 0.2) * 100 -> 30).
 */
export function roundHalfUp(value: number): number {
  if (!Number.isFinite(value)) {
    throw new MoneyValidationError(
      'القيمة المالية غير صالحة.',
      'Invalid monetary value.'
    );
  }
  // Remove IEEE-754 representation artifacts at 15 significant digits before half-up rounding
  const cleaned = Number(value.toPrecision(15));
  if (cleaned >= 0) {
    return Math.floor(cleaned + 0.5);
  }
  return -Math.floor(-cleaned + 0.5);
}

/**
 * Validates that an incoming amount is a safe integer number of piasters within bounds.
 * Rejects floats, NaN, Infinity, strings, negatives, and absurdly large values.
 */
export function assertValidPiasters(
  value: unknown,
  options: {
    allowZero?: boolean;
    minPiasters?: number;
    maxPiasters?: number;
  } = {}
): number {
  const allowZero = options.allowZero ?? false;
  const minPiasters = options.minPiasters ?? (allowZero ? 0 : 1);
  const maxPiasters = options.maxPiasters ?? MAX_AMOUNT_PIASTERS;

  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value)) {
    throw new MoneyValidationError(
      'المبلغ غير صالح. يجب إدخال رقم صحيح بالقروش.',
      'Invalid amount. Must be a valid integer number of piasters.'
    );
  }

  if (!Number.isSafeInteger(value)) {
    throw new MoneyValidationError(
      'المبلغ يجب أن يكون عدداً صحيحاً بالقروش بدون كسور.',
      'Amount must be a whole integer in piasters (no decimals).'
    );
  }

  if (value < 0) {
    throw new MoneyValidationError(
      'المبلغ لا يمكن أن يكون سالباً.',
      'Amount cannot be negative.'
    );
  }

  if (value < minPiasters) {
    const minEgp = formatEgp(minPiasters);
    throw new MoneyValidationError(
      `المبلغ أقل من الحد الأدنى المسموح (${minEgp} ج.م).`,
      `Amount is below the minimum allowed (${minEgp} EGP).`
    );
  }

  if (value > maxPiasters) {
    const maxEgp = formatEgp(maxPiasters);
    throw new MoneyValidationError(
      `المبلغ يتجاوز الحد الأقصى المسموح (${maxEgp} ج.م).`,
      `Amount exceeds the maximum allowed (${maxEgp} EGP).`
    );
  }

  return value;
}

/**
 * Converts a non-negative EGP amount to integer piasters using Round Half Up.
 * Rejects NaN, Infinity, negatives, and values exceeding MAX_AMOUNT_PIASTERS.
 */
export function egpToPiasters(egp: number): number {
  if (typeof egp !== 'number' || Number.isNaN(egp) || !Number.isFinite(egp)) {
    throw new MoneyValidationError(
      'المبلغ بالجنيه غير صالح.',
      'Invalid EGP amount.'
    );
  }
  if (egp < 0) {
    throw new MoneyValidationError(
      'المبلغ بالجنيه لا يمكن أن يكون سالباً.',
      'EGP amount cannot be negative.'
    );
  }
  const scaled = egp * PIASTERS_PER_EGP;
  if (!Number.isFinite(scaled) || scaled > MAX_AMOUNT_PIASTERS + 0.5) {
    throw new MoneyValidationError(
      'المبلغ كبير جداً ويتجاوز الحد الأقصى المسموح.',
      'Amount is too large and exceeds the maximum allowed.'
    );
  }
  const piasters = roundHalfUp(scaled);
  return assertValidPiasters(piasters, { allowZero: true });
}

/**
 * Converts integer piasters to EGP number (display/UI convenience).
 */
export function piastersToEgp(piasters: number): number {
  if (typeof piasters !== 'number' || !Number.isFinite(piasters)) {
    return 0;
  }
  return Math.trunc(piasters) / PIASTERS_PER_EGP;
}

/**
 * Formats integer piasters as a clean EGP string matching existing UI presentation:
 * - Whole pounds: 15000 -> "150", 0 -> "0", -5000 -> "-50"
 * - Fractional piasters: 1995 -> "19.95", 650 -> "6.5", 50 -> "0.5"
 * Optional `fixedDecimals: true` outputs exact 2 decimals (e.g. "150.00").
 */
export function formatEgp(
  piasters: number,
  options: { fixedDecimals?: boolean; signed?: boolean } = {}
): string {
  const safe = Number.isFinite(piasters) ? Math.trunc(piasters) : 0;
  const sign = safe < 0 ? '-' : options.signed && safe > 0 ? '+' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / PIASTERS_PER_EGP);
  const frac = abs % PIASTERS_PER_EGP;

  if (options.fixedDecimals) {
    return `${sign}${whole}.${String(frac).padStart(2, '0')}`;
  }

  if (frac === 0) {
    return `${sign}${whole}`;
  }

  const fracStr = String(frac).padStart(2, '0').replace(/0+$/, '');
  return `${sign}${whole}.${fracStr}`;
}

/**
 * Safely multiplies an integer piaster unit price by a weight, quantity, or decimal rate,
 * applying Round Half Up ONCE at the end.
 */
export function multiplyPiasters(
  unitPricePiasters: number,
  factor: number,
  options: { maxPiasters?: number } = {}
): number {
  const safeUnit = assertValidPiasters(unitPricePiasters, { allowZero: true });
  if (typeof factor !== 'number' || Number.isNaN(factor) || !Number.isFinite(factor)) {
    throw new MoneyValidationError(
      'الكمية أو النسبة غير صالحة.',
      'Invalid quantity or multiplier.'
    );
  }
  if (factor < 0) {
    throw new MoneyValidationError(
      'الكمية أو النسبة لا يمكن أن تكون سالبة.',
      'Quantity or multiplier cannot be negative.'
    );
  }
  const raw = safeUnit * factor;
  const maxPiasters = options.maxPiasters ?? MAX_AMOUNT_PIASTERS;
  if (!Number.isFinite(raw) || raw > maxPiasters + 0.5) {
    throw new MoneyValidationError(
      'إجمالي المبلغ يتجاوز الحد الأقصى المسموح.',
      'Computed total exceeds the maximum allowed.'
    );
  }
  const rounded = roundHalfUp(raw);
  return assertValidPiasters(rounded, { allowZero: true, maxPiasters });
}

/**
 * Exact integer ratio multiplication (amountPiasters * numerator / denominator)
 * using BigInt with Round Half Up applied ONCE at the end.
 * Example: 0.5% commission => calculateRatePiasters(amountPiasters, 5, 1000).
 */
export function calculateRatePiasters(
  amountPiasters: number,
  numerator: number,
  denominator: number
): number {
  const safeAmount = assertValidPiasters(amountPiasters, { allowZero: true });
  if (
    !Number.isSafeInteger(numerator) ||
    numerator < 0 ||
    !Number.isSafeInteger(denominator) ||
    denominator <= 0
  ) {
    throw new MoneyValidationError(
      'معامل الحساب المالي غير صالح.',
      'Invalid integer rate parameters.'
    );
  }
  const a = BigInt(safeAmount);
  const n = BigInt(numerator);
  const d = BigInt(denominator);
  // Exact Round Half Up: floor((a * n + floor(d / 2)) / d)
  // Wait: for exact half-up when d is even (e.g. 1000), half is d/2 (500): (rem >= 500) rounds up!
  // When d is odd (e.g. 3), half is 1.5, so rem >= 2 rounds up: (a*n + (d/2)) with BigInt division!
  const resultBig = (a * n + d / 2n) / d;
  if (resultBig > BigInt(MAX_AMOUNT_PIASTERS)) {
    throw new MoneyValidationError(
      'المبلغ المحسوب يتجاوز الحد الأقصى المسموح.',
      'Computed amount exceeds the maximum allowed.'
    );
  }
  return Number(resultBig);
}
