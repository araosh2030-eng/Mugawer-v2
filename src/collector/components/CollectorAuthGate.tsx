import React, { useState } from 'react';
import { Building2, Eye, EyeOff, LogIn, Truck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { citizenApi, getFriendlyApiError } from '../../citizen/api';
import { useCitizenAuth } from '../../citizen/CitizenAuthContext';
import { BrandLogo } from '../../components/BrandLogo';
import { Link } from '../../components/Link';
import { getCollectorCopy } from '../collectorI18n';

export function CollectorAuthGate() {
  const { lang, navigate } = useApp();
  const { setSessionFromAuth } = useCitizenAuth();
  const c = getCollectorCopy(lang);
  const isDev = import.meta.env.DEV;

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError(
        c.isAr
          ? 'أدخل اسم المستخدم أو رقم الموبايل وكلمة المرور.'
          : 'Enter your username or mobile number and password.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const method = identifier.includes('@') ? 'email' : 'phone';
      const res = await citizenApi.login({
        method,
        identifier: identifier.trim(),
        password,
      });
      setSessionFromAuth(res);
      if (res.user.role === 'collector_org') {
        navigate('/d/dashboard');
      } else if (res.user.role === 'business') {
        navigate('/c/dashboard');
      } else {
        navigate('/b/home');
      }
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0F5B4A] dark:bg-[#08382E] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[22px] bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] border border-[#0F5B4A]/25 dark:border-[#F3EAD8]/20 shadow-[0_18px_48px_rgba(10,66,55,0.4)] p-6 sm:p-8 text-start space-y-5">
        <div className="flex items-center justify-between gap-3">
          <BrandLogo variant="navbar" onDarkSurface={false} showWordmark={true} />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] bg-[#0F5B4A] text-[#FFD60A] text-xs font-extrabold">
            <Truck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{c.isAr ? 'شركات ومحلات الجمع' : 'Collectors'}</span>
          </span>
        </div>

        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
            {c.isAr ? 'تسجيل دخول جهة الجمع' : 'Collection Organisation Sign In'}
          </h1>
          <p className="text-sm opacity-80 mt-1">
            {c.isAr
              ? 'مخصص لشركات الجمع والتدوير ومحلات الخامات لإدارة المناطق والسائقين.'
              : 'Dedicated to recycling companies and collection shops managing areas and drivers.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[12px] p-3 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#0F5B4A] text-xs font-bold text-[#12352C] dark:text-[#FFD60A]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="col-login-id" className="block text-sm font-bold mb-1.5">
              {c.isAr ? 'اسم المستخدم أو رقم الموبايل' : 'Username or mobile number'}
            </label>
            <input
              id="col-login-id"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="green_fleet"
              className="num-ltr w-full h-12 px-3.5 rounded-[12px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
            />
          </div>

          <div>
            <label htmlFor="col-login-pass" className="block text-sm font-bold mb-1.5">
              {c.isAr ? 'كلمة المرور' : 'Password'}
            </label>
            <div className="relative">
              <input
                id="col-login-pass"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-12 px-3.5 pe-11 rounded-[12px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? c.isAr
                      ? 'إخفاء كلمة المرور'
                      : 'Hide password'
                    : c.isAr
                      ? 'إظهار كلمة المرور'
                      : 'Show password'
                }
                className="absolute inset-y-0 end-0 px-3 inline-flex items-center justify-center text-[#0F5B4A] dark:text-[#FFD60A] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-[14px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>
              {submitting
                ? c.isAr
                  ? 'جاري تسجيل الدخول...'
                  : 'Signing in...'
                : c.isAr
                  ? 'دخول لوحة الجمع'
                  : 'Sign In to Collector App'}
            </span>
          </button>
        </form>

        {isDev && (
          <div className="rounded-[14px] p-3.5 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#0F5B4A]/20 space-y-2">
            <p className="text-xs font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
              {c.isAr ? 'حسابات العرض التجريبي (للتطوير فقط):' : 'Demo accounts (dev only):'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setIdentifier('green_fleet');
                  setPassword('mugawer#col2026');
                }}
                className="h-10 px-2.5 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5 text-[#FFD60A]" />
                <span>{c.isAr ? 'شركة جمع' : 'Company Demo'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIdentifier('maadi_scrap_shop');
                  setPassword('mugawer#col2026');
                }}
                className="h-10 px-2.5 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5 text-[#FFD60A]" />
                <span>{c.isAr ? 'محل خامات' : 'Shop Demo'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-[#0F5B4A]/15 flex items-center justify-between text-xs font-bold">
          <Link to="/register?role=collector" className="text-[#0F5B4A] dark:text-[#FFD60A] underline">
            {c.isAr ? 'تسجيل شركة أو محل جمع جديد' : 'Register a new company or shop'}
          </Link>
          <Link to="/" className="opacity-80 hover:opacity-100 underline">
            {c.backToSite}
          </Link>
        </div>
      </div>
    </div>
  );
}
