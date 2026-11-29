import React, { useState } from 'react';
import { CheckCircle2, Mail, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { validateEmail } from '../utils/calculations';
import { BrandLogo } from '../components/BrandLogo';
import { Link } from '../components/Link';
import { SectionTransition } from '../components/SectionTransition';
import { MotionCard } from '../components/MotionPrimitives';
import { citizenApi } from '../citizen/api';
import { useCitizenAuth } from '../citizen/CitizenAuthContext';

export function LoginPage() {
  const { t, lang, theme, navigate } = useApp();
  const { user, setSessionFromAuth } = useCitizenAuth();
  const isDark = theme === 'dark';
  const [tab, setTab] = useState<'phone' | 'email'>('phone');

  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    const nextErrors: string[] = [];

    if (tab === 'phone') {
      if (phone.trim().length < 3) nextErrors.push('phone');
    } else {
      if (!validateEmail(email)) nextErrors.push('email');
    }
    if (password.length < 6) nextErrors.push('password');

    setErrors(nextErrors);
    if (nextErrors.length > 0) return;

    setSubmitting(true);
    try {
      const identifier = tab === 'phone' ? phone.trim() : email.trim();
      const res = await citizenApi.login({
        method: tab,
        identifier,
        password,
      });
      setSessionFromAuth(res);
      navigate(
        res.user.role === 'collector_org'
          ? '/d/dashboard'
          : res.user.role === 'business'
            ? '/c/dashboard'
            : '/b/home'
      );
    } catch (err: unknown) {
      setServerError(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'بيانات الدخول غير صحيحة.'
            : 'Invalid login credentials.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleCitizenEntry = () => {
    navigate('/register?role=citizen&method=google');
  };

  return (
    <div>
      <section className="min-h-[82vh] bg-[#0F5B4A] dark:bg-[#0A4237] text-[#F3EAD8] pt-28 sm:pt-32 pb-12">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Desktop Brand Side Panel — swaps PNG cleanly without any tile */}
            <MotionCard
              as="div"
              staggerIndex={0}
              className="hidden lg:flex lg:col-span-5 rounded-lg p-8 bg-secondary dark:bg-dark-surface text-ink dark:text-secondary border border-transparent dark:border-secondary/15 flex-col items-center justify-center text-start space-y-6"
            >
              <BrandLogo
                variant="hero-block"
                onDarkSurface={isDark}
                showWordmark={true}
                showTagline={true}
                wordmarkTone={isDark ? 'cream' : 'ink'}
              />
              <p className="text-base text-ink/85 dark:text-secondary/90 max-w-xs leading-relaxed">
                {t.footer.summary}
              </p>
            </MotionCard>

            {/* Login Form Card */}
            <MotionCard
              as="div"
              staggerIndex={1}
              interactive={false}
              float={false}
              className="lg:col-span-7 rounded-lg p-6 sm:p-8 bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/10 dark:border-secondary/15 text-start"
            >
              {/* Mobile standard 512px logo — bare, zero tile */}
              <div className="lg:hidden mb-5">
                <BrandLogo
                  variant="navbar"
                  onDarkSurface={isDark}
                  showWordmark={true}
                  showTagline={false}
                  wordmarkTone={isDark ? 'cream' : 'ink'}
                />
              </div>

              {user && (
                <div className="rounded-[10px] p-4 bg-[#F3EAD8] dark:bg-[#0A4237] mb-6 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <CheckCircle2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                    <span>
                      {lang === 'ar'
                        ? `مسجّل الدخول باسم ${user.firstName} ${user.secondName}`
                        : `Signed in as ${user.firstName} ${user.secondName}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        user.role === 'collector_org'
                          ? '/d/dashboard'
                          : user.role === 'business'
                            ? '/c/dashboard'
                            : '/b/home'
                      )
                    }
                    className="px-4 py-2 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer"
                  >
                    {user.role === 'collector_org'
                      ? lang === 'ar'
                        ? 'فتح تطبيق جهات الجمع'
                        : 'Open Collectors App'
                      : user.role === 'business'
                        ? lang === 'ar'
                          ? 'فتح تطبيق الأعمال'
                          : 'Open Business App'
                        : lang === 'ar'
                          ? 'فتح تطبيق المواطنين'
                          : 'Open Citizens App'}
                  </button>
                </div>
              )}

              <h1 className="type-h1 mb-2">{t.auth.loginHeading}</h1>
              <p className="text-base text-[#12352C]/85 dark:text-[#F3EAD8]/85 mb-6">
                {t.auth.loginSubheading}
              </p>

              {/* Method Switch Tabs */}
              <div
                role="tablist"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] mb-6"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'phone'}
                  onClick={() => {
                    setTab('phone');
                    setErrors([]);
                    setServerError(null);
                  }}
                  className={`h-10 rounded-[8px] inline-flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer transition-colors ${
                    tab === 'phone'
                      ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                      : 'text-[#12352C] dark:text-[#F3EAD8]/90'
                  }`}
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                  <span>{t.auth.tabPhone}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'email'}
                  onClick={() => {
                    setTab('email');
                    setErrors([]);
                    setServerError(null);
                  }}
                  className={`h-10 rounded-[8px] inline-flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer transition-colors ${
                    tab === 'email'
                      ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                      : 'text-[#12352C] dark:text-[#F3EAD8]/90'
                  }`}
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  <span>{t.auth.tabEmail}</span>
                </button>
              </div>

              {serverError && (
                <p
                  role="alert"
                  className="mb-4 rounded-[8px] p-3 bg-red-50 dark:bg-[#0A4237] border border-red-200 dark:border-[#FFD60A] text-sm font-semibold text-red-700 dark:text-[#FFD60A]"
                >
                  {serverError}
                </p>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {tab === 'phone' ? (
                  <div>
                    <label htmlFor="login-phone" className="block text-sm font-semibold mb-1.5">
                      {lang === 'ar' ? 'رقم الموبايل أو اسم المستخدم' : 'Phone number or username'}
                    </label>
                    <input
                      id="login-phone"
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t.auth.phonePlaceholder}
                      aria-invalid={errors.includes('phone')}
                      className="num-ltr w-full h-12 px-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                    />
                    {errors.includes('phone') && (
                      <p role="alert" className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-1">
                        {t.auth.errors.phone}
                      </p>
                    )}
                  </div>
                ) : (
                  <div>
                    <label htmlFor="login-email" className="block text-sm font-semibold mb-1.5">
                      {t.auth.emailLabel}
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t.auth.emailPlaceholder}
                      aria-invalid={errors.includes('email')}
                      className="num-ltr w-full h-12 px-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                    />
                    {errors.includes('email') && (
                      <p role="alert" className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-1">
                        {t.auth.errors.email}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="login-password" className="block text-sm font-semibold mb-1.5">
                    {t.auth.passwordLabel}
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.auth.passwordPlaceholder}
                    aria-invalid={errors.includes('password')}
                    className="w-full h-12 px-3.5 rounded-[8px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-base"
                  />
                  {errors.includes('password') && (
                    <p role="alert" className="text-sm font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-1">
                      {t.auth.errors.password}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-interactive w-full h-12 rounded-md bg-accent hover:bg-accent-hover text-ink text-base font-bold cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (lang === 'ar' ? 'جاري الدخول...' : 'Signing in...') : t.auth.loginSubmit}
                </button>
              </form>

              {/* Divider + Google */}
              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-ink/15 dark:bg-secondary/15" />
                <span className="text-sm text-ink/85 dark:text-secondary/85">
                  {t.auth.orContinueWith}
                </span>
                <span className="h-px flex-1 bg-ink/15 dark:bg-secondary/15" />
              </div>

              <button
                type="button"
                onClick={handleGoogleCitizenEntry}
                className="btn-interactive w-full h-12 rounded-md border border-ink/25 dark:border-secondary/30 bg-secondary/60 dark:bg-emerald-deep hover:bg-secondary dark:hover:bg-emerald-tint text-base font-semibold cursor-pointer"
              >
                {t.auth.googleCta}
              </button>

              <p className="mt-6 text-base text-start text-ink/85 dark:text-secondary/90">
                {t.auth.noAccountPrompt}{' '}
                <Link to="/register?role=citizen" className="font-bold text-primary dark:text-accent underline">
                  {t.auth.goToRegister}
                </Link>
              </p>
            </MotionCard>
          </div>
        </div>
      </section>

      <SectionTransition from="emerald" to="footer" variant={0} />
    </div>
  );
}
