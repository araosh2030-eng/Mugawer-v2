import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  CheckCircle2,
  PlusCircle,
  Sparkles,
  Tag,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCitizenAuth } from '../CitizenAuthContext';
import { getCitizenCopy } from '../citizenI18n';
import {
  citizenApi,
  createIdempotencyKey,
  getFriendlyApiError,
  type DiscountVoucher,
  type PointsLedgerEntry,
  type WalletTransaction,
} from '../api';
import {
  calculatePointsConversionPiasters,
  calculateWithdrawalPiasters,
  POINTS_DISCOUNT_MULTIPLIER,
  type WithdrawMethod,
} from '../../lib/citizenRules';
import { egpToPiasters, formatEgp, MoneyValidationError } from '../../lib/money';
import { MotionCard } from '../../components/MotionPrimitives';
import { LoadMoreButton } from '../components/LoadMoreButton';
import { RetryBanner } from '../components/RetryBanner';

// ============================================================================
// 1. WALLET PAGE (/b/wallet — 0.5% commission on WITHDRAWALS ONLY)
// ============================================================================
export function WalletPage() {
  const { lang } = useApp();
  const { walletBalancePiasters, setBalances } = useCitizenAuth();
  const c = getCitizenCopy(lang);

  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState('100');
  const [withdrawMethod, setWithdrawMethod] = useState<WithdrawMethod>('vodafone_cash');
  const [destination, setDestination] = useState('');
  const [topupAmount, setTopupAmount] = useState('500');
  const [topupMethod, setTopupMethod] = useState<WithdrawMethod>('instapay');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const withdrawIdemRef = useRef<{ signature: string; key: string } | null>(null);
  const topupIdemRef = useRef<{ signature: string; key: string } | null>(null);

  const loadWallet = async () => {
    setLoadingList(true);
    setLoadError(null);
    try {
      const res = await citizenApi.getWallet({ limit: 20 });
      setBalances({ walletBalancePiasters: res.balancePiasters });
      setTransactions(res.transactions);
      setNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingList(false);
    }
  };

  const handleLoadMoreTx = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await citizenApi.getWallet({ limit: 20, cursor: nextCursor });
      setTransactions((prev) => {
        const seen = new Set(prev.map((tx) => tx.id));
        return [...prev, ...res.transactions.filter((tx) => !seen.has(tx.id))];
      });
      setNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void loadWallet();
  }, []);

  const parseEgpSafePiasters = (raw: string): number => {
    const parsed = Number(raw);
    if (!raw.trim() || !Number.isFinite(parsed) || parsed <= 0) return 0;
    try {
      return egpToPiasters(parsed);
    } catch {
      return 0;
    }
  };

  const previewPiasters = calculateWithdrawalPiasters(parseEgpSafePiasters(withdrawAmount));

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    let amountPiasters: number;
    try {
      const parsed = Number(withdrawAmount);
      amountPiasters = egpToPiasters(parsed);
    } catch (err: unknown) {
      if (err instanceof MoneyValidationError) {
        setError(lang === 'ar' ? err.errorAr : err.errorEn);
      } else {
        setError(lang === 'ar' ? 'أدخل مبلغ سحب صحيح.' : 'Please enter a valid withdrawal amount.');
      }
      return;
    }

    const payload = {
      amountPiasters,
      method: withdrawMethod,
      destination: destination.trim(),
    };
    const sig = JSON.stringify(payload);
    if (!withdrawIdemRef.current || withdrawIdemRef.current.signature !== sig) {
      withdrawIdemRef.current = { signature: sig, key: createIdempotencyKey() };
    }
    const idempotencyKey = withdrawIdemRef.current.key;

    setBusy(true);
    try {
      const res = await citizenApi.withdrawWallet(payload, idempotencyKey);
      withdrawIdemRef.current = null;
      setBalances({ walletBalancePiasters: res.balancePiasters });
      const netStr = formatEgp(res.withdrawal.netPiasters);
      const feeStr = formatEgp(res.withdrawal.commissionPiasters);
      setNotice(
        lang === 'ar'
          ? `تم تأكيد السحب! الصافي ${netStr} ج.م بعد عمولة ${feeStr} ج.م (0.5%).`
          : `Withdrawal confirmed! Net payout: ${netStr} EGP after ${feeStr} EGP (0.5%) fee.`
      );
      setDestination('');
      await loadWallet();
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    let amountPiasters: number;
    try {
      const parsed = Number(topupAmount);
      amountPiasters = egpToPiasters(parsed);
    } catch (err: unknown) {
      if (err instanceof MoneyValidationError) {
        setError(lang === 'ar' ? err.errorAr : err.errorEn);
      } else {
        setError(lang === 'ar' ? 'أدخل مبلغ شحن صحيح.' : 'Please enter a valid top-up amount.');
      }
      return;
    }

    const payload = {
      amountPiasters,
      method: topupMethod,
    };
    const sig = JSON.stringify(payload);
    if (!topupIdemRef.current || topupIdemRef.current.signature !== sig) {
      topupIdemRef.current = { signature: sig, key: createIdempotencyKey() };
    }
    const idempotencyKey = topupIdemRef.current.key;

    setBusy(true);
    try {
      const res = await citizenApi.topupWallet(payload, idempotencyKey);
      topupIdemRef.current = null;
      setBalances({ walletBalancePiasters: res.balancePiasters });
      const creditedStr = formatEgp(res.creditedPiasters);
      setNotice(
        lang === 'ar'
          ? `تم شحن المحفظة بمبلغ ${creditedStr} ج.م بنجاح.`
          : `Added ${creditedStr} EGP to your wallet.`
      );
      await loadWallet();
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 text-start">
      <div>
        <h2 className="text-2xl font-extrabold flex items-center gap-2">
          <Wallet className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.wallet.title}</span>
        </h2>
        <p className="text-sm opacity-80 mt-1">{c.wallet.subtitle}</p>
      </div>

      {/* Balance Banner */}
      <MotionCard
        as="div"
        interactive={false}
        className="rounded-[16px] p-6 bg-[#0F5B4A] text-[#F3EAD8] border border-[#F3EAD8]/15 flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <p className="font-ui text-xs font-semibold text-[#F3EAD8]/80">
            {c.wallet.balanceLabel}
          </p>
          <p className="font-heading text-4xl font-bold text-[#FFD60A] mt-1">
            <span className="num-ltr">{formatEgp(walletBalancePiasters)}</span>{' '}
            <span className="font-ui text-xl font-semibold">{c.currency}</span>
          </p>
        </div>
        <p className="text-xs max-w-sm leading-relaxed text-[#F3EAD8]/90 bg-[#0A4237] px-4 py-3 rounded-[10px]">
          {c.wallet.commissionNotice}
        </p>
      </MotionCard>

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadWallet()}
          retrying={loadingList}
        />
      )}
      {notice && (
        <div className="rounded-[10px] p-3.5 bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#FFD60A] shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-[10px] p-3.5 bg-red-50 dark:bg-[#0D4D3F] border border-red-300 dark:border-[#FFD60A] text-xs font-bold text-red-700 dark:text-[#FFD60A]"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Withdraw Form with 0.5% commission shown BEFORE confirming */}
        <form
          onSubmit={handleWithdraw}
          noValidate
          className="lg:col-span-7 rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-4"
        >
          <h3 className="text-base font-extrabold">{c.wallet.withdrawTitle}</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="wd-amount" className="block text-xs font-bold mb-1.5">
                {c.wallet.amountLabel}
              </label>
              <input
                id="wd-amount"
                type="number"
                min={10}
                step="any"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm font-bold"
              />
            </div>

            <div>
              <label htmlFor="wd-method" className="block text-xs font-bold mb-1.5">
                {c.wallet.methodLabel}
              </label>
              <select
                id="wd-method"
                value={withdrawMethod}
                onChange={(e) => setWithdrawMethod(e.target.value as WithdrawMethod)}
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm font-semibold"
              >
                <option value="vodafone_cash">{c.wallet.methodVodafone}</option>
                <option value="instapay">{c.wallet.methodInstapay}</option>
                <option value="cash">{c.wallet.methodCash}</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="wd-dest" className="block text-xs font-bold mb-1.5">
              {c.wallet.destinationLabel}
            </label>
            <input
              id="wd-dest"
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="010XXXXXXXX / name@instapay"
              className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>

          {/* Transparent 0.5% Commission Preview BEFORE Confirming */}
          <div className="rounded-[12px] p-4 bg-[#F3EAD8]/70 dark:bg-[#0A4237] text-xs space-y-2">
            <div className="flex justify-between">
              <span>{c.wallet.grossLabel}</span>
              <span className="num-ltr font-bold">
                {formatEgp(previewPiasters.grossPiasters)} {c.currency}
              </span>
            </div>
            <div className="flex justify-between text-[#0F5B4A] dark:text-[#FFD60A] font-semibold">
              <span>{c.wallet.feeLabel}</span>
              <span className="num-ltr">
                -{formatEgp(previewPiasters.commissionPiasters)} {c.currency}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#12352C]/15 dark:border-[#F3EAD8]/15 text-sm font-extrabold">
              <span>{c.wallet.netLabel}</span>
              <span className="num-ltr text-[#0F5B4A] dark:text-[#FFD60A]">
                {formatEgp(previewPiasters.netPiasters)} {c.currency}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || previewPiasters.grossPiasters < 1000}
            className="btn-interactive w-full h-11 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-60"
          >
            {c.wallet.confirmWithdraw}
          </button>
        </form>

        {/* Simulated Top-Up Form (to easily pay via wallet in QR store deals) */}
        <form
          onSubmit={handleTopup}
          noValidate
          className="lg:col-span-5 rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-3">
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
              <span>{c.wallet.topupTitle}</span>
            </h3>
            <p className="text-xs opacity-80 leading-relaxed">{c.wallet.topupDesc}</p>

            <div>
              <label htmlFor="tu-amount" className="block text-xs font-bold mb-1.5">
                {lang === 'ar' ? 'المبلغ (ج.م)' : 'Amount (EGP)'}
              </label>
              <input
                id="tu-amount"
                type="number"
                min={10}
                max={20000}
                step="any"
                value={topupAmount}
                onChange={(e) => setTopupAmount(e.target.value)}
                className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm font-bold"
              />
            </div>

            <div>
              <label htmlFor="tu-method" className="block text-xs font-bold mb-1.5">
                {c.wallet.methodLabel}
              </label>
              <select
                id="tu-method"
                value={topupMethod}
                onChange={(e) => setTopupMethod(e.target.value as WithdrawMethod)}
                className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm font-semibold"
              >
                <option value="instapay">{c.wallet.methodInstapay}</option>
                <option value="vodafone_cash">{c.wallet.methodVodafone}</option>
                <option value="cash">{c.wallet.methodCash}</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-11 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            {c.wallet.topupBtn}
          </button>
        </form>
      </div>

      {/* Wallet Transactions Ledger */}
      <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-3">
        <h3 className="font-heading text-base font-bold">{c.wallet.historyTitle}</h3>
        {transactions.length === 0 ? (
          <p className="font-accent type-accent text-[#0F5B4A] dark:text-[#FFD60A] py-2">{c.wallet.noTx}</p>
        ) : (
          <div className="divide-y divide-[#12352C]/10 dark:divide-[#F3EAD8]/10">
            {transactions.map((tx) => {
              const isCredit = tx.amountPiasters >= 0;
              return (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-[10px] inline-flex items-center justify-center shrink-0 ${
                        isCredit
                          ? 'bg-[#0F5B4A]/15 text-[#0F5B4A] dark:bg-[#FFD60A]/15 dark:text-[#FFD60A]'
                          : 'bg-amber-100 text-amber-800 dark:bg-[#0A4237] dark:text-[#F3EAD8]'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{tx.note}</p>
                      <p className="num-ltr text-[11px] opacity-70">
                        {tx.method} ·{' '}
                        {new Date(tx.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-EG')}
                        {tx.commissionPiasters > 0
                          ? ` · Fee: ${formatEgp(tx.commissionPiasters)} ${c.currency} (Net: ${formatEgp(tx.netAmountPiasters)} ${c.currency})`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`num-ltr text-sm font-extrabold shrink-0 ${
                      isCredit ? 'text-[#0F5B4A] dark:text-[#FFD60A]' : ''
                    }`}
                  >
                    {formatEgp(tx.amountPiasters, { signed: true })} {c.currency}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        <LoadMoreButton
          lang={lang}
          hasMore={Boolean(nextCursor)}
          loading={loadingMore}
          onLoadMore={() => void handleLoadMoreTx()}
        />
      </div>
    </div>
  );
}

// ============================================================================
// 2. POINTS PAGE (/b/points — Side-by-Side Cash vs 1.4x Store Discount ONLY, NO Reward Store)
// ============================================================================
export function PointsPage() {
  const { lang } = useApp();
  const { pointsBalance, setBalances } = useCitizenAuth();
  const c = getCitizenCopy(lang);

  const [multiplier, setMultiplier] = useState(POINTS_DISCOUNT_MULTIPLIER);
  const [ledger, setLedger] = useState<PointsLedgerEntry[]>([]);
  const [ledgerNextCursor, setLedgerNextCursor] = useState<string | null>(null);
  const [loadingMoreLedger, setLoadingMoreLedger] = useState(false);
  const [loadingPoints, setLoadingPoints] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [vouchers, setVouchers] = useState<DiscountVoucher[]>([]);
  const [redeemPts, setRedeemPts] = useState('100');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const redeemIdemRef = useRef<{ signature: string; key: string } | null>(null);

  const loadPoints = async () => {
    setLoadingPoints(true);
    setLoadError(null);
    try {
      const res = await citizenApi.getPoints({ limit: 20 });
      setBalances({ pointsBalance: res.balance });
      setMultiplier(res.discountMultiplier);
      setLedger(res.ledger);
      setLedgerNextCursor(res.nextCursor);
      setVouchers(res.vouchers);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingPoints(false);
    }
  };

  const handleLoadMoreLedger = async () => {
    if (!ledgerNextCursor || loadingMoreLedger) return;
    setLoadingMoreLedger(true);
    try {
      const res = await citizenApi.getPoints({ limit: 20, cursor: ledgerNextCursor });
      setLedger((prev) => {
        const seen = new Set(prev.map((row) => row.id));
        return [...prev, ...res.ledger.filter((row) => !seen.has(row.id))];
      });
      setLedgerNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMoreLedger(false);
    }
  };

  useEffect(() => {
    void loadPoints();
  }, []);

  const numericPoints = Math.max(100, Math.floor((Number(redeemPts) || 100) / 100) * 100);
  const comparison = calculatePointsConversionPiasters(numericPoints, multiplier);
  const canRedeem = pointsBalance >= numericPoints;

  const handleRedeem = async (mode: 'cash' | 'discount') => {
    setError(null);
    setNotice(null);

    const payload = { points: numericPoints, mode };
    const sig = JSON.stringify(payload);
    if (!redeemIdemRef.current || redeemIdemRef.current.signature !== sig) {
      redeemIdemRef.current = { signature: sig, key: createIdempotencyKey() };
    }
    const idempotencyKey = redeemIdemRef.current.key;

    setBusy(true);
    try {
      const res = await citizenApi.redeemPoints(payload, idempotencyKey);
      redeemIdemRef.current = null;
      setBalances({
        pointsBalance: res.pointsBalance,
        walletBalancePiasters: res.walletBalancePiasters,
      });
      const creditedStr = formatEgp(res.creditedPiasters);
      const voucherValStr = res.voucher ? formatEgp(res.voucher.valuePiasters) : '0';
      setNotice(
        mode === 'cash'
          ? lang === 'ar'
            ? `تم تحويل ${res.pointsSpent} نقطة إلى ${creditedStr} ج.م في محفظتك!`
            : `Redeemed ${res.pointsSpent} pts for ${creditedStr} EGP wallet cash!`
          : lang === 'ar'
            ? `تم إصدار قسيمة خصم للمتجر بقيمة ${voucherValStr} ج.م (كود: ${res.voucher?.code})!`
            : `Issued Store Discount Voucher worth ${voucherValStr} EGP (Code: ${res.voucher?.code})!`
      );
      await loadPoints();
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 text-start">
      <div>
        <h2 className="text-2xl font-extrabold flex items-center gap-2">
          <Award className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.points.title}</span>
        </h2>
        <p className="text-sm opacity-80 mt-1">{c.points.subtitle}</p>
      </div>

      {/* Points Balance Header */}
      <MotionCard
        as="div"
        interactive={false}
        className="rounded-[16px] p-6 bg-[#0F5B4A] text-[#F3EAD8] border border-[#F3EAD8]/15 flex flex-wrap items-center justify-between gap-4"
      >
        <div>
          <p className="font-ui text-xs font-semibold text-[#F3EAD8]/80">
            {c.points.balanceLabel}
          </p>
          <p className="font-heading text-4xl font-bold text-[#FFD60A] mt-1">
            <span className="num-ltr">{pointsBalance}</span>{' '}
            <span className="font-ui text-xl font-semibold">{c.pointsUnit}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <span className="px-3 py-1.5 rounded-[8px] bg-[#0A4237] text-[#FFD60A]">
            +30 {c.pointsUnit} / {lang === 'ar' ? 'طلب بيع مكتمل' : 'Completed Sell Request'}
          </span>
          <span className="px-3 py-1.5 rounded-[8px] bg-[#0A4237] text-[#FFD60A]">
            +40 {c.pointsUnit} / {lang === 'ar' ? 'صفقة QR في المتجر' : 'QR Store Deal'}
          </span>
        </div>
      </MotionCard>

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadPoints()}
          retrying={loadingPoints}
        />
      )}
      {notice && (
        <div className="rounded-[10px] p-3.5 bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#FFD60A] shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-[10px] p-3.5 bg-red-50 dark:bg-[#0D4D3F] border border-red-300 dark:border-[#FFD60A] text-xs font-bold text-red-700 dark:text-[#FFD60A]"
        >
          {error}
        </div>
      )}

      {/* Side-by-Side Redemption Section (TWO MODES ONLY — NO Reward Store) */}
      <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h3 className="text-lg font-extrabold">{c.points.redeemTitle}</h3>
            <p className="text-xs opacity-80 mt-0.5">{c.points.redeemSub}</p>
          </div>

          <div className="w-full sm:w-64">
            <label htmlFor="pts-redeem-input" className="block text-xs font-bold mb-1">
              {c.points.pointsToRedeem}
            </label>
            <input
              id="pts-redeem-input"
              type="number"
              min={100}
              step={100}
              value={redeemPts}
              onChange={(e) => setRedeemPts(e.target.value)}
              className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm font-extrabold"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Mode A: Cash to Wallet */}
          <div className="rounded-[14px] p-5 bg-[#F3EAD8]/60 dark:bg-[#0A4237] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-base font-extrabold">{c.points.cashOptionTitle}</h4>
                <Wallet className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" />
              </div>
              <p className="text-xs opacity-80">{c.points.cashRate}</p>
              <p className="font-heading num-ltr text-3xl font-bold text-[#12352C] dark:text-[#F3EAD8] pt-1">
                {formatEgp(comparison.cashPiasters)}{' '}
                <span className="font-ui text-base font-semibold">{c.currency}</span>
              </p>
            </div>
            <button
              type="button"
              disabled={busy || !canRedeem}
              onClick={() => handleRedeem('cash')}
              className="w-full h-11 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {c.points.cashBtn}
            </button>
          </div>

          {/* Mode B: Store Discount Voucher (1.4x Higher Value) */}
          <div className="rounded-[14px] p-5 bg-[#0F5B4A] text-[#F3EAD8] border-2 border-[#FFD60A] flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-heading text-base font-bold">{c.points.discountOptionTitle}</h4>
                <span className="px-2.5 py-0.5 rounded-[6px] bg-[#FFD60A] text-[#12352C] text-[11px] font-bold shrink-0">
                  {c.points.discountBadge}
                </span>
              </div>
              <p className="text-xs text-[#F3EAD8]/85">{c.points.discountRate}</p>
              <div className="flex items-baseline gap-2.5 pt-1">
                <p className="font-heading num-ltr text-3xl font-bold text-[#FFD60A]">
                  {formatEgp(comparison.discountPiasters)}{' '}
                  <span className="font-ui text-base font-semibold">{c.currency}</span>
                </p>
                <span className="num-ltr text-xs font-bold text-[#FFD60A]">
                  (+{formatEgp(comparison.extraValuePiasters)} {c.currency} {c.points.extraSaving})
                </span>
              </div>
            </div>
            <button
              type="button"
              disabled={busy || !canRedeem}
              onClick={() => handleRedeem('discount')}
              className="btn-interactive w-full h-11 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {c.points.discountBtn}
            </button>
          </div>
        </div>
      </div>

      {/* Vouchers & Points History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-3">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{c.points.vouchersTitle}</span>
          </h3>
          {vouchers.length === 0 ? (
            <p className="text-xs opacity-75">{c.points.noVouchers}</p>
          ) : (
            <div className="space-y-2.5">
              {vouchers.map((v) => (
                <div
                  key={v.id}
                  className="p-3.5 rounded-[10px] bg-[#F3EAD8]/60 dark:bg-[#0A4237] flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="num-ltr font-mono text-sm font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                      {v.code}
                    </p>
                    <p className="num-ltr text-xs opacity-75">
                      {v.pointsSpent} {c.pointsUnit} → {formatEgp(v.valuePiasters)} {c.currency}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-[6px] text-[11px] font-extrabold ${
                      v.status === 'active'
                        ? 'bg-[#FFD60A] text-[#12352C]'
                        : 'bg-[#12352C]/15 text-[#12352C] dark:bg-[#0D4D3F] dark:text-[#F3EAD8]/70'
                    }`}
                  >
                    {v.status === 'active' ? c.points.voucherActive : c.points.voucherUsed}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-3">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{c.points.ledgerTitle}</span>
          </h3>
          {ledger.length === 0 ? (
            <p className="text-xs opacity-75">{c.points.noLedger}</p>
          ) : (
            <div className="divide-y divide-[#12352C]/10 dark:divide-[#F3EAD8]/10">
              {ledger.map((row) => {
                const reasonLabel =
                  row.reason === 'friend_invite_completed'
                    ? lang === 'ar'
                      ? 'دعوة صديق مسجّل'
                      : 'Friend invite completed'
                    : row.reason === 'sell_request_completed'
                      ? lang === 'ar'
                        ? 'طلب بيع مخلفات مكتمل'
                        : 'Completed sell request'
                      : row.reason === 'qr_deal_buyer' || row.reason === 'qr_deal_seller'
                        ? lang === 'ar'
                          ? 'صفقة متجر مؤكدة بـ QR'
                          : 'QR-confirmed store deal'
                        : row.reason === 'redeem_cash'
                          ? lang === 'ar'
                            ? 'تحويل نقاط إلى رصيد محفظة'
                            : 'Redeemed points to wallet cash'
                          : row.reason === 'redeem_discount_voucher'
                            ? lang === 'ar'
                              ? 'تحويل نقاط لقسيمة خصم متجر'
                              : 'Redeemed points for store voucher'
                            : row.reason.replace(/_/g, ' ');
                return (
                  <div key={row.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold">{reasonLabel}</p>
                      <p className="num-ltr opacity-65">
                        {new Date(row.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-EG')}
                      </p>
                    </div>
                    <span
                      className={`num-ltr text-sm font-extrabold ${
                        row.delta >= 0 ? 'text-[#0F5B4A] dark:text-[#FFD60A]' : 'opacity-80'
                      }`}
                    >
                      {row.delta >= 0 ? '+' : ''}
                      {row.delta} {c.pointsUnit}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <LoadMoreButton
            lang={lang}
            hasMore={Boolean(ledgerNextCursor)}
            loading={loadingMoreLedger}
            onLoadMore={() => void handleLoadMoreLedger()}
          />
        </div>
      </div>
    </div>
  );
}
