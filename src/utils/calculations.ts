/**
 * Always formats using Western Arabic digits (0-9) per DESIGN.md.
 */
export function formatWesternNumber(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

export function validateEgyptianPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  return /^(?:\+?20)?0?1[0125]\d{8}$/.test(cleaned);
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export interface RegisterValidationInput {
  method: 'phone' | 'email' | 'google';
  fullName: string;
  phone: string;
  email: string;
  password: string;
  role: 'citizen' | 'business' | 'collector';
  isCompany: boolean;
  companyName: string;
  commercialReg: string;
  district: string;
}

export function validateRegisterForm(input: RegisterValidationInput): string[] {
  const errors: string[] = [];

  if (input.method !== 'google' && input.fullName.trim().length < 2) {
    errors.push('fullName');
  }
  if (input.method === 'phone') {
    if (!validateEgyptianPhone(input.phone)) errors.push('phone');
    if (input.password.length < 6) errors.push('password');
  }
  if (input.method === 'email') {
    if (!validateEmail(input.email)) errors.push('email');
    if (input.password.length < 6) errors.push('password');
  }
  if (input.role === 'collector' && input.isCompany) {
    if (input.companyName.trim().length < 2) errors.push('companyName');
    if (input.commercialReg.trim().length < 4) errors.push('commercialReg');
  }
  if (input.district.trim().length < 2) {
    errors.push('district');
  }

  return errors;
}

export interface RiderValidationInput {
  fullName: string;
  phone: string;
  governorate: string;
  area: string;
  vehicleType: 'tricycle' | 'car' | 'pickup' | '';
  acceptedSubscriptionNote: boolean;
}

export function validateRiderForm(input: RiderValidationInput): string[] {
  const errors: string[] = [];
  if (input.fullName.trim().length < 2) errors.push('fullName');
  if (!validateEgyptianPhone(input.phone)) errors.push('phone');
  if (input.governorate.trim().length < 2) errors.push('governorate');
  if (input.area.trim().length < 2) errors.push('area');
  if (!input.vehicleType) errors.push('vehicleType');
  if (!input.acceptedSubscriptionNote) errors.push('acceptedSubscriptionNote');
  return errors;
}
