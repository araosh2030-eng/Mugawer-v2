// Unused for now, reserved for the future payment flow.

export type WeightUnit = 'kg' | 'g';

export type MaterialId = 'cooking_oil' | 'cardboard' | 'plastic' | 'ewaste';

export const WALLET_COMMISSION_RATE = 0.005; // 0.5% commission on wallet payouts only (Authoritative: 06)
export const POINTS_PER_REQUEST = 30; // 30 points earned per completed sell request

export const BUSINESS_SUBSCRIPTION_PRICES = {
  pay_per_request: null,
  pro: 50,
  premium: 100,
} as const;

export interface MaterialRateConfig {
  id: MaterialId;
  pricePerKg: number;
  unit: 'kg';
  isDemo: true;
  ar: {
    name: string;
    examples: string;
  };
  en: {
    name: string;
    examples: string;
  };
}

export const MATERIAL_PRICE_RATES: readonly MaterialRateConfig[] = [
  {
    id: 'cooking_oil',
    pricePerKg: 45,
    unit: 'kg',
    isDemo: true,
    ar: {
      name: 'زيت قلي مستعمل',
      examples: 'زيت مطبخ متصفّي في إزازة مقفولة',
    },
    en: {
      name: 'Used cooking oil',
      examples: 'Strained kitchen oil in a sealed bottle',
    },
  },
  {
    id: 'cardboard',
    pricePerKg: 8,
    unit: 'kg',
    isDemo: true,
    ar: {
      name: 'كرتون وورقيات',
      examples: 'كراتين شحن، علب متطبّقة، جرايد وكتب قديمة',
    },
    en: {
      name: 'Cardboard & paper',
      examples: 'Flattened delivery boxes, newspapers, old books',
    },
  },
  {
    id: 'plastic',
    pricePerKg: 12,
    unit: 'kg',
    isDemo: true,
    ar: {
      name: 'بلاستيك',
      examples: 'إزايز مياه وعصير، جراكن وجرادل نظيفة',
    },
    en: {
      name: 'Plastic',
      examples: 'Clean water bottles, jugs, household containers',
    },
  },
  {
    id: 'ewaste',
    pricePerKg: 60,
    unit: 'kg',
    isDemo: true,
    ar: {
      name: 'مخلفات إلكترونية',
      examples: 'موبايلات قديمة، شواحن، كابلات، أجهزة صغيرة بايظة',
    },
    en: {
      name: 'E-waste',
      examples: 'Old phones, chargers, cables, broken small appliances',
    },
  },
] as const;

export interface SellPayoutResult {
  weightKg: number;
  grossEgp: number;
  cashOnPickupEgp: number;
  walletCommissionEgp: number;
  walletNetEgp: number;
  pointsEarned: number;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Computes payout for a recyclable sell request in kg or grams.
 * - Collection is free for citizens; cash on pickup incurs 0 wallet fee.
 * - Wallet payouts incur a 0.5% platform commission shown before confirming.
 * - Each valid sell request (> 0 weight) earns 30 points.
 * Example: 2.5 kg * 45 = 112.5 EGP; 0.5% commission = 0.56 EGP; net = 111.94 EGP.
 */
export function calculateSellPayout(
  pricePerKg: number,
  rawWeight: number,
  unit: WeightUnit
): SellPayoutResult {
  const safePrice = Number.isFinite(pricePerKg) && pricePerKg > 0 ? pricePerKg : 0;
  const safeWeight = Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 0;
  const weightKg = unit === 'g' ? safeWeight / 1000 : safeWeight;
  const grossEgp = roundMoney(weightKg * safePrice);
  const walletCommissionEgp = roundMoney(grossEgp * WALLET_COMMISSION_RATE);
  const walletNetEgp = roundMoney(Math.max(0, grossEgp - walletCommissionEgp));
  const pointsEarned = safeWeight > 0 && safePrice > 0 ? POINTS_PER_REQUEST : 0;

  return {
    weightKg: Math.round(weightKg * 1000) / 1000,
    grossEgp,
    cashOnPickupEgp: grossEgp,
    walletCommissionEgp,
    walletNetEgp,
    pointsEarned,
  };
}

export function calculateMaterialPayout(
  materialId: MaterialId,
  rawWeight: number,
  unit: WeightUnit
): SellPayoutResult {
  const material = MATERIAL_PRICE_RATES.find((item) => item.id === materialId);
  return calculateSellPayout(material?.pricePerKg ?? 0, rawWeight, unit);
}
