import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCitizenCopy } from '../citizenI18n';
import { citizenApi } from '../api';
import { useCitizenAuth } from '../CitizenAuthContext';
import { MapPinPreview } from './MapPinPreview';
import {
  isValidEgyptianMobile,
  isValidUsername,
  validateStrongPassword,
} from '../../lib/citizenRules';
import { SERVICE_AREA_UNAVAILABLE_MESSAGE } from '../../config/serviceAreas';

interface CitizenRegisterWizardProps {
  initialMethod?: 'phone' | 'email' | 'google';
  onSuccessNavigate?: () => void;
}

export function CitizenRegisterWizard({
  initialMethod = 'phone',
  onSuccessNavigate,
}: CitizenRegisterWizardProps) {
  const { lang, navigate, searchParams } = useApp();
  const c = getCitizenCopy(lang);
  const { setSessionFromAuth } = useCitizenAuth();

  const refUsername = (searchParams.get('ref') ?? '').trim();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Ordered fields matching Section 1:
  // 1) First name + Second name, 2) Egyptian mobile (always required), 3) Location (GPS + manual + map pin),
  // 4) Unique username (live checked), 5) Password entered twice (min 8 + symbol)
  const [firstName, setFirstName] = useState('');
  const [secondName, setSecondName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');

  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [governorate, setGovernorate] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [serviceAreaAllowed, setServiceAreaAllowed] = useState(true);

  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'invalid' | 'checking' | 'available' | 'taken'
  >('idle');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [stepError, setStepError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pwdEval = validateStrongPassword(password);

  // Live username availability check
  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidUsername(trimmed)) {
      setUsernameStatus('invalid');
      return;
    }
    setUsernameStatus('checking');
    const timer = window.setTimeout(() => {
      citizenApi
        .checkUsername(trimmed)
        .then((res) => {
          setUsernameStatus(res.available ? 'available' : 'taken');
        })
        .catch(() => {
          setUsernameStatus('idle');
        });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [username]);

  const handleNextFromStep1 = () => {
    setStepError(null);
    if (firstName.trim().length < 2 || secondName.trim().length < 2) {
      setStepError(
        lang === 'ar'
          ? 'اكتب الاسم الأول والاسم الثاني (حرفين على الأقل لكل اسم).'
          : 'Please enter both your first name and second name (min 2 characters each).'
      );
      return;
    }
    if (!isValidEgyptianMobile(mobile)) {
      setStepError(
        lang === 'ar'
          ? 'اكتب رقم موبايل مصري صحيح (11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015).'
          : 'Please enter a valid Egyptian mobile number (010/011/012/015 + 8 digits).'
      );
      return;
    }
    if (
      (initialMethod === 'email' || email.trim().length > 0) &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      setStepError(
        lang === 'ar' ? 'صيغة البريد الإلكتروني غير صحيحة.' : 'Please enter a valid email address.'
      );
      return;
    }
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    setStepError(null);
    if (address.trim().length < 4) {
      setStepError(
        lang === 'ar'
          ? 'اكتب عنوان الاستلام أو استخدم زر تحديد الموقع (GPS).'
          : 'Please enter your pickup address or use the GPS button.'
      );
      return;
    }
    if (!serviceAreaAllowed) {
      setStepError(SERVICE_AREA_UNAVAILABLE_MESSAGE[lang]);
      return;
    }
    setStep(3);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);

    if (!isValidUsername(username)) {
      setStepError(c.auth.usernameInvalid);
      return;
    }
    if (usernameStatus === 'taken') {
      setStepError(c.auth.usernameTaken);
      return;
    }
    if (!pwdEval.valid) {
      setStepError(
        lang === 'ar'
          ? 'كلمة المرور لازم تكون 8 حروف على الأقل وتحتوي على رمز مثل ! @ # $ %'
          : 'Password must be at least 8 characters and include at least one symbol.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setStepError(c.auth.passwordMismatch);
      return;
    }

    setSubmitting(true);
    try {
      const res = await citizenApi.register({
        firstName: firstName.trim(),
        secondName: secondName.trim(),
        mobile: mobile.trim(),
        email: email.trim() || undefined,
        username: username.trim(),
        password,
        confirmPassword,
        address: address.trim(),
        lat,
        lng,
        governorate: governorate || undefined,
        countryCode: countryCode || undefined,
        language: lang,
        ref: refUsername || undefined,
      });
      setSessionFromAuth(res);
      if (onSuccessNavigate) {
        onSuccessNavigate();
      } else {
        navigate('/b/home');
      }
    } catch (err: unknown) {
      setStepError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const strengthColor =
    pwdEval.strength === 'strong'
      ? 'bg-[#0F5B4A]'
      : pwdEval.strength === 'good'
        ? 'bg-emerald-600'
        : pwdEval.strength === 'fair'
          ? 'bg-amber-500'
          : 'bg-red-500';

  const stepsMeta = [
    { num: 1 as const, label: c.auth.step1 },
    { num: 2 as const, label: c.auth.step2 },
    { num: 3 as const, label: c.auth.step3 },
  ];

  return (
    <div className="space-y-5 text-start">
      {initialMethod === 'google' && (
        <div className="rounded-[10px] p-3 bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-semibold text-[#0F5B4A] dark:text-[#FFD60A]">
          {c.auth.googleQuickNote}
        </div>
      )}

      {refUsername && (
        <div className="rounded-[10px] p-3 bg-[#0F5B4A] text-[#F3EAD8] text-xs font-semibold flex items-center justify-between gap-2">
          <span>
            {lang === 'ar'
              ? `تمت دعوتك عبر @${refUsername} — سجل الآن!`
              : `Invited by @${refUsername} — complete your registration!`}
          </span>
        </div>
      )}

      {/* Multi-step Progress Indicator */}
      <div className="grid grid-cols-3 gap-2">
        {stepsMeta.map((s) => {
          const isCurrent = step === s.num;
          const isDone = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num < step) setStep(s.num);
              }}
              className={`p-2.5 rounded-[10px] border text-start transition-colors ${
                isCurrent
                  ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                  : isDone
                    ? 'bg-[#F3EAD8] dark:bg-[#0A4237] text-[#0F5B4A] dark:text-[#FFD60A] border-[#0F5B4A]/30 cursor-pointer'
                    : 'bg-transparent border-[#12352C]/15 dark:border-[#F3EAD8]/20 opacity-65'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <span className="num-ltr w-5 h-5 rounded-full bg-[#FFD60A] text-[#12352C] inline-flex items-center justify-center text-[11px] font-extrabold shrink-0">
                  {isDone ? <Check className="w-3 h-3" /> : s.num}
                </span>
                <span className="truncate">{s.label}</span>
              </div>
            </button>
          );
        })}
      </div>

      {stepError && (
        <div
          role="alert"
          className="rounded-[10px] p-3 bg-red-50 dark:bg-[#0A4237] border border-red-200 dark:border-[#FFD60A]/50 text-xs font-semibold text-red-700 dark:text-[#FFD60A]"
        >
          {stepError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* STEP 1: First Name, Second Name, Mobile (always required), optional Email */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="cit-first-name" className="block text-sm font-semibold mb-1.5">
                  {c.auth.firstName} *
                </label>
                <input
                  id="cit-first-name"
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: أحمد' : 'e.g. Ahmed'}
                  className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
                />
              </div>

              <div>
                <label htmlFor="cit-second-name" className="block text-sm font-semibold mb-1.5">
                  {c.auth.secondName} *
                </label>
                <input
                  id="cit-second-name"
                  type="text"
                  value={secondName}
                  onChange={(e) => setSecondName(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: محمود' : 'e.g. Mahmoud'}
                  className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cit-mobile" className="block text-sm font-semibold mb-1.5">
                {c.auth.mobile} *
              </label>
              <input
                id="cit-mobile"
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="01012345678"
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
              />
              <p className="text-xs opacity-75 mt-1">{c.auth.mobileHint}</p>
            </div>

            <div>
              <label htmlFor="cit-email" className="block text-sm font-semibold mb-1.5">
                {initialMethod === 'email' ? `${c.auth.emailRequired} *` : c.auth.emailOptional}
              </label>
              <input
                id="cit-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
              />
            </div>

            <button
              type="button"
              onClick={handleNextFromStep1}
              className="w-full h-12 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer"
            >
              {c.auth.nextStep}
            </button>
          </div>
        )}

        {/* STEP 2: Location (GPS + manual address + map pin preview) */}
        {step === 2 && (
          <div className="space-y-4">
            <MapPinPreview
              address={address}
              lat={lat}
              lng={lng}
              onChange={(next) => {
                setAddress(next.address);
                setLat(next.lat);
                setLng(next.lng);
                if (next.governorate !== undefined) setGovernorate(next.governorate);
                if (next.countryCode !== undefined) setCountryCode(next.countryCode);
                if (next.serviceAreaAllowed !== undefined) {
                  setServiceAreaAllowed(next.serviceAreaAllowed);
                }
              }}
              inputId="cit-reg-address"
            />

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setStepError(null);
                  setStep(1);
                }}
                className="px-5 h-12 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-bold cursor-pointer"
              >
                {c.auth.prevStep}
              </button>
              <button
                type="button"
                disabled={!serviceAreaAllowed}
                onClick={handleNextFromStep2}
                className="flex-1 h-12 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                {c.auth.nextStep}
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Unique Username (live checked) + Password twice + strength meter */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="cit-username" className="block text-sm font-semibold mb-1.5">
                {c.auth.usernameLabel} *
              </label>
              <div className="relative">
                <input
                  id="cit-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={c.auth.usernamePlaceholder}
                  autoComplete="username"
                  className="num-ltr w-full h-11 px-3.5 pe-10 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
                />
                <span className="absolute top-1/2 -translate-y-1/2 end-3">
                  {usernameStatus === 'checking' && (
                    <Loader2 className="w-4 h-4 animate-spin text-[#0F5B4A] dark:text-[#FFD60A]" />
                  )}
                  {usernameStatus === 'available' && (
                    <CheckCircle2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                  )}
                  {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                    <X className="w-4 h-4 text-red-600 dark:text-red-400" />
                  )}
                </span>
              </div>
              {usernameStatus === 'checking' && (
                <p className="text-xs opacity-75 mt-1">{c.auth.usernameChecking}</p>
              )}
              {usernameStatus === 'available' && (
                <p className="text-xs font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-1">
                  {c.auth.usernameAvailable}
                </p>
              )}
              {usernameStatus === 'taken' && (
                <p className="text-xs font-semibold text-red-600 dark:text-[#FFD60A] mt-1">
                  {c.auth.usernameTaken}
                </p>
              )}
              {usernameStatus === 'invalid' && (
                <p className="text-xs opacity-80 mt-1">{c.auth.usernameInvalid}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="cit-password" className="block text-sm font-semibold mb-1.5">
                  {c.auth.passwordLabel} *
                </label>
                <div className="relative">
                  <input
                    id="cit-password"
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    className="w-full h-11 px-3.5 pe-10 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((p) => !p)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 -translate-y-1/2 end-3 opacity-70 cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="cit-confirm-password" className="block text-sm font-semibold mb-1.5">
                  {c.auth.confirmPasswordLabel} *
                </label>
                <input
                  id="cit-confirm-password"
                  type={showPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
                />
              </div>
            </div>

            {/* Password Strength Meter & Clear Requirements */}
            <div className="rounded-[10px] p-3 bg-[#F3EAD8]/55 dark:bg-[#0A4237] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                  <span>{c.auth.strength[pwdEval.strength]}</span>
                </span>
                <div className="flex gap-1 w-28">
                  {[1, 2, 3, 4].map((lvl) => (
                    <span
                      key={lvl}
                      className={`h-1.5 flex-1 rounded-full ${
                        pwdEval.score >= lvl ? strengthColor : 'bg-[#12352C]/15 dark:bg-[#F3EAD8]/20'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span
                  className={
                    pwdEval.hasMinLength
                      ? 'text-[#0F5B4A] dark:text-[#FFD60A] font-semibold'
                      : 'opacity-75'
                  }
                >
                  {pwdEval.hasMinLength ? '✓' : '•'} {c.auth.passwordRuleLen}
                </span>
                <span
                  className={
                    pwdEval.hasSymbol
                      ? 'text-[#0F5B4A] dark:text-[#FFD60A] font-semibold'
                      : 'opacity-75'
                  }
                >
                  {pwdEval.hasSymbol ? '✓' : '•'} {c.auth.passwordRuleSym}
                </span>
              </div>
              <p className="opacity-70">{c.auth.passwordNoCaseNote}</p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setStepError(null);
                  setStep(2);
                }}
                className="px-5 h-12 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-bold cursor-pointer"
              >
                {c.auth.prevStep}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 h-12 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-60"
              >
                {submitting ? c.loading : c.auth.createAccount}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
