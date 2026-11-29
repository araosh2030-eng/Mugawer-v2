import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Lock, Pause, Play, Plus, RefreshCw, Trash2, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  BUSINESS_MATERIALS,
  BUSINESS_MATERIAL_KEYS,
  hasBusinessFeature,
  type BusinessMaterialKey,
  type BusinessMaterialUnit,
} from '../../config/businessPlans';
import { businessApi, getFriendlyApiError, type BusinessSchedule } from '../api';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';

export function SchedulePage() {
  const { lang, navigate } = useApp();
  const { business, branches, isDevMode } = useBusiness();
  const c = getBusinessCopy(lang);

  const unlocked = hasBusinessFeature(business?.effectivePlanCode ?? 'none', 'recurringSchedule');
  const activeBranches = branches.filter((b) => b.active && !b.frozen);

  const [items, setItems] = useState<BusinessSchedule[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(unlocked);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create form state
  const [branchId, setBranchId] = useState('');
  const [material, setMaterial] = useState<BusinessMaterialKey>('used_frying_oil');
  const [unit, setUnit] = useState<BusinessMaterialUnit>('liter');
  const [quantity, setQuantity] = useState('25');
  const [frequency, setFrequency] = useState<'weekly' | 'monthly'>('weekly');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [preferredTime, setPreferredTime] = useState('10:00 - 14:00');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!branchId && activeBranches.length > 0) setBranchId(activeBranches[0].id);
  }, [activeBranches, branchId]);

  const load = useCallback(async () => {
    if (!unlocked) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await businessApi.listSchedules({ limit: 20 });
      setItems(res.items);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang, unlocked]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!unlocked) {
    return (
      <div className="biz-card-shadow max-w-xl mx-auto rounded-[20px] p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-[16px] bg-[#0F5B4A] text-[#FFD60A] flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="type-h1">{c.moreMenu.schedule}</h1>
        <p className="text-sm opacity-85">
          {c.isAr
            ? 'الجدولة الدورية (أسبوعية أو شهرية) متاحة لمشتركي باقة برو (Pro) وبريميوم. تنشئ طلباتك تلقائياً بدون أي رسوم.'
            : 'Automatic weekly or monthly recurring pickups unlock on Pro and Premium plans with zero request fees.'}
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await businessApi.createSchedule({
        branchId,
        material,
        unit,
        quantity: Number(quantity),
        frequency,
        dayOfWeek: frequency === 'weekly' ? dayOfWeek : undefined,
        dayOfMonth: frequency === 'monthly' ? dayOfMonth : undefined,
        preferredTime,
      });
      setItems((prev) => [res.schedule, ...prev]);
      setNotice(c.isAr ? 'تم حفظ الجدولة الدورية بنجاح.' : 'Recurring schedule created.');
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (sch: BusinessSchedule) => {
    try {
      const nextStatus = sch.status === 'active' ? 'paused' : 'active';
      const res = await businessApi.toggleScheduleStatus(sch.id, nextStatus);
      setItems((prev) => prev.map((item) => (item.id === sch.id ? res.schedule : item)));
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await businessApi.deleteSchedule(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  const handleRunNow = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await businessApi.runSchedulesNow();
      setNotice(
        c.isAr
          ? `تم تشغيل الجدولة: أُنشئ ${res.createdCount} طلب جديد (وتخطي ${res.skippedCount} لعدم التكرار في نفس الفترة).`
          : `Schedules executed: ${res.createdCount} new request(s) created (${res.skippedCount} skipped as already generated this period).`
      );
      await load();
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="type-h1">{c.moreMenu.schedule}</h1>
          <p className="text-sm opacity-80 mt-0.5">
            {c.isAr
              ? 'اضبط مواعيد استلام أسبوعية أو شهرية ثابتة لتصريف خاماتك تلقائياً.'
              : 'Set automatic weekly or monthly pickup schedules for your recyclables.'}
          </p>
        </div>

        {isDevMode && (
          <button
            type="button"
            onClick={() => void handleRunNow()}
            className="h-10 px-4 rounded-[12px] bg-[#0F5B4A] text-[#FFD60A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Zap className="w-4 h-4" />
            <span>{c.isAr ? 'تشغيل الجدولة الآن (تجريبي)' : 'Run schedules now (Demo)'}</span>
          </button>
        )}
      </div>

      {notice && (
        <div role="status" className="rounded-[12px] p-3.5 bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-[12px] p-3.5 bg-red-50 dark:bg-[#0A4237] border border-red-300 text-xs font-bold text-red-700 dark:text-[#FFD60A]">
          {error}
        </div>
      )}

      {/* Create Schedule Form */}
      <form
        onSubmit={handleCreate}
        className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-4"
      >
        <h2 className="text-base font-extrabold flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.isAr ? 'إضافة جدولة جديدة' : 'New Recurring Schedule'}</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label htmlFor="sch-branch" className="block text-xs font-bold mb-1">
              {c.isAr ? 'الفرع' : 'Branch'}
            </label>
            <select
              id="sch-branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-xs font-bold"
            >
              {activeBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sch-mat" className="block text-xs font-bold mb-1">
              {c.isAr ? 'الخامة' : 'Material'}
            </label>
            <select
              id="sch-mat"
              value={material}
              onChange={(e) => {
                const next = e.target.value as BusinessMaterialKey;
                setMaterial(next);
                setUnit(BUSINESS_MATERIALS[next].defaultUnit);
              }}
              className="w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-xs font-bold"
            >
              {BUSINESS_MATERIAL_KEYS.map((k) => (
                <option key={k} value={k}>
                  {c.isAr ? BUSINESS_MATERIALS[k].nameAr : BUSINESS_MATERIALS[k].nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="sch-qty" className="block text-xs font-bold mb-1">
                {c.isAr ? 'الكمية' : 'Quantity'}
              </label>
              <input
                id="sch-qty"
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="num-ltr w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-xs font-bold"
              />
            </div>
            <div>
              <label htmlFor="sch-unit" className="block text-xs font-bold mb-1">
                {c.isAr ? 'الوحدة' : 'Unit'}
              </label>
              <select
                id="sch-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as BusinessMaterialUnit)}
                className="w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-xs font-bold"
              >
                {BUSINESS_MATERIALS[material].allowedUnits.map((u) => (
                  <option key={u} value={u}>
                    {u === 'liter' ? c.liter : c.kg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="sch-freq" className="block text-xs font-bold mb-1">
              {c.isAr ? 'التكرار' : 'Frequency'}
            </label>
            <select
              id="sch-freq"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as 'weekly' | 'monthly')}
              className="w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-xs font-bold"
            >
              <option value="weekly">{c.isAr ? 'أسبوعي' : 'Weekly'}</option>
              <option value="monthly">{c.isAr ? 'شهري' : 'Monthly'}</option>
            </select>
          </div>

          {frequency === 'weekly' ? (
            <div>
              <label htmlFor="sch-dow" className="block text-xs font-bold mb-1">
                {c.isAr ? 'يوم الأسبوع' : 'Day of week'}
              </label>
              <select
                id="sch-dow"
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-xs font-bold"
              >
                {c.weekdays.map((w, i) => (
                  <option key={i} value={i}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor="sch-dom" className="block text-xs font-bold mb-1">
                {c.isAr ? 'يوم الشهر (1–28)' : 'Day of month (1–28)'}
              </label>
              <input
                id="sch-dom"
                type="number"
                min={1}
                max={28}
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(Number(e.target.value))}
                className="num-ltr w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-xs font-bold"
              />
            </div>
          )}

          <div>
            <label htmlFor="sch-win" className="block text-xs font-bold mb-1">
              {c.isAr ? 'الفترة المفضلة' : 'Preferred time'}
            </label>
            <input
              id="sch-win"
              type="text"
              value={preferredTime}
              onChange={(e) => setPreferredTime(e.target.value)}
              className="num-ltr w-full h-10 px-3 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#12352C]/20 text-xs font-bold"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="h-11 px-5 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer disabled:opacity-50"
        >
          {saving ? c.loading : c.isAr ? 'حفظ الجدولة' : 'Save Schedule'}
        </button>
      </form>

      {/* Active Schedules List */}
      {loading ? (
        <div className="h-32 rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] animate-pulse" />
      ) : items.length === 0 ? (
        <div className="biz-card-shadow rounded-[20px] p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 text-center text-sm opacity-75">
          {c.isAr ? 'لا توجد جدولات دورية بعد.' : 'No recurring schedules yet.'}
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((sch) => (
            <div
              key={sch.id}
              className="biz-card-shadow biz-card-hover rounded-[20px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                  <span className="text-sm font-extrabold">
                    {c.isAr
                      ? BUSINESS_MATERIALS[sch.material].nameAr
                      : BUSINESS_MATERIALS[sch.material].nameEn}{' '}
                    (<span className="num-ltr">{sch.quantity}</span>{' '}
                    {sch.unit === 'liter' ? c.liter : c.kg})
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-[6px] text-[10px] font-extrabold ${
                      sch.status === 'active'
                        ? 'bg-[#0F5B4A] text-[#FFD60A]'
                        : 'bg-[#F3EAD8] dark:bg-[#0A4237] opacity-75'
                    }`}
                  >
                    {sch.status === 'active'
                      ? c.isAr
                        ? 'نشط'
                        : 'Active'
                      : c.isAr
                        ? 'متوقف مؤقتاً'
                        : 'Paused'}
                  </span>
                </div>
                <p className="text-xs opacity-75">
                  {sch.branchName} ·{' '}
                  {sch.frequency === 'weekly'
                    ? `${c.isAr ? 'كل' : 'Every'} ${c.weekdays[sch.dayOfWeek ?? 1]}`
                    : `${c.isAr ? 'شهرياً يوم' : 'Monthly on day'} ${sch.dayOfMonth ?? 1}`}{' '}
                  · <span className="num-ltr">{sch.preferredTime}</span>
                </p>
                <p className="text-[11px] opacity-65 num-ltr">
                  {c.isAr ? 'الموعد القادم:' : 'Next run:'} {sch.nextRunAt.slice(0, 10)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggle(sch)}
                  aria-label={sch.status === 'active' ? 'Pause schedule' : 'Resume schedule'}
                  className="h-9 px-3 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  {sch.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>
                    {sch.status === 'active'
                      ? c.isAr
                        ? 'إيقاف'
                        : 'Pause'
                      : c.isAr
                        ? 'تفعيل'
                        : 'Resume'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(sch.id)}
                  aria-label={c.isAr ? 'حذف الجدولة' : 'Delete schedule'}
                  className="h-9 w-9 rounded-[10px] bg-red-600/10 hover:bg-red-600/20 text-red-700 dark:text-[#FFD60A] inline-flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          {nextCursor && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await businessApi.listSchedules({ cursor: nextCursor, limit: 20 });
                  setItems((prev) => [...prev, ...res.items]);
                  setNextCursor(res.nextCursor);
                }}
                className="h-10 px-5 rounded-[10px] bg-white dark:bg-[#0D4D3F] border border-[#0F5B4A]/20 text-xs font-extrabold cursor-pointer"
              >
                {c.loadMore}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
