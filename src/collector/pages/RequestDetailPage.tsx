import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatEgp } from '../../lib/money';
import type { OnDemandRouteResult } from '../../lib/collectorRules';
import { RetryBanner } from '../../citizen/components/RetryBanner';
import {
  collectorApi,
  getFriendlyApiError,
  type UnifiedCollectionRequest,
} from '../api';
import { useCollector } from '../CollectorContext';
import { getCollectorCopy } from '../collectorI18n';
import { AreasLeafletMap } from '../components/AreasLeafletMap';

interface RequestDetailPageProps {
  requestId: string;
}

export function RequestDetailPage({ requestId }: RequestDetailPageProps) {
  const { lang, navigate } = useApp();
  const { org, activeDrivers, refreshAll } = useCollector();
  const c = getCollectorCopy(lang);

  const [request, setRequest] = useState<UnifiedCollectionRequest | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [routeData, setRouteData] = useState<OnDemandRouteResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await collectorApi.getRequest(requestId);
      setRequest(res.request);
      if (res.request.assignedDriverId) {
        setSelectedDriverId(res.request.assignedDriverId);
      }
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [requestId, lang]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleShowRoute = async () => {
    setLoadingRoute(true);
    setError(null);
    try {
      const res = await collectorApi.getOnDemandRoute({ requestId });
      setRouteData(res.route);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingRoute(false);
    }
  };

  const handleAccept = async () => {
    setAccepting(true);
    setError(null);
    try {
      const res = await collectorApi.acceptRequest(requestId, {
        driverId: selectedDriverId || null,
      });
      setRequest(res.request);
      setSuccessMsg(
        c.isAr
          ? 'تم قبول الطلب بنجاح ونقله إلى شغلي.'
          : 'Request accepted and moved to My Jobs.'
      );
      await refreshAll();
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setAccepting(false);
    }
  };

  const BackIcon = c.isAr ? ArrowRight : ArrowLeft;

  return (
    <div className="space-y-5 text-start">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/d/areas')}
          className="h-10 px-3.5 rounded-[12px] bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <BackIcon className="w-4 h-4" />
          <span>{c.back}</span>
        </button>

        {request && (
          <span className="num-ltr text-xs font-mono font-bold opacity-75">{request.id}</span>
        )}
      </div>

      {error && (
        <RetryBanner
          lang={lang}
          message={error}
          onRetry={() => void loadDetail()}
          retrying={loading}
        />
      )}

      {successMsg && (
        <div
          role="status"
          className="rounded-[14px] p-4 bg-[#FBF6EA] dark:bg-[#0D4D3F] border-2 border-[#0F5B4A] flex flex-wrap items-center justify-between gap-3 text-sm font-bold"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{successMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => navigate('/d/my-jobs')}
            className="h-10 px-4 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
          >
            {c.detail.goToMyJobs}
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-[18px] p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 text-center text-sm font-bold">
          {c.loading}
        </div>
      ) : request ? (
        <>
          {/* Hero Summary */}
          <section className="rounded-[20px] p-5 bg-[#0F5B4A] text-[#F3EAD8] shadow-[0_10px_28px_rgba(10,66,55,0.22)] space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {request.isPriority && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold">
                  <Sparkles className="w-3.5 h-3.5" />
                  {c.dashboard.priorityTag}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-[8px] bg-[#0A4237] border border-[#F3EAD8]/20 text-xs font-bold">
                {c.sellerTypes[request.sellerType]}
              </span>
              <span className="px-2.5 py-1 rounded-[8px] bg-[#0A4237] border border-[#F3EAD8]/20 text-xs font-bold text-[#FFD60A]">
                {c.statusLabels[request.status] ?? request.status}
              </span>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-heading text-2xl font-bold text-[#FFFFFF]">
                  {request.sellerName}
                  {request.branchName ? ` — ${request.branchName}` : ''}
                </h1>
                <p className="text-xs sm:text-sm text-[#F3EAD8]/90 mt-1 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#FFD60A] shrink-0" />
                  <span>
                    {c.isAr ? request.districtNameAr : request.districtNameEn} · {request.address}
                  </span>
                </p>
              </div>
              <div className="text-end">
                <p className="text-xs opacity-80">{c.detail.estimatedValue}</p>
                <p className="font-heading num-ltr tabular-nums text-3xl font-bold text-[#FFD60A]">
                  {formatEgp(request.actualValuePiasters ?? request.estimatedValuePiasters)}{' '}
                  {c.currency}
                </p>
              </div>
            </div>
          </section>

          {/* Materials & Notes Card */}
          <section className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] space-y-4">
            <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
              {c.detail.materialsSection}
            </h2>
            <div className="divide-y divide-[#0F5B4A]/15">
              {request.items.map((item, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-extrabold">{c.isAr ? item.nameAr : item.nameEn}</p>
                    <p className="text-xs opacity-75 num-ltr">
                      {item.quantity}{' '}
                      {item.unit === 'liter'
                        ? c.literUnit
                        : item.unit === 'piece'
                          ? c.pieceUnit
                          : c.kgUnit}{' '}
                      × {formatEgp(item.unitPricePiasters)} {c.currency}
                    </p>
                  </div>
                  <p className="font-heading num-ltr font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {formatEgp(item.lineTotalPiasters)} {c.currency}
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#0F5B4A]/15 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-[12px] p-3 bg-[#F3EAD8] dark:bg-[#0A4237] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                <div>
                  <p className="opacity-75 font-semibold">{c.detail.preferredWindow}</p>
                  <p className="font-extrabold num-ltr">{request.preferredWindow}</p>
                </div>
              </div>
              <div className="rounded-[12px] p-3 bg-[#F3EAD8] dark:bg-[#0A4237]">
                <p className="opacity-75 font-semibold">{c.detail.notes}</p>
                <p className="font-bold mt-0.5">{request.notes || '—'}</p>
              </div>
            </div>
          </section>

          {/* On-Demand Straight-Line Route Card */}
          <section className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                  {c.detail.showRouteCta}
                </h2>
                <p className="text-xs opacity-80">{c.detail.routeNotice}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleShowRoute()}
                disabled={loadingRoute}
                className="h-11 px-4 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Navigation className="w-4 h-4 text-[#FFD60A]" />
                <span>{loadingRoute ? '...' : c.detail.showRouteCta}</span>
              </button>
            </div>

            {routeData && (
              <div className="space-y-2.5">
                <p className="text-xs font-extrabold text-[#0F5B4A] dark:text-[#FFD60A] num-ltr">
                  {c.round.totalDistance}: {routeData.distanceKm} {c.kmUnit}
                </p>
                <AreasLeafletMap
                  areas={[]}
                  selectedDistrictKey={null}
                  orgCoords={{ lat: org?.lat ?? 30.0444, lng: org?.lng ?? 31.2357 }}
                  activeRoute={routeData}
                  lang={lang}
                  heightClass="h-[280px]"
                />
              </div>
            )}
          </section>

          {/* Accept Request Action Card (Single Canary CTA on screen) */}
          {request.status === 'requested' ? (
            <section className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex-1">
                <label htmlFor="detail-driver" className="block text-xs font-extrabold mb-1.5">
                  {c.detail.assignDriverLabel}
                </label>
                <select
                  id="detail-driver"
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  className="w-full h-12 px-3 rounded-[12px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm font-bold"
                >
                  <option value="">{c.detail.noDriverYet}</option>
                  {activeDrivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({c.vehicleLabels[d.vehicleType] ?? d.vehicleType})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => void handleAccept()}
                disabled={accepting}
                className="h-12 px-7 rounded-[14px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <UserCheck className="w-4 h-4" />
                <span>{accepting ? '...' : c.detail.acceptCta}</span>
              </button>
            </section>
          ) : (
            <div className="rounded-[18px] p-4 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-bold">{c.detail.alreadyOwned}</p>
              <button
                type="button"
                onClick={() => navigate('/d/my-jobs')}
                className="h-11 px-5 rounded-[12px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
              >
                {c.detail.goToMyJobs}
              </button>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
