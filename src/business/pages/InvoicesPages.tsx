import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, FileText, Leaf, Lock, Printer, RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { hasBusinessFeature } from '../../config/businessPlans';
import { formatEgp } from '../../lib/money';
import {
  businessApi,
  getFriendlyApiError,
  type BusinessImpactReceipt,
  type BusinessInvoice,
} from '../api';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';

export function InvoicesListPage() {
  const { lang, navigate } = useApp();
  const { business } = useBusiness();
  const c = getBusinessCopy(lang);
  const unlocked = hasBusinessFeature(business?.effectivePlanCode ?? 'none', 'invoicesHistory');

  const [items, setItems] = useState<BusinessInvoice[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(unlocked);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!unlocked) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await businessApi.listInvoices({ limit: 20 });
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
        <h1 className="type-h1">{c.moreMenu.invoices}</h1>
        <p className="text-sm opacity-85">
          {c.isAr
            ? 'سجل الفواتير الرسمية الجاهزة للطباعة متاح لمشتركي باقة برو (Pro) وبريميوم.'
            : 'Official printable invoice archives unlock on Pro and Premium plans.'}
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

  return (
    <div className="space-y-5">
      <div>
        <h1 className="type-h1">{c.moreMenu.invoices}</h1>
        <p className="text-sm opacity-80 mt-0.5">
          {c.isAr
            ? 'فواتير رسمية لكل طلب تصريف مكتمل جاهزة للطباعة والحفظ المحاسبي.'
            : 'Official invoices issued for every completed disposal request, ready to print.'}
        </p>
      </div>

      {error && (
        <div className="rounded-[12px] p-4 bg-white dark:bg-[#0D4D3F] border border-red-300 flex items-center justify-between">
          <span className="text-xs font-bold text-red-700 dark:text-[#FFD60A]">{error}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-1.5 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{c.retry}</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="biz-card-shadow rounded-[20px] p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 text-center text-sm opacity-75">
          {c.isAr
            ? 'لا توجد فواتير صادرة بعد. تصدر الفاتورة تلقائياً عند اكتمال أي طلب تصريف.'
            : 'No invoices yet. An invoice is automatically issued whenever a disposal request completes.'}
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((inv) => (
            <button
              key={inv.id}
              type="button"
              onClick={() => navigate(`/c/invoices/${inv.id}`)}
              className="biz-card-shadow biz-card-hover w-full rounded-[20px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 text-start flex flex-wrap items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[12px] bg-[#0F5B4A] text-[#FFD60A] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="num-ltr text-sm font-extrabold">{inv.invoiceNumber}</p>
                  <p className="text-xs opacity-75 truncate">
                    {inv.branchName} · <span className="num-ltr">{inv.issuedAt.slice(0, 10)}</span>
                  </p>
                </div>
              </div>
              <div className="text-end shrink-0">
                <p className="num-ltr text-base font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                  {formatEgp(inv.netPayoutPiasters)} {c.egp}
                </p>
                <p className="text-[11px] opacity-70">
                  {c.isAr ? 'اضغط للعرض والطباعة' : 'Open & print'}
                </p>
              </div>
            </button>
          ))}

          {nextCursor && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await businessApi.listInvoices({ cursor: nextCursor, limit: 20 });
                  setItems((prev) => [...prev, ...res.items]);
                  setNextCursor(res.nextCursor);
                }}
                className="biz-card-shadow h-10 px-5 rounded-[10px] bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 text-xs font-extrabold cursor-pointer"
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

export function InvoiceDetailPage({ invoiceId }: { invoiceId: string }) {
  const { lang, dir, navigate } = useApp();
  const c = getBusinessCopy(lang);
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const [invoice, setInvoice] = useState<BusinessInvoice | null>(null);
  const [impact, setImpact] = useState<BusinessImpactReceipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await businessApi.getInvoice(invoiceId);
        if (!cancelled) {
          setInvoice(res.invoice);
          setImpact(res.impactReceipt);
        }
      } catch (err) {
        if (!cancelled) setError(getFriendlyApiError(err, lang));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [invoiceId, lang]);

  if (loading) {
    return <div className="h-64 rounded-[18px] bg-[#FBF6EA] dark:bg-[#0D4D3F] animate-pulse" />;
  }

  if (error || !invoice) {
    return (
      <div className="rounded-[18px] p-6 bg-white dark:bg-[#0D4D3F] text-center space-y-3">
        <p className="text-sm font-bold text-red-700 dark:text-[#FFD60A]">
          {error ?? (c.isAr ? 'الفاتورة غير موجودة.' : 'Invoice not found.')}
        </p>
        <button
          type="button"
          onClick={() => navigate('/c/invoices')}
          className="px-4 py-2 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
        >
          {c.isAr ? 'الرجوع للفواتير' : 'Back to invoices'}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="no-print flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/c/invoices')}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F5B4A] dark:text-[#FFD60A] cursor-pointer"
        >
          <BackIcon className="w-4 h-4" />
          <span>{c.isAr ? 'الرجوع للفواتير' : 'Back to invoices'}</span>
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="h-10 px-4 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>{c.isAr ? 'طباعة / حفظ PDF' : 'Print / Save PDF'}</span>
        </button>
      </div>

      {/* Printable Invoice Sheet */}
      <article className="print-sheet biz-card-shadow rounded-[20px] p-6 sm:p-8 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/18 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#12352C]/15 dark:border-[#F3EAD8]/20">
          <div>
            <p className="text-xs font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
              MUGAWER · مُجاور
            </p>
            <h1 className="text-xl font-extrabold mt-1">
              {c.isAr ? 'فاتورة تصريف مخلفات قابلة للتدوير' : 'Recyclables Disposal Invoice'}
            </h1>
            <p className="text-xs opacity-75 mt-1">
              {invoice.businessName} — {invoice.branchName}
            </p>
          </div>
          <div className="text-end">
            <p className="num-ltr text-base font-extrabold">{invoice.invoiceNumber}</p>
            <p className="num-ltr text-xs opacity-75 mt-1">
              {c.isAr ? 'تاريخ الإصدار:' : 'Issued:'} {invoice.issuedAt.slice(0, 10)}
            </p>
            <p className="num-ltr text-[11px] opacity-65">Req: {invoice.requestId}</p>
          </div>
        </div>

        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#12352C]/15 dark:border-[#F3EAD8]/20 text-xs opacity-75">
              <th className="py-2 text-start">{c.isAr ? 'الخامة' : 'Material'}</th>
              <th className="py-2 text-center">{c.isAr ? 'الكمية' : 'Qty'}</th>
              <th className="py-2 text-center">{c.isAr ? 'السعر' : 'Unit Price'}</th>
              <th className="py-2 text-end">{c.isAr ? 'الإجمالي' : 'Total'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#12352C]/10 dark:divide-[#F3EAD8]/10">
            {invoice.items.map((line, i) => (
              <tr key={i}>
                <td className="py-3 font-bold">{c.isAr ? line.nameAr : line.nameEn}</td>
                <td className="py-3 text-center num-ltr">
                  {line.quantity} {line.unit === 'liter' ? c.liter : c.kg}
                </td>
                <td className="py-3 text-center num-ltr">
                  {formatEgp(line.unitPricePiasters)} {c.egp}
                </td>
                <td className="py-3 text-end num-ltr font-extrabold">
                  {formatEgp(line.lineTotalPiasters)} {c.egp}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="rounded-[14px] p-4 bg-[#F3EAD8] dark:bg-[#0A4237] space-y-2 text-sm">
          <div className="flex justify-between">
            <span>{c.isAr ? 'قيمة الخامات المستلمة' : 'Materials subtotal'}</span>
            <span className="num-ltr font-bold">
              {formatEgp(invoice.subtotalPiasters)} {c.egp}
            </span>
          </div>
          <div className="flex justify-between">
            <span>{c.isAr ? 'رسوم الطلب' : 'Request fee'}</span>
            <span className="num-ltr font-bold">
              {formatEgp(invoice.feePiasters)} {c.egp}
            </span>
          </div>
          <div className="flex justify-between pt-2 border-t border-[#12352C]/15 dark:border-[#F3EAD8]/15 text-base font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
            <span>{c.isAr ? 'إجمالي العائد المضاف للمحفظة' : 'Total payout credited to wallet'}</span>
            <span className="num-ltr">
              {formatEgp(invoice.netPayoutPiasters)} {c.egp}
            </span>
          </div>
        </div>

        {impact && (
          <div className="rounded-[14px] p-4 bg-[#0F5B4A] text-[#F3EAD8] flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-extrabold flex items-center gap-1.5 text-[#FFD60A]">
              <Leaf className="w-4 h-4" />
              {c.isAr ? 'الأثر البيئي الموثّق:' : 'Verified Impact:'}
            </span>
            <span className="num-ltr">
              CO₂: <strong>{impact.co2Kg} kg</strong> · Fuel: <strong>{impact.fuelLiters} L</strong> ·
              Trees: <strong>{impact.treesEquivalent}</strong>
            </span>
          </div>
        )}
      </article>
    </div>
  );
}
