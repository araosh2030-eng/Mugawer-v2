/**
 * Centralized configuration for the Mugawer Collection Organisations app (/d/*).
 *
 * ROLE BOUNDARY:
 * This section is STRICTLY for collection organisations (`role = 'collector_org'`),
 * with `kind: 'company' | 'shop'`, managing their own drivers & vehicles.
 * Individual junk dealers ("captains") are NOT part of this section.
 */

export type CollectorOrgKind = 'company' | 'shop';

export type CollectorVehicleType = 'bike' | 'toktok' | 'pickup' | 'truck';

export type CollectorMaterialKey =
  | 'oil'
  | 'plastic'
  | 'cardboard'
  | 'paper'
  | 'glass'
  | 'metals'
  | 'electronics'
  | 'textiles'
  | 'wood'
  | 'other';

export interface DistrictMeta {
  key: string;
  nameAr: string;
  nameEn: string;
  lat: number;
  lng: number;
  keywords: readonly string[];
}

export const COLLECTOR_CONFIG = {
  /**
   * TODO: Organisation monthly fee is currently 0 while business terms are finalized.
   * No subscription screens or payment prompts exist in this section.
   */
  monthlyFeePiasters: 0,
  /** No per-deal commission is ever charged on collectors. */
  perDealCommissionBps: 0,
  /** Standard platform 0.5% commission applies ONLY on wallet withdrawals. */
  withdrawalCommissionRate: 0.005,
  minWithdrawPiasters: 2000, // 20 EGP
  minTopupPiasters: 3000, // 30 EGP
  maxTopupPiasters: 5_000_000, // 50,000 EGP
  maxQuantityPerLine: 50_000,
  paginationLimit: 20,
  topHomeAreasCount: 3,
  orgKinds: ['company', 'shop'] as readonly CollectorOrgKind[],
  vehicleTypes: ['bike', 'toktok', 'pickup', 'truck'] as readonly CollectorVehicleType[],
} as const;

export const VEHICLE_TYPE_LABELS: Record<
  CollectorVehicleType,
  { ar: string; en: string }
> = {
  bike: { ar: 'دراجة / تروسيكل خفيف', en: 'Cargo Bike / Light Trike' },
  toktok: { ar: 'توك توك / تروسيكل', en: 'Toktok / Motorized Trike' },
  pickup: { ar: 'سيارة ربع نقل', en: 'Pickup Truck' },
  truck: { ar: 'سيارة نقل ثقيل', en: 'Heavy Truck' },
};

export const ORG_KIND_LABELS: Record<CollectorOrgKind, { ar: string; en: string }> = {
  company: { ar: 'شركة جمع وتدوير', en: 'Collection Company' },
  shop: { ar: 'محل / تاجر خامات', en: 'Collection Shop' },
};

export const COLLECTOR_MATERIALS: Record<
  CollectorMaterialKey,
  { key: CollectorMaterialKey; nameAr: string; nameEn: string; defaultUnit: 'kg' | 'liter' }
> = {
  oil: { key: 'oil', nameAr: 'زيت مستعمل', nameEn: 'Used Oil', defaultUnit: 'liter' },
  plastic: { key: 'plastic', nameAr: 'بلاستيك', nameEn: 'Plastic', defaultUnit: 'kg' },
  cardboard: { key: 'cardboard', nameAr: 'كرتون', nameEn: 'Cardboard', defaultUnit: 'kg' },
  paper: { key: 'paper', nameAr: 'ورق وكتب', nameEn: 'Paper & Books', defaultUnit: 'kg' },
  glass: { key: 'glass', nameAr: 'زجاج', nameEn: 'Glass', defaultUnit: 'kg' },
  metals: { key: 'metals', nameAr: 'معادن وخردة', nameEn: 'Metals & Scrap', defaultUnit: 'kg' },
  electronics: { key: 'electronics', nameAr: 'إلكترونيات', nameEn: 'Electronics', defaultUnit: 'kg' },
  textiles: { key: 'textiles', nameAr: 'أقمشة وملابس', nameEn: 'Textiles', defaultUnit: 'kg' },
  wood: { key: 'wood', nameAr: 'خشب', nameEn: 'Wood', defaultUnit: 'kg' },
  other: { key: 'other', nameAr: 'خامات أخرى', nameEn: 'Other Materials', defaultUnit: 'kg' },
};

export const EGYPT_DISTRICTS: readonly DistrictMeta[] = [
  {
    key: 'maadi',
    nameAr: 'المعادي',
    nameEn: 'Maadi',
    lat: 29.9602,
    lng: 31.2569,
    keywords: ['المعادي', 'معادي', 'maadi', 'degla', 'دجلة'],
  },
  {
    key: 'heliopolis',
    nameAr: 'مصر الجديدة',
    nameEn: 'Heliopolis',
    lat: 30.0911,
    lng: 31.3228,
    keywords: ['مصر الجديدة', 'هليوبوليس', 'heliopolis', 'الميريلاند', 'الحجاز', 'الكوربة'],
  },
  {
    key: 'dokki',
    nameAr: 'الدقي',
    nameEn: 'Dokki',
    lat: 30.0394,
    lng: 31.2118,
    keywords: ['الدقي', 'دقي', 'dokki', 'المساحة', 'مصدق'],
  },
  {
    key: 'nasr_city',
    nameAr: 'مدينة نصر',
    nameEn: 'Nasr City',
    lat: 30.0561,
    lng: 31.3301,
    keywords: ['مدينة نصر', 'nasr city', 'عباس العقاد', 'مكرم عبيد'],
  },
  {
    key: 'zamalek',
    nameAr: 'الزمالك',
    nameEn: 'Zamalek',
    lat: 30.0609,
    lng: 31.2197,
    keywords: ['الزمالك', 'زمالك', 'zamalek', '26 يوليو'],
  },
  {
    key: 'mohandessin',
    nameAr: 'المهندسين',
    nameEn: 'Mohandessin',
    lat: 30.0609,
    lng: 31.2016,
    keywords: ['المهندسين', 'مهندسين', 'mohandessin', 'جامعة الدول'],
  },
  {
    key: 'new_cairo',
    nameAr: 'التجمع الخامس',
    nameEn: 'New Cairo',
    lat: 30.0074,
    lng: 31.4913,
    keywords: ['التجمع', 'القاهرة الجديدة', 'new cairo', 'التسعين'],
  },
  {
    key: 'october',
    nameAr: '6 أكتوبر',
    nameEn: '6th of October',
    lat: 29.9728,
    lng: 30.9412,
    keywords: ['أكتوبر', 'اكتوبر', 'october', 'الشيخ زايد', 'zayed'],
  },
  {
    key: 'shubra',
    nameAr: 'شبرا',
    nameEn: 'Shubra',
    lat: 30.0793,
    lng: 31.2456,
    keywords: ['شبرا', 'shubra'],
  },
  {
    key: 'haram',
    nameAr: 'الهرم',
    nameEn: 'Haram',
    lat: 29.9977,
    lng: 31.1585,
    keywords: ['الهرم', 'فيصل', 'haram', 'faisal'],
  },
  {
    key: 'cairo_center',
    nameAr: 'وسط القاهرة',
    nameEn: 'Downtown Cairo',
    lat: 30.0444,
    lng: 31.2357,
    keywords: ['وسط البلد', 'التحرير', 'القاهرة', 'cairo', 'الجيزة', 'giza'],
  },
];
