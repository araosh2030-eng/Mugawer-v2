import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, Lock, Printer, RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { hasBusinessFeature } from '../../config/businessPlans';
import { formatEgp } from '../../lib/money';
import { businessApi, getFriendlyApiError, type BusinessMonthlyReport } from '../api';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';
import { BusinessStatCard } from '../components/BusinessStatCard';

function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function MonthlyReportPage() {
  const { lang, navigate } = useApp();
  const { business } = useBusiness();
  const c = getBusinessCopy(lang);
  const unlocked = hasBusinessFeature(business?.effectivePlanCode ?? 'none', 'monthlyReport');

  const [month, setMonth] = useState(getCurrentMonth());
  const [report, setReport] = useState<BusinessMonthlyReport | null>(null);
  const [loading, setLoading] = useState(unlocked);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    if (!unlocked) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await businessApi.getMonthlyReport(month);
      setReport(res);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang, month, unlocked]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!unlocked) {
    return (
      <div className="biz-card-shadow max-w-xl mx-auto rounded-[20px] p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-[16px] bg-[#0F5B4A] text-[#FFD60A] flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="type-h1">{c.moreMenu.reports}</h1>
        <p className="text-sm opacity-85">
          {c.isAr
            ? 'التقارير الشهرية التفصيلية حسب الخامة والفرع وتصدير CSV (متوافق مع Excel بالعربية) متاحة في باقة بريميوم (Premium).'
            : 'Monthly material & branch breakdowns with Arabic-safe UTF-8 CSV exports unlock on the Premium plan.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/c/subscriptions')}
          className="h-11 px-6 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer"
        >
          {c.upgradeCta}
        </button>
      </div>
    );
  }

  const handleDownloadCsv = async () => {
    setExporting(true);
    setError(null);
    try {
      await businessApi.downloadMonthlyReportCsv(month);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setExporting(false);
    }
  };

  const maxMatValue = Math.max(
    1,
    ...(report?.byMaterial.map((m) => m.valuePiasters) ?? [1])
  );

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="type-h1">{c.moreMenu.reports}</h1>
          <p className="text-sm opacity-80 mt-0.5">
            {c.isAr
              ? 'ملخص الإيرادات والأوزان والأثر البيئي الشهري لكل فروعك.'
              : 'Monthly earnings, recycled tonnage, and environmental impact across all branches.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label={c.isAr ? 'اختر الشهر' : 'Select month'}
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="num-ltr h-10 px-3 rounded-[10px] bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 text-xs font-extrabold"
          />
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleDownloadCsv()}
            className="h-10 px-4 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#FFD60A]" />
            <span>{c.isAr ? 'تحميل CSV' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{c.isAr ? 'طباعة' : 'Print'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-[12px] p-4 bg-white dark:bg-[#0D4D3F] border border-red-300 flex items-center justify-between">
          <span className="text-xs font-bold text-red-700 dark:text-[#FFD60A]">{error}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-1.5 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{c.retry}</span>
          </button>
        </div>
      )}

      {loading || !report ? (
        <div className="h-64 rounded-[18px] bg-[#FBF6EA] dark:bg-[#0D4D3F] animate-pulse" />
      ) : (
        <div className="print-sheet space-y-5">
          {/* Summary Strip — Solid Brand BusinessStatCards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 items-stretch">
            <BusinessStatCard
              variant="requests"
              label={c.isAr ? 'الطلبات المكتملة' : 'Completed Requests'}
              value={report.summary.completedRequests}
            />
            <BusinessStatCard
              variant="revenue"
              label={c.isAr ? 'إجمالي الإيراد' : 'Total Earned'}
              value={formatEgp(report.summary.totalEarnedPiasters)}
              unit={c.egp}
            />
            <BusinessStatCard
              variant="wallet"
              label={c.isAr ? 'إجمالي الوزن' : 'Total Weight'}
              value={report.summary.totalWeightKg}
              unit={c.kg}
            />
            <BusinessStatCard
              variant="impact"
              label={c.isAr ? 'وفورات CO₂' : 'CO₂ Saved'}
              value={report.summary.co2Kg}
              unit="kg"
            />
          </div>

          {/* Plain SVG Chart by Material */}
          <section className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-4">
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
              <span>{c.isAr ? 'التوزيع حسب الخامة' : 'Breakdown by Material'}</span>
            </h2>

            {report.byMaterial.length === 0 ? (
              <p className="text-sm opacity-75 py-4 text-center">
                {c.isAr ? 'لا توجد طلبات مكتملة في هذا الشهر.' : 'No completed requests in this month.'}
              </p>
            ) : (
              <div className="space-y-4">
                <svg
                  role="img"
                  aria-label={c.isAr ? 'رسم بياني لإيرادات الخامات' : 'Material revenue chart'}
                  viewBox={`0 0 600 ${Math.max(120, report.byMaterial.length * 46 + 20)}`}
                  className="w-full h-auto"
                >
                  {report.byMaterial.map((m, i) => {
                    const y = 14 + i * 46;
                    const pct = Math.max(0.06, m.valuePiasters / maxMatValue);
                    const barW = Math.round(pct * 360);
                    return (
                      <g key={m.material} transform={`translate(0, ${y})`}>
                        <text
                          x={8}
                          y={20}
                          fill="currentColor"
                          fontSize="12"
                          fontWeight="700"
                        >
                          {c.isAr ? m.nameAr : m.nameEn}
                        </text>
                        <rect
                          x={160}
                          y={6}
                          width={360}
                          height={22}
                          rx={6}
                          fill="#F3EAD8"
                          opacity={0.4}
                        />
                        <rect
                          x={160}
                          y={6}
                          width={barW}
                          height={22}
                          rx={6}
                          fill={i === 0 ? '#FFD60A' : '#0F5B4A'}
                        />
                        <text
                          x={530}
                          y={21}
                          fill="currentColor"
                          fontSize="12"
                          fontWeight="800"
                        >
                          {formatEgp(m.valuePiasters)} {c.egp}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </section>

          {/* By Branch Table */}
          {report.byBranch.length > 0 && (
            <section className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-3">
              <h2 className="text-base font-extrabold">
                {c.isAr ? 'الأداء حسب الفرع' : 'Performance by Branch'}
              </h2>
              <div className="divide-y divide-[#12352C]/10 dark:divide-[#F3EAD8]/10">
                {report.byBranch.map((b) => (
                  <div key={b.branchId} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-extrabold">{b.branchName}</p>
                      <p className="text-xs opacity-75 num-ltr">
                        {b.requestsCount} {c.isAr ? 'طلب' : 'requests'} · {b.weightKg} {c.kg}
                      </p>
                    </div>
                    <span className="num-ltr font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                      {formatEgp(b.valuePiasters)} {c.egp}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
