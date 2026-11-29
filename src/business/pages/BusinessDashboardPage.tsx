import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BUSINESS_MATERIALS, hasBusinessFeature } from '../../config/businessPlans';
import { formatEgp } from '../../lib/money';
import {
  businessApi,
  getFriendlyApiError,
  type BusinessDashboardResponse,
} from '../api';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';
import { BusinessStatCard } from '../components/BusinessStatCard';
import { DashboardPricesAndSteps } from '../components/DashboardPricesAndSteps';

export function BusinessDashboardPage() {
  const { lang, dir, navigate } = useApp();
  const { setWalletBalancePiasters } = useBusiness();
  const c = getBusinessCopy(lang);
  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  const [data, setData] = useState<BusinessDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await businessApi.dashboard();
      setData(res);
      setWalletBalancePiasters(res.walletBalancePiasters);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang, setWalletBalancePiasters]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-36 rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="biz-card-shadow rounded-[20px] p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-red-300/60 text-center space-y-3">
        <p className="text-sm font-bold text-red-700 dark:text-[#FFD60A]">
          {error ?? (c.isAr ? 'تعذر تحميل لوحة التحكم.' : 'Could not load dashboard.')}
        </p>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{c.retry}</span>
        </button>
      </div>
    );
  }

  const biz = data.business;
  const hasSchedule = hasBusinessFeature(biz.effectivePlanCode, 'recurringSchedule');
  const showHeroStatusRow =
    (biz.effectivePlanCode === 'none' && !biz.freeTrialUsed) ||
    (biz.subscriptionStatus === 'cancelling' && Boolean(biz.renewsAt));

  return (
    <div className="space-y-6">
      {/* Hero Banner — plan badge lives exclusively in BusinessHeader (no duplicate badge here) */}
      <section
        data-testid="dashboard-hero"
        className="biz-card-shadow rounded-[22px] p-6 sm:p-7 bg-[#0F5B4A] dark:bg-[#0A4237] text-[#F3EAD8] border border-[#F3EAD8]/15 relative overflow-hidden"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="space-y-2">
            {showHeroStatusRow && (
              <div className="flex flex-wrap items-center gap-2">
                {biz.effectivePlanCode === 'none' && !biz.freeTrialUsed && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold">
                    <Sparkles className="w-3.5 h-3.5" />
                    {c.freeTrialBadge}
                  </span>
                )}

                {biz.subscriptionStatus === 'cancelling' && biz.renewsAt && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[#F3EAD8]/15 text-[#FFD60A] text-xs font-bold">
                    {c.isAr
                      ? `ساري حتى ${biz.renewsAt.slice(0, 10)}`
                      : `Active until ${biz.renewsAt.slice(0, 10)}`}
                  </span>
                )}
              </div>
            )}

            <h1 data-testid="business-dashboard-title" className="font-heading type-h1 text-[#F3EAD8]">{biz.businessName}</h1>
            <p className="text-sm text-[#F3EAD8]/85 max-w-xl">
              {c.isAr
                ? 'حوّل زيت القلي المستعمل والكرتون والبلاستيك لإيراد فوري في محفظتك مع فواتير رسمية وتأثير بيئي موثّق.'
                : 'Turn used frying oil, cardboard, and packaging into instant wallet payouts with verified invoices and impact receipts.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/c/dispose/new')}
              className="btn-interactive h-12 px-5 rounded-[14px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{c.moreMenu.newRequest}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/c/subscriptions')}
              className="h-12 px-4 rounded-[14px] bg-[#F3EAD8]/12 hover:bg-[#F3EAD8]/20 text-[#F3EAD8] border border-[#F3EAD8]/25 text-sm font-bold cursor-pointer transition-colors"
            >
              {c.nav.subscriptions}
            </button>
          </div>
        </div>
      </section>

      {/* 4 Solid Brand KPI Stat Cards with 40px SVG Icon Tiles */}
      <section
        data-testid="dashboard-stat-grid"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 items-stretch"
      >
        <BusinessStatCard
          variant="wallet"
          label={c.isAr ? 'رصيد المحفظة' : 'Wallet Balance'}
          value={formatEgp(data.walletBalancePiasters)}
          unit={c.egp}
          subtitle={c.isAr ? 'شحن أو سحب فوري' : 'Top up or withdraw'}
          onClick={() => navigate('/c/wallet')}
        />

        <BusinessStatCard
          variant="requests"
          label={c.isAr ? 'طلبات نشطة' : 'Active Requests'}
          value={data.stats.activeRequestsCount}
          subtitle={
            c.isAr
              ? `${data.stats.completedThisMonth} مكتمل هذا الشهر`
              : `${data.stats.completedThisMonth} completed this month`
          }
          onClick={() => navigate('/c/requests')}
        />

        <BusinessStatCard
          variant="revenue"
          label={c.isAr ? 'إيراد هذا الشهر' : 'Earned This Month'}
          value={formatEgp(data.stats.earnedThisMonthPiasters)}
          unit={c.egp}
          subtitle={
            <span className="num-ltr">
              {data.stats.weightThisMonthKg} {c.kg} {c.isAr ? 'تم تدويرها' : 'recycled'}
            </span>
          }
        />

        <BusinessStatCard
          variant="impact"
          label={c.isAr ? 'الأثر البيئي الشهري' : 'Monthly CO₂ Saved'}
          value={data.stats.co2ThisMonthKg}
          unit={c.isAr ? 'كجم CO₂' : 'kg CO₂'}
          subtitle={
            <span className="num-ltr">
              {data.stats.fuelThisMonthLiters} {c.liter} {c.isAr ? 'وقود موفّر' : 'fuel saved'}
            </span>
          }
        />
      </section>

      {/* Recent Disposal Requests + Recurring Schedule Preview */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#F3EAD8]">
              {c.isAr ? 'أحدث طلبات التصريف' : 'Recent Disposal Requests'}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/c/requests')}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0F5B4A] dark:text-[#FFD60A] hover:underline cursor-pointer"
            >
              <span>{c.isAr ? 'عرض الكل' : 'View all'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          {data.recentRequests.length === 0 ? (
            <div className="rounded-[16px] p-6 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#E9DCC3] dark:border-[#F3EAD8]/12 text-center space-y-3">
              <p className="font-accent type-accent">
                {c.isAr ? 'لم تقم بإنشاء أي طلب تصريف بعد.' : 'No disposal requests yet.'}
              </p>
              <button
                type="button"
                onClick={() => navigate('/c/dispose/new')}
                className="px-4 py-2 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
              >
                {c.isAr ? 'ابدأ أول طلب الآن' : 'Create your first request'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#0F5B4A]/10 dark:divide-[#F3EAD8]/12">
              {data.recentRequests.map((req) => (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => navigate(`/c/requests/${req.id}`)}
                  className="w-full py-3.5 flex flex-wrap items-center justify-between gap-3 text-start hover:bg-[#F3EAD8]/65 dark:hover:bg-[#0A4237]/60 px-2.5 rounded-[12px] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#0F5B4A] dark:text-[#F3EAD8] truncate">
                        {req.branchName}
                      </span>
                      {req.isPriority && (
                        <span className="px-2 py-0.5 rounded-[6px] bg-[#FFD60A] text-[#12352C] text-[10px] font-extrabold">
                          {c.priorityBadge}
                        </span>
                      )}
                      {req.usedFreeTrial && (
                        <span className="px-2 py-0.5 rounded-[6px] bg-[#0F5B4A]/12 text-[#0F5B4A] dark:bg-[#FFD60A]/20 dark:text-[#FFD60A] text-[10px] font-extrabold">
                          {c.freeTrialBadge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#0F5B4A]/70 dark:text-[#F3EAD8]/75 mt-0.5">
                      {req.items
                        .map((i) => `${c.isAr ? i.nameAr : i.nameEn} (${i.quantity} ${i.unit === 'liter' ? c.liter : c.kg})`)
                        .join(' · ')}
                    </p>
                  </div>

                  <div className="text-end shrink-0">
                    <span className="inline-block px-2.5 py-1 rounded-[8px] text-[11px] font-extrabold bg-[#F3EAD8] dark:bg-[#0A4237] text-[#0F5B4A] dark:text-[#FFD60A] border border-[#E9DCC3] dark:border-[#F3EAD8]/15">
                      {c.statuses[req.status]}
                    </span>
                    <p className="font-heading num-ltr text-xs font-bold text-[#0F5B4A] dark:text-[#F3EAD8] mt-1">
                      {formatEgp(req.actualValuePiasters ?? req.estimatedValuePiasters)} {c.egp}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Next Schedule / Plan Upgrade Card */}
        <div className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#F3EAD8] flex items-center gap-2">
                <span className="w-8 h-8 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-[#0F5B4A] dark:text-[#FFD60A] inline-flex items-center justify-center shrink-0">
                  <CalendarClock className="w-4 h-4" />
                </span>
                <span>{c.moreMenu.schedule}</span>
              </h2>
              {!hasSchedule && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#F3EAD8] dark:bg-[#0A4237] text-[#0F5B4A] dark:text-[#FFD60A] text-[10px] font-extrabold border border-[#E9DCC3] dark:border-[#F3EAD8]/15">
                  <Lock className="w-3 h-3" />
                  {c.lockedPro}
                </span>
              )}
            </div>

            {hasSchedule ? (
              data.nextSchedule ? (
                <div className="rounded-[14px] p-3.5 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#E9DCC3] dark:border-[#F3EAD8]/12 space-y-1">
                  <p className="text-sm font-extrabold text-[#0F5B4A] dark:text-[#F3EAD8]">
                    {c.isAr
                      ? BUSINESS_MATERIALS[data.nextSchedule.material].nameAr
                      : BUSINESS_MATERIALS[data.nextSchedule.material].nameEn}
                  </p>
                  <p className="text-xs text-[#0F5B4A]/70 dark:text-[#F3EAD8]/80">
                    {data.nextSchedule.branchName} ·{' '}
                    <span className="num-ltr">
                      {data.nextSchedule.quantity}{' '}
                      {data.nextSchedule.unit === 'liter' ? c.liter : c.kg}
                    </span>
                  </p>
                  <p className="text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A] num-ltr">
                    {c.isAr ? 'الاستلام القادم:' : 'Next pickup:'}{' '}
                    {data.nextSchedule.nextRunAt.slice(0, 10)} ({data.nextSchedule.preferredTime})
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#0F5B4A]/75 dark:text-[#F3EAD8]/80 leading-relaxed">
                  {c.isAr
                    ? 'أنشئ جدولة أسبوعية أو شهرية لاستلام الزيت أو الكرتون تلقائياً بدون أي رسوم.'
                    : 'Set up an automatic weekly or monthly pickup with zero request fees.'}
                </p>
              )
            ) : (
              <p className="text-xs text-[#0F5B4A]/75 dark:text-[#F3EAD8]/80 leading-relaxed">
                {c.isAr
                  ? 'اشترك في باقة برو (50 ج.م/شهر) لفتح الجدولة الدورية، الفواتير، وتتبع المندوب، وبدون رسوم 10 ج.م لكل طلب.'
                  : 'Subscribe to Pro (50 EGP/mo) to unlock recurring schedules, invoices, live tracking, and zero per-request fees.'}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate(hasSchedule ? '/c/schedule' : '/c/subscriptions')}
            className="btn-interactive w-full h-11 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
          >
            {hasSchedule
              ? c.isAr
                ? 'إدارة الجدولة الدورية'
                : 'Manage Schedules'
              : c.upgradeCta}
          </button>
        </div>
      </section>

      {/* Lower Dashboard Block: Today's Live Catalog Prices + 3 Quick Pickup Steps */}
      <DashboardPricesAndSteps
        materials={data.materials}
        onCreateRequest={() => navigate('/c/dispose/new')}
      />
    </div>
  );
}

