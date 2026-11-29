import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  MapPin,
  Play,
  Plus,
  Route as RouteIcon,
  Save,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  buildManualRoundRoute,
  type AreaClusterSummary,
  type ManualRoundStop,
} from '../../lib/collectorRules';
import { RetryBanner } from '../../citizen/components/RetryBanner';
import {
  collectorApi,
  getFriendlyApiError,
  type CollectorRound,
  type UnifiedCollectionRequest,
} from '../api';
import { useCollector } from '../CollectorContext';
import { getCollectorCopy } from '../collectorI18n';
import { AreasLeafletMap } from '../components/AreasLeafletMap';

export function RoundPage() {
  const { lang } = useApp();
  const { org } = useCollector();
  const c = getCollectorCopy(lang);

  const [activeRound, setActiveRound] = useState<CollectorRound | null>(null);
  const [title, setTitle] = useState('');
  const [stops, setStops] = useState<ManualRoundStop[]>([]);
  const [areas, setAreas] = useState<AreaClusterSummary[]>([]);
  const [myJobs, setMyJobs] = useState<UnifiedCollectionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [roundsRes, areasRes, jobsRes] = await Promise.all([
        collectorApi.listRounds(),
        collectorApi.listAreas(),
        collectorApi.listMyJobs({ status: 'confirmed', limit: 30 }),
      ]);
      setActiveRound(roundsRes.activeRound);
      if (roundsRes.activeRound) {
        setTitle(roundsRes.activeRound.title);
        setStops(roundsRes.activeRound.stops);
      } else {
        setTitle('');
        setStops([]);
      }
      setAreas(areasRes.areas);
      setMyJobs(jobsRes.items);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const previewRoute = useMemo(() => {
    if (stops.length === 0) return null;
    return buildManualRoundRoute(
      { lat: org?.lat ?? 30.0444, lng: org?.lng ?? 31.2357 },
      stops
    );
  }, [stops, org?.lat, org?.lng]);

  const addAreaStop = (area: AreaClusterSummary) => {
    const id = `area_${area.districtKey}`;
    if (stops.some((s) => s.id === id)) return;
    setStops((prev) => [
      ...prev,
      {
        id,
        type: 'area',
        labelAr: area.nameAr,
        labelEn: area.nameEn,
        districtKey: area.districtKey,
        lat: area.lat,
        lng: area.lng,
        completed: false,
      },
    ]);
  };

  const addJobStop = (job: UnifiedCollectionRequest) => {
    const id = `req_${job.id}`;
    if (stops.some((s) => s.id === id)) return;
    setStops((prev) => [
      ...prev,
      {
        id,
        type: 'request',
        requestId: job.id,
        source: job.source,
        labelAr: `${job.sellerName} (${job.districtNameAr})`,
        labelEn: `${job.sellerName} (${job.districtNameEn})`,
        districtKey: job.districtKey,
        lat: job.lat,
        lng: job.lng,
        completed: false,
      },
    ]);
  };

  const moveStop = (index: number, delta: -1 | 1) => {
    setStops((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const toggleDone = (id: string) => {
    setStops((prev) => prev.map((s) => (s.id === id ? { ...s, completed: !s.completed } : s)));
  };

  const removeStop = (id: string) => {
    setStops((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSaveOrStart = async (nextStatus?: 'active' | 'completed') => {
    if (stops.length === 0 && nextStatus !== 'completed') {
      setError(c.round.noStops);
      return;
    }
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const roundTitle = title.trim() || (c.isAr ? 'جولة جمع يدوية' : 'Manual Collection Round');
      if (activeRound) {
        const res = await collectorApi.updateRound(activeRound.id, {
          title: roundTitle,
          stops,
          status: nextStatus ?? 'active',
        });
        if (nextStatus === 'completed') {
          setActiveRound(null);
          setStops([]);
          setTitle('');
          setStatusMsg(c.isAr ? 'تم إنهاء الجولة اليدوية وحفظها.' : 'Manual round completed.');
        } else {
          setActiveRound(res.round);
          setStops(res.round.stops);
          setStatusMsg(c.isAr ? 'تم حفظ تعديلات الجولة.' : 'Round updated.');
        }
      } else {
        const res = await collectorApi.startRound({ title: roundTitle, stops });
        setActiveRound(res.round);
        setStops(res.round.stops);
        setStatusMsg(c.isAr ? 'تم بدء الجولة اليدوية بنجاح.' : 'Manual round started.');
      }
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 text-start">
      {/* Header */}
      <section className="rounded-[20px] p-5 bg-[#0F5B4A] text-[#F3EAD8] shadow-[0_10px_28px_rgba(10,66,55,0.22)] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-heading text-2xl font-bold text-[#FFFFFF] flex items-center gap-2">
            <RouteIcon className="w-6 h-6 text-[#FFD60A]" aria-hidden="true" />
            <span>{c.round.title}</span>
          </h1>
          {previewRoute && (
            <span className="px-3 py-1 rounded-[10px] bg-[#0A4237] border border-[#F3EAD8]/20 text-xs font-extrabold text-[#FFD60A] num-ltr">
              {c.round.totalDistance}: {previewRoute.totalDistanceKm} {c.kmUnit}
            </span>
          )}
        </div>
        <p className="text-xs sm:text-sm text-[#F3EAD8]/90">{c.round.subtitle}</p>
      </section>

      {error && (
        <RetryBanner lang={lang} message={error} onRetry={() => void loadAll()} retrying={loading} />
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

      {/* Map showing ONLY chosen stops in manual order */}
      {previewRoute && (
        <AreasLeafletMap
          areas={[]}
          selectedDistrictKey={null}
          orgCoords={{ lat: org?.lat ?? 30.0444, lng: org?.lng ?? 31.2357 }}
          activeRoute={previewRoute}
          roundStops={stops}
          lang={lang}
          heightClass="h-[340px]"
        />
      )}

      {/* Round Builder Card */}
      <section className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-7">
            <label htmlFor="round-title" className="block text-xs font-extrabold mb-1.5">
              {c.round.roundTitleLabel}
            </label>
            <input
              id="round-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={c.round.roundTitlePlaceholder}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm font-semibold"
            />
          </div>
          <div className="sm:col-span-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleSaveOrStart('active')}
              disabled={saving || stops.length === 0}
              className="flex-1 h-11 px-4 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {activeRound ? <Save className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{activeRound ? c.round.saveBtn : c.round.startBtn}</span>
            </button>
            {activeRound && (
              <button
                type="button"
                onClick={() => void handleSaveOrStart('completed')}
                disabled={saving}
                className="h-11 px-4 rounded-[12px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {c.round.completeBtn}
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
            {c.round.selectedStops} ({stops.length})
          </h2>

          {stops.length === 0 ? (
            <p className="text-xs font-semibold opacity-75 py-3">{c.round.noStops}</p>
          ) : (
            <ol className="space-y-2">
              {stops.map((stop, idx) => (
                <li
                  key={stop.id}
                  className={`rounded-[14px] p-3.5 border flex flex-wrap items-center justify-between gap-3 ${
                    stop.completed
                      ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                      : 'bg-[#F3EAD8] dark:bg-[#0A4237] border-[#0F5B4A]/20'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[#FFD60A] text-[#12352C] text-xs font-extrabold inline-flex items-center justify-center shrink-0 num-ltr">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className={`text-sm font-extrabold truncate ${stop.completed ? 'line-through opacity-85' : ''}`}>
                        {c.isAr ? stop.labelAr : stop.labelEn}
                      </p>
                      <p className="text-[11px] opacity-80">
                        {stop.type === 'area'
                          ? c.isAr
                            ? 'منطقة كاملة'
                            : 'Area stop'
                          : c.isAr
                            ? 'طلب مقبول'
                            : 'Accepted job'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleDone(stop.id)}
                      className="h-9 px-3 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] border border-[#F3EAD8]/20 text-[11px] font-extrabold cursor-pointer"
                    >
                      {c.round.markDone}
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStop(idx, -1)}
                      disabled={idx === 0}
                      aria-label={c.round.moveUp}
                      className="w-9 h-9 rounded-[8px] bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStop(idx, 1)}
                      disabled={idx === stops.length - 1}
                      aria-label={c.round.moveDown}
                      className="w-9 h-9 rounded-[8px] bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeStop(stop.id)}
                      aria-label={c.round.remove}
                      className="w-9 h-9 rounded-[8px] bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#FFD60A] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      {/* Pickers: Open Areas & Accepted Jobs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-[18px] p-4 sm:p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 space-y-3">
          <h2 className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#FFD60A] flex items-center gap-1.5">
            <MapPin className="w-4 h-4" />
            <span>{c.round.addAreaStops}</span>
          </h2>
          {areas.length === 0 ? (
            <p className="text-xs opacity-75">{c.dashboard.noAreasTitle}</p>
          ) : (
            <div className="space-y-2">
              {areas.map((a) => {
                const alreadyAdded = stops.some((s) => s.id === `area_${a.districtKey}`);
                return (
                  <div
                    key={a.districtKey}
                    className="rounded-[12px] p-3 bg-[#F3EAD8] dark:bg-[#0A4237] flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-extrabold">
                        {c.isAr ? a.nameAr : a.nameEn}
                      </p>
                      <p className="text-[11px] opacity-80 num-ltr">
                        {c.areas.openCount(a.openRequestCount)} · {a.totalWeightKg} {c.kgUnit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addAreaStop(a)}
                      disabled={alreadyAdded}
                      className="h-9 px-3 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{alreadyAdded ? (c.isAr ? 'مضافة' : 'Added') : c.isAr ? 'إضافة' : 'Add'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-[18px] p-4 sm:p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 space-y-3">
          <h2 className="font-heading text-base font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
            {c.round.addJobStops}
          </h2>
          {myJobs.length === 0 ? (
            <p className="text-xs opacity-75">{c.myJobs.empty}</p>
          ) : (
            <div className="space-y-2">
              {myJobs.map((job) => {
                const alreadyAdded = stops.some((s) => s.id === `req_${job.id}`);
                return (
                  <div
                    key={job.id}
                    className="rounded-[12px] p-3 bg-[#F3EAD8] dark:bg-[#0A4237] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold truncate">{job.sellerName}</p>
                      <p className="text-[11px] opacity-80 truncate">
                        {c.isAr ? job.districtNameAr : job.districtNameEn} · {job.totalWeightKg} {c.kgUnit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addJobStop(job)}
                      disabled={alreadyAdded}
                      className="h-9 px-3 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{alreadyAdded ? (c.isAr ? 'مضافة' : 'Added') : c.isAr ? 'إضافة' : 'Add'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
