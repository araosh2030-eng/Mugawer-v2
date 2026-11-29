import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CreditCard,
  Crown,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import {
  BUSINESS_PLAN_ORDER,
  BUSINESS_PLANS,
  type BusinessPlanCode,
  type BusinessPlanConfig,
} from '../../config/businessPlans';
import type { ProRataUpgradePreview } from '../../lib/businessRules';
import { formatEgp } from '../../lib/money';
import { useApp } from '../../context/AppContext';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';
import { businessApi, createIdempotencyKey, getFriendlyApiError } from '../api';

const FEATURE_ROWS: Array<{
  key: keyof BusinessPlanConfig['features'];
  ar: string;
  en: string;
}> = [
  { key: 'recurringSchedule', ar: 'جدولة دورية تلقائية (أسبوعي / شهري)', en: 'Recurring pickup schedules (weekly / monthly)' },
  { key: 'invoicesHistory', ar: 'فواتير رسمية وسجل كامل قابل للطباعة', en: 'Official invoices & printable history' },
  { key: 'basicTracking', ar: 'تتبع حي للمندوب على الخريطة', en: 'Live collector map tracking' },
  { key: 'priority', ar: 'أولوية قصوى في قبول وتنفيذ الطلبات', en: 'Priority dispatch & faster pickup' },
  { key: 'monthlyReport', ar: 'تقرير شهري تفصيلي + تصدير CSV وطباعة', en: 'Monthly analytics report + CSV & Print' },
  { key: 'multiBranch', ar: 'إدارة فروع متعددة (حتى 5 فروع نشطة)', en: 'Multi-branch management (up to 5 branches)' },
];

export function SubscriptionsPage() {
  const { lang, navigate } = useApp();
  const { business, walletBalancePiasters, isDevMode, refreshBusiness } = useBusiness();
  const c = getBusinessCopy(lang);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [plans, setPlans] = useState<Record<BusinessPlanCode, BusinessPlanConfig>>(BUSINESS_PLANS);
  const [upgradePreview, setUpgradePreview] = useState<ProRataUpgradePreview | null>(null);
  const [paymentSource, setPaymentSource] = useState<'wallet' | 'test_card'>('wallet');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);

  const loadSubscription = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await businessApi.getSubscription();
      setPlans(res.plans);
      setUpgradePreview(res.upgradePreview);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadSubscription();
  }, [loadSubscription]);

  const handleSubscribe = async (planCode: 'pro' | 'premium') => {
    setError(null);
    setNotice(null);
    setBusyAction(`sub_${planCode}`);
    try {
      await businessApi.subscribe({ planCode, paymentSource }, createIdempotencyKey());
      await Promise.all([refreshBusiness(), loadSubscription()]);
      setNotice(
        c.isAr
          ? `تم تفعيل باقة ${plans[planCode].nameAr} بنجاح.`
          : `${plans[planCode].nameEn} plan activated successfully.`
      );
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmUpgrade = async () => {
    setError(null);
    setNotice(null);
    setBusyAction('upgrade');
    try {
      const res = await businessApi.upgradeToPremium({ paymentSource }, createIdempotencyKey());
      setUpgradeModalOpen(false);
      await Promise.all([refreshBusiness(), loadSubscription()]);
      setNotice(
        c.isAr
          ? `تمت الترقية إلى بريميوم بنجاح (تم خصم ${formatEgp(res.chargedPiasters)} ج.م عن الأيام المتبقية).`
          : `Upgraded to Premium (${formatEgp(res.chargedPiasters)} EGP pro-rata charged).`
      );
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusyAction(null);
    }
  };

  const handleScheduleChange = async (targetPlan: 'none' | 'pro') => {
    setError(null);
    setNotice(null);
    setBusyAction(`change_${targetPlan}`);
    try {
      await businessApi.cancelOrDowngradeSubscription(targetPlan);
      await Promise.all([refreshBusiness(), loadSubscription()]);
      setNotice(
        targetPlan === 'none'
          ? c.isAr
            ? 'تم جدولة إلغاء الاشتراك بنهاية الفترة الحالية. مزاياك ستظل مفعّلة حتى تاريخ التجديد.'
            : 'Cancellation scheduled for the end of your billing cycle. Features remain active until renewal.'
          : c.isAr
            ? 'تم جدولة التحويل إلى باقة برو بنهاية الفترة الحالية.'
            : 'Downgrade to Pro scheduled for the end of your current period.'
      );
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSimulateRenewal = async () => {
    setError(null);
    setNotice(null);
    setBusyAction('simulate_renewal');
    try {
      const res = await businessApi.simulateRenewal();
      await Promise.all([refreshBusiness(), loadSubscription()]);
      const outcomeMsg: Record<typeof res.outcome, { ar: string; en: string }> = {
        renewed: {
          ar: `تم تجديد الاشتراك تلقائياً وخصم ${formatEgp(res.chargedPiasters)} ج.م.`,
          en: `Subscription renewed (${formatEgp(res.chargedPiasters)} EGP charged).`,
        },
        cancelled: {
          ar: 'انتهت الفترة وتم إنهاء الاشتراك المجدول للإلغاء والرجوع للدفع بالطلب.',
          en: 'Scheduled cancellation completed; returned to Pay-per-request.',
        },
        downgraded: {
          ar: `تم التحويل المجدول إلى باقة برو وخصم ${formatEgp(res.chargedPiasters)} ج.م.`,
          en: `Scheduled downgrade to Pro applied (${formatEgp(res.chargedPiasters)} EGP).`,
        },
        lapsed: {
          ar: 'الرصيد غير كافٍ للتجديد — تحولت الحالة إلى متوقف (Lapsed)، وتم إيقاف الجداول وتجميد الفروع الإضافية مؤقتاً.',
          en: 'Insufficient balance — subscription lapsed; recurring schedules paused and extra branches frozen.',
        },
        noop: {
          ar: 'لا يوجد اشتراك نشط لتجديده حالياً.',
          en: 'No active subscription to renew.',
        },
      };
      setNotice(c.isAr ? outcomeMsg[res.outcome].ar : outcomeMsg[res.outcome].en);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusyAction(null);
    }
  };

  const effectivePlan = business?.effectivePlanCode ?? 'none';
  const status = business?.subscriptionStatus ?? 'none';
  const renewsDate = business?.renewsAt ? business.renewsAt.slice(0, 10) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading type-h1 font-bold">{c.isAr ? 'الباقات والاشتراكات' : 'Plans & Subscriptions'}</h1>
          <p className="text-sm opacity-80 mt-1">
            {c.isAr
              ? 'اختر الباقة المناسبة لحجم نشاطك — بدون رسوم خفية، مع إمكانية الترقية أو الإلغاء في أي وقت.'
              : 'Pick the plan that fits your daily volume — transparent pricing, upgrade or cancel anytime.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/c/wallet')}
          className="biz-card-shadow h-10 px-4 rounded-[12px] bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
        >
          <Wallet className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.isAr ? 'رصيد المحفظة:' : 'Wallet:'}</span>
          <span className="num-ltr text-[#0F5B4A] dark:text-[#FFD60A]">
            {formatEgp(walletBalancePiasters)} {c.egp}
          </span>
        </button>
      </div>

      {/* Current Subscription Summary Banner */}
      {business && (
        <div className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#0F5B4A] dark:bg-[#0A4237] text-[#F3EAD8] border border-[#F3EAD8]/15 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Crown className="w-5 h-5 text-[#FFD60A]" />
              <span className="text-xs font-bold opacity-85">
                {c.isAr ? 'باقتك الحالية:' : 'Current plan:'}
              </span>
              <span
                data-testid="business-offer-banner"
                className="font-poster text-[24px] sm:text-[28px] leading-[1.25] text-[#FFD60A]"
              >
                {c.isAr ? plans[effectivePlan].nameAr : plans[effectivePlan].nameEn}
              </span>
              {status === 'cancelling' && renewsDate && (
                <span className="px-2.5 py-0.5 rounded-[8px] bg-[#FFD60A] text-[#12352C] text-[11px] font-extrabold">
                  {c.isAr ? `فعّالة حتى ${renewsDate}` : `Active until ${renewsDate}`}
                </span>
              )}
              {status === 'lapsed' && (
                <span className="px-2.5 py-0.5 rounded-[8px] bg-red-600 text-white text-[11px] font-extrabold">
                  {c.isAr ? 'اشتراك متوقف (Lapsed)' : 'Lapsed'}
                </span>
              )}
            </div>

            {renewsDate && status === 'active' && (
              <p className="text-xs text-[#F3EAD8]/85">
                {c.isAr ? 'تاريخ التجديد القادم:' : 'Next renewal date:'}{' '}
                <span className="num-ltr font-bold">{renewsDate}</span>
                {business.pendingPlanCode && (
                  <span className="ms-2 text-[#FFD60A] font-bold">
                    ·{' '}
                    {c.isAr
                      ? `مجدول للتحويل إلى ${plans[business.pendingPlanCode].nameAr}`
                      : `Scheduled switch to ${plans[business.pendingPlanCode].nameEn}`}
                  </span>
                )}
              </p>
            )}

            {status === 'lapsed' && (
              <p className="text-xs text-[#FFD60A] font-semibold flex items-center gap-1.5 pt-1">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {c.isAr
                    ? 'اشحن المحفظة وأعد تفعيل الاشتراك لاستئناف الجداول الدورية وفك تجميد الفروع.'
                    : 'Top up your wallet and re-subscribe to resume schedules and unfreeze extra branches.'}
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {effectivePlan === 'pro' && status !== 'lapsed' && (
              <button
                type="button"
                onClick={() => setUpgradeModalOpen(true)}
                className="h-10 px-4 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{c.isAr ? 'ترقية إلى بريميوم (بحساب الأيام المتبقية)' : 'Upgrade to Premium (Pro-rata)'}</span>
              </button>
            )}

            {effectivePlan === 'premium' && status === 'active' && business.pendingPlanCode !== 'pro' && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleScheduleChange('pro')}
                className="h-10 px-3.5 rounded-[12px] bg-[#0A4237] text-[#F3EAD8] border border-[#F3EAD8]/25 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {c.isAr ? 'التحويل لبرو نهاية الفترة' : 'Downgrade to Pro at renewal'}
              </button>
            )}

            {(effectivePlan === 'pro' || effectivePlan === 'premium') && status === 'active' && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleScheduleChange('none')}
                className="h-10 px-3.5 rounded-[12px] bg-white/10 hover:bg-white/20 text-[#F3EAD8] text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {c.isAr ? 'إلغاء الاشتراك' : 'Cancel subscription'}
              </button>
            )}

            {isDevMode && (effectivePlan !== 'none' || status === 'cancelling') && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSimulateRenewal()}
                className="h-10 px-3.5 rounded-[12px] bg-[#FFD60A]/15 border border-[#FFD60A]/60 text-[#FFD60A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>{c.isAr ? 'محاكاة التجديد (تجريبي)' : 'Simulate renewal (Demo)'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[14px] p-4 bg-red-50 dark:bg-[#0A4237] border border-red-300 dark:border-[#FFD60A] text-sm font-bold text-red-700 dark:text-[#FFD60A] flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadSubscription()}
            className="px-3 py-1.5 rounded-[8px] bg-white dark:bg-[#0F5B4A] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{c.retry}</span>
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-[14px] p-4 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/25 text-sm font-bold text-[#0F5B4A] dark:text-[#FFD60A]"
        >
          {notice}
        </div>
      )}

      {/* Payment Source Toggle */}
      <div className="biz-card-shadow rounded-[20px] p-4 sm:p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-extrabold">{c.isAr ? 'طريقة دفع الاشتراك' : 'Subscription payment source'}</p>
          <p className="text-xs opacity-75">
            {c.isAr
              ? 'يمكنك الدفع مباشرة من رصيد محفظتك أو باستخدام بطاقة اختبار تجريبية للعرض.'
              : 'Pay directly from your wallet balance or use the simulated demo test card.'}
          </p>
        </div>
        <div className="inline-flex p-1 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237]">
          <button
            type="button"
            onClick={() => setPaymentSource('wallet')}
            aria-pressed={paymentSource === 'wallet'}
            className={`h-9 px-3.5 rounded-[8px] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              paymentSource === 'wallet' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>{c.isAr ? 'رصيد المحفظة' : 'Wallet balance'}</span>
          </button>
          <button
            type="button"
            onClick={() => setPaymentSource('test_card')}
            aria-pressed={paymentSource === 'test_card'}
            className={`h-9 px-3.5 rounded-[8px] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              paymentSource === 'test_card' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>{c.isAr ? 'بطاقة تجريبية' : 'Test card (Simulated)'}</span>
          </button>
        </div>
      </div>

      {/* Plan Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 rounded-[18px] bg-[#FBF6EA] dark:bg-[#0D4D3F] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {BUSINESS_PLAN_ORDER.map((code) => {
            const plan = plans[code];
            const isCurrent = effectivePlan === code && status !== 'lapsed';
            const isHighlighted = code === 'premium';

            return (
              <div
                key={code}
                className={`biz-card-shadow biz-card-hover rounded-[20px] p-5 sm:p-6 flex flex-col justify-between border ${
                  isHighlighted
                    ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#FFD60A]/60'
                    : code === 'pro'
                      ? 'bg-[#FBF6EA] dark:bg-[#0D4D3F] border-[#0F5B4A]/35 dark:border-[#FFD60A]/35'
                      : 'bg-[#FBF6EA] dark:bg-[#0D4D3F] border-[#E9DCC3] dark:border-[#F3EAD8]/16'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-lg font-bold">{c.isAr ? plan.nameAr : plan.nameEn}</h2>
                      <p className={`text-xs mt-1 ${isHighlighted ? 'text-[#F3EAD8]/80' : 'opacity-75'}`}>
                        {c.isAr ? plan.taglineAr : plan.taglineEn}
                      </p>
                    </div>
                    {isCurrent && (
                      <span className="px-2.5 py-1 rounded-[8px] bg-[#FFD60A] text-[#12352C] text-[11px] font-extrabold shrink-0">
                        {c.isAr ? 'باقتك الحالية' : 'Current'}
                      </span>
                    )}
                  </div>

                  <div className="pt-1 pb-2 border-b border-current/15">
                    {plan.monthlyFeePiasters === 0 ? (
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-heading num-ltr text-3xl font-bold">10</span>
                        <span className="font-ui text-xs font-bold opacity-85">
                          {c.isAr ? 'ج.م / طلب (وأول طلب مجاناً)' : 'EGP / request (1st free)'}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1.5">
                        <span className={`font-heading num-ltr text-3xl font-bold ${isHighlighted ? 'text-[#FFD60A]' : ''}`}>
                          {formatEgp(plan.monthlyFeePiasters)}
                        </span>
                        <span className="font-ui text-xs font-bold opacity-85">
                          {c.isAr ? 'ج.م / شهرياً — 0 ج.م على الطلبات' : 'EGP / month — 0 EGP per request'}
                        </span>
                      </div>
                    )}
                  </div>

                  <ul className="space-y-2.5 text-xs">
                    <li className="flex items-start gap-2">
                      <Check
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          isHighlighted ? 'text-[#FFD60A]' : 'text-[#0F5B4A] dark:text-[#FFD60A]'
                        }`}
                      />
                      <span>
                        {plan.perRequestFeePiasters === 0
                          ? c.isAr
                            ? 'طلبات تصريف غير محدودة بدون رسوم (0 ج.م)'
                            : 'Unlimited disposal requests at 0 EGP fee'
                          : c.isAr
                            ? 'أول طلب تصريف مجاناً، وبعده 10 ج.م لكل طلب'
                            : '1st disposal request free, then 10 EGP per request'}
                      </span>
                    </li>
                    {FEATURE_ROWS.map((row) => {
                      const enabled = plan.features[row.key];
                      return (
                        <li
                          key={row.key}
                          className={`flex items-start gap-2 ${enabled ? '' : 'opacity-45 line-through'}`}
                        >
                          {enabled ? (
                            <Check
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                isHighlighted ? 'text-[#FFD60A]' : 'text-[#0F5B4A] dark:text-[#FFD60A]'
                              }`}
                            />
                          ) : (
                            <X className="w-4 h-4 shrink-0 mt-0.5" />
                          )}
                          <span>{c.isAr ? row.ar : row.en}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="pt-5">
                  {code === 'none' ? (
                    <div
                      className={`h-11 rounded-[12px] flex items-center justify-center text-xs font-extrabold border ${
                        isCurrent
                          ? 'border-[#0F5B4A]/30 bg-[#F3EAD8] dark:bg-[#0A4237]'
                          : 'border-current/15 opacity-70'
                      }`}
                    >
                      {isCurrent
                        ? c.isAr
                          ? 'مفعّل افتراضياً'
                          : 'Active by default'
                        : c.isAr
                          ? 'الباقة الأساسية'
                          : 'Base tier'}
                    </div>
                  ) : code === 'pro' ? (
                    isCurrent ? (
                      <div className="h-11 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#E9DCC3] dark:border-[#F3EAD8]/15 flex items-center justify-center text-xs font-extrabold">
                        {c.isAr ? 'أنت مشترك في برو' : 'Subscribed to Pro'}
                      </div>
                    ) : effectivePlan === 'premium' && status !== 'lapsed' ? (
                      <button
                        type="button"
                        disabled={busyAction !== null || business?.pendingPlanCode === 'pro'}
                        onClick={() => void handleScheduleChange('pro')}
                        className="w-full h-11 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#0F5B4A]/20 text-xs font-extrabold cursor-pointer disabled:opacity-60"
                      >
                        {business?.pendingPlanCode === 'pro'
                          ? c.isAr
                            ? 'مجدول بنهاية الفترة'
                            : 'Scheduled at renewal'
                          : c.isAr
                            ? 'التحويل إلى برو بنهاية الفترة'
                            : 'Switch to Pro at renewal'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleSubscribe('pro')}
                        className="btn-interactive w-full h-11 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-sm font-extrabold cursor-pointer disabled:opacity-60"
                      >
                        {busyAction === 'sub_pro'
                          ? c.loading
                          : c.isAr
                            ? 'اشترك في برو (50 ج.م / شهرياً)'
                            : 'Subscribe to Pro (50 EGP/mo)'}
                      </button>
                    )
                  ) : isCurrent ? (
                    <div className="h-11 rounded-[12px] bg-[#FFD60A]/20 text-[#FFD60A] flex items-center justify-center text-xs font-extrabold">
                      {c.isAr ? 'أنت مشترك في بريميوم' : 'Subscribed to Premium'}
                    </div>
                  ) : effectivePlan === 'pro' && status !== 'lapsed' ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setUpgradeModalOpen(true)}
                      className="btn-interactive w-full h-11 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <span>{c.isAr ? 'ترقية فورية إلى بريميوم' : 'Upgrade to Premium now'}</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleSubscribe('premium')}
                      className="btn-interactive w-full h-11 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      {busyAction === 'sub_premium'
                        ? c.loading
                        : c.isAr
                          ? 'اشترك في بريميوم (100 ج.م / شهرياً)'
                          : 'Subscribe to Premium (100 EGP/mo)'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pro -> Premium Pro-rata Confirm Modal */}
      {upgradeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={c.isAr ? 'تأكيد الترقية إلى بريميوم' : 'Confirm upgrade to Premium'}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] border border-[#E9DCC3] dark:border-[#F3EAD8]/20 shadow-2xl p-6 space-y-4 text-start">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" />
                <h2 className="font-heading text-lg font-bold">
                  {c.isAr ? 'تأكيد الترقية إلى بريميوم' : 'Confirm Premium Upgrade'}
                </h2>
              </div>
              <button
                type="button"
                aria-label={c.isAr ? 'إغلاق' : 'Close'}
                onClick={() => setUpgradeModalOpen(false)}
                className="w-8 h-8 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {upgradePreview ? (
              <div className="rounded-[14px] p-4 bg-[#F3EAD8] dark:bg-[#0A4237] space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="opacity-80">{c.isAr ? 'الأيام المتبقية في دورتك' : 'Remaining days in cycle'}</span>
                  <span className="num-ltr font-extrabold">
                    {upgradePreview.remainingDays} / {upgradePreview.totalDays}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="opacity-80">{c.isAr ? 'المبلغ المطلوب الآن (فرق المدة)' : 'Pro-rata charge today'}</span>
                  <span className="font-heading num-ltr text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {formatEgp(upgradePreview.chargePiasters)} {c.egp}
                  </span>
                </div>
                <p className="text-xs opacity-85 pt-1 leading-relaxed">
                  {c.isAr ? upgradePreview.explanationAr : upgradePreview.explanationEn}
                </p>
              </div>
            ) : (
              <p className="text-sm opacity-80">
                {c.isAr
                  ? 'سيتم حساب فرق السعر للأيام المتبقية من دورتك الحالية تلقائياً.'
                  : 'The remaining cycle difference will be calculated automatically.'}
              </p>
            )}

            <p className="text-xs opacity-75">
              {c.isAr ? 'وسيلة الدفع المختارة:' : 'Selected payment source:'}{' '}
              <strong>
                {paymentSource === 'wallet'
                  ? c.isAr
                    ? `رصيد المحفظة (${formatEgp(walletBalancePiasters)} ج.م)`
                    : `Wallet (${formatEgp(walletBalancePiasters)} EGP)`
                  : c.isAr
                    ? 'بطاقة تجريبية (محاكاة)'
                    : 'Test card (Simulated)'}
              </strong>
            </p>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUpgradeModalOpen(false)}
                className="flex-1 h-11 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-bold cursor-pointer"
              >
                {c.isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyAction === 'upgrade'}
                onClick={() => void handleConfirmUpgrade()}
                className="flex-1 h-11 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-60"
              >
                {busyAction === 'upgrade'
                  ? c.loading
                  : c.isAr
                    ? 'تأكيد ودفع الفرق'
                    : 'Confirm & Pay Difference'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
