import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crown,
  FileText,
  Leaf,
  Lock,
  RefreshCw,
  Truck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { hasBusinessFeature } from '../../config/businessPlans';
import { formatEgp } from '../../lib/money';
import {
  businessApi,
  createIdempotencyKey,
  getFriendlyApiError,
  type BusinessDisposalRequest,
  type BusinessImpactReceipt,
  type BusinessInvoice,
  type BusinessTrackingResponse,
} from '../api';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';
import { LiveTrackingMap } from '../components/LiveTrackingMap';

interface RequestDetailPageProps {
  requestId: string;
}

export function RequestDetailPage({ requestId }: RequestDetailPageProps) {
  const { lang, dir, navigate } = useApp();
  const { business, refreshBusiness } = useBusiness();
  const c = getBusinessCopy(lang);
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const [reqData, setReqData] = useState<BusinessDisposalRequest | null>(null);
  const [invoice, setInvoice] = useState<BusinessInvoice | null>(null);
  const [impact, setImpact] = useState<BusinessImpactReceipt | null>(null);
  const [tracking, setTracking] = useState<BusinessTrackingResponse | null>(null);
  const [isDevMode, setIsDevMode] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Editable actual quantities for dev-only Collector Simulator "Collected" step
  const [actualQtys, setActualQtys] = useState<Record<number, string>>({});
  const cancelKeyRef = useRef(createIdempotencyKey());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await businessApi.getRequest(requestId);
      setReqData(res.request);
      setInvoice(res.invoice);
      setImpact(res.impactReceipt);
      setIsDevMode(res.isDevMode);

      const qtyMap: Record<number, string> = {};
      res.request.items.forEach((item, idx) => {
        qtyMap[idx] = String(item.quantity);
      });
      setActualQtys(qtyMap);

      if (res.request.status !== 'cancelled') {
        try {
          const trk = await businessApi.getTracking(requestId);
          setTracking(trk);
        } catch {
          setTracking(null);
        }
      }
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang, requestId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCancel = async () => {
    if (!reqData || actionBusy) return;
    setActionBusy(true);
    setError(null);
    try {
      const res = await businessApi.cancelRequest(reqData.id, cancelKeyRef.current);
      cancelKeyRef.current = createIdempotencyKey();
      setReqData(res.request);
      setActionNotice(
        res.refundedPiasters > 0
          ? c.isAr
            ? `تم إلغاء الطلب واسترداد ${formatEgp(res.refundedPiasters)} ج.م لمحفظتك فوراً.`
            : `Request cancelled and ${formatEgp(res.refundedPiasters)} EGP refunded to your wallet.`
          : c.isAr
            ? 'تم إلغاء الطلب.'
            : 'Request cancelled.'
      );
      await refreshBusiness();
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setActionBusy(false);
    }
  };

  // TODO: Remove dev-only collector simulator controls once the Collectors section is built.
  const handleSimulateStep = async (targetStatus: 'confirmed' | 'collected' | 'completed') => {
    if (!reqData || actionBusy) return;
    setActionBusy(true);
    setError(null);
    setActionNotice(null);
    try {
      const actualItems =
        targetStatus === 'collected'
          ? reqData.items.map((item, idx) => ({
              material: item.material,
              unit: item.unit,
              quantity: Math.max(0.5, Number(actualQtys[idx] ?? item.quantity) || item.quantity),
            }))
          : undefined;

      const res = await businessApi.simulateTransition(reqData.id, {
        targetStatus,
        actualItems,
      });
      setReqData(res.request);
      if (res.invoice) setInvoice(res.invoice);
      if (res.impactReceipt) setImpact(res.impactReceipt);

      const trk = await businessApi.getTracking(reqData.id);
      setTracking(trk);
      await refreshBusiness();

      setActionNotice(
        targetStatus === 'completed'
          ? c.isAr
            ? 'تم إتمام الطلب وإضافة العائد لمحفظتك وإصدار الفاتورة وإيصال الأثر البيئي!'
            : 'Request completed! Payout credited to wallet, invoice and impact receipt issued.'
          : c.isAr
            ? `تم تحديث حالة الطلب إلى: ${c.statuses[targetStatus]}`
            : `Request status updated to: ${c.statuses[targetStatus]}`
      );
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setActionBusy(false);
    }
  };

  if (loading && !reqData) {
    return <div className="h-64 rounded-[18px] bg-[#FBF6EA] dark:bg-[#0D4D3F] animate-pulse" />;
  }

  if (error && !reqData) {
    return (
      <div className="rounded-[18px] p-6 bg-white dark:bg-[#0D4D3F] text-center space-y-3">
        <p className="text-sm font-bold text-red-700 dark:text-[#FFD60A]">{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="px-4 py-2 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{c.retry}</span>
        </button>
      </div>
    );
  }

  if (!reqData) return null;

  const timelineSteps: Array<{ key: 'requested' | 'confirmed' | 'collected' | 'completed'; label: string }> = [
    { key: 'requested', label: c.statuses.requested },
    { key: 'confirmed', label: c.statuses.confirmed },
    { key: 'collected', label: c.statuses.collected },
    { key: 'completed', label: c.statuses.completed },
  ];

  const statusOrder = ['requested', 'confirmed', 'collected', 'completed'];
  const currentIdx = statusOrder.indexOf(reqData.status);
  const canViewInvoicesPage = hasBusinessFeature(business?.effectivePlanCode ?? 'none', 'invoicesHistory');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/c/requests')}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F5B4A] dark:text-[#FFD60A] cursor-pointer"
        >
          <BackIcon className="w-4 h-4" />
          <span>{c.isAr ? 'الرجوع لقائمة الطلبات' : 'Back to requests'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {reqData.isPriority && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold">
              <Crown className="w-3.5 h-3.5" />
              {c.priorityBadge}
            </span>
          )}
          <span className="px-3 py-1 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold">
            {c.statuses[reqData.status]}
          </span>
        </div>
      </div>

      {actionNotice && (
        <div
          role="status"
          className="rounded-[12px] p-3.5 bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-[#FFD60A] shrink-0" />
          <span>{actionNotice}</span>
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

      {/* Status Timeline Card */}
      <section className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-heading text-lg font-bold">{reqData.branchName}</h1>
            <p className="text-xs opacity-75 mt-0.5">{reqData.branchAddress}</p>
            <p className="text-xs opacity-70 mt-1 num-ltr">
              #{reqData.id} · {reqData.preferredWindow}
            </p>
          </div>
          <div className="text-end">
            <p className="text-xs opacity-75">
              {reqData.actualValuePiasters !== null
                ? c.isAr
                  ? 'القيمة الفعلية المضافة للمحفظة'
                  : 'Actual payout credited'
                : c.isAr
                  ? 'القيمة التقديرية'
                  : 'Estimated payout'}
            </p>
            <p className="font-heading num-ltr text-2xl font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
              {formatEgp(reqData.actualValuePiasters ?? reqData.estimatedValuePiasters)} {c.egp}
            </p>
            <p className="text-[11px] opacity-75 mt-0.5">
              {reqData.usedFreeTrial
                ? c.freeTrialBadge
                : reqData.feePiasters === 0
                  ? c.isAr
                    ? 'رسوم الطلب: 0 ج.م'
                    : 'Request fee: 0 EGP'
                  : reqData.feeRefunded
                    ? c.isAr
                      ? `تم استرداد الرسوم (${formatEgp(reqData.feePiasters)} ج.م)`
                      : `Fee refunded (${formatEgp(reqData.feePiasters)} EGP)`
                    : c.isAr
                      ? `رسوم الطلب: ${formatEgp(reqData.feePiasters)} ج.م`
                      : `Request fee: ${formatEgp(reqData.feePiasters)} EGP`}
            </p>
          </div>
        </div>

        {/* 4-Step Progress Bar */}
        {reqData.status !== 'cancelled' ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
            {timelineSteps.map((step, idx) => {
              const reached = currentIdx >= idx;
              return (
                <div
                  key={step.key}
                  className={`rounded-[12px] p-3 border text-xs font-bold ${
                    reached
                      ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                      : 'bg-[#F3EAD8] dark:bg-[#0A4237] opacity-75 border-[#E9DCC3]'
                  }`}
                >
                  <div className="text-[10px] opacity-80 num-ltr">0{idx + 1}</div>
                  <div className="mt-0.5">{step.label}</div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-[12px] p-3 bg-red-50 dark:bg-[#0A4237] text-red-700 dark:text-[#FFD60A] text-xs font-extrabold flex items-center gap-2">
            <XCircle className="w-4 h-4" />
            <span>{c.statuses.cancelled}</span>
          </div>
        )}

        {/* Cancel button (only requested or confirmed) */}
        {(reqData.status === 'requested' || reqData.status === 'confirmed') && (
          <div className="pt-2 border-t border-[#12352C]/10 dark:border-[#F3EAD8]/15 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs opacity-75">
              {reqData.status === 'requested' && reqData.feePiasters > 0
                ? c.isAr
                  ? 'الإلغاء قبل تأكيد المندوب يعيد رسوم الطلب (10 ج.م) لمحفظتك فوراً.'
                  : 'Cancelling before collector confirmation automatically refunds the 10 EGP fee.'
                : c.isAr
                  ? 'يمكنك إلغاء الطلب قبل استلام المندوب.'
                  : 'You can cancel this request before pickup.'}
            </span>
            <button
              type="button"
              onClick={handleCancel}
              disabled={actionBusy}
              className="px-4 py-2 rounded-[10px] bg-red-600/10 hover:bg-red-600/20 text-red-700 dark:text-[#FFD60A] text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {c.isAr ? 'إلغاء الطلب' : 'Cancel Request'}
            </button>
          </div>
        )}
      </section>

      {/* Live Tracking Map (Pro/Premium) OR Timeline-only Upgrade Banner */}
      {reqData.status !== 'cancelled' && tracking && (
        tracking.trackingEnabled && tracking.points.length > 0 ? (
          <LiveTrackingMap tracking={tracking} isDevMode={isDevMode} />
        ) : !tracking.trackingEnabled ? (
          <div className="biz-card-shadow rounded-[20px] p-4 sm:p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs font-bold">
              <Lock className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A] shrink-0" />
              <span>
                {c.isAr
                  ? 'التتبع الحي للمندوب على الخريطة متاح لمشتركي باقة برو (Pro) وبريميوم.'
                  : 'Live collector map tracking is unlocked on Pro and Premium plans.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/c/subscriptions')}
              className="px-3.5 py-2 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
            >
              {c.upgradeCta}
            </button>
          </div>
        ) : null
      )}

      {/* Dev-only Collector Simulator — calls the REAL backend transition engine */}
      {isDevMode && reqData.status !== 'completed' && reqData.status !== 'cancelled' && (
        <section
          data-testid="collector-simulator"
          className="no-print rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0A4237] border-2 border-dashed border-[#0F5B4A]/40 dark:border-[#FFD60A]/50 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
              <h2 className="text-sm font-extrabold">
                {c.isAr ? 'محاكي خطوات المندوب (للعرض والتجربة)' : 'Collector Step Simulator (Dev Demo)'}
              </h2>
            </div>
            <span className="px-2 py-0.5 rounded-[6px] bg-[#0F5B4A] text-[#FFD60A] text-[10px] font-extrabold">
              {c.demoTag}
            </span>
          </div>

          {reqData.status === 'requested' && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void handleSimulateStep('confirmed')}
              className="h-10 px-4 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {c.isAr
                ? '1. تأكيد الطلب وتعيين مندوب + تشغيل التتبع'
                : '1. Confirm Request & Assign Collector'}
            </button>
          )}

          {reqData.status === 'confirmed' && (
            <div className="space-y-3">
              <p className="text-xs opacity-85">
                {c.isAr
                  ? 'يمكنك تعديل الكميات الفعلية بعد الوزن قبل تسجيل الاستلام:'
                  : 'Adjust weighed actual quantities before marking as collected:'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {reqData.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-[10px] bg-white dark:bg-[#0D4D3F]"
                  >
                    <span className="text-xs font-bold">
                      {c.isAr ? item.nameAr : item.nameEn}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        aria-label={`Actual ${item.nameEn}`}
                        value={actualQtys[idx] ?? String(item.quantity)}
                        onChange={(e) =>
                          setActualQtys((prev) => ({ ...prev, [idx]: e.target.value }))
                        }
                        className="num-ltr w-20 h-8 px-2 rounded-[6px] border border-[#12352C]/20 text-xs font-bold bg-[#F3EAD8] dark:bg-[#0A4237]"
                      />
                      <span className="text-[11px] font-bold">
                        {item.unit === 'liter' ? c.liter : c.kg}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleSimulateStep('collected')}
                className="h-10 px-4 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {c.isAr ? '2. تسجيل الاستلام والوزن الفعلي' : '2. Mark Collected with Actual Weight'}
              </button>
            </div>
          )}

          {reqData.status === 'collected' && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void handleSimulateStep('completed')}
              className="h-10 px-4 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {c.isAr
                ? '3. إتمام الطلب + إضافة العائد للمحفظة + إصدار الفاتورة والأثر البيئي'
                : '3. Complete Request, Credit Wallet & Issue Invoice'}
            </button>
          )}
        </section>
      )}

      {/* Items Breakdown */}
      <section className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-3">
        <h2 className="text-base font-extrabold">
          {reqData.actualItems
            ? c.isAr
              ? 'تفاصيل الكميات الفعلية المستلمة'
              : 'Actual Collected Breakdown'
            : c.isAr
              ? 'تفاصيل الخامات المطلوبة'
              : 'Requested Materials Breakdown'}
        </h2>
        <div className="divide-y divide-[#12352C]/10 dark:divide-[#F3EAD8]/10">
          {(reqData.actualItems ?? reqData.items).map((line, i) => (
            <div key={i} className="py-2.5 flex items-center justify-between gap-3 text-sm">
              <div>
                <p className="font-extrabold">{c.isAr ? line.nameAr : line.nameEn}</p>
                <p className="text-xs opacity-75 num-ltr">
                  {line.quantity} {line.unit === 'liter' ? c.liter : c.kg} ×{' '}
                  {formatEgp(line.unitPricePiasters)} {c.egp}
                </p>
              </div>
              <span className="num-ltr font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                {formatEgp(line.lineTotalPiasters)} {c.egp}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Completed Invoice & Environmental Impact Receipt */}
      {reqData.status === 'completed' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {invoice && (
            <section className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                  <span>{c.isAr ? 'الفاتورة الصادرة' : 'Issued Invoice'}</span>
                </h2>
                <span className="num-ltr text-xs font-extrabold px-2 py-0.5 rounded-[6px] bg-[#F3EAD8] dark:bg-[#0A4237]">
                  {invoice.invoiceNumber}
                </span>
              </div>
              <p className="text-xs opacity-80">
                {c.isAr ? 'صافي المبلغ المضاف للمحفظة:' : 'Net payout credited to wallet:'}{' '}
                <strong className="num-ltr text-[#0F5B4A] dark:text-[#FFD60A]">
                  {formatEgp(invoice.netPayoutPiasters)} {c.egp}
                </strong>
              </p>
              {canViewInvoicesPage ? (
                <button
                  type="button"
                  onClick={() => navigate(`/c/invoices/${invoice.id}`)}
                  className="h-10 px-4 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
                >
                  {c.isAr ? 'فتح وطباعة الفاتورة' : 'Open & Print Invoice'}
                </button>
              ) : (
                <p className="text-[11px] opacity-75">
                  {c.isAr
                    ? 'سجل الفواتير الكامل والطباعة متاحان في باقة برو (Pro) أو بريميوم.'
                    : 'Full invoice archive & print view unlock on Pro or Premium.'}
                </p>
              )}
            </section>
          )}

          {impact && (
            <section className="rounded-[18px] p-5 bg-[#0F5B4A] text-[#F3EAD8] space-y-3">
              <h2 className="text-base font-extrabold flex items-center gap-2 text-[#FFD60A]">
                <Leaf className="w-4 h-4" />
                <span>{c.isAr ? 'إيصال الأثر البيئي' : 'Environmental Impact Receipt'}</span>
              </h2>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-[12px] p-2.5 bg-[#0A4237]">
                  <p className="font-heading num-ltr text-lg font-bold text-[#FFD60A]">{impact.co2Kg}</p>
                  <p className="text-[10px] opacity-85">{c.isAr ? 'كجم CO₂' : 'kg CO₂'}</p>
                </div>
                <div className="rounded-[12px] p-2.5 bg-[#0A4237]">
                  <p className="font-heading num-ltr text-lg font-bold text-[#FFD60A]">{impact.fuelLiters}</p>
                  <p className="text-[10px] opacity-85">{c.isAr ? 'لتر وقود' : 'L fuel'}</p>
                </div>
                <div className="rounded-[12px] p-2.5 bg-[#0A4237]">
                  <p className="font-heading num-ltr text-lg font-bold text-[#FFD60A]">{impact.treesEquivalent}</p>
                  <p className="text-[10px] opacity-85">{c.isAr ? 'شجرة مكافئة' : 'Trees eq.'}</p>
                </div>
              </div>
              <p className="text-xs opacity-85 num-ltr">
                {c.isAr ? 'إجمالي الوزن المُعاد تدويره:' : 'Total weight recycled:'}{' '}
                <strong>{impact.totalWeightKg} {c.kg}</strong>
              </p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
