/**
 * Single source of truth for Mugawer Restaurants & Shops (Business) subscription plans,
 * per-request fees, branch limits, feature flags, and material-to-catalog mappings.
 *
 * Read by BOTH the Express backend (for strict server enforcement) and the React UI
 * (for lock badges, plan cards, and upgrade prompts).
 */

import type { MainRecyclableCategory } from '../lib/citizenRules';

export type BusinessPlanCode = 'none' | 'pro' | 'premium';
export type BusinessSubscriptionStatus = 'none' | 'active' | 'cancelling' | 'lapsed';
export type BusinessActivityType = 'restaurant' | 'shop' | 'cafe' | 'small_factory';

export type BusinessFeatureKey =
  | 'recurringSchedule'
  | 'invoicesHistory'
  | 'basicTracking'
  | 'priority'
  | 'monthlyReport'
  | 'multiBranch';

export interface BusinessPlanConfig {
  code: BusinessPlanCode;
  nameAr: string;
  nameEn: string;
  taglineAr: string;
  taglineEn: string;
  /** Monthly subscription price in integer piasters (1 EGP = 100 piasters). */
  monthlyFeePiasters: number;
  /** Fee charged per disposal request in integer piasters (after first-request free trial). */
  perRequestFeePiasters: number;
  /** Whether the very first request ever is free (applies to non-subscribers). */
  firstRequestFree: boolean;
  /** Maximum active branches including the main branch. */
  maxBranches: number;
  /** Feature flags enforced on server routes and mirrored in UI lock badges. */
  features: Record<BusinessFeatureKey, boolean>;
}

/** 10 EGP = 1000 piasters per disposal request for non-subscribers after the free trial. */
export const BUSINESS_PER_REQUEST_FEE_PIASTERS = 1_000;

/** 30 EGP = 3000 piasters minimum simulated wallet top-up for businesses. */
export const BUSINESS_MIN_TOPUP_PIASTERS = 3_000;

/** Max photos per disposal request (matches Prompt 04 citizen upload limit). */
export const BUSINESS_MAX_REQUEST_PHOTOS = 4;

/** Maximum single-item quantity allowed per disposal request line (sanity cap). */
export const BUSINESS_MAX_ITEM_QUANTITY = 50_000;

export const BUSINESS_PLANS: Record<BusinessPlanCode, BusinessPlanConfig> = {
  none: {
    code: 'none',
    nameAr: 'الدفع بالطلب',
    nameEn: 'Pay per request',
    taglineAr: 'أول طلب مجاناً بالكامل، وبعده 10 ج.م لكل طلب من المحفظة',
    taglineEn: 'First request free once, then 10 EGP per request from wallet',
    monthlyFeePiasters: 0,
    perRequestFeePiasters: BUSINESS_PER_REQUEST_FEE_PIASTERS,
    firstRequestFree: true,
    maxBranches: 1,
    features: {
      recurringSchedule: false,
      invoicesHistory: false,
      basicTracking: false,
      priority: false,
      monthlyReport: false,
      multiBranch: false,
    },
  },
  pro: {
    code: 'pro',
    nameAr: 'برو (Pro)',
    nameEn: 'Pro',
    taglineAr: 'جدولة دورية، فواتير، وتتبع أساسي للمندوب بدون رسوم على الطلبات',
    taglineEn: 'Recurring schedules, invoices, and basic tracking with zero per-request fees',
    monthlyFeePiasters: 5_000, // 50 EGP
    perRequestFeePiasters: 0,
    firstRequestFree: false,
    maxBranches: 1,
    features: {
      recurringSchedule: true,
      invoicesHistory: true,
      basicTracking: true,
      priority: false,
      monthlyReport: false,
      multiBranch: false,
    },
  },
  premium: {
    code: 'premium',
    nameAr: 'بريميوم (Premium)',
    nameEn: 'Premium',
    taglineAr: 'كل مزايا برو + أولوية التنفيذ، تقارير شهرية CSV، وحتى 5 فروع',
    taglineEn: 'Everything in Pro plus priority dispatch, monthly CSV reports, and up to 5 branches',
    monthlyFeePiasters: 10_000, // 100 EGP
    perRequestFeePiasters: 0,
    firstRequestFree: false,
    maxBranches: 5,
    features: {
      recurringSchedule: true,
      invoicesHistory: true,
      basicTracking: true,
      priority: true,
      monthlyReport: true,
      multiBranch: true,
    },
  },
};

export const BUSINESS_PLAN_ORDER: readonly BusinessPlanCode[] = ['none', 'pro', 'premium'];

export const BUSINESS_ACTIVITY_META: Record<
  BusinessActivityType,
  { labelAr: string; labelEn: string }
> = {
  restaurant: { labelAr: 'مطعم', labelEn: 'Restaurant' },
  shop: { labelAr: 'محل / سوبر ماركت', labelEn: 'Shop / Supermarket' },
  cafe: { labelAr: 'كافيه / مقهى', labelEn: 'Cafe / Coffee shop' },
  small_factory: { labelAr: 'ورشة / مصنع صغير', labelEn: 'Small factory / Workshop' },
};

export const BUSINESS_ACTIVITY_TYPES: readonly BusinessActivityType[] = [
  'restaurant',
  'shop',
  'cafe',
  'small_factory',
];

export type BusinessMaterialKey =
  | 'used_frying_oil'
  | 'cardboard'
  | 'packaging'
  | 'plastic'
  | 'glass'
  | 'other';

export type BusinessMaterialUnit = 'kg' | 'liter';

export interface BusinessMaterialConfig {
  key: BusinessMaterialKey;
  /** Exact ID in catalog_items / RECYCLABLES_CATALOG so prices come strictly from catalog. */
  catalogItemId: string;
  category: MainRecyclableCategory;
  nameAr: string;
  nameEn: string;
  allowedUnits: readonly BusinessMaterialUnit[];
  defaultUnit: BusinessMaterialUnit;
  /** Approximate kg per liter for impact calculation when unit is liter (used frying oil ~0.92 kg/L). */
  kgPerLiter: number;
}

export const BUSINESS_MATERIALS: Record<BusinessMaterialKey, BusinessMaterialConfig> = {
  used_frying_oil: {
    key: 'used_frying_oil',
    catalogItemId: 'cat_cooking_oil',
    category: 'oil',
    nameAr: 'زيت قلي مستعمل',
    nameEn: 'Used frying oil',
    allowedUnits: ['liter', 'kg'],
    defaultUnit: 'liter',
    kgPerLiter: 0.92,
  },
  cardboard: {
    key: 'cardboard',
    catalogItemId: 'cat_cardboard',
    category: 'paper_wood',
    nameAr: 'كرتون',
    nameEn: 'Cardboard',
    allowedUnits: ['kg'],
    defaultUnit: 'kg',
    kgPerLiter: 1,
  },
  packaging: {
    key: 'packaging',
    catalogItemId: 'cat_paper',
    category: 'paper_wood',
    nameAr: 'عبوات ومواد تغليف ورقية',
    nameEn: 'Packaging & paper',
    allowedUnits: ['kg'],
    defaultUnit: 'kg',
    kgPerLiter: 1,
  },
  plastic: {
    key: 'plastic',
    catalogItemId: 'cat_plastic',
    category: 'plastic_glass',
    nameAr: 'بلاستيك',
    nameEn: 'Plastic',
    allowedUnits: ['kg'],
    defaultUnit: 'kg',
    kgPerLiter: 1,
  },
  glass: {
    key: 'glass',
    catalogItemId: 'cat_glass',
    category: 'plastic_glass',
    nameAr: 'زجاج',
    nameEn: 'Glass',
    allowedUnits: ['kg'],
    defaultUnit: 'kg',
    kgPerLiter: 1,
  },
  other: {
    key: 'other',
    catalogItemId: 'cat_wood',
    category: 'other',
    nameAr: 'خامات أخرى قابلة للتدوير',
    nameEn: 'Other recyclables',
    allowedUnits: ['kg', 'liter'],
    defaultUnit: 'kg',
    kgPerLiter: 1,
  },
};

export const BUSINESS_MATERIAL_KEYS: readonly BusinessMaterialKey[] = [
  'used_frying_oil',
  'cardboard',
  'packaging',
  'plastic',
  'glass',
  'other',
];

export function hasBusinessFeature(
  planCode: BusinessPlanCode,
  feature: BusinessFeatureKey
): boolean {
  return BUSINESS_PLANS[planCode]?.features[feature] === true;
}

export function getRequiredPlanForFeature(feature: BusinessFeatureKey): 'pro' | 'premium' {
  return BUSINESS_PLANS.pro.features[feature] ? 'pro' : 'premium';
}
