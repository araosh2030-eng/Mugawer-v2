import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Mail, Moon, Phone, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useCitizenAuth } from './CitizenAuthContext';
import { getCitizenCopy } from './citizenI18n';
import { citizenApi } from './api';
import { BrandLogo } from '../components/BrandLogo';
import { CitizenShell } from './components/CitizenShell';
import { CitizenRegisterWizard } from './components/CitizenRegisterWizard';
import { CitizenHomePage } from './pages/CitizenHomePage';
import { SellRequestPage } from './pages/SellRequestPage';
import { CategoriesPage, OffersPage } from './pages/CategoriesAndOffersPages';
import { OrderHistoryPage } from './pages/OrderHistoryPage';
import { StoreBrowsePage } from './pages/StoreBrowsePage';
import { MyListingsPage, NewListingPage, StoreCartPage } from './pages/StoreManagePages';
import { StoreChatPage } from './pages/StoreChatPage';
import { PointsPage, WalletPage } from './pages/WalletAndPointsPages';
import { AccountPage, SupportPage } from './pages/AccountAndSupportPages';
import { PageErrorBoundary } from '../components/PageErrorBoundary';
import { getFriendlyApiError } from './api';

function CitizenAuthGate({ initialMode }: { initialMode: 'login' | 'register' }) {
  const { lang, dir, toggleLang, theme, toggleTheme, searchParams, navigate } = useApp();
  const { setSessionFromAuth } = useCitizenAuth();
  const c = getCitizenCopy(lang);
  const isDark = theme === 'dark';

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [loginMethod, setLoginMethod] = useState<'phone' | 'email'>('phone');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const methodParam = searchParams.get('method');
  const regMethod =
    methodParam === 'email' || methodParam === 'google' ? methodParam : 'phone';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError(
        lang === 'ar'
          ? 'أدخل رقم الموبايل/الإيميل وكلمة المرور.'
          : 'Enter your phone/email and password.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await citizenApi.login({
        method: loginMethod,
        identifier: identifier.trim(),
        password,
      });
      setSessionFromAuth(res);
      navigate(res.user.role === 'business' ? '/c/dashboard' : '/b/home');
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  return (
    <div
      dir={dir}
      className="min-h-screen w-full bg-[#0F5B4A] dark:bg-[#08382E] text-[#F3EAD8] flex flex-col overflow-x-clip"
    >
      {/* Top Utility Strip */}
      <div className="max-w-[960px] w-full mx-auto px-4 pt-5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F3EAD8]/90 hover:text-[#FFD60A] cursor-pointer"
        >
          <BackIcon className="w-4 h-4" />
          <span>{c.backToSite}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="h-8 px-3 rounded-[8px] bg-[#0A4237] text-[#F3EAD8] text-xs font-bold border border-[#F3EAD8]/20 cursor-pointer"
          >
            {lang === 'ar' ? 'EN' : 'عربي'}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="h-8 w-8 rounded-[8px] bg-[#0A4237] text-[#FFD60A] border border-[#F3EAD8]/20 inline-flex items-center justify-center cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Centered Card */}
      <div className="flex-1 flex items-center justify-center p-4 py-8">
        <div className="w-full max-w-xl rounded-[16px] bg-white dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 shadow-2xl p-6 sm:p-8 space-y-5 text-start">
          <div className="flex items-center justify-between gap-3">
            <BrandLogo
              variant="navbar"
              onDarkSurface={isDark}
              showWordmark={true}
              showTagline={false}
              wordmarkTone={isDark ? 'cream' : 'ink'}
            />
            <div className="inline-flex p-1 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`px-3 py-1.5 rounded-[8px] cursor-pointer ${
                  mode === 'login' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
                }`}
              >
                {lang === 'ar' ? 'دخول' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`px-3 py-1.5 rounded-[8px] cursor-pointer ${
                  mode === 'register' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
                }`}
              >
                {lang === 'ar' ? 'حساب جديد' : 'Register'}
              </button>
            </div>
          </div>

          {mode === 'login' ? (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-extrabold">{c.auth.citizenAppHeading}</h1>
                <p className="text-xs opacity-80 mt-1">{c.auth.citizenAppSub}</p>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237]">
                <button
                  type="button"
                  onClick={() => setLoginMethod('phone')}
                  className={`h-9 rounded-[8px] inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer ${
                    loginMethod === 'phone' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'الموبايل / اسم المستخدم' : 'Phone / Username'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLoginMethod('email')}
                  className={`h-9 rounded-[8px] inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer ${
                    loginMethod === 'email' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}</span>
                </button>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-[10px] p-3 bg-red-50 dark:bg-[#0A4237] border border-red-300 dark:border-[#FFD60A] text-xs font-bold text-red-700 dark:text-[#FFD60A]"
                >
                  {error}
                </p>
              )}

              <form onSubmit={handleLogin} className="space-y-3.5">
                <div>
                  <label htmlFor="b-login-id" className="block text-xs font-bold mb-1">
                    {loginMethod === 'phone'
                      ? lang === 'ar'
                        ? 'رقم الموبايل أو اسم المستخدم'
                        : 'Mobile number or username'
                      : c.auth.emailRequired}
                  </label>
                  <input
                    id="b-login-id"
                    type={loginMethod === 'email' ? 'email' : 'text'}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={loginMethod === 'phone' ? '01012345678' : 'name@example.com'}
                    className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="b-login-pass" className="block text-xs font-bold mb-1">
                    {c.auth.passwordLabel}
                  </label>
                  <div className="relative">
                    <input
                      id="b-login-pass"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 ps-3.5 pe-11 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? lang === 'ar'
                            ? 'إخفاء كلمة المرور'
                            : 'Hide password'
                          : lang === 'ar'
                            ? 'إظهار كلمة المرور'
                            : 'Show password'
                      }
                      aria-pressed={showPassword}
                      className="absolute end-1.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-[8px] inline-flex items-center justify-center text-[#12352C]/70 dark:text-[#F3EAD8]/80 hover:text-[#0F5B4A] dark:hover:text-[#FFD60A] hover:bg-[#12352C]/5 dark:hover:bg-[#F3EAD8]/10 transition-colors cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {busy ? c.loading : lang === 'ar' ? 'دخول لتطبيق المواطنين' : 'Enter Citizens App'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  navigate('/b/register?method=google');
                }}
                className="w-full h-10 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/50 dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
              >
                {lang === 'ar' ? 'المتابعة بحساب Google' : 'Continue with Google'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <h1 className="text-xl font-extrabold">{c.auth.registerTitle}</h1>
                <p className="text-xs opacity-80 mt-1">{c.auth.registerSub}</p>
              </div>
              <CitizenRegisterWizard initialMethod={regMethod} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CitizenApp() {
  const { path, lang, dir, navigate } = useApp();
  const { user, loading, logout } = useCitizenAuth();
  const c = getCitizenCopy(lang);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0F5B4A] text-[#F3EAD8] flex items-center justify-center text-sm font-bold">
        {c.loading}
      </div>
    );
  }

  if (!user) {
    return (
      <PageErrorBoundary lang={lang} resetKey={path}>
        <CitizenAuthGate initialMode={path === '/b/register' ? 'register' : 'login'} />
      </PageErrorBoundary>
    );
  }

  if (user.role === 'business') {
    return (
      <div
        dir={dir}
        className="min-h-screen bg-[#0F5B4A] text-[#F3EAD8] flex items-center justify-center p-4"
      >
        <div className="max-w-md w-full rounded-[18px] bg-white dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] p-6 space-y-4 text-center shadow-2xl">
          <h1 className="text-lg font-extrabold">
            {lang === 'ar' ? 'أنت مسجّل الدخول بحساب نشاط تجاري' : 'Signed in as a Business Account'}
          </h1>
          <p className="text-sm opacity-80">
            {lang === 'ar'
              ? 'هذا القسم مخصص لحسابات المواطنين. يمكنك فتح تطبيق المطاعم والمحلات مباشرة أو تسجيل الخروج.'
              : 'This section is for Citizens accounts. Open the Restaurants & Shops app or sign out.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => navigate('/c/dashboard')}
              className="h-10 px-4 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
            >
              {lang === 'ar' ? 'فتح تطبيق المطاعم والمحلات' : 'Open Business App'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/b/login');
              }}
              className="h-10 px-4 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
            >
              {lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const normalizedPath = path === '/b' || path === '/b/' || path === '/b/login' || path === '/b/register'
    ? '/b/home'
    : path;

  const renderCitizenPage = () => {
    switch (normalizedPath) {
      case '/b/home':
        return <CitizenHomePage />;
      case '/b/sell':
        return <SellRequestPage />;
      case '/b/store':
        return <StoreBrowsePage />;
      case '/b/store/new':
        return <NewListingPage />;
      case '/b/store/my-listings':
        return <MyListingsPage />;
      case '/b/store/chat':
        return <StoreChatPage />;
      case '/b/store/cart':
        return <StoreCartPage />;
      case '/b/categories':
        return <CategoriesPage />;
      case '/b/offers':
        return <OffersPage />;
      case '/b/orders':
        return <OrderHistoryPage />;
      case '/b/wallet':
        return <WalletPage />;
      case '/b/points':
        return <PointsPage />;
      case '/b/account':
        return <AccountPage />;
      case '/b/support':
        return <SupportPage />;
      default:
        return <CitizenHomePage />;
    }
  };

  return (
    <CitizenShell activePath={normalizedPath}>
      <PageErrorBoundary lang={lang} resetKey={normalizedPath}>
        {renderCitizenPage()}
      </PageErrorBoundary>
    </CitizenShell>
  );
}
