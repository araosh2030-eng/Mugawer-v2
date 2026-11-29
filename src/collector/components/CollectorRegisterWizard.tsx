import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  MapPin,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { CollectorOrgKind } from '../../config/collectorConfig';
import {
  isValidEgyptianMobile,
  isValidUsername,
  normalizeEgyptianMobile,
  validateStrongPassword,
} from '../../lib/citizenRules';
import { citizenApi } from '../../citizen/api';
import { useCitizenAuth } from '../../citizen/CitizenAuthContext';
import { MapPinPreview } from '../../citizen/components/MapPinPreview';
import { collectorApi, getFriendlyApiError } from '../api';

interface CollectorRegisterWizardProps {
  initialMethod?: 'phone' | 'email' | 'google';
}

/**
 * Strictly for Collection Organisations (Recycling Companies & Collection Shops).
 * Individual junk dealers ("captains") are intentionally NOT part of this registration flow.
 */
export function CollectorRegisterWizard({ initialMethod = 'phone' }: CollectorRegisterWizardProps) {
  const { lang, navigate } = useApp();
  const { setSessionFromAuth } = useCitizenAuth();
  const isAr = lang !== 'en';

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Organisation Info (Company or Shop ONLY)
  const [kind, setKind] = useState<CollectorOrgKind>('company');
  const [orgName, setOrgName] = useState('');
  const [responsibleName, setResponsibleName] = useState('');
  const [commercialRegister, setCommercialRegister] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');

  // Simulated OTP (graduation demo only)
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(initialMethod === 'google');

  // Step 2: Base Address & GPS Pin (Egypt service area)
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<number | null>(29.9602);
  const [lng, setLng] = useState<number | null>(31.2569);
  const [governorate, setGovernorate] = useState<string | undefined>('Cairo');
  const [countryCode, setCountryCode] = useState<string | undefined>('eg');

  // Step 3: Login Credentials
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialMethod === 'google') {
      setOtpVerified(true);
      if (!email) setEmail('ops@collector-org.demo');
    }
  }, [initialMethod]);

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
      setError(
        isAr
          ? 'أدخل رمز التحقق المكون من 6 أرقام (123456).'
          : 'Enter the 6-digit demo OTP code (123456).'
      );
    }
  };

  const validateStep1 = (): boolean => {
    if (orgName.trim().length < 2) {
      setError(isAr ? 'أدخل اسم شركة أو محل الجمع.' : 'Please enter the organisation name.');
      return false;
    }
    if (responsibleName.trim().length < 2) {
      setError(isAr ? 'أدخل اسم المسؤول عن الجهة.' : 'Please enter the responsible person name.');
      return false;
    }
    const norm = normalizeEgyptianMobile(mobile);
    if (!isValidEgyptianMobile(norm)) {
      setError(isAr ? 'أدخل رقم موبايل مصري صحيح (11 رقماً).' : 'Enter a valid 11-digit Egyptian mobile number.');
      return false;
    }
    if (!otpVerified) {
      setError(
        isAr
          ? 'يرجى تأكيد رقم الموبايل برمز التحقق التجريبي أولاً.'
          : 'Please confirm your mobile number using the demo OTP code first.'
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
          ? 'أدخل عنوان مقر الشركة أو المحل في مصر بالتفصيل.'
          : 'Please enter the full base address in Egypt.'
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
          ? 'كلمة المرور يجب أن لا تقل عن 8 أحرف وتحتوي على رمز خاص.'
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
      const res = await collectorApi.register({
        orgName: orgName.trim(),
        kind,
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
      navigate('/d/dashboard');
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 text-start">
      {/* Stepper */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { num: 1, label: isAr ? '1. بيانات الجهة' : '1. Org Info', icon: Building2 },
          { num: 2, label: isAr ? '2. مقر الجمع' : '2. Base Location', icon: MapPin },
          { num: 3, label: isAr ? '3. الدخول والأمان' : '3. Credentials', icon: KeyRound },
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
                    ? 'bg-[#FFD60A] text-[#12352C] border-[#0F5B4A]/20'
                    : 'bg-[#F3EAD8] dark:bg-[#0A4237] opacity-80 border-transparent'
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
          className="rounded-[10px] p-3 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#0F5B4A] text-xs font-bold text-[#12352C] dark:text-[#FFD60A]"
        >
          {error}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          {/* Strictly Company OR Shop */}
          <div>
            <p className="text-sm font-bold mb-2">
              {isAr ? 'اختر نوع جهة الجمع (للشركات والمحلات فقط) *' : 'Organisation type (Companies & Shops only) *'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setKind('company')}
                aria-pressed={kind === 'company'}
                className={`min-h-[68px] p-3.5 rounded-[14px] border-2 text-start flex items-center gap-3 cursor-pointer transition-colors ${
                  kind === 'company'
                    ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                    : 'bg-[#FBF6EA] dark:bg-[#0A4237] border-[#0F5B4A]/20'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0 ${
                    kind === 'company' ? 'bg-[#FFD60A] text-[#12352C]' : 'bg-[#0F5B4A]/12 text-[#0F5B4A] dark:text-[#FFD60A]'
                  }`}
                >
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-extrabold">{isAr ? 'شركة جمع وتدوير' : 'Collection Company'}</p>
                  <p className="text-[11px] opacity-85">
                    {isAr ? 'أسطول سيارات وسائقين لجمع المناطق' : 'Fleet of vehicles & drivers'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setKind('shop')}
                aria-pressed={kind === 'shop'}
                className={`min-h-[68px] p-3.5 rounded-[14px] border-2 text-start flex items-center gap-3 cursor-pointer transition-colors ${
                  kind === 'shop'
                    ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                    : 'bg-[#FBF6EA] dark:bg-[#0A4237] border-[#0F5B4A]/20'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0 ${
                    kind === 'shop' ? 'bg-[#FFD60A] text-[#12352C]' : 'bg-[#0F5B4A]/12 text-[#0F5B4A] dark:text-[#FFD60A]'
                  }`}
                >
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-extrabold">{isAr ? 'محل خامات وجمع' : 'Collection Shop'}</p>
                  <p className="text-[11px] opacity-85">
                    {isAr ? 'مخزن أو محل يجمع من الحي بسائقيه' : 'Local depot dispatching its own drivers'}
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="col-org-name" className="block text-sm font-bold mb-1.5">
                {isAr ? 'اسم الشركة أو المحل *' : 'Company / Shop name *'}
              </label>
              <input
                id="col-org-name"
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder={isAr ? 'مثال: شركة النيل للجمع والتدوير' : 'e.g. Nile Eco Collection Co.'}
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FBF6EA] dark:bg-[#0A4237] text-sm"
              />
            </div>

            <div>
              <label htmlFor="col-resp-name" className="block text-sm font-bold mb-1.5">
                {isAr ? 'اسم المسؤول *' : 'Responsible person *'}
              </label>
              <input
                id="col-resp-name"
                type="text"
                value={responsibleName}
                onChange={(e) => setResponsibleName(e.target.value)}
                placeholder={isAr ? 'مثال: م. خالد منصور' : 'e.g. Eng. Khaled Mansour'}
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FBF6EA] dark:bg-[#0A4237] text-sm"
              />
            </div>

            <div>
              <label htmlFor="col-cr" className="block text-sm font-bold mb-1.5">
                {isAr ? 'السجل التجاري (اختياري)' : 'Commercial register (optional)'}
              </label>
              <input
                id="col-cr"
                type="text"
                value={commercialRegister}
                onChange={(e) => setCommercialRegister(e.target.value)}
                placeholder="CR-CAI-88412"
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FBF6EA] dark:bg-[#0A4237] text-sm"
              />
            </div>

            <div>
              <label htmlFor="col-mobile" className="block text-sm font-bold mb-1.5">
                {isAr ? 'رقم الموبايل المصري *' : 'Egyptian mobile number *'}
              </label>
              <input
                id="col-mobile"
                type="tel"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value);
                  if (initialMethod !== 'google') setOtpVerified(false);
                }}
                placeholder="01012345678"
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FBF6EA] dark:bg-[#0A4237] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="col-email" className="block text-sm font-bold mb-1.5">
                {isAr ? 'البريد الإلكتروني (اختياري)' : 'Email address (optional)'}
              </label>
              <input
                id="col-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="dispatch@company.eg"
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FBF6EA] dark:bg-[#0A4237] text-sm"
              />
            </div>
          </div>

          {/* Simulated OTP box */}
          <div className="rounded-[12px] p-3.5 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#0F5B4A]/20 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <ShieldCheck className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                <span>
                  {otpVerified
                    ? isAr
                      ? 'تم تأكيد رقم الموبايل (رمز تجريبي)'
                      : 'Mobile confirmed (demo OTP)'
                    : isAr
                      ? 'تأكيد رقم الموبايل (رمز OTP تجريبي للعرض)'
                      : 'Mobile confirmation (simulated demo OTP)'}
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
                  className="num-ltr w-36 h-10 px-3 rounded-[8px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0D4D3F] text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  className="h-10 px-4 rounded-[8px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer"
                >
                  {isAr ? 'تأكيد الرمز' : 'Verify code'}
                </button>
                <span className="text-[11px] opacity-80">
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
            {isAr ? 'التالي: عنوان مقر الجمع' : 'Next: Base Location'}
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div>
            <label htmlFor="col-address" className="block text-sm font-bold mb-1.5">
              {isAr ? 'العنوان الكامل لمقر الشركة / المحل *' : 'Full company / shop base address *'}
            </label>
            <input
              id="col-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={isAr ? 'مثال: شارع اللاسلكي، المعادي، القاهرة' : 'e.g. Laselky St, Maadi, Cairo'}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FBF6EA] dark:bg-[#0A4237] text-sm"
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
              {isAr ? 'التالي: بيانات الدخول' : 'Next: Credentials'}
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="col-username" className="block text-sm font-bold mb-1.5">
              {isAr ? 'اسم المستخدم (إنجليزي فقط) *' : 'Username *'}
            </label>
            <input
              id="col-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="nile_collect_co"
              className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FBF6EA] dark:bg-[#0A4237] text-sm"
            />
            {usernameStatus === 'available' && (
              <p className="mt-1 text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isAr ? 'اسم المستخدم متاح' : 'Username available'}
              </p>
            )}
            {usernameStatus === 'taken' && (
              <p className="mt-1 text-xs font-bold text-[#12352C] dark:text-[#FFD60A]">
                {isAr ? 'اسم المستخدم محجوز بالفعل' : 'Username is already taken'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="col-pass" className="block text-sm font-bold mb-1.5">
                {isAr ? 'كلمة المرور *' : 'Password *'}
              </label>
              <div className="relative">
                <input
                  id="col-pass"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 px-3.5 pe-10 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FBF6EA] dark:bg-[#0A4237] text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 end-0 px-3 inline-flex items-center text-[#0F5B4A] dark:text-[#FFD60A] cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="col-pass2" className="block text-sm font-bold mb-1.5">
                {isAr ? 'تأكيد كلمة المرور *' : 'Confirm password *'}
              </label>
              <input
                id="col-pass2"
                type={showPass ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FBF6EA] dark:bg-[#0A4237] text-sm"
              />
            </div>
          </div>

          <p className="text-xs opacity-85">
            {isAr
              ? '0% عمولة على عمليات الجمع، والاشتراك الشهري لجهات الجمع 0 ج.م حالياً. عمولة 0.5% تطبق فقط عند السحب من المحفظة.'
              : '0% per-deal commission and 0 EGP monthly fee currently. Standard 0.5% fee applies only on wallet withdrawals.'}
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
                  ? 'جاري إنشاء حساب جهة الجمع...'
                  : 'Creating organisation account...'
                : isAr
                  ? 'إنشاء حساب جهة الجمع'
                  : 'Create Collector Org Account'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
