import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Eye, EyeOff, Mail, Moon, Phone, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useCitizenAuth } from '../citizen/CitizenAuthContext';
import { citizenApi, getFriendlyApiError } from '../citizen/api';
import { BrandLogo } from '../components/BrandLogo';
import { PageErrorBoundary } from '../components/PageErrorBoundary';
import { BusinessProvider } from './BusinessContext';
import { getBusinessCopy } from './businessI18n';
import { BusinessShell } from './components/BusinessShell';
import { BusinessRegisterWizard } from './components/BusinessRegisterWizard';
import { BusinessDashboardPage } from './pages/BusinessDashboardPage';
import { NewDisposalRequestPage } from './pages/NewDisposalRequestPage';
import { RequestsListPage } from './pages/RequestsListPage';
import { RequestDetailPage } from './pages/RequestDetailPage';
import { SchedulePage } from './pages/SchedulePage';
import { InvoiceDetailPage, InvoicesListPage } from './pages/InvoicesPages';
import { MonthlyReportPage } from './pages/MonthlyReportPage';
import { BranchesPage } from './pages/BranchesPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { BusinessWalletPage } from './pages/BusinessWalletPage';
import {
  BusinessAccountPage,
  BusinessSupportPage,
} from './pages/BusinessAccountSupportPages';

function BusinessAuthGate({ initialMode }: { initialMode: 'login' | 'register' }) {
  const { lang, dir, toggleLang, theme, toggleTheme, searchParams, navigate } = useApp();
  const { setSessionFromAuth } = useCitizenAuth();
  const c = getBusinessCopy(lang);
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
        c.isAr
          ? 'أدخل رقم الموبايل أو اسم المستخدم وكلمة المرور.'
          : 'Enter your phone/username and password.'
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
    } catch (err) {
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

      <div className="flex-1 flex items-center justify-center p-4 py-8">
        <div className="w-full max-w-xl rounded-[18px] bg-white dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 shadow-2xl p-6 sm:p-8 space-y-5 text-start">
          <div className="flex flex-wrap items-center justify-between gap-3">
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
                {c.isAr ? 'دخول' : 'Sign In'}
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
                {c.isAr ? 'تسجيل نشاط' : 'Register'}
              </button>
            </div>
          </div>

          {mode === 'login' ? (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-extrabold">{c.appTitle}</h1>
                <p className="text-xs opacity-80 mt-1">
                  {c.isAr
                    ? 'سجّل الدخول لإدارة طلبات التصريف، الجداول الدورية، الفواتير والفروع.'
                    : 'Sign in to manage disposal requests, recurring schedules, invoices, and branches.'}
                </p>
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
                  <span>{c.isAr ? 'الموبايل / اسم المستخدم' : 'Phone / Username'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLoginMethod('email')}
                  className={`h-9 rounded-[8px] inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer ${
                    loginMethod === 'email' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{c.isAr ? 'البريد الإلكتروني' : 'Email'}</span>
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
                  <label htmlFor="c-login-id" className="block text-xs font-bold mb-1">
                    {loginMethod === 'phone'
                      ? c.isAr
                        ? 'رقم الموبايل أو اسم المستخدم'
                        : 'Mobile number or username'
                      : c.isAr
                        ? 'البريد الإلكتروني'
                        : 'Email address'}
                  </label>
                  <input
                    id="c-login-id"
                    type={loginMethod === 'email' ? 'email' : 'text'}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={loginMethod === 'phone' ? 'nile_grill / 010...' : 'owner@restaurant.com'}
                    className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="c-login-pass" className="block text-xs font-bold mb-1">
                    {c.isAr ? 'كلمة المرور' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="c-login-pass"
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
                          ? c.isAr
                            ? 'إخفاء كلمة المرور'
                            : 'Hide password'
                          : c.isAr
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
                  {busy ? c.loading : c.isAr ? 'دخول لتطبيق المطاعم والمحلات' : 'Enter Business App'}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <h1 className="text-xl font-extrabold">
                  {c.isAr ? 'سجّل مطعمك أو محلك في مُجاور' : 'Register Your Restaurant or Shop'}
                </h1>
                <p className="text-xs opacity-80 mt-1">
                  {c.isAr
                    ? 'أول طلب تصريف مجاناً بالكامل — ابدأ في أقل من دقيقتين.'
                    : 'Your first disposal request is 100% free — get started in under 2 minutes.'}
                </p>
              </div>
              <BusinessRegisterWizard initialMethod={regMethod} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function BusinessRoleBlockedView() {
  const { lang, dir, navigate } = useApp();
  const { logout } = useCitizenAuth();
  const c = getBusinessCopy(lang);

  return (
    <div
      dir={dir}
      className="min-h-screen bg-[#0F5B4A] text-[#F3EAD8] flex items-center justify-center p-4"
    >
      <div className="max-w-md w-full rounded-[18px] bg-white dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] p-6 space-y-4 text-center shadow-2xl">
        <div className="w-12 h-12 rounded-[14px] bg-[#F3EAD8] dark:bg-[#0A4237] text-[#0F5B4A] dark:text-[#FFD60A] flex items-center justify-center mx-auto">
          <Building2 className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-extrabold">
          {c.isAr ? 'هذا القسم مخصص لحسابات المطاعم والمحلات' : 'Restaurants & Shops Accounts Only'}
        </h1>
        <p className="text-sm opacity-80">
          {c.isAr
            ? 'أنت مسجّل الدخول حالياً بحساب مواطن. يمكنك الرجوع لتطبيق المواطنين أو تسجيل الخروج للدخول بحساب نشاط تجاري.'
            : 'You are currently signed in with a Citizen account. Return to the Citizens app or sign out to use a Business account.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => navigate('/b/home')}
            className="h-10 px-4 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
          >
            {c.isAr ? 'الذهاب لتطبيق المواطنين' : 'Go to Citizens App'}
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/c/login');
            }}
            className="h-10 px-4 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
          >
            {c.isAr ? 'تسجيل الخروج' : 'Sign Out'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function BusinessApp() {
  const { path, lang } = useApp();
  const { user, loading } = useCitizenAuth();
  const c = getBusinessCopy(lang);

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
        <BusinessAuthGate initialMode={path === '/c/register' ? 'register' : 'login'} />
      </PageErrorBoundary>
    );
  }

  if (user.role !== 'business') {
    return <BusinessRoleBlockedView />;
  }

  const normalizedPath =
    path === '/c' || path === '/c/' || path === '/c/login' || path === '/c/register'
      ? '/c/dashboard'
      : path;

  const requestDetailMatch = normalizedPath.match(/^\/c\/requests\/([^/]+)$/);
  const invoiceDetailMatch = normalizedPath.match(/^\/c\/invoices\/([^/]+)$/);

  const renderBusinessPage = () => {
    if (requestDetailMatch) {
      return <RequestDetailPage requestId={decodeURIComponent(requestDetailMatch[1])} />;
    }
    if (invoiceDetailMatch) {
      return <InvoiceDetailPage invoiceId={decodeURIComponent(invoiceDetailMatch[1])} />;
    }

    switch (normalizedPath) {
      case '/c/dashboard':
        return <BusinessDashboardPage />;
      case '/c/dispose/new':
        return <NewDisposalRequestPage />;
      case '/c/requests':
        return <RequestsListPage />;
      case '/c/schedule':
        return <SchedulePage />;
      case '/c/invoices':
        return <InvoicesListPage />;
      case '/c/reports':
        return <MonthlyReportPage />;
      case '/c/branches':
        return <BranchesPage />;
      case '/c/subscriptions':
        return <SubscriptionsPage />;
      case '/c/wallet':
        return <BusinessWalletPage />;
      case '/c/account':
        return <BusinessAccountPage />;
      case '/c/support':
        return <BusinessSupportPage />;
      default:
        return <BusinessDashboardPage />;
    }
  };

  return (
    <BusinessProvider>
      <BusinessShell activePath={normalizedPath}>
        <PageErrorBoundary lang={lang} resetKey={normalizedPath}>
          {renderBusinessPage()}
        </PageErrorBoundary>
      </BusinessShell>
    </BusinessProvider>
  );
}
