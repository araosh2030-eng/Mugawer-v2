import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Edit3, Phone, Plus, Star, Truck, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { COLLECTOR_CONFIG, type CollectorVehicleType } from '../../config/collectorConfig';
import { LoadMoreButton } from '../../citizen/components/LoadMoreButton';
import { RetryBanner } from '../../citizen/components/RetryBanner';
import { collectorApi, getFriendlyApiError, type CollectorDriver } from '../api';
import { useCollector } from '../CollectorContext';
import { getCollectorCopy } from '../collectorI18n';

export function FleetPage() {
  const { lang } = useApp();
  const { org, refreshAll } = useCollector();
  const c = getCollectorCopy(lang);

  const [drivers, setDrivers] = useState<CollectorDriver[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingDriver, setEditingDriver] = useState<CollectorDriver | null>(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [vehicleType, setVehicleType] = useState<CollectorVehicleType>('pickup');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await collectorApi.listDrivers({ limit: 20 });
      setDrivers(res.items);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadDrivers();
  }, [loadDrivers]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await collectorApi.listDrivers({ limit: 20, cursor: nextCursor });
      setDrivers((prev) => {
        const seen = new Set(prev.map((d) => d.id));
        return [...prev, ...res.items.filter((d) => !seen.has(d.id))];
      });
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  const openAddForm = () => {
    setEditingDriver(null);
    setName('');
    setMobile('');
    setVehicleType('pickup');
    setVehiclePlate('');
    setShowForm(true);
  };

  const openEditForm = (d: CollectorDriver) => {
    setEditingDriver(d);
    setName(d.name);
    setMobile(d.mobile);
    setVehicleType(d.vehicleType);
    setVehiclePlate(d.vehiclePlate);
    setShowForm(true);
  };

  const handleSaveDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setBanner(null);
    try {
      if (editingDriver) {
        await collectorApi.updateDriver(editingDriver.id, {
          name: name.trim(),
          mobile: mobile.trim(),
          vehicleType,
          vehiclePlate: vehiclePlate.trim(),
        });
        setBanner(c.isAr ? 'تم تحديث بيانات السائق بنجاح.' : 'Driver updated.');
      } else {
        await collectorApi.createDriver({
          name: name.trim(),
          mobile: mobile.trim(),
          vehicleType,
          vehiclePlate: vehiclePlate.trim(),
        });
        setBanner(c.isAr ? 'تم إضافة السائق إلى أسطول الجهة.' : 'Driver added to your fleet.');
      }
      setShowForm(false);
      await Promise.all([loadDrivers(), refreshAll()]);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (d: CollectorDriver) => {
    setError(null);
    try {
      const res = await collectorApi.updateDriver(d.id, { active: !d.active });
      setDrivers((prev) => prev.map((x) => (x.id === d.id ? res.driver : x)));
      await refreshAll();
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  return (
    <div className="space-y-5 text-start">
      {/* Header + Weekly Org Rating Banner */}
      <section className="rounded-[20px] p-5 bg-[#0F5B4A] text-[#F3EAD8] shadow-[0_10px_28px_rgba(10,66,55,0.22)] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-bold text-[#FFFFFF] flex items-center gap-2">
            <Truck className="w-6 h-6 text-[#FFD60A]" aria-hidden="true" />
            <span>{c.fleet.title}</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#F3EAD8]/90">{c.fleet.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {org && (
            <div className="rounded-[12px] px-3.5 py-2 bg-[#0A4237] border border-[#F3EAD8]/20 text-xs">
              <p className="opacity-80">{c.moreMenu.weeklyRating}</p>
              <p className="font-heading num-ltr text-base font-bold text-[#FFD60A] flex items-center gap-1">
                <Star className="w-4 h-4 fill-[#FFD60A]" />
                {org.ratingScore.toFixed(1)} / 5 ({org.ratingCount})
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={openAddForm}
            className="h-12 px-5 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{c.fleet.addBtn}</span>
          </button>
        </div>
      </section>

      {error && (
        <RetryBanner
          lang={lang}
          message={error}
          onRetry={() => void loadDrivers()}
          retrying={loading}
        />
      )}

      {banner && (
        <div
          role="status"
          className="rounded-[14px] p-3.5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border-2 border-[#0F5B4A] flex items-center gap-2 text-sm font-bold"
        >
          <CheckCircle2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{banner}</span>
        </div>
      )}

      {/* Drivers Grid */}
      {loading ? (
        <p className="text-sm font-bold opacity-75">{c.loading}</p>
      ) : drivers.length === 0 ? (
        <div className="rounded-[18px] p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 text-center text-sm font-bold opacity-80">
          {c.fleet.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {drivers.map((d) => (
            <article
              key={d.id}
              className="rounded-[18px] p-4 sm:p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-heading text-lg font-bold">{d.name}</h2>
                    <span
                      className={`px-2 py-0.5 rounded-[6px] text-[11px] font-extrabold ${
                        d.active
                          ? 'bg-[#0F5B4A] text-[#FFD60A]'
                          : 'bg-[#F3EAD8] dark:bg-[#0A4237] opacity-75'
                      }`}
                    >
                      {d.active ? c.fleet.activeStatus : c.fleet.inactiveStatus}
                    </span>
                  </div>
                  <p className="text-xs font-bold opacity-85 flex items-center gap-1.5 num-ltr">
                    <Phone className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" />
                    <span>{d.mobile}</span>
                  </p>
                  <p className="text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {c.vehicleLabels[d.vehicleType] ?? d.vehicleType}
                    {d.vehiclePlate ? ` · ${d.vehiclePlate}` : ''}
                  </p>
                </div>

                <div className="rounded-[12px] px-3 py-2 bg-[#F3EAD8] dark:bg-[#0A4237] text-center shrink-0">
                  <p className="font-heading num-ltr text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {d.completedJobsCount}
                  </p>
                  <p className="text-[10px] font-bold opacity-75">
                    {c.isAr ? 'مهمة مكتملة' : 'completed'}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#0F5B4A]/15 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditForm(d)}
                  className="h-10 px-3.5 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#0F5B4A]/20 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{c.fleet.editBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleActive(d)}
                  className="h-10 px-3.5 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
                >
                  {d.active ? c.fleet.toggleDeactivate : c.fleet.toggleActive}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <LoadMoreButton
        lang={lang}
        hasMore={Boolean(nextCursor)}
        loading={loadingMore}
        onLoadMore={() => void handleLoadMore()}
      />

      {/* Add/Edit Driver Modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-[#0A4237]/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveDriver}
            className="w-full max-w-md rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] border border-[#0F5B4A]/25 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                {editingDriver ? c.fleet.editBtn : c.fleet.addBtn}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label={c.close}
                className="w-9 h-9 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="drv-name" className="block text-xs font-extrabold mb-1.5">
                {c.fleet.nameLabel} *
              </label>
              <input
                id="drv-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={c.isAr ? 'مثال: محمود حسن' : 'e.g. Mahmoud Hassan'}
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
              />
            </div>

            <div>
              <label htmlFor="drv-mobile" className="block text-xs font-extrabold mb-1.5">
                {c.fleet.mobileLabel} *
              </label>
              <input
                id="drv-mobile"
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="01012345678"
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="drv-vehicle" className="block text-xs font-extrabold mb-1.5">
                  {c.fleet.vehicleTypeLabel} *
                </label>
                <select
                  id="drv-vehicle"
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as CollectorVehicleType)}
                  className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-xs font-bold"
                >
                  {COLLECTOR_CONFIG.vehicleTypes.map((vt) => (
                    <option key={vt} value={vt}>
                      {c.vehicleLabels[vt] ?? vt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="drv-plate" className="block text-xs font-extrabold mb-1.5">
                  {c.fleet.vehiclePlateLabel}
                </label>
                <input
                  id="drv-plate"
                  type="text"
                  value={vehiclePlate}
                  onChange={(e) => setVehiclePlate(e.target.value)}
                  placeholder={c.isAr ? 'ق أ 4521' : 'CAI-4521'}
                  className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="h-11 px-4 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
              >
                {c.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 h-11 px-4 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {saving ? '...' : c.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
