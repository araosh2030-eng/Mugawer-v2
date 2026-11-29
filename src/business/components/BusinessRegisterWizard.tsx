import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, MapPin, ShieldCheck, Store } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  BUSINESS_ACTIVITY_META,
  BUSINESS_ACTIVITY_TYPES,
  type BusinessActivityType,
} from '../../config/businessPlans';
import {
  isValidEgyptianMobile,
  isValidUsername,
  normalizeEgyptianMobile,
  validateStrongPassword,
} from '../../lib/citizenRules';
import { citizenApi } from '../../citizen/api';
import { useCitizenAuth } from '../../citizen/CitizenAuthContext';
import { MapPinPreview } from '../../citizen/components/MapPinPreview';
import { businessApi, getFriendlyApiError } from '../api';

interface BusinessRegisterWizardProps {
  initialMethod?: 'phone' | 'email' | 'google';
}

export function BusinessRegisterWizard({ initialMethod = 'phone' }: BusinessRegisterWizardProps) {
  const { lang, navigate } = useApp();
  const { setSessionFromAuth } = useCitizenAuth();
  const isAr = lang !== 'en';

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Business & Contact Details
  const [businessName, setBusinessName] = useState('');
  const [activityType, setActivityType] = useState<BusinessActivityType>('restaurant');
  const [responsibleName, setResponsibleName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [commercialRegister, setCommercialRegister] = useState('');

  // Simulated OTP (graduation demo only — no real SMS)
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(initialMethod === 'google');

  // Step 2: Main Branch Address & Map Pin
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<number | null>(30.0444);
  const [lng, setLng] = useState<number | null>(31.2357);
  const [governorate, setGovernorate] = useState<string | undefined>('Cairo');
  const [countryCode, setCountryCode] = useState<string | undefined>('eg');

  // Step 3: Account Credentials
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Pre-fill demo Google info if Google method chosen
  useEffect(() => {
    if (initialMethod === 'google') {
      setOtpVerified(true);
      if (!email) setEmail('owner@mybusiness.demo');
    }
  }, [initialMethod]);

  // Live username check
  useEffect(() => {
    const clean = username.trim().toLowerCase();
    if (!clean) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidUsername(clean)) {
      setUsernameStatus('invalid');
      return;
    }
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const res = await citizenApi.checkUsername(clean);
        setUsernameStatus(res.available ? 'available' : 'taken');
      } catch {
        setUsernameStatus('idle');
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [username]);

  const handleSendDemoOtp = () => {
    const norm = normalizeEgyptianMobile(mobile);
    if (!isValidEgyptianMobile(norm)) {
      setError(
        isAr
          ? 'أدخل رقم موبايل مصري صحيح أولاً (مثال: 01012345678).'
          : 'Enter a valid Egyptian mobile number first (e.g. 01012345678).'
      );
      return;
    }
    setError(null);
    setOtpSent(true);
    setOtpCode('123456');
  };

  const handleVerifyOtp = () => {
    if (otpCode.trim().length === 6) {
      setOtpVerified(true);
      setError(null);
    } else {
      setError(isAr ? 'أدخل رمز التحقق المكون من 6 أرقام (123456).' : 'Enter the 6-digit demo OTP code (123456).');
    }
  };

  const validateStep1 = (): boolean => {
    if (businessName.trim().length < 2) {
      setError(isAr ? 'أدخل اسم المطعم أو المحل.' : 'Please enter your business name.');
      return false;
    }
    if (responsibleName.trim().length < 2) {
      setError(isAr ? 'أدخل اسم المسؤول عن الحساب.' : 'Please enter the responsible person name.');
      return false;
    }
    const norm = normalizeEgyptianMobile(mobile);
    if (!isValidEgyptianMobile(norm)) {
      setError(isAr ? 'أدخل رقم موبايل مصري صحيح (11 رقماً).' : 'Enter a valid 11-digit Egyptian mobile number.');
      return false;
    }
    if (initialMethod === 'email' && !email.includes('@')) {
      setError(isAr ? 'أدخل بريد إلكتروني صحيح.' : 'Enter a valid email address.');
      return false;
    }
    if (!otpVerified) {
      setError(
        isAr
          ? 'يرجى تأكيد رقم الموبايل برمز التحقق التجريبي أولاً.'
          : 'Please verify your mobile number with the demo OTP code first.'
      );
      return false;
    }
    setError(null);
    return true;
  };

  const validateStep2 = (): boolean => {
    if (address.trim().length < 4) {
      setError(
        isAr
          ? 'أدخل عنوان الفرع الرئيسي بالتفصيل أو حدده من الخريطة.'
          : 'Please enter the full main branch address or pick it on the map.'
      );
      return false;
    }
    setError(null);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUser = username.trim().toLowerCase();
    if (!isValidUsername(cleanUser)) {
      setError(
        isAr
          ? 'اسم المستخدم يجب أن يكون 3 إلى 24 حرفاً إنجليزياً أو أرقاماً.'
          : 'Username must be 3–24 lowercase letters, numbers, or underscores.'
      );
      return;
    }
    if (usernameStatus === 'taken') {
      setError(isAr ? 'اسم المستخدم محجوز بالفعل.' : 'Username is already taken.');
      return;
    }
    if (!validateStrongPassword(password).valid) {
      setError(
        isAr
          ? 'كلمة المرور يجب أن تكون 8 أحرف على الأقل وتحتوي على رمز خاص.'
          : 'Password must be at least 8 characters and include a symbol.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setError(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await businessApi.register({
        businessName: businessName.trim(),
        activityType,
        responsibleName: responsibleName.trim(),
        mobile: normalizeEgyptianMobile(mobile),
        email: email.trim() || undefined,
        username: cleanUser,
        password,
        confirmPassword,
        address: address.trim(),
        lat,
        lng,
        commercialRegister: commercialRegister.trim() || undefined,
        language: lang,
        governorate,
        countryCode,
      });

      setSessionFromAuth({
        token: res.token,
        user: res.user,
        walletBalancePiasters: res.walletBalancePiasters,
        pointsBalance: 0,
      });
      navigate('/c/dashboard');
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 text-start">
      {/* Progress indicator */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { num: 1, label: isAr ? '1. بيانات النشاط' : '1. Business Info', icon: Store },
          { num: 2, label: isAr ? '2. عنوان الفرع' : '2. Main Branch', icon: MapPin },
          { num: 3, label: isAr ? '3. الحساب والأمان' : '3. Credentials', icon: KeyRound },
        ].map((s) => {
          const Icon = s.icon;
          const active = step === s.num;
          const done = step > s.num;
          return (
            <div
              key={s.num}
              className={`rounded-[12px] px-3 py-2.5 flex items-center gap-2 text-xs font-extrabold border ${
                active
                  ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                  : done
                    ? 'bg-[#FFD60A]/25 text-[#12352C] dark:text-[#F3EAD8] border-[#FFD60A]'
                    : 'bg-[#F3EAD8]/60 dark:bg-[#0A4237] opacity-70 border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{s.label}</span>
            </div>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[10px] p-3 bg-red-50 dark:bg-[#0A4237] border border-red-300 dark:border-[#FFD60A] text-xs font-bold text-red-700 dark:text-[#FFD60A]"
        >
          {error}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="biz-name" className="block text-sm font-bold mb-1.5">
                {isAr ? 'اسم المطعم أو المحل *' : 'Restaurant / Shop name *'}
              </label>
              <input
                id="biz-name"
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={isAr ? 'مثال: مطعم مشويات النيل' : 'e.g. Nile Grill Restaurant'}
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
              />
            </div>

            <div>
              <label htmlFor="biz-activity" className="block text-sm font-bold mb-1.5">
                {isAr ? 'نوع النشاط *' : 'Activity type *'}
              </label>
              <select
                id="biz-activity"
                value={activityType}
                onChange={(e) => setActivityType(e.target.value as BusinessActivityType)}
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm font-semibold"
              >
                {BUSINESS_ACTIVITY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {isAr ? BUSINESS_ACTIVITY_META[t].labelAr : BUSINESS_ACTIVITY_META[t].labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="biz-resp" className="block text-sm font-bold mb-1.5">
                {isAr ? 'اسم المسؤول *' : 'Responsible person *'}
              </label>
              <input
                id="biz-resp"
                type="text"
                value={responsibleName}
                onChange={(e) => setResponsibleName(e.target.value)}
                placeholder={isAr ? 'مثال: طارق الشناوي' : 'e.g. Tarek El-Shenawy'}
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
              />
            </div>

            <div>
              <label htmlFor="biz-cr" className="block text-sm font-bold mb-1.5">
                {isAr ? 'السجل التجاري (اختياري)' : 'Commercial register (optional)'}
              </label>
              <input
                id="biz-cr"
                type="text"
                value={commercialRegister}
                onChange={(e) => setCommercialRegister(e.target.value)}
                placeholder="CR-CAI-12345"
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
              />
            </div>

            <div>
              <label htmlFor="biz-mobile" className="block text-sm font-bold mb-1.5">
                {isAr ? 'رقم الموبايل المصري *' : 'Egyptian mobile number *'}
              </label>
              <input
                id="biz-mobile"
                type="tel"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value);
                  if (initialMethod !== 'google') setOtpVerified(false);
                }}
                placeholder="01012345678"
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
              />
            </div>

            <div>
              <label htmlFor="biz-email" className="block text-sm font-bold mb-1.5">
                {initialMethod === 'email'
                  ? isAr
                    ? 'البريد الإلكتروني *'
                    : 'Email address *'
                  : isAr
                    ? 'البريد الإلكتروني (اختياري)'
                    : 'Email address (optional)'}
              </label>
              <input
                id="biz-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ops@restaurant.com"
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
              />
            </div>
          </div>

          {/* Simulated OTP box */}
          <div className="rounded-[12px] p-3.5 bg-[#F3EAD8]/70 dark:bg-[#0A4237] border border-[#0F5B4A]/15 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <ShieldCheck className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                <span>
                  {otpVerified
                    ? isAr
                      ? 'تم التحقق من الرقم بنجاح (تجريبي)'
                      : 'Mobile verified (simulated demo OTP)'
                    : isAr
                      ? 'التحقق من رقم الموبايل (رمز OTP تجريبي للعرض)'
                      : 'Mobile verification (simulated demo OTP)'}
                </span>
              </div>
              {!otpVerified && (
                <button
                  type="button"
                  onClick={handleSendDemoOtp}
                  className="px-3 py-1.5 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold cursor-pointer"
                >
                  {otpSent
                    ? isAr
                      ? 'إعادة إرسال الرمز'
                      : 'Resend demo code'
                    : isAr
                      ? 'إرسال رمز التحقق'
                      : 'Send demo OTP'}
                </button>
              )}
            </div>

            {otpSent && !otpVerified && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  maxLength={6}
                  aria-label={isAr ? 'رمز التحقق OTP' : 'OTP code'}
                  placeholder="123456"
                  className="num-ltr w-36 h-10 px-3 rounded-[8px] border border-[#12352C]/20 bg-white dark:bg-[#0D4D3F] text-sm font-bold tracking-widest"
                />
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  className="h-10 px-4 rounded-[8px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer"
                >
                  {isAr ? 'تأكيد الرمز' : 'Verify code'}
                </button>
                <span className="text-[11px] opacity-75">
                  {isAr ? 'الرمز التجريبي: 123456' : 'Demo code: 123456'}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (validateStep1()) setStep(2);
            }}
            className="w-full h-12 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer"
          >
            {isAr ? 'التالي: موقع الفرع الرئيسي' : 'Next: Main branch location'}
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div>
            <label htmlFor="biz-address" className="block text-sm font-bold mb-1.5">
              {isAr ? 'العنوان الكامل للفرع الرئيسي *' : 'Full main branch address *'}
            </label>
            <input
              id="biz-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={isAr ? 'مثال: شارع 9، المعادي، القاهرة' : 'e.g. Street 9, Maadi, Cairo'}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
            />
          </div>

          <MapPinPreview
            lat={lat}
            lng={lng}
            address={address}
            onChange={(loc) => {
              setAddress(loc.address);
              setLat(loc.lat);
              setLng(loc.lng);
              setGovernorate(loc.governorate);
              setCountryCode(loc.countryCode);
            }}
          />

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="h-11 px-5 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-bold cursor-pointer"
            >
              {isAr ? 'السابق' : 'Back'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (validateStep2()) setStep(3);
              }}
              className="flex-1 h-11 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer"
            >
              {isAr ? 'التالي: بيانات الدخول' : 'Next: Login credentials'}
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="biz-username" className="block text-sm font-bold mb-1.5">
              {isAr ? 'اسم المستخدم (إنجليزي فقط) *' : 'Username *'}
            </label>
            <input
              id="biz-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="nile_grill_cairo"
              className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
            />
            {usernameStatus === 'available' && (
              <p className="mt-1 text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isAr ? 'اسم المستخدم متاح' : 'Username available'}
              </p>
            )}
            {usernameStatus === 'taken' && (
              <p className="mt-1 text-xs font-bold text-red-600 dark:text-[#FFD60A]">
                {isAr ? 'اسم المستخدم محجوز بالفعل' : 'Username is already taken'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="biz-pass" className="block text-sm font-bold mb-1.5">
                {isAr ? 'كلمة المرور *' : 'Password *'}
              </label>
              <input
                id="biz-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
              />
            </div>
            <div>
              <label htmlFor="biz-pass2" className="block text-sm font-bold mb-1.5">
                {isAr ? 'تأكيد كلمة المرور *' : 'Confirm password *'}
              </label>
              <input
                id="biz-pass2"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
              />
            </div>
          </div>

          <p className="text-xs opacity-80">
            {isAr
              ? 'أول طلب تصريف لمطعمك أو محلك مجاني 100%. بعدها 10 ج.م للطلب من المحفظة أو اشترك في باقة برو/بريميوم.'
              : 'Your first disposal request is 100% free. After that, 10 EGP/request from wallet or subscribe to Pro/Premium.'}
          </p>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="h-12 px-5 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-bold cursor-pointer"
            >
              {isAr ? 'السابق' : 'Back'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 h-12 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? isAr
                  ? 'جاري إنشاء حساب النشاط...'
                  : 'Creating business account...'
                : isAr
                  ? 'إنشاء حساب المطعم / المحل'
                  : 'Create Business Account'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
