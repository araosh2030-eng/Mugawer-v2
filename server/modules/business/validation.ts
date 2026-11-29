/**
 * Request body and query parameter validation for the Restaurants & Shops (Business) module.
 * All validation errors produce clear bilingual Arabic + English messages and HTTP 400.
 */

import {
  BUSINESS_ACTIVITY_TYPES,
  BUSINESS_MATERIALS,
  BUSINESS_MATERIAL_KEYS,
  BUSINESS_MAX_ITEM_QUANTITY,
  BUSINESS_MAX_REQUEST_PHOTOS,
  BUSINESS_MIN_TOPUP_PIASTERS,
  type BusinessActivityType,
  type BusinessMaterialKey,
  type BusinessMaterialUnit,
  type BusinessPlanCode,
} from '../../../src/config/businessPlans.ts';
import {
  isSafePhotoSrc,
  isValidEgyptianMobile,
  isValidUsername,
  normalizeEgyptianMobile,
  validateStrongPassword,
} from '../../../src/lib/citizenRules.ts';
import { assertValidPiasters, formatEgp } from '../../../src/lib/money.ts';

export class BusinessValidationError extends Error {
  readonly statusCode = 400;
  readonly code: string;

  constructor(messageAr: string, messageEn: string, code = 'VALIDATION_ERROR') {
    super(`${messageAr} | ${messageEn}`);
    this.name = 'BusinessValidationError';
    this.code = code;
  }
}

export interface ValidatedBusinessRegistration {
  businessName: string;
  activityType: BusinessActivityType;
  responsibleName: string;
  mobile: string;
  email: string | null;
  username: string;
  password: string;
  address: string;
  lat: number | null;
  lng: number | null;
  commercialRegister: string | null;
  language: 'ar' | 'en';
  governorate?: string;
  countryCode?: string;
}

export interface ValidatedDisposalItemInput {
  material: BusinessMaterialKey;
  unit: BusinessMaterialUnit;
  quantity: number;
}

export interface ValidatedBranchInput {
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  workingHours: string;
  governorate?: string;
  countryCode?: string;
}

export interface ValidatedScheduleInput {
  branchId: string;
  material: BusinessMaterialKey;
  unit: BusinessMaterialUnit;
  quantity: number;
  frequency: 'weekly' | 'monthly';
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  preferredTime: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function parseOptionalCoord(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new BusinessValidationError(
      'إحداثيات الموقع غير صالحة.',
      'Location coordinates must be valid numbers.'
    );
  }
  return num;
}

export function validateBusinessRegistration(body: Record<string, unknown>): ValidatedBusinessRegistration {
  const businessName = String(body.businessName ?? '').trim();
  if (businessName.length < 2 || businessName.length > 100) {
    throw new BusinessValidationError(
      'اسم المطعم أو المحل مطلوب (من 2 إلى 100 حرف).',
      'Business name is required (2 to 100 characters).'
    );
  }

  const rawActivity = String(body.activityType ?? 'restaurant').trim().toLowerCase();
  if (!BUSINESS_ACTIVITY_TYPES.includes(rawActivity as BusinessActivityType)) {
    throw new BusinessValidationError(
      'نوع النشاط غير صالح.',
      'Invalid business activity type.'
    );
  }
  const activityType = rawActivity as BusinessActivityType;

  const responsibleName = String(body.responsibleName ?? '').trim();
  if (responsibleName.length < 2 || responsibleName.length > 80) {
    throw new BusinessValidationError(
      'اسم المسؤول مطلوب (من 2 إلى 80 حرفاً).',
      'Responsible person name is required (2 to 80 characters).'
    );
  }

  const rawMobile = String(body.mobile ?? '').trim();
  const mobile = normalizeEgyptianMobile(rawMobile);
  if (!isValidEgyptianMobile(mobile)) {
    throw new BusinessValidationError(
      'رقم الموبايل المصري غير صحيح (مثال: 01012345678).',
      'Valid Egyptian mobile number is required (e.g. 01012345678).'
    );
  }

  const rawEmail = String(body.email ?? '').trim().toLowerCase();
  let email: string | null = null;
  if (rawEmail) {
    if (!EMAIL_REGEX.test(rawEmail) || rawEmail.length > 120) {
      throw new BusinessValidationError(
        'صيغة البريد الإلكتروني غير صحيحة.',
        'Invalid email address format.'
      );
    }
    email = rawEmail;
  }

  const username = String(body.username ?? '').trim().toLowerCase();
  if (!isValidUsername(username)) {
    throw new BusinessValidationError(
      'اسم المستخدم يجب أن يكون 3 إلى 24 حرفاً إنجليزياً أو أرقاماً أو شرطة سفلية.',
      'Username must be 3–24 lowercase letters, numbers, or underscores.'
    );
  }

  const password = String(body.password ?? '');
  const confirmPassword =
    body.confirmPassword !== undefined ? String(body.confirmPassword) : password;
  const pwdCheck = validateStrongPassword(password);
  if (!pwdCheck.valid) {
    throw new BusinessValidationError(
      'كلمة المرور ضعيفة: يجب أن تكون 8 أحرف على الأقل وتحتوي على رمز خاص.',
      'Password must be at least 8 characters and include a symbol.'
    );
  }
  if (password !== confirmPassword) {
    throw new BusinessValidationError(
      'كلمتا المرور غير متطابقتين.',
      'Passwords do not match.'
    );
  }

  const address = String(body.address ?? '').trim();
  if (address.length < 4 || address.length > 240) {
    throw new BusinessValidationError(
      'العنوان الكامل للفرع الرئيسي مطلوب (4 أحرف على الأقل).',
      'Full main branch address is required (at least 4 characters).'
    );
  }

  const lat = parseOptionalCoord(body.lat);
  const lng = parseOptionalCoord(body.lng);

  const rawCR = String(body.commercialRegister ?? '').trim();
  const commercialRegister = rawCR ? rawCR.slice(0, 60) : null;
  const language: 'ar' | 'en' = body.language === 'en' ? 'en' : 'ar';

  return {
    businessName,
    activityType,
    responsibleName,
    mobile,
    email,
    username,
    password,
    address,
    lat,
    lng,
    commercialRegister,
    language,
    governorate: typeof body.governorate === 'string' ? body.governorate.trim() : undefined,
    countryCode: typeof body.countryCode === 'string' ? body.countryCode.trim() : undefined,
  };
}

export function validateDisposalItems(rawItems: unknown): ValidatedDisposalItemInput[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new BusinessValidationError(
      'اختر خامة واحدة على الأقل مع الكمية المطلوبة.',
      'Please select at least one material with a valid quantity.'
    );
  }
  if (rawItems.length > 20) {
    throw new BusinessValidationError(
      'الحد الأقصى 20 خامة في الطلب الواحد.',
      'Maximum 20 material lines per disposal request.'
    );
  }

  const items: ValidatedDisposalItemInput[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      throw new BusinessValidationError('بيانات الخامة غير صالحة.', 'Invalid material line.');
    }
    const obj = raw as Record<string, unknown>;
    const material = String(obj.material ?? '').trim() as BusinessMaterialKey;
    if (!BUSINESS_MATERIAL_KEYS.includes(material)) {
      throw new BusinessValidationError(
        `نوع الخامة غير معروف: ${material || '(فارغ)'}.`,
        `Unknown material type: ${material || '(empty)'}.`
      );
    }
    const meta = BUSINESS_MATERIALS[material];
    const unit = String(obj.unit ?? meta.defaultUnit).trim() as BusinessMaterialUnit;
    if (!meta.allowedUnits.includes(unit)) {
      throw new BusinessValidationError(
        `وحدة القياس غير مسموحة لهذه الخامة (${meta.nameAr}).`,
        `Unit "${unit}" is not allowed for ${meta.nameEn}.`
      );
    }
    const quantity = Number(obj.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > BUSINESS_MAX_ITEM_QUANTITY) {
      throw new BusinessValidationError(
        `الكمية يجب أن تكون أكبر من صفر وأقل من ${BUSINESS_MAX_ITEM_QUANTITY}.`,
        `Quantity must be greater than 0 and at most ${BUSINESS_MAX_ITEM_QUANTITY}.`
      );
    }
    items.push({ material, unit, quantity });
  }
  return items;
}

export function validateDisposalPhotos(rawPhotos: unknown): string[] {
  if (rawPhotos === undefined || rawPhotos === null) return [];
  if (!Array.isArray(rawPhotos)) {
    throw new BusinessValidationError(
      'قائمة الصور غير صالحة.',
      'Photos field must be an array.'
    );
  }
  if (rawPhotos.length > BUSINESS_MAX_REQUEST_PHOTOS) {
    throw new BusinessValidationError(
      `الحد الأقصى للصور هو ${BUSINESS_MAX_REQUEST_PHOTOS} صور.`,
      `Maximum ${BUSINESS_MAX_REQUEST_PHOTOS} photos allowed per request.`
    );
  }
  const photos: string[] = [];
  for (const item of rawPhotos) {
    const src = String(item ?? '').trim();
    if (!src) continue;
    if (!isSafePhotoSrc(src)) {
      throw new BusinessValidationError(
        'صيغة أو حجم الصورة غير مدعوم (المسموح JPEG/PNG/WebP فقط).',
        'Unsupported photo format or size (JPEG/PNG/WebP only).'
      );
    }
    photos.push(src);
  }
  return photos;
}

export function validateBranchInput(body: Record<string, unknown>): ValidatedBranchInput {
  const name = String(body.name ?? '').trim();
  if (name.length < 2 || name.length > 80) {
    throw new BusinessValidationError(
      'اسم الفرع مطلوب (من 2 إلى 80 حرفاً).',
      'Branch name is required (2 to 80 characters).'
    );
  }
  const address = String(body.address ?? '').trim();
  if (address.length < 4 || address.length > 240) {
    throw new BusinessValidationError(
      'عنوان الفرع مطلوب (4 أحرف على الأقل).',
      'Branch address is required (at least 4 characters).'
    );
  }
  const workingHours = String(body.workingHours ?? '09:00 - 22:00').trim().slice(0, 80) || '09:00 - 22:00';
  const lat = parseOptionalCoord(body.lat);
  const lng = parseOptionalCoord(body.lng);

  return {
    name,
    address,
    lat,
    lng,
    workingHours,
    governorate: typeof body.governorate === 'string' ? body.governorate.trim() : undefined,
    countryCode: typeof body.countryCode === 'string' ? body.countryCode.trim() : undefined,
  };
}

export function validateScheduleInput(body: Record<string, unknown>): ValidatedScheduleInput {
  const branchId = String(body.branchId ?? '').trim();
  if (!branchId) {
    throw new BusinessValidationError('اختر الفرع للجدولة.', 'Please select a branch for the schedule.');
  }

  const [item] = validateDisposalItems([
    { material: body.material, unit: body.unit, quantity: body.quantity },
  ]);

  const frequency = String(body.frequency ?? '').trim();
  if (frequency !== 'weekly' && frequency !== 'monthly') {
    throw new BusinessValidationError(
      'التكرار يجب أن يكون أسبوعياً أو شهرياً.',
      'Frequency must be weekly or monthly.'
    );
  }

  let dayOfWeek: number | null = null;
  let dayOfMonth: number | null = null;

  if (frequency === 'weekly') {
    const dow = Number(body.dayOfWeek ?? 1);
    if (!Number.isInteger(dow) || dow < 0 || dow > 6) {
      throw new BusinessValidationError(
        'اختر يوماً صحيحاً من أيام الأسبوع (0–6).',
        'Choose a valid day of week (0–6).'
      );
    }
    dayOfWeek = dow;
  } else {
    const dom = Number(body.dayOfMonth ?? 1);
    if (!Number.isInteger(dom) || dom < 1 || dom > 28) {
      throw new BusinessValidationError(
        'اختر يوماً من الشهر بين 1 و 28.',
        'Choose a day of month between 1 and 28.'
      );
    }
    dayOfMonth = dom;
  }

  const preferredTime =
    String(body.preferredTime ?? '10:00 - 14:00').trim().slice(0, 60) || '10:00 - 14:00';

  return {
    branchId,
    material: item.material,
    unit: item.unit,
    quantity: item.quantity,
    frequency,
    dayOfWeek,
    dayOfMonth,
    preferredTime,
  };
}

export function validateSubscriptionInput(body: Record<string, unknown>): {
  planCode: Extract<BusinessPlanCode, 'pro' | 'premium'>;
  paymentSource: 'wallet' | 'test_card';
} {
  const planCode = String(body.planCode ?? '').trim();
  if (planCode !== 'pro' && planCode !== 'premium') {
    throw new BusinessValidationError(
      'اختر باقة برو (Pro) أو بريميوم (Premium).',
      'Select either Pro or Premium plan.'
    );
  }
  const paymentSource = body.paymentSource === 'test_card' ? 'test_card' : 'wallet';
  return { planCode, paymentSource };
}

export function validateBusinessTopupInput(body: Record<string, unknown>): {
  amountPiasters: number;
  method: string;
} {
  const raw = body.amountPiasters;
  const amountPiasters = assertValidPiasters(raw, {
    minPiasters: BUSINESS_MIN_TOPUP_PIASTERS,
    maxPiasters: 2_000_000,
  });
  if (amountPiasters < BUSINESS_MIN_TOPUP_PIASTERS) {
    throw new BusinessValidationError(
      `الحد الأدنى للشحن هو ${formatEgp(BUSINESS_MIN_TOPUP_PIASTERS)} ج.م.`,
      `Minimum top-up is ${formatEgp(BUSINESS_MIN_TOPUP_PIASTERS)} EGP.`,
      'MIN_TOPUP_NOT_MET'
    );
  }
  const rawMethod = String(body.method ?? 'instapay').trim();
  const method = ['instapay', 'vodafone_cash', 'test_card', 'cash'].includes(rawMethod)
    ? rawMethod
    : 'instapay';
  return { amountPiasters, method };
}

export function validateBusinessWithdrawInput(body: Record<string, unknown>): {
  amountPiasters: number;
  method: string;
} {
  const amountPiasters = assertValidPiasters(body.amountPiasters, {
    minPiasters: 1000, // 10 EGP minimum
    maxPiasters: 2_000_000,
  });
  const rawMethod = String(body.method ?? 'vodafone_cash').trim();
  const method = ['vodafone_cash', 'instapay', 'cash'].includes(rawMethod)
    ? rawMethod
    : 'vodafone_cash';
  return { amountPiasters, method };
}

export function validateMonthParam(raw: unknown): string {
  const now = new Date();
  const defaultMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return defaultMonth;
  }
  const str = String(raw).trim();
  if (!MONTH_REGEX.test(str)) {
    throw new BusinessValidationError(
      'صيغة الشهر غير صحيحة (مثال: 2026-11).',
      'Invalid month format (expected YYYY-MM).'
    );
  }
  return str;
}
