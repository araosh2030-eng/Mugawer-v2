import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Droplets,
  Leaf,
  QrCode,
  Sparkles,
  Trees,
  Wind,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCitizenAuth } from '../CitizenAuthContext';
import { getCitizenCopy, SELL_STATUS_LABELS } from '../citizenI18n';
import {
  citizenApi,
  getFriendlyApiError,
  type ImpactReceipt,
  type QrDealRecord,
  type SellRequestRecord,
} from '../api';
import type { SellRequestStatus } from '../../lib/citizenRules';
import { formatEgp } from '../../lib/money';
import { MotionCard } from '../../components/MotionPrimitives';
import { LoadMoreButton } from '../components/LoadMoreButton';
import { RetryBanner } from '../components/RetryBanner';

const STEPS: SellRequestStatus[] = ['requested', 'confirmed', 'collected', 'completed'];

export function OrderHistoryPage() {
  const { lang, navigate } = useApp();
  const { setBalances } = useCitizenAuth();
  const c = getCitizenCopy(lang);

  const [tab, setTab] = useState<'sell' | 'deals'>('sell');
  const [requests, setRequests] = useState<SellRequestRecord[]>([]);
  const [requestsNextCursor, setRequestsNextCursor] = useState<string | null>(null);
  const [loadingMoreRequests, setLoadingMoreRequests] = useState(false);
  const [deals, setDeals] = useState<QrDealRecord[]>([]);
  const [dealsNextCursor, setDealsNextCursor] = useState<string | null>(null);
  const [loadingMoreDeals, setLoadingMoreDeals] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [advancingId, setAdvancingId] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<ImpactReceipt | null>(null);
  const isDevDemoEnabled = import.meta.env.DEV;

  const loadAll = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [reqRes, dealRes] = await Promise.all([
        citizenApi.getSellRequests({ limit: 20 }),
        citizenApi.getDeals({ limit: 20 }),
      ]);
      setRequests(reqRes.requests);
      setRequestsNextCursor(reqRes.nextCursor);
      setDeals(dealRes.deals);
      setDealsNextCursor(dealRes.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMoreRequests = async () => {
    if (!requestsNextCursor || loadingMoreRequests) return;
    setLoadingMoreRequests(true);
    try {
      const reqRes = await citizenApi.getSellRequests({ limit: 20, cursor: requestsNextCursor });
      setRequests((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...reqRes.requests.filter((r) => !seen.has(r.id))];
      });
      setRequestsNextCursor(reqRes.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMoreRequests(false);
    }
  };

  const handleLoadMoreDeals = async () => {
    if (!dealsNextCursor || loadingMoreDeals) return;
    setLoadingMoreDeals(true);
    try {
      const dealRes = await citizenApi.getDeals({ limit: 20, cursor: dealsNextCursor });
      setDeals((prev) => {
        const seen = new Set(prev.map((d) => d.id));
        return [...prev, ...dealRes.deals.filter((d) => !seen.has(d.id))];
      });
      setDealsNextCursor(dealRes.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMoreDeals(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleAdvance = async (req: SellRequestRecord) => {
    if (!isDevDemoEnabled) return;
    setAdvancingId(req.id);
    try {
      const res = await citizenApi.demoAdvanceSellRequest(req.id);
      setBalances({
        walletBalancePiasters: res.walletBalancePiasters,
        pointsBalance: res.pointsBalance,
      });
      await loadAll();
      if (res.impactReceipt) {
        setActiveReceipt(res.impactReceipt);
      }
    } finally {
      setAdvancingId(null);
    }
  };

  return (
    <div className="space-y-5 text-start">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-extrabold flex items-center gap-2">
          <ClipboardList className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.orders.title}</span>
        </h2>

        <div className="inline-flex p-1 rounded-[10px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15">
          <button
            type="button"
            onClick={() => setTab('sell')}
            className={`px-3.5 py-1.5 rounded-[8px] text-xs font-bold cursor-pointer ${
              tab === 'sell' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
            }`}
          >
            {c.orders.sellTab} ({requests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('deals')}
            className={`px-3.5 py-1.5 rounded-[8px] text-xs font-bold cursor-pointer ${
              tab === 'deals' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
            }`}
          >
            {c.orders.dealsTab} ({deals.length})
          </button>
        </div>
      </div>

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadAll()}
          retrying={loading}
        />
      )}

      {loading ? (
        <p className="text-sm opacity-75">{c.loading}</p>
      ) : tab === 'sell' ? (
        requests.length === 0 ? (
          <div className="rounded-[14px] p-8 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 text-center space-y-3">
            <p className="text-sm opacity-80">{c.orders.noSellOrders}</p>
            <button
              type="button"
              onClick={() => navigate('/b/sell')}
              className="px-5 h-10 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
            >
              {c.home.createSellCta}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((req, idx) => {
              const curStepIdx = STEPS.indexOf(req.status);
              const isCompleted = req.status === 'completed';
              return (
                <MotionCard
                  key={req.id}
                  as="article"
                  staggerIndex={idx}
                  interactive={false}
                  float={false}
                  className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="num-ltr text-xs font-mono opacity-70">{req.id}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-[6px] text-xs font-bold ${
                            isCompleted
                              ? 'bg-[#0F5B4A] text-[#FFD60A]'
                              : 'bg-[#FFD60A] text-[#12352C]'
                          }`}
                        >
                          {SELL_STATUS_LABELS[req.status][lang]}
                        </span>
                        <span className="text-xs opacity-75">
                          {req.paymentPreference === 'wallet'
                            ? c.sell.walletPayout
                            : c.sell.cashOnPickup}
                        </span>
                      </div>
                      <p className="text-xs opacity-75 mt-1">{req.addressSnapshot}</p>
                      {req.collectorOrgName && (
                        <p className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-[11px] font-bold">
                          <span>{req.collectorOrgName}</span>
                          {req.collectorOrgKind && (
                            <span className="text-[#FFD60A]">
                              ·{' '}
                              {req.collectorOrgKind === 'company'
                                ? lang === 'ar'
                                  ? 'شركة جمع'
                                  : 'Company'
                                : lang === 'ar'
                                  ? 'محل خامات'
                                  : 'Shop'}
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="text-end">
                      <p className="font-heading num-ltr text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                        {formatEgp(req.finalTotalPiasters ?? req.estimatedTotalPiasters)}{' '}
                        {c.currency}
                      </p>
                      {req.pointsEarned > 0 && (
                        <p className="num-ltr text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A] inline-flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />+{req.pointsEarned} {c.pointsUnit}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 4-Stage Status Timeline */}
                  <div className="grid grid-cols-4 gap-2">
                    {STEPS.map((st, sIdx) => {
                      const reached = sIdx <= curStepIdx;
                      return (
                        <div key={st} className="space-y-1">
                          <div
                            className={`h-2 rounded-full ${
                              reached
                                ? 'bg-[#0F5B4A] dark:bg-[#FFD60A]'
                                : 'bg-[#12352C]/15 dark:bg-[#F3EAD8]/20'
                            }`}
                          />
                          <p
                            className={`text-[11px] font-bold ${
                              reached ? 'text-[#0F5B4A] dark:text-[#FFD60A]' : 'opacity-60'
                            }`}
                          >
                            {SELL_STATUS_LABELS[st][lang]}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Items breakdown */}
                  <div className="flex flex-wrap gap-2">
                    {req.items.map((it) => (
                      <span
                        key={`${req.id}-${it.catalogItemId}`}
                        className="px-2.5 py-1 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-semibold"
                      >
                        {lang === 'ar' ? it.nameAr : it.nameEn} ·{' '}
                        <span className="num-ltr">
                          {it.quantity}{' '}
                          {it.inputUnit === 'piece'
                            ? c.pieceUnit
                            : it.inputUnit === 'g'
                              ? c.gUnit
                              : c.kgUnit}
                        </span>
                      </span>
                    ))}
                  </div>

                  {/* Action Footer: Either advance lifecycle OR view Environmental Impact Receipt (only after completion) */}
                  <div className="pt-3 border-t border-[#12352C]/10 dark:border-[#F3EAD8]/10 flex flex-wrap items-center justify-between gap-3">
                    {!isCompleted ? (
                      isDevDemoEnabled ? (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleAdvance(req)}
                            disabled={advancingId === req.id}
                            className="px-4 h-9 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            {advancingId === req.id
                              ? '...'
                              : `${c.orders.advanceDemo} (${SELL_STATUS_LABELS[STEPS[curStepIdx + 1]][lang]})`}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs opacity-70">
                          {SELL_STATUS_LABELS[req.status][lang]}
                        </span>
                      )
                    ) : (
                      req.impactReceipt && (
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(req.impactReceipt)}
                          className="inline-flex items-center gap-2 px-4 h-10 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer"
                        >
                          <Leaf className="w-4 h-4" />
                          <span>{c.orders.viewImpactBtn}</span>
                        </button>
                      )
                    )}

                    <span className="num-ltr text-[11px] opacity-65">
                      {new Date(req.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-EG')}
                    </span>
                  </div>
                </MotionCard>
              );
            })}
            <LoadMoreButton
              lang={lang}
              hasMore={Boolean(requestsNextCursor)}
              loading={loadingMoreRequests}
              onLoadMore={() => void handleLoadMoreRequests()}
            />
          </div>
        )
      ) : deals.length === 0 ? (
        <div className="rounded-[14px] p-8 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 text-center space-y-3">
          <p className="font-accent type-accent text-[#0F5B4A] dark:text-[#FFD60A]">{c.orders.noDeals}</p>
          <button
            type="button"
            onClick={() => navigate('/b/store')}
            className="px-5 h-10 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold cursor-pointer"
          >
            {c.nav.store}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {deals.map((d, idx) => (
            <MotionCard
              key={d.id}
              as="article"
              staggerIndex={idx}
              interactive={false}
              className="rounded-[14px] p-4 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                  <h3 className="text-sm font-extrabold">{d.listingTitle}</h3>
                  <span className="px-2 py-0.5 rounded-[6px] bg-[#F3EAD8] dark:bg-[#0A4237] text-[11px] font-bold">
                    {d.role === 'buyer' ? c.orders.roleBuyer : c.orders.roleSeller}
                  </span>
                </div>
                <p className="text-xs opacity-75">
                  {d.paymentMethod === 'wallet' ? c.qr.payWallet : c.qr.payCash}
                  {d.discountAppliedPiasters > 0 && (
                    <span className="num-ltr ms-2 text-[#0F5B4A] dark:text-[#FFD60A] font-bold">
                      (-{formatEgp(d.discountAppliedPiasters)} {c.currency})
                    </span>
                  )}
                </p>
              </div>
              <div className="text-end">
                <p className="num-ltr text-base font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                  {formatEgp(d.amountPiasters)} {c.currency}
                </p>
                <p className="num-ltr text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                  +40 {c.pointsUnit}
                </p>
              </div>
            </MotionCard>
          ))}
          <LoadMoreButton
            lang={lang}
            hasMore={Boolean(dealsNextCursor)}
            loading={loadingMoreDeals}
            onLoadMore={() => void handleLoadMoreDeals()}
          />
        </div>
      )}

      {/* Environmental Impact Receipt Modal (shown ONLY inside completed order details) */}
      {activeReceipt && (
        <div
          className="fixed inset-0 z-50 bg-[#0A251F]/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={c.orders.impactTitle}
        >
          <div className="w-full max-w-md rounded-[16px] bg-[#0F5B4A] text-[#F3EAD8] border border-[#FFD60A]/40 shadow-2xl p-6 text-start space-y-4 my-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FFD60A]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{c.orders.impactTitle}</span>
                </span>
                <p className="text-xs opacity-80 mt-1">{c.orders.impactSub}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                aria-label={c.close}
                className="p-1.5 rounded-[8px] hover:bg-[#0A4237] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-[12px] p-3 bg-[#0A4237]">
                <Wind className="w-5 h-5 text-[#FFD60A] mx-auto mb-1" />
                <p className="font-heading num-ltr text-lg font-bold text-[#FFD60A]">
                  {activeReceipt.co2Kg} kg
                </p>
                <p className="text-[11px] opacity-85">{c.orders.co2Label}</p>
              </div>
              <div className="rounded-[12px] p-3 bg-[#0A4237]">
                <Droplets className="w-5 h-5 text-[#FFD60A] mx-auto mb-1" />
                <p className="font-heading num-ltr text-lg font-bold text-[#FFD60A]">
                  {activeReceipt.fuelLiters} L
                </p>
                <p className="text-[11px] opacity-85">{c.orders.fuelLabel}</p>
              </div>
              <div className="rounded-[12px] p-3 bg-[#0A4237]">
                <Trees className="w-5 h-5 text-[#FFD60A] mx-auto mb-1" />
                <p className="font-heading num-ltr text-lg font-bold text-[#FFD60A]">
                  {activeReceipt.treesEquivalent}
                </p>
                <p className="text-[11px] opacity-85">{c.orders.treesLabel}</p>
              </div>
            </div>

            <div className="rounded-[12px] p-4 bg-[#F3EAD8] text-[#12352C] text-xs space-y-2">
              <div className="flex justify-between font-bold">
                <span>{c.orders.weightLabel}</span>
                <span>
                  <span className="num-ltr">{activeReceipt.totalWeightKg}</span> {c.kgUnit}
                </span>
              </div>
              <div className="flex justify-between font-extrabold text-sm text-[#0F5B4A]">
                <span>{c.orders.receivedLabel}</span>
                <span>
                  <span className="num-ltr">{formatEgp(activeReceipt.amountReceivedPiasters)}</span>{' '}
                  {c.currency}
                </span>
              </div>
              <div className="pt-2 border-t border-[#12352C]/15 space-y-1">
                <p className="font-bold opacity-75">{c.orders.itemsCollected}</p>
                {activeReceipt.itemsBreakdown.map((it) => (
                  <div key={it.catalogItemId} className="flex justify-between">
                    <span>{lang === 'ar' ? it.nameAr : it.nameEn}</span>
                    <span className="font-semibold">
                      <span className="num-ltr">{it.quantity}</span>{' '}
                      {it.inputUnit === 'piece'
                        ? c.pieceUnit
                        : it.inputUnit === 'g'
                          ? c.gUnit
                          : c.kgUnit}
                    </span>
                  </div>
                ))}
              </div>
              <p className="num-ltr text-[11px] opacity-65 pt-1">
                {new Date(activeReceipt.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-EG')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setActiveReceipt(null)}
              className="w-full h-10 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
            >
              {c.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
