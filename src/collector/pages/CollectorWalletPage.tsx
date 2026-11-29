import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Info,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { calculateWithdrawalPiasters } from '../../lib/citizenRules';
import { egpToPiasters, formatEgp } from '../../lib/money';
import { LoadMoreButton } from '../../citizen/components/LoadMoreButton';
import { RetryBanner } from '../../citizen/components/RetryBanner';
import {
  collectorApi,
  getFriendlyApiError,
  type CollectorWalletTransaction,
} from '../api';
import { useCollector } from '../CollectorContext';
import { getCollectorCopy } from '../collectorI18n';

export function CollectorWalletPage() {
  const { lang } = useApp();
  const { setWalletBalancePiasters } = useCollector();
  const c = getCollectorCopy(lang);

  const [balancePiasters, setBalancePiasters] = useState(0);
  const [transactions, setTransactions] = useState<CollectorWalletTransaction[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [modalMode, setModalMode] = useState<'withdraw' | 'topup' | null>(null);
  const [amountEgp, setAmountEgp] = useState('');
  const [method, setMethod] = useState('instapay');
  const [destination, setDestination] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await collectorApi.getWallet({ limit: 20 });
      setBalancePiasters(res.balancePiasters);
      setWalletBalancePiasters(res.balancePiasters);
      setTransactions(res.items);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang, setWalletBalancePiasters]);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await collectorApi.getWallet({ limit: 20, cursor: nextCursor });
      setTransactions((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        return [...prev, ...res.items.filter((t) => !seen.has(t.id))];
      });
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  const parsedPiasters = (() => {
    const n = Number(amountEgp);
    return Number.isFinite(n) && n > 0 ? egpToPiasters(n) : 0;
  })();

  const withdrawPreview = calculateWithdrawalPiasters(parsedPiasters);

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedPiasters <= 0) return;
    setSubmitting(true);
    setError(null);
    setBanner(null);
    try {
      if (modalMode === 'withdraw') {
        const res = await collectorApi.withdrawWallet({
          amountPiasters: parsedPiasters,
          method,
          destination: destination.trim(),
        });
        setBalancePiasters(res.balancePiasters);
        setWalletBalancePiasters(res.balancePiasters);
        setBanner(
          c.isAr
            ? `تم تنفيذ طلب السحب بصافي ${formatEgp(res.withdrawal.netPiasters)} ج.م (بعد عمولة 0.5%).`
            : `Withdrawal processed: net ${formatEgp(res.withdrawal.netPiasters)} EGP (after 0.5% fee).`
        );
      } else if (modalMode === 'topup') {
        const res = await collectorApi.topupWallet({
          amountPiasters: parsedPiasters,
          method,
        });
        setBalancePiasters(res.balancePiasters);
        setWalletBalancePiasters(res.balancePiasters);
        setBanner(
          c.isAr
            ? `تم إضافة شحن تجريبي بقيمة ${formatEgp(res.creditedPiasters)} ج.م.`
            : `Demo top-up of ${formatEgp(res.creditedPiasters)} EGP added.`
        );
      }
      setModalMode(null);
      setAmountEgp('');
      setDestination('');
      await loadWallet();
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const txTypeLabel = (type: string) => {
    if (type === 'collection_earning') return c.isAr ? 'أرباح عملية جمع' : 'Collection Earning';
    if (type === 'withdrawal') return c.isAr ? 'سحب أرباح' : 'Withdrawal';
    if (type === 'topup') return c.isAr ? 'شحن تجريبي' : 'Demo Top-up';
    if (type === 'opening_balance') return c.isAr ? 'رصيد افتتاحي' : 'Opening Balance';
    return type;
  };

  return (
    <div className="space-y-5 text-start">
      {/* Solid Emerald Balance Hero */}
      <section className="rounded-[22px] p-5 sm:p-6 bg-[#0F5B4A] text-[#F3EAD8] shadow-[0_12px_30px_rgba(10,66,55,0.28)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#0A4237] border border-[#F3EAD8]/20 text-xs font-extrabold text-[#FFD60A]">
              <WalletIcon className="w-3.5 h-3.5" />
              <span>{c.wallet.title}</span>
            </span>
            <p className="text-xs opacity-85">{c.wallet.balanceLabel}</p>
            <p
              data-testid="collector-wallet-balance"
              className="font-heading num-ltr tabular-nums text-4xl font-bold text-[#FFFFFF]"
            >
              {formatEgp(balancePiasters)} {c.currency}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setModalMode('topup');
                setAmountEgp('200');
              }}
              className="h-12 px-4 rounded-[12px] bg-[#0A4237] hover:bg-[#14584A] border border-[#F3EAD8]/25 text-[#F3EAD8] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowDownCircle className="w-4 h-4 text-[#FFD60A]" />
              <span>{c.wallet.topupBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setModalMode('withdraw');
                setAmountEgp('100');
              }}
              className="h-12 px-5 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowUpCircle className="w-4 h-4" />
              <span>{c.wallet.withdrawBtn}</span>
            </button>
          </div>
        </div>

        <div className="rounded-[12px] p-3 bg-[#0A4237] border border-[#F3EAD8]/15 text-xs space-y-1">
          <p className="font-extrabold text-[#FFD60A]">{c.wallet.zeroCommissionBadge}</p>
          <p className="opacity-85 flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#FFD60A]" />
            <span>{c.wallet.demoSettlementNote}</span>
          </p>
        </div>
      </section>

      {error && (
        <RetryBanner
          lang={lang}
          message={error}
          onRetry={() => void loadWallet()}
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

      {/* Ledger Table Card */}
      <section className="rounded-[18px] p-5 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/22 shadow-[0_6px_18px_rgba(15,91,74,0.08)] space-y-4">
        <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
          {c.wallet.historyTitle}
        </h2>

        {loading ? (
          <p className="text-sm font-bold opacity-75">{c.loading}</p>
        ) : transactions.length === 0 ? (
          <p className="text-sm opacity-75">{c.wallet.emptyTx}</p>
        ) : (
          <div className="divide-y divide-[#0F5B4A]/15">
            {transactions.map((tx) => {
              const isCredit = tx.amountPiasters >= 0;
              return (
                <div
                  key={tx.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-[6px] bg-[#0F5B4A] text-[#F3EAD8] text-[11px] font-bold">
                        {txTypeLabel(tx.type)}
                      </span>
                      <span className="num-ltr text-[11px] opacity-70">
                        {new Date(tx.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-EG')}
                      </span>
                    </div>
                    <p className="text-xs font-semibold opacity-85 truncate">{tx.note}</p>
                    {tx.commissionPiasters > 0 && (
                      <p className="text-[11px] opacity-75 num-ltr">
                        {c.wallet.commissionPreview}: {formatEgp(tx.commissionPiasters)} {c.currency} ·{' '}
                        {c.wallet.netPreview}: {formatEgp(tx.netAmountPiasters)} {c.currency}
                      </p>
                    )}
                  </div>

                  <div className="text-end shrink-0">
                    <p
                      className={`font-heading num-ltr tabular-nums text-base font-bold ${
                        isCredit ? 'text-[#0F5B4A] dark:text-[#FFD60A]' : 'text-[#12352C] dark:text-[#F3EAD8]'
                      }`}
                    >
                      {isCredit ? '+' : ''}
                      {formatEgp(tx.amountPiasters)} {c.currency}
                    </p>
                    <p className="num-ltr text-[11px] opacity-70">
                      {c.isAr ? 'الرصيد:' : 'Bal:'} {formatEgp(tx.balanceAfterPiasters)} {c.currency}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <LoadMoreButton
          lang={lang}
          hasMore={Boolean(nextCursor)}
          loading={loadingMore}
          onLoadMore={() => void handleLoadMore()}
        />
      </section>

      {/* Withdraw / Topup Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 bg-[#0A4237]/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitModal}
            className="w-full max-w-md rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] border border-[#0F5B4A]/25 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                {modalMode === 'withdraw' ? c.wallet.withdrawBtn : c.wallet.topupBtn}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label={c.close}
                className="w-9 h-9 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="w-amount" className="block text-xs font-extrabold mb-1.5">
                {c.wallet.amountLabel}
              </label>
              <input
                id="w-amount"
                type="number"
                min={modalMode === 'topup' ? 30 : 20}
                step={1}
                required
                value={amountEgp}
                onChange={(e) => setAmountEgp(e.target.value)}
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm font-bold"
              />
            </div>

            <div>
              <label htmlFor="w-method" className="block text-xs font-extrabold mb-1.5">
                {c.wallet.methodLabel}
              </label>
              <select
                id="w-method"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm font-bold"
              >
                <option value="instapay">
                  {c.isAr ? 'إنستاباي (تجريبي)' : 'InstaPay (Simulated)'}
                </option>
                <option value="vodafone_cash">
                  {c.isAr ? 'فودافون كاش (تجريبي)' : 'Vodafone Cash (Simulated)'}
                </option>
                <option value="cash">
                  {c.isAr ? 'كاش / استلام نقدي (تجريبي)' : 'Cash (Simulated)'}
                </option>
              </select>
            </div>

            {modalMode === 'withdraw' && method !== 'cash' && (
              <div>
                <label htmlFor="w-dest" className="block text-xs font-extrabold mb-1.5">
                  {c.isAr ? 'رقم المحفظة أو حساب إنستاباي' : 'Wallet Number or InstaPay Handle'}
                </label>
                <input
                  id="w-dest"
                  type="text"
                  required
                  minLength={4}
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder={method === 'instapay' ? 'org@instapay' : '01012345678'}
                  className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#FFFFFF] dark:bg-[#0A4237] text-sm font-bold"
                />
              </div>
            )}

            {modalMode === 'withdraw' && parsedPiasters > 0 && (
              <div className="rounded-[12px] p-3.5 bg-[#F3EAD8] dark:bg-[#0A4237] space-y-1 text-xs font-bold">
                <div className="flex justify-between">
                  <span>{c.wallet.commissionPreview}</span>
                  <span className="num-ltr">
                    {formatEgp(withdrawPreview.commissionPiasters)} {c.currency}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                  <span>{c.wallet.netPreview}</span>
                  <span className="num-ltr">
                    {formatEgp(withdrawPreview.netPiasters)} {c.currency}
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="h-11 px-4 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
              >
                {c.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting || parsedPiasters <= 0}
                className="flex-1 h-11 px-4 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {submitting
                  ? '...'
                  : modalMode === 'withdraw'
                    ? c.wallet.confirmWithdraw
                    : c.wallet.confirmTopup}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
