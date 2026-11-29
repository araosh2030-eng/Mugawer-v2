/**
 * Editable Service Area Configuration for MUGAWER (مُجاور).
 *
 * The platform currently operates ONLY inside Egypt (country code 'eg')
 * and ONLY in the 10 active governorates listed below.
 * To enable a new governorate in the future, add an entry to ACTIVE_EGYPT_GOVERNORATES.
 */

export const ALLOWED_COUNTRY_CODE = 'eg';

export const SERVICE_AREA_UNAVAILABLE_MESSAGE = {
  ar: 'الخدمة غير متوفرة في هذا الموقع حالياً',
  en: 'The service is not available in this location yet.',
} as const;

export interface ActiveGovernorate {
  id: string;
  nameAr: string;
  nameEn: string;
  /** Aliases returned by OpenStreetMap Nominatim (Arabic / English / transliterations) */
  aliases: string[];
}

export const ACTIVE_EGYPT_GOVERNORATES: readonly ActiveGovernorate[] = [
  {
    id: 'cairo',
    nameAr: 'القاهرة',
    nameEn: 'Cairo',
    aliases: ['cairo', 'cairo governorate', 'al qahirah', 'al-qahirah', 'القاهرة', 'القاهره', 'محافظة القاهرة', 'محافظه القاهره'],
  },
  {
    id: 'giza',
    nameAr: 'الجيزة',
    nameEn: 'Giza',
    aliases: ['giza', 'giza governorate', 'al jizah', 'al-jizah', 'al gizah', 'الجيزة', 'الجيزه', 'محافظة الجيزة', 'محافظه الجيزه'],
  },
  {
    id: 'alexandria',
    nameAr: 'الإسكندرية',
    nameEn: 'Alexandria',
    aliases: ['alexandria', 'alexandria governorate', 'al iskandariyah', 'الإسكندرية', 'الاسكندرية', 'الاسكندريه', 'الإسكندريه', 'محافظة الإسكندرية', 'محافظة الاسكندرية'],
  },
  {
    id: 'gharbia',
    nameAr: 'الغربية',
    nameEn: 'Gharbia',
    aliases: ['gharbia', 'gharbia governorate', 'gharbiya', 'al gharbiyah', 'al-gharbiyah', 'الغربية', 'الغربيه', 'محافظة الغربية', 'محافظه الغربيه'],
  },
  {
    id: 'dakahlia',
    nameAr: 'الدقهلية',
    nameEn: 'Dakahlia',
    aliases: ['dakahlia', 'dakahlia governorate', 'daqahliya', 'ad daqahliyah', 'ad-daqahliyah', 'الدقهلية', 'الدقهليه', 'محافظة الدقهلية', 'محافظه الدقهليه'],
  },
  {
    id: 'sharqia',
    nameAr: 'الشرقية',
    nameEn: 'Sharqia',
    aliases: ['sharqia', 'sharqia governorate', 'sharkia', 'sharqiya', 'ash sharqiyah', 'ash-sharqiyah', 'al sharqia', 'الشرقية', 'الشرقيه', 'محافظة الشرقية', 'محافظه الشرقيه'],
  },
  {
    id: 'menoufia',
    nameAr: 'المنوفية',
    nameEn: 'Menoufia',
    aliases: ['menoufia', 'menoufia governorate', 'monufia', 'monufia governorate', 'menofia', 'al minufiyah', 'al-minufiyah', 'المنوفية', 'المنوفيه', 'محافظة المنوفية', 'محافظه المنوفيه'],
  },
  {
    id: 'kafr_el_sheikh',
    nameAr: 'كفر الشيخ',
    nameEn: 'Kafr El Sheikh',
    aliases: ['kafr el sheikh', 'kafr el-sheikh', 'kafr elsheikh', 'kafr el sheikh governorate', 'kafr ash shaykh', 'kafr ash-shaykh', 'كفر الشيخ', 'محافظة كفر الشيخ'],
  },
  {
    id: 'beheira',
    nameAr: 'البحيرة',
    nameEn: 'Beheira',
    aliases: ['beheira', 'beheira governorate', 'behira', 'al buhayrah', 'al-buhayrah', 'البحيرة', 'البحيره', 'محافظة البحيرة', 'محافظه البحيره'],
  },
  {
    id: 'damietta',
    nameAr: 'دمياط',
    nameEn: 'Damietta',
    aliases: ['damietta', 'damietta governorate', 'dumyat', 'dumyat governorate', 'دمياط', 'محافظة دمياط'],
  },
] as const;

/**
 * Egyptian governorates that are explicitly NOT active yet (used to catch manual addresses
 * or Nominatim matches when coordinates are absent or ambiguous).
 */
const INACTIVE_EGYPT_GOVERNORATE_ALIASES = [
  'qena', 'قنا', 'محافظة قنا',
  'luxor', 'الأقصر', 'الاقصر', 'محافظة الأقصر',
  'aswan', 'أسوان', 'اسوان', 'محافظة أسوان',
  'sohag', 'سوهاج', 'محافظة سوهاج',
  'asyut', 'assiut', 'أسيوط', 'اسيوط', 'محافظة أسيوط',
  'minya', 'المنيا', 'محافظة المنيا',
  'beni suef', 'بني سويف', 'بنى سويف',
  'faiyum', 'fayoum', 'الفيوم', 'محافظة الفيوم',
  'suez', 'السويس', 'محافظة السويس',
  'ismailia', 'الإسماعيلية', 'الاسماعيلية',
  'port said', 'بورسعيد', 'بور سعيد',
  'qalyubia', 'qalyubiya', 'القليوبية', 'القليوبيه',
  'red sea', 'البحر الأحمر', 'البحر الاحمر',
  'hurghada', 'الغردقة', 'الغردقه',
  'sharm el-sheikh', 'sharm el sheikh', 'شرم الشيخ',
  'south sinai', 'جنوب سيناء',
  'north sinai', 'شمال سيناء',
  'matrouh', 'matruh', 'مطروح', 'مرسى مطروح',
  'new valley', 'الوادي الجديد', 'الوادى الجديد',
];

function normalizeGeoToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F]/g, '') // strip Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ');
}

export interface ServiceAreaCheckInput {
  countryCode?: string | null;
  country?: string | null;
  governorate?: string | null;
  city?: string | null;
  rawAddressText?: string | null;
}

export interface ServiceAreaCheckResult {
  allowed: boolean;
  matchedGovernorate: ActiveGovernorate | null;
  detectedCountryCode: string;
  detectedGovernorate: string;
  reason: 'allowed' | 'outside_egypt' | 'inactive_governorate' | 'unknown_location';
}

export function matchActiveGovernorate(candidate?: string | null): ActiveGovernorate | null {
  if (!candidate) return null;
  const norm = normalizeGeoToken(candidate);
  if (!norm) return null;

  for (const gov of ACTIVE_EGYPT_GOVERNORATES) {
    for (const alias of gov.aliases) {
      const normAlias = normalizeGeoToken(alias);
      if (norm === normAlias || norm.includes(normAlias)) {
        return gov;
      }
    }
  }
  return null;
}

export function isExplicitlyInactiveGovernorate(candidate?: string | null): boolean {
  if (!candidate) return false;
  const norm = normalizeGeoToken(candidate);
  if (!norm) return false;
  return INACTIVE_EGYPT_GOVERNORATE_ALIASES.some((alias) => {
    const normAlias = normalizeGeoToken(alias);
    return norm === normAlias || norm.includes(normAlias);
  });
}

/**
 * Validates whether a Nominatim-detected (or manually typed) location falls inside
 * Egypt and within one of the 10 active Egyptian governorates.
 */
export function checkServiceArea(input: ServiceAreaCheckInput): ServiceAreaCheckResult {
  const countryCode = (input.countryCode ?? '').trim().toLowerCase();
  const countryNorm = normalizeGeoToken(input.country ?? '');
  const govRaw = (input.governorate ?? '').trim();
  const cityRaw = (input.city ?? '').trim();
  const textRaw = (input.rawAddressText ?? '').trim();

  // 1. Country check: if countryCode is known and NOT 'eg', block immediately
  if (countryCode && countryCode !== ALLOWED_COUNTRY_CODE) {
    return {
      allowed: false,
      matchedGovernorate: null,
      detectedCountryCode: countryCode,
      detectedGovernorate: govRaw || cityRaw || input.country || '',
      reason: 'outside_egypt',
    };
  }
  if (
    !countryCode &&
    countryNorm &&
    !countryNorm.includes('egypt') &&
    !countryNorm.includes('مصر')
  ) {
    return {
      allowed: false,
      matchedGovernorate: null,
      detectedCountryCode: '',
      detectedGovernorate: govRaw || cityRaw || input.country || '',
      reason: 'outside_egypt',
    };
  }

  // 2. Match detected governorate (or city fallback from Nominatim) against the 10 active governorates
  const matched =
    matchActiveGovernorate(govRaw) ||
    matchActiveGovernorate(cityRaw) ||
    (!govRaw && !countryCode ? matchActiveGovernorate(textRaw) : null);

  if (matched) {
    return {
      allowed: true,
      matchedGovernorate: matched,
      detectedCountryCode: countryCode || ALLOWED_COUNTRY_CODE,
      detectedGovernorate: govRaw || matched.nameEn,
      reason: 'allowed',
    };
  }

  // 3. If Nominatim gave us a governorate/city inside Egypt that did NOT match any active governorate -> blocked!
  if (govRaw || cityRaw || countryCode === ALLOWED_COUNTRY_CODE) {
    return {
      allowed: false,
      matchedGovernorate: null,
      detectedCountryCode: countryCode || ALLOWED_COUNTRY_CODE,
      detectedGovernorate: govRaw || cityRaw,
      reason: 'inactive_governorate',
    };
  }

  // 4. Fallback for manual text without coordinates: block if it explicitly names an inactive governorate
  if (isExplicitlyInactiveGovernorate(textRaw)) {
    return {
      allowed: false,
      matchedGovernorate: null,
      detectedCountryCode: ALLOWED_COUNTRY_CODE,
      detectedGovernorate: textRaw,
      reason: 'inactive_governorate',
    };
  }

  return {
    allowed: false,
    matchedGovernorate: null,
    detectedCountryCode: countryCode,
    detectedGovernorate: '',
    reason: 'unknown_location',
  };
}

/**
 * Coarse Egypt bounding check for server-side sanity when coordinates are supplied
 * without reverse-geocode metadata (Egypt roughly lat 22..31.8, lng 24.7..36.9).
 */
export function isWithinEgyptBounds(lat: number, lng: number): boolean {
  return lat >= 22.0 && lat <= 31.8 && lng >= 24.7 && lng <= 36.9;
}
