import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, Leaf, Printer, Scale, Wallet } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatEgp } from '../../lib/money';
import { RetryBanner } from '../../citizen/components/RetryBanner';
import {
  collectorApi,
  getFriendlyApiError,
  type CollectorReportResponse,
} from '../api';
import { getCollectorCopy } from '../collectorI18n';

export function ReportsPage() {
  const { lang } = useApp();
  const c = getCollectorCopy(lang);

  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [report, setReport] = useState<CollectorReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await collectorApi.getReports(month);
      setReport(res);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [month, lang]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleDownloadCsv = async () => {
    setDownloading(true);
    setError(null);
    try {
      await collectorApi.downloadReportCsv(month, lang);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setDownloading(false);
    }
  };

  const maxMatWeight = Math.max(
    1,
    ...(report?.byMaterial.map((m) => m.weightKg) ?? [1])
  );

  return (
    <div className="space-y-5 text-start">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-2">
          <BarChart3 className="w-6 h-6" aria-hidden="true" />
          <span>{c.reports.title}</span>
        </h1>

        <div className="no-print flex flex-wrap items-center gap-2">
          <label htmlFor="rep-month" className="text-xs font-extrabold">
            {c.reports.monthLabel}:
          </label>
          <input
            id="rep-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="num-ltr h-10 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FBF6EA] dark:bg-[#0D4D3F] text-xs font-bold"
          />
          <button
            type="button"
            onClick={() => void handleDownloadCsv()}
            disabled={downloading}
            className="h-10 px-4 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{downloading ? '...' : c.reports.downloadCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-3.5 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#FFD60A]" />
            <span>{c.reports.printBtn}</span>
          </button>
        </div>
      </div>

      {error && (
        <RetryBanner
          lang={lang}
          message={error}
          onRetry={() => void loadReport()}
          retrying={loading}
        />
      )}

      {loading ? (
        <p className="text-sm font-bold opacity-75">{c.loading}</p>
      ) : report ? (
        <>
          {/* Summary KPI Cards (2x2 mobile, 4-col desktop, solid #FBF6EA) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              {
                label: c.reports.completedJobs,
                value: String(report.summary.completedJobs),
                icon: BarChart3,
              },
              {
                label: c.reports.totalWeight,
                value: `${report.summary.totalWeightKg} ${c.kgUnit}`,
                icon: Scale,
              },
              {
                label: c.reports.totalEarnings,
                value: `${formatEgp(report.summary.totalEarningsPiasters)} ${c.currency}`,
                icon: Wallet,
              },
              {
                label: c.reports.co2Saved,
                value: `${report.summary.co2Kg} ${c.kgUnit}`,
                icon: Leaf,
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="min-h-[120px] rounded-[18px] p-4 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#0F5B4A] dark:text-[#F3EAD8]">
                      {kpi.label}
                    </span>
                    <span className="w-8 h-8 rounded-[10px] bg-[#0F5B4A] text-[#FFD60A] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="font-heading num-ltr tabular-nums text-2xl font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {kpi.value}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Horizontal Bar Chart by Material */}
          <section className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] space-y-4">
            <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
              {c.reports.chartTitle}
            </h2>
            {report.byMaterial.length === 0 ? (
              <p className="text-sm opacity-75">{c.reports.empty}</p>
            ) : (
              <div className="space-y-3">
                {report.byMaterial.map((m) => {
                  const pct = Math.max(6, Math.round((m.weightKg / maxMatWeight) * 100));
                  return (
                    <div key={m.materialKey} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span>{c.isAr ? m.nameAr : m.nameEn}</span>
                        <span className="num-ltr text-[#0F5B4A] dark:text-[#FFD60A]">
                          {m.weightKg} {c.kgUnit} · {formatEgp(m.earningsPiasters)} {c.currency}
                        </span>
                      </div>
                      <div className="h-3.5 w-full rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] overflow-hidden">
                        <div
                          className="h-full rounded-[8px] bg-[#0F5B4A] dark:bg-[#FFD60A]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Detailed Rows Table */}
          <section className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] space-y-3">
            <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
              {c.reports.tableTitle} ({report.rows.length})
            </h2>
            {report.rows.length === 0 ? (
              <p className="text-sm opacity-75">{c.reports.empty}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start border-collapse">
                  <thead>
                    <tr className="border-b border-[#0F5B4A]/20 text-[#0F5B4A] dark:text-[#FFD60A]">
                      <th className="py-2.5 pe-3 font-extrabold">{c.isAr ? 'التاريخ' : 'Date'}</th>
                      <th className="py-2.5 pe-3 font-extrabold">{c.isAr ? 'المنطقة' : 'District'}</th>
                      <th className="py-2.5 pe-3 font-extrabold">{c.isAr ? 'البائع' : 'Seller'}</th>
                      <th className="py-2.5 pe-3 font-extrabold">{c.isAr ? 'السائق' : 'Driver'}</th>
                      <th className="py-2.5 pe-3 font-extrabold">{c.isAr ? 'الخامة' : 'Material'}</th>
                      <th className="py-2.5 pe-3 font-extrabold">{c.isAr ? 'الوزن' : 'Weight'}</th>
                      <th className="py-2.5 font-extrabold text-end">{c.isAr ? 'الأرباح' : 'Earnings'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0F5B4A]/12">
                    {report.rows.map((r, i) => (
                      <tr key={`${r.requestId}-${i}`}>
                        <td className="py-2.5 pe-4 whitespace-nowrap font-semibold">
                          <span className="num-ltr">{r.date}</span>
                        </td>
                        <td className="py-2.5 pe-4 whitespace-nowrap font-bold">
                          {c.isAr ? r.districtAr : r.districtEn}
                        </td>
                        <td className="py-2.5 pe-4">{r.sellerName}</td>
                        <td className="py-2.5 pe-4 whitespace-nowrap">{r.driverName}</td>
                        <td className="py-2.5 pe-4 whitespace-nowrap font-bold">
                          {c.isAr ? r.materialAr : r.materialEn}
                        </td>
                        <td className="py-2.5 pe-4 whitespace-nowrap">
                          <span className="num-ltr">{r.weightKg}</span> {c.kgUnit}
                        </td>
                        <td className="py-2.5 text-end whitespace-nowrap font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                          <span className="num-ltr">{formatEgp(r.earningsPiasters)}</span> {c.currency}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
