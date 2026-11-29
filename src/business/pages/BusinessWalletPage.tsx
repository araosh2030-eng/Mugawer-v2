import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  PlusCircle,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { BUSINESS_MIN_TOPUP_PIASTERS } from '../../config/businessPlans';
import { calculateWithdrawalPiasters } from '../../lib/citizenRules';
import { egpToPiasters, formatEgp } from '../../lib/money';
import { useApp } from '../../context/AppContext';
import { useBusiness } from '../BusinessContext';
import { getBusinessCopy } from '../businessI18n';
import {
  businessApi,
  createIdempotencyKey,
  getFriendlyApiError,
  type BusinessWalletTransaction,
} from '../api';

const QUICK_TOPUP_EGP = [30, 50, 100, 200];

const TX_LABELS: Record<string, { ar: string; en: string }> = {
  disposal_fee: { ar: 'رسوم طلب تصريف', en: 'Disposal request fee' },
  disposal_fee_refund: { ar: 'استرداد رسوم طلب ملغي', en: 'Cancelled request fee refund' },
  disposal_payout: { ar: 'مستحقات طلب تصريف مكتمل', en: 'Completed disposal payout' },
  subscription_fee: { ar: 'اشتراك باقة أعمال', en: 'Business subscription fee' },
  topup: { ar: 'شحن رصيد المحفظة', en: 'Wallet top-up' },
  withdrawal: { ar: 'سحب رصيد من المحفظة', en: 'Wallet withdrawal' },
  adjustment: { ar: 'تسوية رصيد', en: 'Balance adjustment' },
};

export function BusinessWalletPage() {
  const { lang } = useApp();
  const { walletBalancePiasters, setWalletBalancePiasters, refreshBusiness } = useBusiness();
  const c = getBusinessCopy(lang);

  const [transactions, setTransactions] = useState<BusinessWalletTransaction[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [tab, setTab] = useState<'topup' | 'withdraw'>('topup');
  const [topupEgp, setTopupEgp] = useState('50');
  const [topupMethod, setTopupMethod] = useState('instapay');
  const [withdrawEgp, setWithdrawEgp] = useState('50');
  const [withdrawMethod, setWithdrawMethod] = useState('instapay');
  const [submitting, setSubmitting] = useState(false);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await businessApi.getWallet({ limit: 20 });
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

  const withdrawPreview = useMemo(() => {
    const parsed = Number(withdrawEgp);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    try {
      return calculateWithdrawalPiasters(egpToPiasters(parsed));
    } catch {
      return null;
    }
  }, [withdrawEgp]);

  const handleTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = Number(topupEgp);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError(c.isAr ? 'أدخل مبلغ شحن صحيح.' : 'Enter a valid top-up amount.');
      return;
    }
    let amountPiasters: number;
    try {
      amountPiasters = egpToPiasters(parsed);
    } catch {
      setError(c.isAr ? 'مبلغ غير صالح.' : 'Invalid amount.');
      return;
    }
    if (amountPiasters < BUSINESS_MIN_TOPUP_PIASTERS) {
      setError(
        c.isAr
          ? `الحد الأدنى للشحن هو ${formatEgp(BUSINESS_MIN_TOPUP_PIASTERS)} ج.م.`
          : `Minimum top-up is ${formatEgp(BUSINESS_MIN_TOPUP_PIASTERS)} EGP.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await businessApi.topupWallet(
        { amountPiasters, method: topupMethod },
        createIdempotencyKey()
      );
      setWalletBalancePiasters(res.balancePiasters);
      setNotice(
        c.isAr
          ? `تم شحن المحفظة بمبلغ ${formatEgp(res.creditedPiasters)} ج.م بنجاح.`
          : `Wallet topped up with ${formatEgp(res.creditedPiasters)} EGP.`
      );
      await Promise.all([loadWallet(), refreshBusiness()]);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = Number(withdrawEgp);
    if (!Number.isFinite(parsed) || parsed < 10) {
      setError(c.isAr ? 'الحد الأدنى للسحب هو 10 ج.م.' : 'Minimum withdrawal is 10 EGP.');
      return;
    }
    let amountPiasters: number;
    try {
      amountPiasters = egpToPiasters(parsed);
    } catch {
      setError(c.isAr ? 'مبلغ غير صالح.' : 'Invalid amount.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await businessApi.withdrawWallet(
        { amountPiasters, method: withdrawMethod },
        createIdempotencyKey()
      );
      setWalletBalancePiasters(res.balancePiasters);
      setNotice(
        c.isAr
          ? `تم تسجيل طلب سحب ${formatEgp(res.withdrawal.netPiasters)} ج.م صافي (عمولة ${formatEgp(res.withdrawal.commissionPiasters)} ج.م).`
          : `Withdrawal recorded: ${formatEgp(res.withdrawal.netPiasters)} EGP net (commission ${formatEgp(res.withdrawal.commissionPiasters)} EGP).`
      );
      await Promise.all([loadWallet(), refreshBusiness()]);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await businessApi.getWallet({ cursor: nextCursor, limit: 20 });
      setTransactions((prev) => [...prev, ...res.items]);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading type-h1 font-bold">{c.isAr ? 'محفظة النشاط' : 'Business Wallet'}</h1>
        <p className="text-sm opacity-80 mt-1">
          {c.isAr
            ? 'رصيدك يُستخدم لرسوم الطلبات والاشتراكات، وتُضاف إليه مستحقات طلبات التصريف المكتملة تلقائياً.'
            : 'Used for disposal fees & subscriptions, and automatically credited with completed disposal payouts.'}
        </p>
      </div>

      {/* Balance Card */}
      <div className="biz-card-shadow rounded-[22px] p-6 bg-[#0F5B4A] dark:bg-[#0A4237] text-[#F3EAD8] border border-[#F3EAD8]/15 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold opacity-85">
            <Wallet className="w-4 h-4 text-[#FFD60A]" />
            <span>{c.isAr ? 'الرصيد المتاح حالياً' : 'Current available balance'}</span>
          </div>
          <p data-testid="business-wallet-balance" className="font-heading num-ltr text-4xl font-bold text-[#FFD60A]">
            {formatEgp(walletBalancePiasters)} <span className="font-ui text-lg font-bold text-[#F3EAD8]">{c.egp}</span>
          </p>
          <p className="text-xs opacity-80">
            {c.isAr
              ? 'الحد الأدنى للشحن 30 ج.م · عمولة السحب 0.5% فقط عند السحب.'
              : 'Minimum top-up 30 EGP · 0.5% commission applies to withdrawals only.'}
          </p>
        </div>

        <div className="inline-flex p-1 rounded-[12px] bg-[#0A4237]">
          <button
            type="button"
            onClick={() => {
              setTab('topup');
              setError(null);
            }}
            className={`h-10 px-4 rounded-[9px] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'topup' ? 'bg-[#FFD60A] text-[#12352C]' : 'text-[#F3EAD8]'
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            <span>{c.isAr ? 'شحن المحفظة' : 'Top Up'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('withdraw');
              setError(null);
            }}
            className={`h-10 px-4 rounded-[9px] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'withdraw' ? 'bg-[#FFD60A] text-[#12352C]' : 'text-[#F3EAD8]'
            }`}
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>{c.isAr ? 'سحب رصيد' : 'Withdraw'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[14px] p-4 bg-red-50 dark:bg-[#0A4237] border border-red-300 dark:border-[#FFD60A] text-sm font-bold text-red-700 dark:text-[#FFD60A]"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-[14px] p-4 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#0F5B4A]/25 text-sm font-bold text-[#0F5B4A] dark:text-[#FFD60A]"
        >
          {notice}
        </div>
      )}

      {/* Top-up / Withdraw Form Card */}
      <div className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16">
        {tab === 'topup' ? (
          <form onSubmit={handleTopup} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-base font-bold">{c.isAr ? 'شحن رصيد المحفظة (تجريبي)' : 'Top Up Wallet (Simulated)'}</h2>
              <span className="text-xs font-bold opacity-75">
                {c.isAr ? 'الحد الأدنى: 30 ج.م' : 'Minimum: 30 EGP'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_TOPUP_EGP.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTopupEgp(String(amt))}
                  className={`h-9 px-4 rounded-[10px] text-xs font-extrabold cursor-pointer border ${
                    topupEgp === String(amt)
                      ? 'bg-[#0F5B4A] text-[#FFD60A] border-[#0F5B4A]'
                      : 'bg-[#F3EAD8] dark:bg-[#0A4237] border-[#0F5B4A]/20'
                  }`}
                >
                  <span className="num-ltr">{amt}</span> {c.egp}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="biz-topup-amount" className="block text-xs font-bold mb-1.5">
                  {c.isAr ? 'المبلغ (بالجنيه المصري)' : 'Amount (EGP)'}
                </label>
                <input
                  id="biz-topup-amount"
                  type="number"
                  min={30}
                  step="1"
                  value={topupEgp}
                  onChange={(e) => setTopupEgp(e.target.value)}
                  className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-bold"
                />
              </div>

              <div>
                <label htmlFor="biz-topup-method" className="block text-xs font-bold mb-1.5">
                  {c.isAr ? 'وسيلة الشحن' : 'Payment method'}
                </label>
                <select
                  id="biz-topup-method"
                  value={topupMethod}
                  onChange={(e) => setTopupMethod(e.target.value)}
                  className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-semibold"
                >
                  <option value="instapay">InstaPay</option>
                  <option value="vodafone_cash">{c.isAr ? 'فودافون كاش' : 'Vodafone Cash'}</option>
                  <option value="test_card">{c.isAr ? 'بطاقة تجريبية' : 'Test Card'}</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-interactive h-11 px-6 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <CreditCard className="w-4 h-4" />
              <span>{submitting ? c.loading : c.isAr ? 'شحن المحفظة الآن' : 'Top Up Now'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleWithdraw} className="space-y-4">
            <h2 className="font-heading text-base font-bold">{c.isAr ? 'سحب رصيد من المحفظة' : 'Withdraw Balance'}</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="biz-withdraw-amount" className="block text-xs font-bold mb-1.5">
                  {c.isAr ? 'المبلغ المطلوب سحبه (ج.م)' : 'Withdrawal amount (EGP)'}
                </label>
                <input
                  id="biz-withdraw-amount"
                  type="number"
                  min={10}
                  step="1"
                  value={withdrawEgp}
                  onChange={(e) => setWithdrawEgp(e.target.value)}
                  className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-bold"
                />
              </div>
              <div>
                <label htmlFor="biz-withdraw-method" className="block text-xs font-bold mb-1.5">
                  {c.isAr ? 'طريقة الاستلام' : 'Payout method'}
                </label>
                <select
                  id="biz-withdraw-method"
                  value={withdrawMethod}
                  onChange={(e) => setWithdrawMethod(e.target.value)}
                  className="w-full h-11 px-3 rounded-[10px] border border-[#0F5B4A]/25 bg-[#F3EAD8] dark:bg-[#0A4237] text-sm font-semibold"
                >
                  <option value="instapay">InstaPay</option>
                  <option value="vodafone_cash">{c.isAr ? 'فودافون كاش' : 'Vodafone Cash'}</option>
                  <option value="cash">{c.isAr ? 'كاش عبر المندوب' : 'Cash pickup'}</option>
                </select>
              </div>
            </div>

            {withdrawPreview && (
              <div className="rounded-[12px] p-3.5 bg-[#F3EAD8] dark:bg-[#0A4237] text-xs grid grid-cols-3 gap-2">
                <div>
                  <p className="opacity-70">{c.isAr ? 'المبلغ الإجمالي' : 'Gross'}</p>
                  <p className="num-ltr font-extrabold">{formatEgp(withdrawPreview.grossPiasters)} {c.egp}</p>
                </div>
                <div>
                  <p className="opacity-70">{c.isAr ? 'عمولة 0.5%' : '0.5% Fee'}</p>
                  <p className="num-ltr font-extrabold">{formatEgp(withdrawPreview.commissionPiasters)} {c.egp}</p>
                </div>
                <div>
                  <p className="opacity-70">{c.isAr ? 'الصافي المستلم' : 'Net Payout'}</p>
                  <p className="num-ltr font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {formatEgp(withdrawPreview.netPiasters)} {c.egp}
                  </p>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-interactive h-11 px-6 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-sm font-extrabold cursor-pointer disabled:opacity-60"
            >
              {submitting ? c.loading : c.isAr ? 'تأكيد السحب' : 'Confirm Withdrawal'}
            </button>
          </form>
        )}
      </div>

      {/* Append-only Ledger History */}
      <div className="biz-card-shadow rounded-[20px] p-5 sm:p-6 bg-[#FBF6EA] dark:bg-[#0D4D3F] border border-[#E9DCC3] dark:border-[#F3EAD8]/16 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold">{c.isAr ? 'سجل المعاملات المالية' : 'Ledger History'}</h2>
          <button
            type="button"
            onClick={() => void loadWallet()}
            className="h-9 px-3 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{c.isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] animate-pulse" />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <p className="font-accent type-accent opacity-80 text-center py-6">
            {c.isAr ? 'لا توجد معاملات مالية بعد.' : 'No ledger transactions yet.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {transactions.map((tx) => {
              const isCredit = tx.amountPiasters >= 0;
              const labelObj = TX_LABELS[tx.type];
              const title = labelObj ? (c.isAr ? labelObj.ar : labelObj.en) : tx.type;
              return (
                <div
                  key={tx.id}
                  className="rounded-[14px] p-3.5 bg-[#F3EAD8] dark:bg-[#0A4237] border border-[#E9DCC3] dark:border-[#F3EAD8]/12 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${
                        isCredit
                          ? 'bg-[#0F5B4A] text-[#FFD60A]'
                          : 'bg-[#12352C]/10 dark:bg-white/10 text-[#12352C] dark:text-[#F3EAD8]'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold truncate">{title}</p>
                      <p className="text-[11px] opacity-75 truncate">
                        <span className="num-ltr">{tx.createdAt.slice(0, 16).replace('T', ' ')}</span>
                        {tx.note ? ` · ${tx.note}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <p
                      className={`num-ltr text-sm font-extrabold ${
                        isCredit ? 'text-[#0F5B4A] dark:text-[#FFD60A]' : 'text-red-700 dark:text-red-300'
                      }`}
                    >
                      {formatEgp(tx.amountPiasters, { signed: true })} {c.egp}
                    </p>
                    <p className="num-ltr text-[11px] opacity-70">
                      {c.isAr ? 'الرصيد:' : 'Bal:'} {formatEgp(tx.balanceAfterPiasters)} {c.egp}
                    </p>
                  </div>
                </div>
              );
            })}

            {nextCursor && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                  className="h-10 px-5 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {loadingMore ? c.loading : c.loadMore}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
