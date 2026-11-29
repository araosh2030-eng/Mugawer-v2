/**
 * Strict server-side input validation for the Collection Organisations module (`/api/v1/collector/*`).
 *
 * ROLE BOUNDARY:
 * - Only `kind: 'company' | 'shop'` is accepted. Any attempt to register as an individual
 *   "captain" or pass `role: 'captain'` is explicitly rejected with 400.
 */

import {
  COLLECTOR_CONFIG,
  type CollectorOrgKind,
  type CollectorVehicleType,
} from '../../../src/config/collectorConfig.ts';
import {
  isValidEgyptianMobile,
  isValidUsername,
  normalizeEgyptianMobile,
  validateStrongPassword,
  type WithdrawMethod,
} from '../../../src/lib/citizenRules.ts';
import type { ManualRoundStop } from '../../../src/lib/collectorRules.ts';
import { egpToPiasters } from '../../../src/lib/money.ts';

export class CollectorValidationError extends Error {
  statusCode = 400;
  code: string;
  constructor(messageAr: string, messageEn: string, code = 'VALIDATION_ERROR') {
    super(`${messageAr} | ${messageEn}`);
    this.name = 'CollectorValidationError';
    this.code = code;
  }
}

export interface ValidatedCollectorRegistration {
  orgName: string;
  kind: CollectorOrgKind;
  responsibleName: string;
  commercialRegister: string | null;
  mobile: string;
  email: string | null;
  username: string;
  password: string;
  address: string;
  lat: number | null;
  lng: number | null;
  language: 'ar' | 'en';
}

export interface ValidatedDriverInput {
  name: string;
  mobile: string;
  vehicleType: CollectorVehicleType;
  vehiclePlate: string;
}

export function validateCollectorRegistration(
  body: Record<string, unknown>
): ValidatedCollectorRegistration {
  // Explicitly block any individual captain role/kind attempts
  const rawRole = String(body.role ?? '').trim().toLowerCase();
  const rawKind = String(body.kind ?? '').trim().toLowerCase();
  if (rawRole === 'captain' || rawKind === 'captain' || rawKind === 'individual') {
    throw new CollectorValidationError(
      'هذا القسم مخصص لشركات الجمع والمحلات فقط وليس للأفراد.',
      'This section is strictly for collection companies and shops, not individual captains.',
      'INVALID_ORG_KIND'
    );
  }

  if (!COLLECTOR_CONFIG.orgKinds.includes(rawKind as CollectorOrgKind)) {
    throw new CollectorValidationError(
      'اختر نوع الجهة: شركة جمع وتدوير أو محل خامات.',
      'Choose organisation kind: company or shop.',
      'INVALID_ORG_KIND'
    );
  }

  const orgName = String(body.orgName ?? '').trim();
  if (orgName.length < 2 || orgName.length > 100) {
    throw new CollectorValidationError(
      'اسم الشركة أو المحل يجب أن يكون بين 2 و100 حرف.',
      'Organisation name must be between 2 and 100 characters.'
    );
  }

  const responsibleName = String(body.responsibleName ?? '').trim();
  if (responsibleName.length < 2 || responsibleName.length > 80) {
    throw new CollectorValidationError(
      'اسم الشخص المسؤول مطلوب (من 2 إلى 80 حرفاً).',
      'Responsible person name is required (2–80 characters).'
    );
  }

  const mobile = normalizeEgyptianMobile(String(body.mobile ?? ''));
  if (!isValidEgyptianMobile(mobile)) {
    throw new CollectorValidationError(
      'رقم الموبايل المصري غير صالح (مثال: 010xxxxxxxx).',
      'Invalid Egyptian mobile number (e.g. 010xxxxxxxx).'
    );
  }

  const rawEmail = String(body.email ?? '').trim().toLowerCase();
  let email: string | null = null;
  if (rawEmail) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 120) {
      throw new CollectorValidationError(
        'صيغة البريد الإلكتروني غير صالحة.',
        'Invalid email address format.'
      );
    }
    email = rawEmail;
  }

  const username = String(body.username ?? '').trim().toLowerCase();
  if (!isValidUsername(username)) {
    throw new CollectorValidationError(
      'اسم المستخدم يجب أن يكون 3 إلى 24 حرفاً إنجليزياً أو أرقاماً.',
      'Username must be 3–24 letters, digits, dots, underscores, or dashes.'
    );
  }

  const password = String(body.password ?? '');
  const confirmPassword = String(body.confirmPassword ?? '');
  if (password !== confirmPassword) {
    throw new CollectorValidationError(
      'كلمتا المرور غير متطابقتين.',
      'Passwords do not match.'
    );
  }
  const passCheck = validateStrongPassword(password);
  if (!passCheck.valid) {
    throw new CollectorValidationError(
      'كلمة المرور يجب أن لا تقل عن 8 أحرف وتحتوي على رمز واحد على الأقل.',
      'Password must be at least 8 characters and contain at least one symbol.'
    );
  }

  const address = String(body.address ?? '').trim();
  if (address.length < 4 || address.length > 240) {
    throw new CollectorValidationError(
      'أدخل عنوان المقر الرئيسي أو المخزن (4 أحرف على الأقل).',
      'Please enter your main headquarters or shop address.'
    );
  }

  const commercialRegisterRaw = String(body.commercialRegister ?? '').trim();
  const commercialRegister = commercialRegisterRaw ? commercialRegisterRaw.slice(0, 60) : null;

  const lat =
    typeof body.lat === 'number' && Number.isFinite(body.lat) && body.lat >= -90 && body.lat <= 90
      ? Number(body.lat.toFixed(6))
      : null;
  const lng =
    typeof body.lng === 'number' && Number.isFinite(body.lng) && body.lng >= -180 && body.lng <= 180
      ? Number(body.lng.toFixed(6))
      : null;

  const language = body.language === 'en' ? 'en' : 'ar';

  return {
    orgName,
    kind: rawKind as CollectorOrgKind,
    responsibleName,
    commercialRegister,
    mobile,
    email,
    username,
    password,
    address,
    lat,
    lng,
    language,
  };
}

export function validateDriverInput(body: Record<string, unknown>): ValidatedDriverInput {
  const name = String(body.name ?? '').trim();
  if (name.length < 2 || name.length > 80) {
    throw new CollectorValidationError(
      'اسم السائق مطلوب (من 2 إلى 80 حرفاً).',
      'Driver name is required (2–80 characters).'
    );
  }

  const mobile = normalizeEgyptianMobile(String(body.mobile ?? ''));
  if (!isValidEgyptianMobile(mobile)) {
    throw new CollectorValidationError(
      'رقم موبايل السائق المصري غير صالح.',
      'Invalid Egyptian mobile number for driver.'
    );
  }

  const vehicleType = String(body.vehicleType ?? '').trim().toLowerCase() as CollectorVehicleType;
  if (!COLLECTOR_CONFIG.vehicleTypes.includes(vehicleType)) {
    throw new CollectorValidationError(
      'نوع المركبة غير صالح (دراجة، توك توك، ربع نقل، أو نقل ثقيل).',
      'Invalid vehicle type (bike, toktok, pickup, or truck).'
    );
  }

  const vehiclePlate = String(body.vehiclePlate ?? '').trim().slice(0, 32);

  return {
    name,
    mobile,
    vehicleType,
    vehiclePlate,
  };
}

export function validateActualQuantities(
  raw: unknown
): Array<{ key: string; quantity: number; unit?: 'kg' | 'liter' | 'piece' }> {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 25) {
    throw new CollectorValidationError(
      'أدخل أوزاناً/كميات فعلية صالحة (بين صنف واحد و25 صنفاً).',
      'Provide valid actual item quantities (1–25 lines).'
    );
  }

  return raw.map((entry) => {
    const obj = (entry ?? {}) as Record<string, unknown>;
    const key = String(
      obj.key ?? obj.material ?? obj.businessMaterial ?? obj.catalogItemId ?? obj.materialKey ?? ''
    ).trim();
    const quantity = Number(obj.quantity);
    if (!key) {
      throw new CollectorValidationError(
        'معرّف الصنف مطلوب لتأكيد الوزن الفعلي.',
        'Item key is required to confirm actual weight.'
      );
    }
    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > COLLECTOR_CONFIG.maxQuantityPerLine
    ) {
      throw new CollectorValidationError(
        `الكمية الفعلية يجب أن تكون أكبر من صفر ولا تتجاوز ${COLLECTOR_CONFIG.maxQuantityPerLine}.`,
        `Actual quantity must be > 0 and <= ${COLLECTOR_CONFIG.maxQuantityPerLine}.`
      );
    }
    const unitRaw = String(obj.unit ?? '').trim().toLowerCase();
    const unit =
      unitRaw === 'liter' || unitRaw === 'kg' || unitRaw === 'piece'
        ? (unitRaw as 'kg' | 'liter' | 'piece')
        : undefined;
    return { key, quantity, unit };
  });
}

export function validateRoundStops(raw: unknown): ManualRoundStop[] {
  if (!Array.isArray(raw) || raw.length > 30) {
    throw new CollectorValidationError(
      'قائمة محطات الجولة غير صالحة (الحد الأقصى 30 محطة).',
      'Invalid round stops list (maximum 30 stops).'
    );
  }
  return raw.map((entry, idx) => {
    const obj = (entry ?? {}) as Record<string, unknown>;
    const type = obj.type === 'area' ? 'area' : 'request';
    const lat = Number(obj.lat);
    const lng = Number(obj.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      throw new CollectorValidationError(
        'إحداثيات إحدى محطات الجولة غير صالحة.',
        'Invalid coordinates on one of the round stops.'
      );
    }
    const labelAr = String(obj.labelAr ?? obj.label ?? '').trim().slice(0, 120);
    const labelEn = String(obj.labelEn ?? labelAr).trim().slice(0, 120);
    if (!labelAr) {
      throw new CollectorValidationError(
        'اسم المحطة مطلوب.',
        'Stop label is required.'
      );
    }
    return {
      id: String(obj.id ?? `stp_${idx + 1}`).slice(0, 64),
      type,
      labelAr,
      labelEn,
      districtKey: obj.districtKey ? String(obj.districtKey).slice(0, 48) : undefined,
      requestId: obj.requestId ? String(obj.requestId).slice(0, 64) : undefined,
      source: obj.source === 'business' || obj.source === 'citizen' ? obj.source : undefined,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      completed: Boolean(obj.completed),
    };
  });
}

function parsePiastersOrEgp(
  body: Record<string, unknown>,
  invalidAr: string,
  invalidEn: string
): number {
  if (body.amountPiasters !== undefined && body.amountPiasters !== null) {
    const p = Number(body.amountPiasters);
    if (!Number.isSafeInteger(p) || p <= 0) {
      throw new CollectorValidationError(invalidAr, invalidEn);
    }
    return p;
  }
  const rawAmount = Number(body.amount);
  if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
    throw new CollectorValidationError(invalidAr, invalidEn);
  }
  return egpToPiasters(rawAmount);
}

export function validateCollectorWithdrawInput(body: Record<string, unknown>): {
  amountPiasters: number;
  method: WithdrawMethod;
  destination: string;
} {
  const amountPiasters = parsePiastersOrEgp(
    body,
    'أدخل مبلغاً صحيحاً للسحب.',
    'Enter a valid withdrawal amount.'
  );
  if (amountPiasters < COLLECTOR_CONFIG.minWithdrawPiasters) {
    throw new CollectorValidationError(
      'الحد الأدنى للسحب من المحفظة هو 20 ج.م.',
      'Minimum wallet withdrawal is 20 EGP.'
    );
  }
  const method = String(body.method ?? '').trim() as WithdrawMethod;
  if (!['cash', 'vodafone_cash', 'instapay'].includes(method)) {
    throw new CollectorValidationError(
      'اختر وسيلة سحب صالحة (كاش، فودافون كاش، أو إنستاباي).',
      'Choose a valid withdrawal method (cash, vodafone_cash, or instapay).'
    );
  }
  const destination = String(body.destination ?? '').trim().slice(0, 80);
  if (method !== 'cash' && destination.length < 4) {
    throw new CollectorValidationError(
      'أدخل رقم المحفظة أو حساب إنستاباي لإتمام السحب.',
      'Enter wallet number or InstaPay handle to complete withdrawal.'
    );
  }
  return { amountPiasters, method, destination };
}

export function validateCollectorTopupInput(body: Record<string, unknown>): {
  amountPiasters: number;
  method: string;
} {
  const amountPiasters = parsePiastersOrEgp(
    body,
    'أدخل مبلغاً صحيحاً للشحن.',
    'Enter a valid top-up amount.'
  );
  if (
    amountPiasters < COLLECTOR_CONFIG.minTopupPiasters ||
    amountPiasters > COLLECTOR_CONFIG.maxTopupPiasters
  ) {
    throw new CollectorValidationError(
      'مبلغ الشحن يجب أن يكون بين 30 ج.م و50,000 ج.م.',
      'Top-up amount must be between 30 EGP and 50,000 EGP.'
    );
  }
  const method = String(body.method ?? 'test_card').trim().slice(0, 40) || 'test_card';
  return { amountPiasters, method };
}

export function validatePeriodMonth(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}$/.test(str)) return str;
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}
