import { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  MapPin,
  Navigation,
  Scale,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatEgp } from '../../lib/money';
import type { OnDemandRouteResult } from '../../lib/collectorRules';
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

export function MyJobsPage() {
  const { lang } = useApp();
  const { org, activeDrivers, refreshAll, setWalletBalancePiasters } = useCollector();
  const c = getCollectorCopy(lang);

  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmed' | 'collected' | 'completed'>('all');
  const [jobs, setJobs] = useState<UnifiedCollectionRequest[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);

  // Confirm Actual Weight & Complete modal
  const [completeModalJob, setCompleteModalJob] = useState<UnifiedCollectionRequest | null>(null);
  const [actualInputs, setActualInputs] = useState<Record<string, string>>({});
  const [completing, setCompleting] = useState(false);

  // On-demand Route modal
  const [routeModal, setRouteModal] = useState<{
    jobTitle: string;
    route: OnDemandRouteResult;
  } | null>(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await collectorApi.listMyJobs({ status: statusFilter, limit: 20 });
      setJobs(res.items);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, lang]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await collectorApi.listMyJobs({
        status: statusFilter,
        limit: 20,
        cursor: nextCursor,
      });
      setJobs((prev) => {
        const seen = new Set(prev.map((j) => j.id));
        return [...prev, ...res.items.filter((j) => !seen.has(j.id))];
      });
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleAssignDriver = async (jobId: string, driverId: string) => {
    setBusyJobId(jobId);
    setError(null);
    try {
      const res = await collectorApi.assignDriver(jobId, driverId || null);
      setJobs((prev) => prev.map((j) => (j.id === jobId ? res.request : j)));
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusyJobId(null);
    }
  };

  const handleMarkCollected = async (jobId: string) => {
    setBusyJobId(jobId);
    setError(null);
    try {
      const res = await collectorApi.markCollected(jobId);
      setJobs((prev) => prev.map((j) => (j.id === jobId ? res.request : j)));
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusyJobId(null);
    }
  };

  const openCompleteModal = (job: UnifiedCollectionRequest) => {
    const initial: Record<string, string> = {};
    job.items.forEach((line, idx) => {
      initial[String(idx)] = String(line.quantity);
    });
    setActualInputs(initial);
    setCompleteModalJob(job);
  };

  const handleConfirmComplete = async () => {
    if (!completeModalJob) return;
    setCompleting(true);
    setError(null);
    try {
      const actualItems = completeModalJob.items.map((line, idx) => {
        const raw = Number(actualInputs[String(idx)]);
        const qty = Number.isFinite(raw) && raw > 0 ? raw : line.quantity;
        return {
          key: line.businessMaterial ?? line.catalogItemId ?? line.materialKey,
          material: line.businessMaterial,
          catalogItemId: line.catalogItemId,
          materialKey: line.materialKey,
          unit: line.unit,
          quantity: qty,
        };
      });
      const res = await collectorApi.completeJob(completeModalJob.id, actualItems);
      setWalletBalancePiasters(res.walletBalancePiasters);
      setCompleteModalJob(null);
      setStatusMsg(c.myJobs.completedSuccess);
      await Promise.all([loadJobs(), refreshAll()]);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setCompleting(false);
    }
  };

  const handleOpenRoute = async (job: UnifiedCollectionRequest) => {
    setBusyJobId(job.id);
    setError(null);
    try {
      const res = await collectorApi.getOnDemandRoute({ requestId: job.id });
      setRouteModal({
        jobTitle: `${job.sellerName} (${c.isAr ? job.districtNameAr : job.districtNameEn})`,
        route: res.route,
      });
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusyJobId(null);
    }
  };

  return (
    <div className="space-y-5 text-start">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-2">
          <Briefcase className="w-6 h-6" aria-hidden="true" />
          <span>{c.myJobs.title}</span>
        </h1>

        <div className="inline-flex flex-wrap p-1 rounded-[14px] bg-[#0F5B4A] text-[#F3EAD8] gap-1">
          {(
            [
              { id: 'all', label: c.myJobs.allTab },
              { id: 'confirmed', label: c.myJobs.confirmedTab },
              { id: 'collected', label: c.myJobs.collectedTab },
              { id: 'completed', label: c.myJobs.completedTab },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusFilter(t.id)}
              className={`h-9 px-3 rounded-[10px] text-xs font-extrabold cursor-pointer transition-colors ${
                statusFilter === t.id
                  ? 'bg-[#FFD60A] text-[#12352C]'
                  : 'text-[#F3EAD8] hover:bg-[#0A4237]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <RetryBanner
          lang={lang}
          message={error}
          onRetry={() => void loadJobs()}
          retrying={loading}
        />
      )}

      {statusMsg && (
        <div
          role="status"
          className="rounded-[14px] p-3.5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border-2 border-[#0F5B4A] flex items-center gap-2 text-sm font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{statusMsg}</span>
        </div>
      )}

      {loading ? (
        <p className="text-sm font-bold opacity-75">{c.loading}</p>
      ) : jobs.length === 0 ? (
        <div className="rounded-[18px] p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 text-center text-sm font-bold opacity-80">
          {c.myJobs.empty}
        </div>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => {
            const isCompleted = job.status === 'completed';
            const isConfirmed = job.status === 'confirmed';
            const isCollected = job.status === 'collected';
            return (
              <article
                key={job.id}
                className="rounded-[18px] p-4 sm:p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="num-ltr text-[11px] font-mono opacity-75">{job.id}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-[8px] text-[11px] font-extrabold ${
                          isCompleted
                            ? 'bg-[#0F5B4A] text-[#FFD60A]'
                            : 'bg-[#FFD60A] text-[#12352C]'
                        }`}
                      >
                        {c.statusLabels[job.status] ?? job.status}
                      </span>
                      {job.isPriority && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] bg-[#12352C] text-[#FFD60A] text-[10px] font-extrabold">
                          <Sparkles className="w-3 h-3" />
                          {c.dashboard.priorityTag}
                        </span>
                      )}
                      <span className="text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                        {c.sellerTypes[job.sellerType]}
                      </span>
                    </div>
                    <h2 className="font-heading text-lg font-bold">
                      {job.sellerName}
                      {job.branchName ? ` — ${job.branchName}` : ''}
                    </h2>
                    <p className="text-xs opacity-80 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A] shrink-0" />
                      <span>
                        {c.isAr ? job.districtNameAr : job.districtNameEn} · {job.address}
                      </span>
                    </p>
                  </div>

                  <div className="text-end">
                    <p className="font-heading num-ltr tabular-nums text-xl font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                      {formatEgp(job.actualValuePiasters ?? job.estimatedValuePiasters)}{' '}
                      {c.currency}
                    </p>
                    <p className="num-ltr text-xs font-bold opacity-75">
                      {job.totalWeightKg} {c.kgUnit}
                    </p>
                  </div>
                </div>

                {/* Items chips */}
                <div className="flex flex-wrap gap-1.5">
                  {(job.actualItems ?? job.items).map((it, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold"
                    >
                      {c.isAr ? it.nameAr : it.nameEn} ·{' '}
                      <span className="num-ltr">
                        {it.quantity}{' '}
                        {it.unit === 'liter'
                          ? c.literUnit
                          : it.unit === 'piece'
                            ? c.pieceUnit
                            : c.kgUnit}
                      </span>
                    </span>
                  ))}
                </div>

                {/* Driver Assignment + Action Controls */}
                <div className="pt-3 border-t border-[#0F5B4A]/15 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                    <label htmlFor={`driver-${job.id}`} className="text-xs font-bold">
                      {c.myJobs.assignDriver}:
                    </label>
                    <select
                      id={`driver-${job.id}`}
                      disabled={isCompleted || busyJobId === job.id}
                      value={job.assignedDriverId ?? ''}
                      onChange={(e) => void handleAssignDriver(job.id, e.target.value)}
                      className="h-10 px-2.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-xs font-bold disabled:opacity-60"
                    >
                      <option value="">{c.myJobs.unassigned}</option>
                      {activeDrivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({c.vehicleLabels[d.vehicleType] ?? d.vehicleType})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenRoute(job)}
                      disabled={busyJobId === job.id}
                      className="h-11 px-3.5 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#0F5B4A]/25 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" />
                      <span>{c.myJobs.routeBtn}</span>
                    </button>

                    {isConfirmed && (
                      <button
                        type="button"
                        onClick={() => void handleMarkCollected(job.id)}
                        disabled={busyJobId === job.id}
                        className="h-11 px-4 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold cursor-pointer disabled:opacity-60"
                      >
                        {c.myJobs.markCollected}
                      </button>
                    )}

                    {(isConfirmed || isCollected) && (
                      <button
                        type="button"
                        onClick={() => openCompleteModal(job)}
                        disabled={busyJobId === job.id}
                        className="h-11 px-4 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Scale className="w-4 h-4" />
                        <span>{c.myJobs.completeBtn}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          <LoadMoreButton
            lang={lang}
            hasMore={Boolean(nextCursor)}
            loading={loadingMore}
            onLoadMore={() => void handleLoadMore()}
          />
        </div>
      )}

      {/* Confirm Actual Weight & Complete Modal */}
      {completeModalJob && (
        <div
          className="fixed inset-0 z-50 bg-[#0A4237]/65 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={c.myJobs.modalTitle}
        >
          <div className="w-full max-w-md rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] border border-[#0F5B4A]/25 shadow-2xl p-5 sm:p-6 space-y-4 my-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                  {c.myJobs.modalTitle}
                </h2>
                <p className="text-xs opacity-80 mt-1">{c.myJobs.modalHint}</p>
              </div>
              <button
                type="button"
                onClick={() => setCompleteModalJob(null)}
                aria-label={c.close}
                className="w-9 h-9 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {completeModalJob.items.map((line, idx) => (
                <div
                  key={idx}
                  className="rounded-[12px] p-3 bg-[#F3EAD8] dark:bg-[#0A4237] flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-extrabold">{c.isAr ? line.nameAr : line.nameEn}</p>
                    <p className="text-[11px] opacity-75 num-ltr">
                      {formatEgp(line.unitPricePiasters)} {c.currency} /{' '}
                      {line.unit === 'liter'
                        ? c.literUnit
                        : line.unit === 'piece'
                          ? c.pieceUnit
                          : c.kgUnit}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0.1}
                      step={0.5}
                      aria-label={c.isAr ? line.nameAr : line.nameEn}
                      value={actualInputs[String(idx)] ?? String(line.quantity)}
                      onChange={(e) =>
                        setActualInputs((prev) => ({ ...prev, [String(idx)]: e.target.value }))
                      }
                      className="num-ltr w-24 h-10 px-2.5 rounded-[8px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0D4D3F] text-sm font-bold text-center"
                    />
                    <span className="text-xs font-bold">
                      {line.unit === 'liter'
                        ? c.literUnit
                        : line.unit === 'piece'
                          ? c.pieceUnit
                          : c.kgUnit}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCompleteModalJob(null)}
                className="h-11 px-4 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
              >
                {c.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmComplete()}
                disabled={completing}
                className="flex-1 h-11 px-4 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {completing ? '...' : c.myJobs.confirmCompleteCta}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* On-Demand Route Modal */}
      {routeModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0A4237]/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={routeModal.jobTitle}
        >
          <div className="w-full max-w-lg rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] border border-[#0F5B4A]/25 shadow-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                  {routeModal.jobTitle}
                </h2>
                <p className="text-xs opacity-80 num-ltr">
                  {c.round.totalDistance}: {routeModal.route.distanceKm} {c.kmUnit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRouteModal(null)}
                aria-label={c.close}
                className="w-9 h-9 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <AreasLeafletMap
              areas={[]}
              selectedDistrictKey={null}
              orgCoords={{ lat: org?.lat ?? 30.0444, lng: org?.lng ?? 31.2357 }}
              activeRoute={routeModal.route}
              lang={lang}
              heightClass="h-[300px]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
