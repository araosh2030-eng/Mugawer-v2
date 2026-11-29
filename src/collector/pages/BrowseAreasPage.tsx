import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Filter,
  Layers,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  Package,
  Search,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { COLLECTOR_MATERIALS, EGYPT_DISTRICTS } from '../../config/collectorConfig';
import { formatEgp } from '../../lib/money';
import type { AreaClusterSummary, OnDemandRouteResult } from '../../lib/collectorRules';
import { LoadMoreButton } from '../../citizen/components/LoadMoreButton';
import { RetryBanner } from '../../citizen/components/RetryBanner';
import {
  collectorApi,
  getFriendlyApiError,
  type UnifiedCollectionRequest,
} from '../api';
import { useCollector } from '../CollectorContext';
import { getCollectorCopy } from '../collectorI18n';
import { AreasLeafletMap } from '../components/AreasLeafletMap';

type ViewMode = 'map' | 'quantities' | 'list';

export function BrowseAreasPage() {
  const { lang, navigate, searchParams } = useApp();
  const { org, activeDrivers, refreshAll } = useCollector();
  const c = getCollectorCopy(lang);

  const initialDistrict = searchParams.get('district') ?? 'all';
  const initialModeParam = searchParams.get('mode');
  const initialMode: ViewMode =
    initialModeParam === 'list' || initialModeParam === 'quantities' ? initialModeParam : 'map';

  const [mode, setMode] = useState<ViewMode>(initialMode);
  const [material, setMaterial] = useState<string>('all');
  const [district, setDistrict] = useState<string>(initialDistrict);
  const [minQuantity, setMinQuantity] = useState<string>('');
  const [searchText, setSearchText] = useState<string>('');
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');

  const [areas, setAreas] = useState<AreaClusterSummary[]>([]);
  const [selectedAreaKey, setSelectedAreaKey] = useState<string | null>(
    initialDistrict !== 'all' ? initialDistrict : null
  );
  const [activeRoute, setActiveRoute] = useState<OnDemandRouteResult | null>(null);
  const [requests, setRequests] = useState<UnifiedCollectionRequest[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [totalOpenCount, setTotalOpenCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pullingDistrict, setPullingDistrict] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const parsedMinQty = Number(minQuantity) > 0 ? Number(minQuantity) : undefined;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [areasRes, reqRes] = await Promise.all([
        collectorApi.listAreas({ material, minQuantity: parsedMinQty }),
        collectorApi.listRequests({
          material,
          district,
          minQuantity: parsedMinQty,
          q: searchText,
          limit: 20,
        }),
      ]);
      setAreas(areasRes.areas);
      setRequests(reqRes.items);
      setNextCursor(reqRes.nextCursor);
      setTotalOpenCount(reqRes.totalOpenCount);
      if (areasRes.areas.length > 0) {
        setSelectedAreaKey((prev) =>
          prev && areasRes.areas.some((a) => a.districtKey === prev)
            ? prev
            : areasRes.areas[0].districtKey
        );
      } else {
        setSelectedAreaKey(null);
      }
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [material, district, parsedMinQty, searchText, lang]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const reqRes = await collectorApi.listRequests({
        material,
        district,
        minQuantity: parsedMinQty,
        q: searchText,
        limit: 20,
        cursor: nextCursor,
      });
      setRequests((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...reqRes.items.filter((r) => !seen.has(r.id))];
      });
      setNextCursor(reqRes.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  const handlePullArea = async (districtKey: string) => {
    setPullingDistrict(districtKey);
    setBannerMsg(null);
    setError(null);
    try {
      const res = await collectorApi.pullArea(districtKey, {
        driverId: selectedDriverId || null,
      });
      setActiveRoute(null);
      setBannerMsg(c.dashboard.pullSuccess(res.acceptedCount));
      await Promise.all([loadData(), refreshAll()]);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setPullingDistrict(null);
    }
  };

  const handleShowAreaRoute = async (districtKey: string) => {
    setError(null);
    try {
      const res = await collectorApi.getOnDemandRoute({ district: districtKey });
      setActiveRoute(res.route);
      setMode('map');
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  const selectedArea =
    areas.find((a) => a.districtKey === selectedAreaKey) ?? areas[0] ?? null;

  return (
    <div className="space-y-5 text-start">
      {/* Header + 3 Mode Switcher (Map default | Quantities | Plain List) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
            {c.areas.title}
          </h1>
          <p className="text-xs font-bold opacity-80 mt-0.5 num-ltr">
            {c.areas.openCount(totalOpenCount)}
          </p>
        </div>

        <div
          role="tablist"
          className="inline-flex p-1 rounded-[14px] bg-[#0F5B4A] text-[#F3EAD8] gap-1"
        >
          {(
            [
              { id: 'map', label: c.areas.modeMap, icon: MapIcon },
              { id: 'quantities', label: c.areas.modeQuantities, icon: Layers },
              { id: 'list', label: c.areas.modeList, icon: List },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(tab.id)}
                className={`h-10 px-3.5 rounded-[10px] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#FFD60A] text-[#12352C]'
                    : 'text-[#F3EAD8] hover:bg-[#0A4237]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters Card (solid #FBF6EA) */}
      <section className="rounded-[18px] p-4 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
          <Filter className="w-4 h-4" aria-hidden="true" />
          <span>{c.isAr ? 'تصفية الطلبات والمناطق' : 'Filter Areas & Requests'}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="f-material" className="block text-[11px] font-bold mb-1">
              {c.areas.filterMaterial}
            </label>
            <select
              id="f-material"
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-xs font-bold"
            >
              <option value="all">{c.areas.allOption}</option>
              {Object.values(COLLECTOR_MATERIALS).map((m) => (
                <option key={m.key} value={m.key}>
                  {c.isAr ? m.nameAr : m.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="f-district" className="block text-[11px] font-bold mb-1">
              {c.areas.filterDistrict}
            </label>
            <select
              id="f-district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-xs font-bold"
            >
              <option value="all">{c.areas.allOption}</option>
              {EGYPT_DISTRICTS.map((d) => (
                <option key={d.key} value={d.key}>
                  {c.isAr ? d.nameAr : d.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="f-minqty" className="block text-[11px] font-bold mb-1">
              {c.areas.filterMinQty}
            </label>
            <input
              id="f-minqty"
              type="number"
              min={0}
              step={1}
              value={minQuantity}
              onChange={(e) => setMinQuantity(e.target.value)}
              placeholder="0"
              className="num-ltr w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-xs font-bold"
            />
          </div>

          <div>
            <label htmlFor="f-search" className="block text-[11px] font-bold mb-1">
              {c.isAr ? 'بحث سريع' : 'Quick Search'}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute top-3.5 start-3 text-[#0F5B4A] dark:text-[#FFD60A]" />
              <input
                id="f-search"
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={c.areas.searchPlaceholder}
                className="w-full h-11 ps-9 pe-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-xs font-semibold"
              />
            </div>
          </div>
        </div>
      </section>

      {error && (
        <RetryBanner
          lang={lang}
          message={error}
          onRetry={() => void loadData()}
          retrying={loading}
        />
      )}

      {bannerMsg && (
        <div
          role="status"
          className="rounded-[14px] p-3.5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border-2 border-[#0F5B4A] flex items-center justify-between gap-3 text-sm font-bold"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{bannerMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => navigate('/d/my-jobs')}
            className="px-3 py-1.5 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
          >
            {c.detail.goToMyJobs}
          </button>
        </div>
      )}

      {/* MODE 1: MAP VIEW */}
      {mode === 'map' && (
        <div className="space-y-4">
          <AreasLeafletMap
            areas={areas}
            selectedDistrictKey={selectedArea?.districtKey ?? null}
            onSelectArea={(a) => {
              setSelectedAreaKey(a.districtKey);
              setActiveRoute(null);
            }}
            orgCoords={{ lat: org?.lat ?? 30.0444, lng: org?.lng ?? 31.2357 }}
            activeRoute={activeRoute}
            lang={lang}
            heightClass="h-[48vh] min-h-[320px] max-h-[480px]"
          />

          {selectedArea && (
            <div className="rounded-[18px] p-4 sm:p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {c.isAr ? selectedArea.nameAr : selectedArea.nameEn}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold num-ltr">
                    {c.areas.openCount(selectedArea.openRequestCount)}
                  </span>
                  {selectedArea.priorityRequestCount > 0 && (
                    <span className="px-2 py-0.5 rounded-[8px] bg-[#FFD60A] text-[#12352C] text-[11px] font-extrabold">
                      {c.areas.priorityCount(selectedArea.priorityRequestCount)}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedArea.materials.map((m) => (
                    <span
                      key={m.materialKey}
                      className="px-2.5 py-1 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold"
                    >
                      {c.isAr ? m.nameAr : m.nameEn}:{' '}
                      <span className="num-ltr">
                        {m.totalQuantity} {m.unit === 'liter' ? c.literUnit : c.kgUnit}
                      </span>
                    </span>
                  ))}
                </div>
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
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => void handleShowAreaRoute(selectedArea.districtKey)}
                  className="h-12 px-4 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-4 h-4 text-[#FFD60A]" />
                  <span>{c.dashboard.showRouteBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDistrict(selectedArea.districtKey);
                    setMode('list');
                  }}
                  className="h-12 px-4 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#0F5B4A]/25 text-xs font-extrabold cursor-pointer"
                >
                  {c.dashboard.viewAreaRequestsBtn}
                </button>

                <button
                  type="button"
                  onClick={() => void handlePullArea(selectedArea.districtKey)}
                  disabled={pullingDistrict === selectedArea.districtKey}
                  className="h-12 px-5 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Package className="w-4 h-4" />
                  <span>
                    {pullingDistrict === selectedArea.districtKey ? '...' : c.dashboard.pullAreaBtn}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: QUANTITIES BY AREA */}
      {mode === 'quantities' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {areas.length === 0 ? (
            <div className="md:col-span-2 rounded-[18px] p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 text-center text-sm font-bold opacity-80">
              {c.areas.emptyRequests}
            </div>
          ) : (
            areas.map((area) => (
              <article
                key={area.districtKey}
                className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-1.5">
                        <MapPin className="w-4 h-4" />
                        <span>{c.isAr ? area.nameAr : area.nameEn}</span>
                      </h2>
                      <p className="text-xs opacity-80 num-ltr mt-0.5">
                        {area.distanceKm !== null ? `${area.distanceKm} ${c.kmUnit} · ` : ''}
                        {area.totalWeightKg} {c.kgUnit} ·{' '}
                        {formatEgp(area.totalEstimatedPiasters)} {c.currency}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold num-ltr">
                      {c.areas.openCount(area.openRequestCount)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {area.materials.map((m) => (
                      <div
                        key={m.materialKey}
                        className="rounded-[12px] p-2.5 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#0F5B4A]/15"
                      >
                        <p className="text-xs font-extrabold">{c.isAr ? m.nameAr : m.nameEn}</p>
                        <p className="font-heading num-ltr text-base font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                          {m.totalQuantity} {m.unit === 'liter' ? c.literUnit : c.kgUnit}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#0F5B4A]/15">
                  <button
                    type="button"
                    onClick={() => {
                      setDistrict(area.districtKey);
                      setMode('list');
                    }}
                    className="flex-1 h-11 px-3 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
                  >
                    {c.dashboard.viewAreaRequestsBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePullArea(area.districtKey)}
                    disabled={pullingDistrict === area.districtKey}
                    className="flex-1 h-11 px-3 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer disabled:opacity-60"
                  >
                    {pullingDistrict === area.districtKey ? '...' : c.dashboard.pullAreaBtn}
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* MODE 3: PLAIN LIST (Priority First + Cursor Pagination) */}
      {mode === 'list' && (
        <div className="space-y-3">
          {loading ? (
            <p className="text-sm font-bold opacity-75">{c.loading}</p>
          ) : requests.length === 0 ? (
            <div className="rounded-[18px] p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 text-center text-sm font-bold opacity-80">
              {c.areas.emptyRequests}
            </div>
          ) : (
            <>
              {requests.map((req) => (
                <article
                  key={req.id}
                  className="rounded-[18px] p-4 sm:p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {req.isPriority && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[8px] bg-[#FFD60A] text-[#12352C] text-[11px] font-extrabold">
                          <Sparkles className="w-3 h-3" />
                          {c.dashboard.priorityTag}
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-[11px] font-bold">
                        {c.sellerTypes[req.sellerType]}
                      </span>
                      <span className="text-xs font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                        {c.isAr ? req.districtNameAr : req.districtNameEn}
                      </span>
                      {req.distanceKm !== null && (
                        <span className="num-ltr text-xs font-bold opacity-75">
                          · {req.distanceKm} {c.kmUnit}
                        </span>
                      )}
                    </div>

                    <h3 className="font-heading text-base font-bold truncate">
                      {req.sellerName}
                      {req.branchName ? ` — ${req.branchName}` : ''}
                    </h3>
                    <p className="text-xs opacity-80 truncate">{req.address}</p>

                    <div className="flex flex-wrap gap-1.5">
                      {req.items.map((item, idx) => (
                        <span
                          key={`${req.id}-${idx}`}
                          className="px-2.5 py-1 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold"
                        >
                          {c.isAr ? item.nameAr : item.nameEn} ·{' '}
                          <span className="num-ltr">
                            {item.quantity}{' '}
                            {item.unit === 'liter'
                              ? c.literUnit
                              : item.unit === 'piece'
                                ? c.pieceUnit
                                : c.kgUnit}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="text-end">
                      <p className="font-heading num-ltr tabular-nums text-xl font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                        {formatEgp(req.estimatedValuePiasters)} {c.currency}
                      </p>
                      <p className="num-ltr text-xs font-bold opacity-75">
                        {req.totalWeightKg} {c.kgUnit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/d/requests/${encodeURIComponent(req.id)}`)}
                      className="h-11 px-4 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
                    >
                      {c.areas.inspectBtn}
                    </button>
                  </div>
                </article>
              ))}

              <LoadMoreButton
                lang={lang}
                hasMore={Boolean(nextCursor)}
                loading={loadingMore}
                onLoadMore={() => void handleLoadMore()}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
