import { useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Compass,
  Leaf,
  MapPin,
  Navigation,
  Package,
  Scale,
  Sparkles,
  Truck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatEgp } from '../../lib/money';
import type { AreaClusterSummary, OnDemandRouteResult } from '../../lib/collectorRules';
import { RetryBanner } from '../../citizen/components/RetryBanner';
import { collectorApi, getFriendlyApiError } from '../api';
import { useCollector } from '../CollectorContext';
import { getCollectorCopy } from '../collectorI18n';
import { AreasLeafletMap } from '../components/AreasLeafletMap';

export function CollectorDashboardPage() {
  const { lang, navigate } = useApp();
  const { org, dashboard, activeDrivers, loading, error, refreshAll } = useCollector();
  const c = getCollectorCopy(lang);

  const [selectedDistrictKey, setSelectedDistrictKey] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [activeRoute, setActiveRoute] = useState<OnDemandRouteResult | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const topAreas = dashboard?.topAreas ?? [];

  useEffect(() => {
    if (!selectedDistrictKey && topAreas.length > 0) {
      setSelectedDistrictKey(topAreas[0].districtKey);
    } else if (
      selectedDistrictKey &&
      topAreas.length > 0 &&
      !topAreas.some((a) => a.districtKey === selectedDistrictKey)
    ) {
      setSelectedDistrictKey(topAreas[0].districtKey);
    }
  }, [topAreas, selectedDistrictKey]);

  const selectedArea: AreaClusterSummary | null =
    topAreas.find((a) => a.districtKey === selectedDistrictKey) ?? topAreas[0] ?? null;

  const handleShowRoute = async (districtKey: string) => {
    setLoadingRoute(true);
    setFeedback(null);
    try {
      const res = await collectorApi.getOnDemandRoute({ district: districtKey });
      setActiveRoute(res.route);
    } catch (err) {
      setFeedback({ type: 'err', text: getFriendlyApiError(err, lang) });
    } finally {
      setLoadingRoute(false);
    }
  };

  const handlePullArea = async (districtKey: string) => {
    setPulling(true);
    setFeedback(null);
    try {
      const res = await collectorApi.pullArea(districtKey, {
        driverId: selectedDriverId || null,
      });
      setActiveRoute(null);
      setFeedback({ type: 'ok', text: c.dashboard.pullSuccess(res.acceptedCount) });
      await refreshAll();
    } catch (err) {
      setFeedback({ type: 'err', text: getFriendlyApiError(err, lang) });
    } finally {
      setPulling(false);
    }
  };

  if (loading && !dashboard) {
    return (
      <div className="rounded-[18px] p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/20 text-center">
        <p className="text-sm font-bold opacity-80">{c.loading}</p>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <RetryBanner
        lang={lang}
        message={error}
        onRetry={() => void refreshAll()}
        retrying={loading}
      />
    );
  }

  const stats = dashboard?.stats;

  return (
    <div className="space-y-5 text-start">
      {/* Emerald Dispatch Header Strip */}
      <section className="rounded-[20px] p-4 sm:p-5 bg-[#0F5B4A] text-[#F3EAD8] shadow-[0_10px_28px_rgba(10,66,55,0.22)] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-xl sm:text-2xl font-bold text-[#FFFFFF]">
              {c.dashboard.title}
            </h1>
            <span className="px-2.5 py-0.5 rounded-[8px] bg-[#0A4237] border border-[#F3EAD8]/20 text-xs font-extrabold text-[#FFD60A] num-ltr">
              {dashboard?.totalActiveAreasCount ?? 0}{' '}
              {c.isAr ? 'مناطق نشطة' : 'active areas'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#F3EAD8]/90">{c.dashboard.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/d/areas')}
          className="h-11 px-4 rounded-[12px] bg-[#0A4237] hover:bg-[#14584A] border border-[#F3EAD8]/25 text-[#F3EAD8] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shrink-0"
        >
          <Compass className="w-4 h-4 text-[#FFD60A]" aria-hidden="true" />
          <span>{c.dashboard.browseAllCta}</span>
        </button>
      </section>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className="rounded-[14px] p-3.5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border-2 border-[#0F5B4A] flex items-center justify-between gap-3 text-sm font-bold"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A] shrink-0" />
            <span>{feedback.text}</span>
          </span>
          {feedback.type === 'ok' && (
            <button
              type="button"
              onClick={() => navigate('/d/my-jobs')}
              className="px-3 py-1.5 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer shrink-0"
            >
              {c.detail.goToMyJobs}
            </button>
          )}
        </div>
      )}

      {/* MAP FIRST (~50vh) */}
      <section className="space-y-3" aria-label={c.dashboard.title}>
        <AreasLeafletMap
          areas={topAreas}
          selectedDistrictKey={selectedArea?.districtKey ?? null}
          onSelectArea={(area) => {
            setSelectedDistrictKey(area.districtKey);
            setActiveRoute(null);
          }}
          orgCoords={{ lat: org?.lat ?? 30.0444, lng: org?.lng ?? 31.2357 }}
          activeRoute={activeRoute}
          lang={lang}
          heightClass="h-[46vh] min-h-[300px] max-h-[440px]"
        />

        {/* Top ~3 Active Area Selector Chips */}
        {topAreas.length === 0 ? (
          <div className="rounded-[18px] p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 text-center space-y-1.5">
            <p className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
              {c.dashboard.noAreasTitle}
            </p>
            <p className="text-xs opacity-80">{c.dashboard.noAreasSub}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {topAreas.map((area) => {
              const isSelected = selectedArea?.districtKey === area.districtKey;
              return (
                <button
                  key={area.districtKey}
                  type="button"
                  onClick={() => {
                    setSelectedDistrictKey(area.districtKey);
                    setActiveRoute(null);
                  }}
                  className={`rounded-[16px] p-4 text-start border transition-colors cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A] shadow-[0_8px_22px_rgba(10,66,55,0.22)]'
                      : 'bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] border-[#0F5B4A]/22 hover:border-[#0F5B4A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-base font-bold flex items-center gap-1.5">
                      <MapPin className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#FFD60A]' : 'text-[#0F5B4A] dark:text-[#FFD60A]'}`} />
                      <span>{c.isAr ? area.nameAr : area.nameEn}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-[8px] text-[11px] font-extrabold num-ltr ${
                        isSelected
                          ? 'bg-[#FFD60A] text-[#12352C]'
                          : 'bg-[#0F5B4A] text-[#F3EAD8]'
                      }`}
                    >
                      {c.areas.openCount(area.openRequestCount)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {area.materials.slice(0, 3).map((m) => (
                      <span
                        key={m.materialKey}
                        className={`px-2 py-0.5 rounded-[6px] font-bold ${
                          isSelected
                            ? 'bg-[#0A4237] text-[#F3EAD8]'
                            : 'bg-[#F3EAD8] dark:bg-[#0A4237]'
                        }`}
                      >
                        {c.isAr ? m.nameAr : m.nameEn}{' '}
                        <span className="num-ltr">
                          {m.totalQuantity} {m.unit === 'liter' ? c.literUnit : c.kgUnit}
                        </span>
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-xs font-bold pt-1 opacity-90">
                    <span className="num-ltr">
                      {area.totalWeightKg} {c.kgUnit} · {formatEgp(area.totalEstimatedPiasters)} {c.currency}
                    </span>
                    {area.priorityRequestCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-[#FFD60A] bg-[#12352C] px-2 py-0.5 rounded-[6px] text-[10px] font-extrabold">
                        <Sparkles className="w-3 h-3" />
                        {c.areas.priorityCount(area.priorityRequestCount)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Selected Area Action Bar (Single Canary CTA on screen: Pull Whole Area) */}
        {selectedArea && (
          <div className="rounded-[18px] p-4 sm:p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                {c.isAr ? selectedArea.nameAr : selectedArea.nameEn} ·{' '}
                <span className="num-ltr">{c.areas.openCount(selectedArea.openRequestCount)}</span>
              </p>
              <p className="text-xs opacity-85">
                {c.isAr
                  ? `إجمالي الوزن التقديري ${selectedArea.totalWeightKg} كجم بقيمة ${formatEgp(selectedArea.totalEstimatedPiasters)} ج.م`
                  : `Est. total ${selectedArea.totalWeightKg} kg worth ${formatEgp(selectedArea.totalEstimatedPiasters)} EGP`}
                {activeRoute && (
                  <span className="ms-2 font-extrabold text-[#0F5B4A] dark:text-[#FFD60A] num-ltr">
                    · {c.round.totalDistance}: {activeRoute.distanceKm} {c.kmUnit}
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeDrivers.length > 0 && (
                <select
                  aria-label={c.detail.assignDriverLabel}
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  className="h-12 px-3 rounded-[12px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-xs font-bold"
                >
                  <option value="">{c.detail.noDriverYet}</option>
                  {activeDrivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({c.vehicleLabels[d.vehicleType] ?? d.vehicleType})
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => void handleShowRoute(selectedArea.districtKey)}
                disabled={loadingRoute}
                className="h-12 px-4 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Navigation className="w-4 h-4 text-[#FFD60A]" aria-hidden="true" />
                <span>{loadingRoute ? '...' : c.dashboard.showRouteBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => navigate(`/d/areas?district=${encodeURIComponent(selectedArea.districtKey)}&mode=list`)}
                className="h-12 px-4 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#0F5B4A]/25 text-[#12352C] dark:text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
              >
                {c.dashboard.viewAreaRequestsBtn}
              </button>

              <button
                type="button"
                onClick={() => void handlePullArea(selectedArea.districtKey)}
                disabled={pulling}
                className="h-12 px-5 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Package className="w-4 h-4" aria-hidden="true" />
                <span>{pulling ? '...' : c.dashboard.pullAreaBtn}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Compact Equal-Height Stat Strip (2x2 mobile, 4-col desktop, solid #FBF6EA cards) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-label={c.isAr ? 'ملخص الأداء' : 'Performance summary'}>
        {[
          {
            label: c.dashboard.jobsToday,
            value: String(stats?.jobsToday ?? 0),
            sub: `${c.dashboard.activeJobs}: ${stats?.activeJobsCount ?? 0}`,
            icon: Briefcase,
            onClick: () => navigate('/d/my-jobs'),
          },
          {
            label: c.dashboard.earningsToday,
            value: `${formatEgp(stats?.earningsTodayPiasters ?? 0)} ${c.currency}`,
            sub: `${c.dashboard.earningsMonth}: ${formatEgp(stats?.earningsMonthPiasters ?? 0)} ${c.currency}`,
            icon: Wallet,
            onClick: () => navigate('/d/wallet'),
          },
          {
            label: c.dashboard.openNear,
            value: String(stats?.openRequestsNearCount ?? 0),
            sub: `${c.dashboard.activeDrivers}: ${stats?.activeDriversCount ?? 0}`,
            icon: Truck,
            onClick: () => navigate('/d/areas'),
          },
          {
            label: c.dashboard.collectedToday,
            value: `${stats?.collectedTodayKg ?? 0} ${c.kgUnit}`,
            sub: `${c.dashboard.co2Today}: ${stats?.co2TodayKg ?? 0} ${c.kgUnit}`,
            icon: Scale,
            onClick: () => navigate('/d/reports'),
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="min-h-[126px] rounded-[18px] p-4 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 dark:border-[#F3EAD8]/18 shadow-[0_6px_18px_rgba(15,91,74,0.08)] flex flex-col justify-between text-start cursor-pointer hover:border-[#0F5B4A]"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="text-xs font-extrabold text-[#0F5B4A] dark:text-[#F3EAD8]">
                  {card.label}
                </span>
                <span className="w-8 h-8 rounded-[10px] bg-[#0F5B4A] text-[#FFD60A] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <p className="font-heading num-ltr tabular-nums text-2xl sm:text-[26px] font-bold text-[#0F5B4A] dark:text-[#FFD60A] leading-tight">
                {card.value}
              </p>
              <p className="text-[11px] font-semibold text-[#12352C]/80 dark:text-[#F3EAD8]/80 truncate w-full">
                {card.sub}
              </p>
            </button>
          );
        })}
      </section>

      {/* Honest Demo Notice */}
      <div className="rounded-[14px] p-3.5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/20 flex items-start gap-2.5 text-xs font-semibold opacity-90">
        <Leaf className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A] shrink-0 mt-0.5" aria-hidden="true" />
        <span>{c.demoNotice}</span>
      </div>
    </div>
  );
}
