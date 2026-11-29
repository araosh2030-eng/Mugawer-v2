import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Crown,
  Plus,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  BUSINESS_MATERIALS,
  BUSINESS_MATERIAL_KEYS,
  BUSINESS_MAX_REQUEST_PHOTOS,
  BUSINESS_PER_REQUEST_FEE_PIASTERS,
  type BusinessMaterialKey,
  type BusinessMaterialUnit,
} from '../../config/businessPlans';
import { formatEgp } from '../../lib/money';
import { readAndCompressImage } from '../../citizen/components/photoUtils';
import {
  businessApi,
  createIdempotencyKey,
  getFriendlyApiError,
} from '../api';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';

interface LineDraft {
  id: string;
  material: BusinessMaterialKey;
  unit: BusinessMaterialUnit;
  quantity: string;
}

const WINDOWS = [
  { id: '09:00 - 12:00', ar: 'صباحاً (09:00 - 12:00)', en: 'Morning (09:00 - 12:00)' },
  { id: '12:00 - 16:00', ar: 'ظهراً (12:00 - 16:00)', en: 'Afternoon (12:00 - 16:00)' },
  { id: '16:00 - 20:00', ar: 'مساءً (16:00 - 20:00)', en: 'Evening (16:00 - 20:00)' },
];

export function NewDisposalRequestPage() {
  const { lang, navigate } = useApp();
  const { business, branches, materials, walletBalancePiasters, refreshBusiness } = useBusiness();
  const c = getBusinessCopy(lang);

  const usableBranches = useMemo(
    () => branches.filter((b) => b.active && !b.frozen),
    [branches]
  );

  const [branchId, setBranchId] = useState<string>('');
  const [lines, setLines] = useState<LineDraft[]>([
    { id: 'line-1', material: 'used_frying_oil', unit: 'liter', quantity: '20' },
  ]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [preferredWindow, setPreferredWindow] = useState(WINDOWS[0].id);
  const [notes, setNotes] = useState('');

  const [estimate, setEstimate] = useState<{
    estimatedValuePiasters: number;
    totalWeightKg: number;
    feePiasters: number;
    willUseFreeTrial: boolean;
    isPriority: boolean;
    walletBalancePiasters: number;
    canAffordFee: boolean;
    shortfallPiasters: number;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Maintain one Idempotency-Key per submission attempt; reset when form inputs change
  const idempKeyRef = useRef<string>(createIdempotencyKey());

  useEffect(() => {
    if (!branchId && usableBranches.length > 0) {
      setBranchId(usableBranches[0].id);
    }
  }, [branchId, usableBranches]);

  const parsedItems = useMemo(() => {
    return lines
      .map((l) => ({
        material: l.material,
        unit: l.unit,
        quantity: Number(l.quantity),
      }))
      .filter((i) => Number.isFinite(i.quantity) && i.quantity > 0);
  }, [lines]);

  // Reset idempotency key when payload changes
  useEffect(() => {
    idempKeyRef.current = createIdempotencyKey();
  }, [branchId, lines, photos, preferredWindow, notes]);

  // Live server estimate preview
  useEffect(() => {
    if (parsedItems.length === 0) {
      setEstimate(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await businessApi.estimateDisposal(parsedItems);
        if (!cancelled) setEstimate(res);
      } catch {
        // non-blocking preview error
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [parsedItems]);

  const priceByMaterial = useMemo(() => {
    const map = new Map<BusinessMaterialKey, number>();
    for (const m of materials) {
      map.set(m.key, m.unitPricePiasters);
    }
    return map;
  }, [materials]);

  const handleAddLine = () => {
    const used = new Set(lines.map((l) => l.material));
    const nextMat = BUSINESS_MATERIAL_KEYS.find((k) => !used.has(k)) ?? 'cardboard';
    setLines((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        material: nextMat,
        unit: BUSINESS_MATERIALS[nextMat].defaultUnit,
        quantity: '10',
      },
    ]);
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = BUSINESS_MAX_REQUEST_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(
        c.isAr
          ? `الحد الأقصى هو ${BUSINESS_MAX_REQUEST_PHOTOS} صور.`
          : `Maximum ${BUSINESS_MAX_REQUEST_PHOTOS} photos allowed.`
      );
      return;
    }

    try {
      setError(null);
      const next: string[] = [];
      for (const f of files.slice(0, remaining)) {
        const dataUrl = await readAndCompressImage(f, 900, 0.78);
        next.push(dataUrl);
      }
      setPhotos((prev) => [...prev, ...next]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read photo');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!branchId) {
      setError(c.isAr ? 'اختر فرع الاستلام أولاً.' : 'Please select a pickup branch.');
      return;
    }
    if (parsedItems.length === 0) {
      setError(
        c.isAr ? 'أدخل كمية صحيحة أكبر من صفر لخامة واحدة على الأقل.' : 'Enter a quantity > 0 for at least one material.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await businessApi.createDisposalRequest(
        {
          branchId,
          items: parsedItems,
          photos,
          preferredWindow,
          notes: notes.trim(),
        },
        idempKeyRef.current
      );
      idempKeyRef.current = createIdempotencyKey();
      await refreshBusiness();
      navigate(`/c/requests/${res.request.id}`);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const isSubscriber =
    business?.effectivePlanCode === 'pro' || business?.effectivePlanCode === 'premium';
  const willUseFreeTrial = !isSubscriber && business?.freeTrialUsed === false;
  const effectiveFeePiasters =
    estimate?.feePiasters ??
    (isSubscriber || willUseFreeTrial ? 0 : BUSINESS_PER_REQUEST_FEE_PIASTERS);
  const canAffordFee =
    estimate?.canAffordFee ?? walletBalancePiasters >= effectiveFeePiasters;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="type-h1">{c.moreMenu.newRequest}</h1>
          <p className="text-sm opacity-80 mt-1">
            {c.isAr
              ? 'اختر الخامات والكميات التقديرية وسنرسل لك المندوب في الموعد المناسب.'
              : 'Pick your materials and estimated quantities; we will dispatch a collector in your chosen window.'}
          </p>
        </div>
        {business?.effectivePlanCode === 'premium' && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold">
            <Crown className="w-4 h-4" />
            {c.priorityBadge}
          </span>
        )}
      </div>

      {/* Fee / Free Trial Callout */}
      {!canAffordFee ? (
        <div
          role="alert"
          className="rounded-[16px] p-4 bg-red-50 dark:bg-[#0D4D3F] border border-red-300 dark:border-[#FFD60A] space-y-3"
        >
          <div className="flex items-start gap-2.5 text-red-700 dark:text-[#FFD60A]">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-sm font-bold">
              {c.isAr
                ? `رصيد محفظتك (${formatEgp(walletBalancePiasters)} ج.م) أقل من رسوم الطلب (${formatEgp(effectiveFeePiasters)} ج.م). اشحن محفظتك بحد أدنى 30 ج.م أو اشترك في باقة برو لطلبات بدون رسوم.`
                : `Your wallet balance (${formatEgp(walletBalancePiasters)} EGP) is below the ${formatEgp(effectiveFeePiasters)} EGP request fee. Top up at least 30 EGP or subscribe to Pro for zero-fee requests.`}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/c/wallet')}
              className="px-4 py-2 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>{c.isAr ? 'شحن المحفظة (الحد الأدنى 30 ج.م)' : 'Top up Wallet (Min 30 EGP)'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/c/subscriptions')}
              className="px-4 py-2 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
            >
              {c.isAr ? 'اشترك في باقة برو (50 ج.م/شهر)' : 'Subscribe to Pro (50 EGP/mo)'}
            </button>
          </div>
        </div>
      ) : (
        <div className="biz-card-shadow rounded-[18px] p-4 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <span className="flex items-center gap-2">
            {willUseFreeTrial ? (
              <>
                <Sparkles className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                <span>
                  {c.isAr
                    ? 'أول طلب تصريف لك مجاني بالكامل (رسوم الطلب: 0 ج.م)!'
                    : 'Your first disposal request is 100% FREE (0 EGP request fee)!'}
                </span>
              </>
            ) : isSubscriber ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                <span>
                  {c.isAr
                    ? 'مشترك في باقة مدفوعة — رسوم الطلب: 0 ج.م.'
                    : 'Active paid subscription — 0 EGP request fee.'}
                </span>
              </>
            ) : (
              <>
                <Wallet className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                <span>
                  {c.isAr
                    ? `رسوم الطلب: ${formatEgp(effectiveFeePiasters)} ج.م تُخصم من المحفظة (تُسترد تلقائياً عند الإلغاء قبل تأكيد المندوب).`
                    : `Request fee: ${formatEgp(effectiveFeePiasters)} EGP debited from wallet (auto-refunded if cancelled before confirmation).`}
                </span>
              </>
            )}
          </span>
          <span className="num-ltr text-[#0F5B4A] dark:text-[#FFD60A]">
            {c.isAr ? 'رصيدك:' : 'Wallet:'} {formatEgp(walletBalancePiasters)} {c.egp}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[12px] p-3.5 bg-red-50 dark:bg-[#0A4237] border border-red-300 dark:border-[#FFD60A] text-xs font-bold text-red-700 dark:text-[#FFD60A]"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-5"
      >
        {/* Branch Picker */}
        <div>
          <label htmlFor="disp-branch" className="block text-sm font-extrabold mb-1.5">
            {c.isAr ? 'فرع الاستلام' : 'Pickup Branch'}
          </label>
          <select
            id="disp-branch"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-bold"
          >
            {usableBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} — {b.address}
              </option>
            ))}
          </select>
        </div>

        {/* Material Lines */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold">
              {c.isAr ? 'الخامات والكميات' : 'Materials & Quantities'}
            </span>
            <button
              type="button"
              onClick={handleAddLine}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{c.isAr ? 'إضافة خامة أخرى' : 'Add material'}</span>
            </button>
          </div>

          {lines.map((line, idx) => {
            const meta = BUSINESS_MATERIALS[line.material];
            const unitPrice = priceByMaterial.get(line.material) ?? 500;
            return (
              <div
                key={line.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 rounded-[14px] bg-[#F3EAD8] dark:bg-[#0A4237] items-end"
              >
                <div className="sm:col-span-5">
                  <label
                    htmlFor={`mat-${line.id}`}
                    className="block text-[11px] font-bold opacity-80 mb-1"
                  >
                    {c.isAr ? 'نوع الخامة' : 'Material'}
                  </label>
                  <select
                    id={`mat-${line.id}`}
                    value={line.material}
                    onChange={(e) => {
                      const nextMat = e.target.value as BusinessMaterialKey;
                      setLines((prev) =>
                        prev.map((item) =>
                          item.id === line.id
                            ? {
                                ...item,
                                material: nextMat,
                                unit: BUSINESS_MATERIALS[nextMat].defaultUnit,
                              }
                            : item
                        )
                      );
                    }}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#12352C]/20 bg-white dark:bg-[#0D4D3F] text-xs font-bold"
                  >
                    {BUSINESS_MATERIAL_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {c.isAr ? BUSINESS_MATERIALS[key].nameAr : BUSINESS_MATERIALS[key].nameEn} (
                        {formatEgp(priceByMaterial.get(key) ?? 500)} {c.egp})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor={`qty-${line.id}`}
                    className="block text-[11px] font-bold opacity-80 mb-1"
                  >
                    {c.isAr ? 'الكمية' : 'Quantity'}
                  </label>
                  <input
                    id={`qty-${line.id}`}
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((item) =>
                          item.id === line.id ? { ...item, quantity: e.target.value } : item
                        )
                      )
                    }
                    className="num-ltr w-full h-10 px-3 rounded-[8px] border border-[#12352C]/20 bg-white dark:bg-[#0D4D3F] text-sm font-bold"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor={`unit-${line.id}`}
                    className="block text-[11px] font-bold opacity-80 mb-1"
                  >
                    {c.isAr ? 'الوحدة' : 'Unit'}
                  </label>
                  <select
                    id={`unit-${line.id}`}
                    value={line.unit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((item) =>
                          item.id === line.id
                            ? { ...item, unit: e.target.value as BusinessMaterialUnit }
                            : item
                        )
                      )
                    }
                    className="w-full h-10 px-3 rounded-[8px] border border-[#12352C]/20 bg-white dark:bg-[#0D4D3F] text-xs font-bold"
                  >
                    {meta.allowedUnits.map((u) => (
                      <option key={u} value={u}>
                        {u === 'liter' ? c.liter : c.kg} ({formatEgp(unitPrice)} {c.egp})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-1 flex justify-end">
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((item) => item.id !== line.id))}
                      aria-label={c.isAr ? `حذف الخامة ${idx + 1}` : `Remove material ${idx + 1}`}
                      className="h-10 w-10 rounded-[8px] bg-red-600/10 hover:bg-red-600/20 text-red-700 dark:text-[#FFD60A] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Pickup Window */}
        <div>
          <span className="block text-sm font-extrabold mb-2">
            {c.isAr ? 'الموعد المفضل للاستلام' : 'Preferred Pickup Window'}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {WINDOWS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setPreferredWindow(w.id)}
                className={`h-11 px-3 rounded-[10px] text-xs font-extrabold border cursor-pointer transition-colors ${
                  preferredWindow === w.id
                    ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                    : 'bg-[#F3EAD8]/45 dark:bg-[#0A4237] border-[#12352C]/15'
                }`}
              >
                {c.isAr ? w.ar : w.en}
              </button>
            ))}
          </div>
        </div>

        {/* Photos (Optional, max 4) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold">
              {c.isAr
                ? `صور الخامات (اختياري — حتى ${BUSINESS_MAX_REQUEST_PHOTOS} صور)`
                : `Photos (optional — up to ${BUSINESS_MAX_REQUEST_PHOTOS})`}
            </span>
            {photos.length < BUSINESS_MAX_REQUEST_PHOTOS && (
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-extrabold cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                <span>{c.isAr ? 'إضافة صورة' : 'Add photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
            )}
          </div>
          {photos.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {photos.map((src, i) => (
                <div key={i} className="relative rounded-[10px] overflow-hidden aspect-square border border-[#0F5B4A]/20">
                  <img src={src} alt={`Upload ${i + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((_, idx) => idx !== i))}
                    aria-label={c.isAr ? 'حذف الصورة' : 'Remove photo'}
                    className="absolute top-1 end-1 w-6 h-6 rounded-full bg-[#12352C]/80 text-[#FFD60A] text-xs font-bold flex items-center justify-center cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="disp-notes" className="block text-sm font-extrabold mb-1.5">
            {c.isAr ? 'ملاحظات للمندوب (اختياري)' : 'Notes for collector (optional)'}
          </label>
          <textarea
            id="disp-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              c.isAr
                ? 'مثال: الاستلام من الباب الخلفي للمطبخ، الجراكن محكمة الغلق.'
                : 'e.g. Pickup from kitchen back door, sealed drums ready.'
            }
            className="w-full p-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
          />
        </div>

        {/* Live Estimate Summary */}
        <div className="rounded-[16px] p-4 bg-[#0F5B4A] text-[#F3EAD8] space-y-2">
          <div className="flex items-center justify-between text-xs opacity-85">
            <span>{c.isAr ? 'القيمة التقديرية المستحقة لك (حسب الكتالوج)' : 'Estimated payout (catalog prices)'}</span>
            <span className="num-ltr font-extrabold text-base text-[#FFD60A]">
              {formatEgp(estimate?.estimatedValuePiasters ?? 0)} {c.egp}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs opacity-85">
            <span>{c.isAr ? 'رسوم تنفيذ الطلب' : 'Request fee'}</span>
            <span className="num-ltr font-extrabold">
              {effectiveFeePiasters === 0
                ? c.isAr
                  ? '0.00 ج.م (مجاني)'
                  : '0.00 EGP (Free)'
                : `${formatEgp(effectiveFeePiasters)} ${c.egp}`}
            </span>
          </div>
          <p className="text-[11px] opacity-75 pt-1 border-t border-[#F3EAD8]/15">
            {c.isAr
              ? 'القيمة النهائية تُحسب بدقة بعد وزن المندوب وتُضاف مباشرةً لمحفظتك.'
              : 'Final payout is calculated from actual weighed quantities and credited directly to your wallet.'}
          </p>
        </div>

        <button
          type="submit"
          disabled={submitting || !canAffordFee || parsedItems.length === 0}
          className="btn-interactive w-full h-12 rounded-[14px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-50"
        >
          {submitting
            ? c.isAr
              ? 'جاري تأكيد وإرسال الطلب...'
              : 'Submitting disposal request...'
            : c.isAr
              ? 'تأكيد طلب التصريف'
              : 'Submit Disposal Request'}
        </button>
      </form>
    </div>
  );
}
