/**
 * Pure domain rules, financial/points math, validation, and shared TypeScript
 * contracts for the MUGAWER (مُجاور) Citizens Web App.
 * Shared cleanly between the Express backend and the React frontend.
 */

import {
  calculateRatePiasters,
  egpToPiasters,
  multiplyPiasters,
  piastersToEgp,
} from './money';

export const POINTS_PER_SELL_REQUEST = 30;
export const POINTS_PER_QR_DEAL = 40;
export const POINTS_PER_INVITE = 10;
export const INVITE_GOAL_COUNT = 10;
export const POINTS_EXCHANGE_BLOCK = 100;
export const EGP_PER_POINTS_BLOCK = 5;
export const PIASTERS_PER_POINTS_BLOCK = 500;

/**
 * Single configurable store-discount multiplier (default 1.4x = 14 / 10):
 * Redeeming points as a store discount gives 1.4x the value of cash redemption
 * (e.g., 2,000 points = 100 EGP cash OR 140 EGP store discount voucher).
 */
export const POINTS_DISCOUNT_MULTIPLIER = 1.4;
export const POINTS_DISCOUNT_NUMERATOR = 14;
export const POINTS_DISCOUNT_DENOMINATOR = 10;

/**
 * 0.5% platform commission (5 / 1000) applies ONLY when withdrawing money from the wallet.
 * Collection and sell requests are completely free for citizens.
 */
export const WALLET_WITHDRAWAL_COMMISSION_RATE = 0.005;
export const WALLET_WITHDRAWAL_COMMISSION_NUMERATOR = 5;
export const WALLET_WITHDRAWAL_COMMISSION_DENOMINATOR = 1000;

export type MainRecyclableCategory =
  | 'metals'
  | 'paper_wood'
  | 'plastic_glass'
  | 'oil'
  | 'electronics'
  | 'textiles'
  | 'other';

export type StoreListingCategory =
  | 'appliances'
  | 'furniture'
  | 'mobility'
  | 'electronics'
  | 'home'
  | 'other';

export type SellRequestStatus = 'requested' | 'confirmed' | 'collected' | 'completed';
export type PaymentPreference = 'cash' | 'wallet';
export type ListingType = 'sale' | 'exchange';
export type ListingStatus = 'active' | 'sold' | 'hidden' | 'deleted';
export type WithdrawMethod = 'cash' | 'vodafone_cash' | 'instapay';

export interface PasswordValidationResult {
  valid: boolean;
  hasMinLength: boolean;
  hasSymbol: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  strength: 'weak' | 'fair' | 'good' | 'strong';
}

export interface PointsConversionPiastersPreview {
  points: number;
  cashPiasters: number;
  discountPiasters: number;
  extraValuePiasters: number;
  multiplier: number;
}

export interface PointsConversionPreview {
  points: number;
  cashEgp: number;
  discountEgp: number;
  extraValueEgp: number;
  multiplier: number;
}

export interface WithdrawalPiastersPreview {
  grossPiasters: number;
  commissionPiasters: number;
  netPiasters: number;
  commissionRate: number;
}

export interface WithdrawalPreview {
  grossAmount: number;
  commission: number;
  netAmount: number;
  commissionRate: number;
}

export interface SellItemInput {
  catalogItemId: string;
  nameAr: string;
  nameEn: string;
  category: MainRecyclableCategory;
  unit: 'kg' | 'piece';
  inputUnit: 'kg' | 'g' | 'piece';
  quantity: number;
  /** Integer piasters per kg or piece (authoritative). */
  unitPricePiasters?: number;
  /** Legacy EGP unit price (kept only for backward compatibility with older unit tests). */
  unitPrice?: number;
}

export interface SellTotalsPiastersResult {
  estimatedTotalPiasters: number;
  totalWeightKg: number;
  totalPieces: number;
}

export interface SellTotalsResult {
  estimatedTotal: number;
  totalWeightKg: number;
  totalPieces: number;
}

export interface ImpactReceiptMath {
  co2Kg: number;
  fuelLiters: number;
  treesEquivalent: number;
  totalWeightKg: number;
}

export interface QrDealSettlementPiasters {
  listingPricePiasters: number;
  discountAppliedPiasters: number;
  buyerCashDuePiasters: number;
  buyerWalletDebitPiasters: number;
  sellerWalletCreditPiasters: number;
  buyerPointsEarned: number;
  sellerPointsEarned: number;
}

export interface QrDealSettlement {
  listingPrice: number;
  discountApplied: number;
  buyerCashDue: number;
  buyerWalletDebit: number;
  sellerWalletCredit: number;
  buyerPointsEarned: number;
  sellerPointsEarned: number;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundMetric(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Egyptian mobile format: 010 / 011 / 012 / 015 followed by 8 digits (11 digits total).
 */
export function normalizeEgyptianMobile(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+20')) return `0${cleaned.slice(3)}`;
  if (cleaned.startsWith('0020')) return `0${cleaned.slice(4)}`;
  return cleaned;
}

export function isValidEgyptianMobile(raw: string): boolean {
  const normalized = normalizeEgyptianMobile(raw);
  return /^01[0125]\d{8}$/.test(normalized);
}

/**
 * Unique username format: 3-24 characters, letters, numbers, dot, underscore, or dash.
 */
export function isValidUsername(raw: string): boolean {
  const trimmed = raw.trim();
  return /^[a-zA-Z0-9._-]{3,24}$/.test(trimmed);
}

/**
 * Strong password rule (Section 1):
 * - Minimum 8 characters
 * - Must contain at least one symbol (e.g., ! @ # $ % ^ & * _ - + =)
 * - Does NOT force uppercase/lowercase
 */
export function validateStrongPassword(password: string): PasswordValidationResult {
  const hasMinLength = password.length >= 8;
  const hasSymbol = /[^a-zA-Z0-9\s]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasLetters = /[a-zA-Z\u0600-\u06FF]/.test(password);

  let rawScore = 0;
  if (password.length >= 6) rawScore += 1;
  if (hasMinLength) rawScore += 1;
  if (hasSymbol) rawScore += 1;
  if (password.length >= 11 && hasNumber && hasLetters) rawScore += 1;

  const score = Math.min(4, Math.max(0, rawScore)) as 0 | 1 | 2 | 3 | 4;
  const valid = hasMinLength && hasSymbol;

  let strength: PasswordValidationResult['strength'] = 'weak';
  if (!valid) {
    strength = score >= 2 ? 'fair' : 'weak';
  } else if (score >= 4 || password.length >= 12) {
    strength = 'strong';
  } else {
    strength = 'good';
  }

  return { valid, hasMinLength, hasSymbol, score, strength };
}

/**
 * Integer-piaster Cash vs Store Discount Voucher conversion for points redemption.
 * 100 points = 500 piasters (5 EGP) cash; Store Discount = cash * multiplier (default 1.4x = 14/10).
 */
export function calculatePointsConversionPiasters(
  rawPoints: number,
  multiplier: number = POINTS_DISCOUNT_MULTIPLIER
): PointsConversionPiastersPreview {
  const points = Number.isFinite(rawPoints) && rawPoints > 0 ? Math.floor(rawPoints) : 0;
  const cashPiasters = calculateRatePiasters(
    points,
    PIASTERS_PER_POINTS_BLOCK,
    POINTS_EXCHANGE_BLOCK
  );
  const discountPiasters =
    multiplier === POINTS_DISCOUNT_MULTIPLIER
      ? calculateRatePiasters(cashPiasters, POINTS_DISCOUNT_NUMERATOR, POINTS_DISCOUNT_DENOMINATOR)
      : multiplyPiasters(cashPiasters, Math.max(0, multiplier));
  const extraValuePiasters = Math.max(0, discountPiasters - cashPiasters);

  return {
    points,
    cashPiasters,
    discountPiasters,
    extraValuePiasters,
    multiplier,
  };
}

/**
 * Side-by-side Cash vs Store Discount Voucher comparison in EGP (derived from integer piasters).
 */
export function calculatePointsConversion(
  rawPoints: number,
  multiplier: number = POINTS_DISCOUNT_MULTIPLIER
): PointsConversionPreview {
  const p = calculatePointsConversionPiasters(rawPoints, multiplier);
  return {
    points: p.points,
    cashEgp: piastersToEgp(p.cashPiasters),
    discountEgp: piastersToEgp(p.discountPiasters),
    extraValueEgp: piastersToEgp(p.extraValuePiasters),
    multiplier: p.multiplier,
  };
}

/**
 * 0.5% commission (5 / 1000) in exact integer piasters — applies ONLY when withdrawing money.
 */
export function calculateWithdrawalPiasters(rawPiasters: number): WithdrawalPiastersPreview {
  const grossPiasters =
    Number.isSafeInteger(rawPiasters) && rawPiasters > 0 ? rawPiasters : 0;
  const commissionPiasters = calculateRatePiasters(
    grossPiasters,
    WALLET_WITHDRAWAL_COMMISSION_NUMERATOR,
    WALLET_WITHDRAWAL_COMMISSION_DENOMINATOR
  );
  const netPiasters = Math.max(0, grossPiasters - commissionPiasters);
  return {
    grossPiasters,
    commissionPiasters,
    netPiasters,
    commissionRate: WALLET_WITHDRAWAL_COMMISSION_RATE,
  };
}

/**
 * 0.5% commission preview in EGP (derived from integer piasters).
 */
export function calculateWithdrawal(rawAmountEgp: number): WithdrawalPreview {
  const grossPiasters =
    Number.isFinite(rawAmountEgp) && rawAmountEgp > 0 ? egpToPiasters(rawAmountEgp) : 0;
  const p = calculateWithdrawalPiasters(grossPiasters);
  return {
    grossAmount: piastersToEgp(p.grossPiasters),
    commission: piastersToEgp(p.commissionPiasters),
    netAmount: piastersToEgp(p.netPiasters),
    commissionRate: p.commissionRate,
  };
}

function resolveUnitPricePiasters(item: SellItemInput): number {
  if (typeof item.unitPricePiasters === 'number' && Number.isSafeInteger(item.unitPricePiasters) && item.unitPricePiasters >= 0) {
    return item.unitPricePiasters;
  }
  if (typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice) && item.unitPrice >= 0) {
    return egpToPiasters(item.unitPrice);
  }
  return 0;
}

/**
 * Converts a sell item line to its effective weight (kg) and integer-piaster line total
 * with Round Half Up applied ONCE at the end.
 */
export function calculateSellLinePiasters(item: SellItemInput): {
  effectiveUnits: number;
  weightKg: number;
  lineTotalPiasters: number;
} {
  const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0;
  const unitPricePiasters = resolveUnitPricePiasters(item);

  if (item.unit === 'piece') {
    const pieces = Math.floor(qty);
    const pieceWeightKg = item.category === 'electronics' ? 6 : 8;
    return {
      effectiveUnits: pieces,
      weightKg: roundMetric(pieces * pieceWeightKg, 3),
      lineTotalPiasters: multiplyPiasters(unitPricePiasters, pieces),
    };
  }

  const weightKg = item.inputUnit === 'g' ? qty / 1000 : qty;
  return {
    effectiveUnits: roundMetric(weightKg, 3),
    weightKg: roundMetric(weightKg, 3),
    lineTotalPiasters: multiplyPiasters(unitPricePiasters, weightKg),
  };
}

export function calculateSellLine(item: SellItemInput): {
  effectiveUnits: number;
  weightKg: number;
  lineTotal: number;
} {
  const line = calculateSellLinePiasters(item);
  return {
    effectiveUnits: line.effectiveUnits,
    weightKg: line.weightKg,
    lineTotal: piastersToEgp(line.lineTotalPiasters),
  };
}

export function calculateSellRequestTotalsPiasters(
  items: ReadonlyArray<SellItemInput>
): SellTotalsPiastersResult {
  let estimatedTotalPiasters = 0;
  let totalWeightKg = 0;
  let totalPieces = 0;

  for (const item of items) {
    const line = calculateSellLinePiasters(item);
    estimatedTotalPiasters += line.lineTotalPiasters;
    totalWeightKg += line.weightKg;
    if (item.unit === 'piece') {
      totalPieces += line.effectiveUnits;
    }
  }

  return {
    estimatedTotalPiasters,
    totalWeightKg: roundMetric(totalWeightKg, 3),
    totalPieces,
  };
}

export function calculateSellRequestTotals(items: ReadonlyArray<SellItemInput>): SellTotalsResult {
  const res = calculateSellRequestTotalsPiasters(items);
  return {
    estimatedTotal: piastersToEgp(res.estimatedTotalPiasters),
    totalWeightKg: res.totalWeightKg,
    totalPieces: res.totalPieces,
  };
}

const IMPACT_FACTORS: Record<
  MainRecyclableCategory,
  { co2PerKg: number; fuelPerKg: number; treesPerKg: number }
> = {
  metals: { co2PerKg: 4.2, fuelPerKg: 1.5, treesPerKg: 0.08 },
  paper_wood: { co2PerKg: 1.8, fuelPerKg: 0.55, treesPerKg: 0.017 },
  plastic_glass: { co2PerKg: 2.3, fuelPerKg: 1.2, treesPerKg: 0.03 },
  oil: { co2PerKg: 3.1, fuelPerKg: 1.1, treesPerKg: 0.05 },
  electronics: { co2PerKg: 5.5, fuelPerKg: 1.9, treesPerKg: 0.11 },
  textiles: { co2PerKg: 3.6, fuelPerKg: 1.0, treesPerKg: 0.06 },
  other: { co2PerKg: 1.6, fuelPerKg: 0.6, treesPerKg: 0.025 },
};

/**
 * Deterministic environmental impact receipt math generated upon request completion.
 */
export function calculateEnvironmentalImpact(
  items: ReadonlyArray<SellItemInput>
): ImpactReceiptMath {
  let totalWeightKg = 0;
  let co2Kg = 0;
  let fuelLiters = 0;
  let treesEquivalent = 0;

  for (const item of items) {
    const line = calculateSellLinePiasters(item);
    const factor = IMPACT_FACTORS[item.category] ?? IMPACT_FACTORS.other;
    totalWeightKg += line.weightKg;
    co2Kg += line.weightKg * factor.co2PerKg;
    fuelLiters += line.weightKg * factor.fuelPerKg;
    treesEquivalent += line.weightKg * factor.treesPerKg;
  }

  return {
    co2Kg: roundMetric(co2Kg, 2),
    fuelLiters: roundMetric(fuelLiters, 2),
    treesEquivalent: roundMetric(treesEquivalent, 2),
    totalWeightKg: roundMetric(totalWeightKg, 3),
  };
}

/**
 * Exact integer-piaster settlement for a QR-confirmed peer-to-peer Exchange Store sale:
 * - Wallet payment moves the listing amount to the seller's wallet.
 * - If a points discount voucher is applied, the buyer pays (price - discount),
 *   and the discounted value is credited to the seller's wallet upon confirmation.
 * - Both seller and buyer receive 40 loyalty points each.
 */
export function calculateQrDealSettlementPiasters(
  listingPricePiasters: number,
  paymentMethod: PaymentPreference,
  voucherValuePiasters = 0
): QrDealSettlementPiasters {
  const safePrice =
    Number.isSafeInteger(listingPricePiasters) && listingPricePiasters > 0
      ? listingPricePiasters
      : 0;
  const safeVoucher =
    Number.isSafeInteger(voucherValuePiasters) && voucherValuePiasters > 0
      ? voucherValuePiasters
      : 0;
  const discountAppliedPiasters = Math.min(safePrice, safeVoucher);
  const netBuyerPiasters = Math.max(0, safePrice - discountAppliedPiasters);

  if (paymentMethod === 'wallet') {
    return {
      listingPricePiasters: safePrice,
      discountAppliedPiasters,
      buyerCashDuePiasters: 0,
      buyerWalletDebitPiasters: netBuyerPiasters,
      sellerWalletCreditPiasters: safePrice,
      buyerPointsEarned: POINTS_PER_QR_DEAL,
      sellerPointsEarned: POINTS_PER_QR_DEAL,
    };
  }

  return {
    listingPricePiasters: safePrice,
    discountAppliedPiasters,
    buyerCashDuePiasters: netBuyerPiasters,
    buyerWalletDebitPiasters: 0,
    sellerWalletCreditPiasters: discountAppliedPiasters,
    buyerPointsEarned: POINTS_PER_QR_DEAL,
    sellerPointsEarned: POINTS_PER_QR_DEAL,
  };
}

export function calculateQrDealSettlement(
  listingPriceEgp: number,
  paymentMethod: PaymentPreference,
  voucherValueEgp = 0
): QrDealSettlement {
  const p = calculateQrDealSettlementPiasters(
    Number.isFinite(listingPriceEgp) && listingPriceEgp > 0 ? egpToPiasters(listingPriceEgp) : 0,
    paymentMethod,
    Number.isFinite(voucherValueEgp) && voucherValueEgp > 0 ? egpToPiasters(voucherValueEgp) : 0
  );
  return {
    listingPrice: piastersToEgp(p.listingPricePiasters),
    discountApplied: piastersToEgp(p.discountAppliedPiasters),
    buyerCashDue: piastersToEgp(p.buyerCashDuePiasters),
    buyerWalletDebit: piastersToEgp(p.buyerWalletDebitPiasters),
    sellerWalletCredit: piastersToEgp(p.sellerWalletCreditPiasters),
    buyerPointsEarned: p.buyerPointsEarned,
    sellerPointsEarned: p.sellerPointsEarned,
  };
}

/**
 * Validates photo URLs / data URIs so only safe image data or local project assets are stored.
 */
export function isSafePhotoSrc(src: string): boolean {
  if (typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed || trimmed.length > 900_000) return false;
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/src/assets/')) {
    return !trimmed.includes('..');
  }
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
}
