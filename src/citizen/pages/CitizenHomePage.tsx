import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  ClipboardList,
  Gift,
  QrCode,
  Recycle,
  Store,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCitizenAuth } from '../CitizenAuthContext';
import {
  getCitizenCopy,
  RECYCLABLE_CATEGORY_META,
  SELL_STATUS_LABELS,
  STORE_CATEGORY_META,
} from '../citizenI18n';
import {
  citizenApi,
  getFriendlyApiError,
  type CitizenOffer,
  type HomeSummary,
} from '../api';
import { RecyclableCategoryIcon } from '../components/CategoryIcon';
import { HeroCarousel } from '../../components/HeroCarousel';
import { MotionCard } from '../../components/MotionPrimitives';
import { BuyerQrDealModal } from '../components/QrCodeModal';
import { RetryBanner } from '../components/RetryBanner';
import type { MainRecyclableCategory, SellRequestStatus, StoreListingCategory } from '../../lib/citizenRules';
import { formatEgp } from '../../lib/money';

const STATUS_STEPS: SellRequestStatus[] = ['requested', 'confirmed', 'collected', 'completed'];

export function CitizenHomePage() {
  const { lang, dir, navigate } = useApp();
  const { user, walletBalancePiasters, pointsBalance, setBalances, setUnreadChatsCount } =
    useCitizenAuth();
  const c = getCitizenCopy(lang);

  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [offers, setOffers] = useState<CitizenOffer[]>([]);
  const [quickTab, setQuickTab] = useState<'recyclables' | 'used'>('recyclables');
  const [qrOpen, setQrOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [sumRes, offRes] = await Promise.all([
        citizenApi.getHomeSummary(),
        citizenApi.getOffers({ limit: 20 }),
      ]);
      setSummary(sumRes);
      setOffers(offRes.offers);
      setBalances({
        walletBalancePiasters: sumRes.walletBalancePiasters,
        pointsBalance: sumRes.pointsBalance,
      });
      if (typeof sumRes.unreadChatsCount === 'number') {
        setUnreadChatsCount(sumRes.unreadChatsCount);
      }
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const DirArrow = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-6 text-start">
      {/* Greeting Header & Primary Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 data-testid="citizen-home-greeting" className="font-heading type-h1">
            {c.home.welcome} {user?.firstName}
          </h2>
          <p
            data-testid="citizen-home-tagline"
            className="font-accent type-accent text-[#0F5B4A] dark:text-[#FFD60A] mt-1"
          >
            {c.home.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/b/sell')}
            className="btn-interactive inline-flex items-center gap-2 px-5 h-11 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer"
          >
            <Recycle className="w-4 h-4" />
            <span>{c.home.createSellCta}</span>
          </button>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="btn-interactive inline-flex items-center gap-2 px-4 h-11 rounded-[12px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-sm font-bold border border-[#F3EAD8]/15 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-[#FFD60A]" />
            <span>{c.home.scanQrCta}</span>
          </button>
        </div>
      </div>

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadData()}
          retrying={loading}
        />
      )}

      {/* Top Row: Wallet + Points + Latest Order Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MotionCard
          as="div"
          staggerIndex={0}
          onClick={() => navigate('/b/wallet')}
          className="rounded-[14px] p-5 bg-[#0F5B4A] text-[#F3EAD8] border border-[#F3EAD8]/15 cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <span className="font-ui text-xs font-semibold text-[#F3EAD8]/80">
              {c.home.walletCard}
            </span>
            <Wallet className="w-5 h-5 text-[#FFD60A]" />
          </div>
          <div>
            <p data-testid="citizen-wallet-stat" className="font-heading text-3xl font-bold text-[#FFD60A]">
              <span className="num-ltr">{formatEgp(walletBalancePiasters)}</span>{' '}
              <span className="font-ui text-base font-semibold">{c.currency}</span>
            </p>
            <p className="font-ui text-xs text-[#F3EAD8]/80 mt-1.5 inline-flex items-center gap-1 font-semibold">
              <span>{c.home.openWallet}</span>
              <DirArrow className="w-3.5 h-3.5" />
            </p>
          </div>
        </MotionCard>

        <MotionCard
          as="div"
          staggerIndex={1}
          onClick={() => navigate('/b/points')}
          className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 cursor-pointer flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <span className="font-ui text-xs font-semibold text-[#0F5B4A] dark:text-[#FFD60A]">
              {c.home.pointsCard}
            </span>
            <Award className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" />
          </div>
          <div>
            <p data-testid="citizen-points-stat" className="font-heading text-3xl font-bold">
              <span className="num-ltr">{pointsBalance}</span>{' '}
              <span className="font-ui text-base font-semibold opacity-80">{c.pointsUnit}</span>
            </p>
            <p className="font-ui text-xs text-[#0F5B4A] dark:text-[#FFD60A] mt-1.5 inline-flex items-center gap-1 font-semibold">
              <span>{c.home.redeemPoints}</span>
              <DirArrow className="w-3.5 h-3.5" />
            </p>
          </div>
        </MotionCard>

        <MotionCard
          as="div"
          staggerIndex={2}
          onClick={() => navigate('/b/orders')}
          className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 cursor-pointer flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-ui text-xs font-semibold text-[#0F5B4A] dark:text-[#FFD60A]">
              {c.home.latestOrder}
            </span>
            <ClipboardList className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" />
          </div>

          {summary?.latestOrder ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-ui text-sm font-semibold">
                  {SELL_STATUS_LABELS[summary.latestOrder.status][lang]}
                </span>
                <span className="font-heading num-ltr text-sm font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                  {formatEgp(
                    summary.latestOrder.finalTotalPiasters ??
                      summary.latestOrder.estimatedTotalPiasters
                  )}{' '}
                  {c.currency}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {STATUS_STEPS.map((st, idx) => {
                  const curIdx = STATUS_STEPS.indexOf(summary.latestOrder!.status);
                  return (
                    <span
                      key={st}
                      className={`h-1.5 rounded-full ${
                        idx <= curIdx
                          ? 'bg-[#0F5B4A] dark:bg-[#FFD60A]'
                          : 'bg-[#12352C]/15 dark:bg-[#F3EAD8]/20'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed opacity-80">{c.home.noOrdersYet}</p>
          )}
        </MotionCard>
      </div>

      {/* 5-Slide Illustrated Carousel */}
      <div className="rounded-[16px] p-5 sm:p-6 bg-[#0F5B4A] dark:bg-[#08382E] border border-[#F3EAD8]/15">
        <HeroCarousel />
      </div>

      {/* Quick Categories: Recyclables | Used Items */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-extrabold">{c.home.quickCategories}</h3>
          <div className="inline-flex p-1 rounded-[10px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15">
            <button
              type="button"
              onClick={() => setQuickTab('recyclables')}
              className={`px-3.5 py-1.5 rounded-[8px] text-xs font-bold transition-colors cursor-pointer ${
                quickTab === 'recyclables'
                  ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                  : 'text-[#12352C] dark:text-[#F3EAD8]/85'
              }`}
            >
              {c.home.recyclablesTab}
            </button>
            <button
              type="button"
              onClick={() => setQuickTab('used')}
              className={`px-3.5 py-1.5 rounded-[8px] text-xs font-bold transition-colors cursor-pointer ${
                quickTab === 'used'
                  ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                  : 'text-[#12352C] dark:text-[#F3EAD8]/85'
              }`}
            >
              {c.home.usedItemsTab}
            </button>
          </div>
        </div>

        {quickTab === 'recyclables' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {(Object.keys(RECYCLABLE_CATEGORY_META) as MainRecyclableCategory[]).map((catKey, i) => {
              const meta = RECYCLABLE_CATEGORY_META[catKey];
              return (
                <MotionCard
                  key={catKey}
                  as="div"
                  staggerIndex={i}
                  onClick={() => navigate(`/b/sell?cat=${catKey}`)}
                  className="rounded-[12px] p-4 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 hover:border-[#0F5B4A] cursor-pointer space-y-2.5"
                >
                  <span className="w-14 h-14 rounded-[14px] bg-[#F3EAD8] dark:bg-[#0A4237] text-[#0F5B4A] dark:text-[#FFD60A] inline-flex items-center justify-center">
                    <RecyclableCategoryIcon cat={catKey} className="w-11 h-11" />
                  </span>
                  <div className="space-y-1">
                    <p className="font-heading text-sm font-bold">{lang === 'ar' ? meta.ar : meta.en}</p>
                    <p className="font-ui text-xs opacity-75 line-clamp-2">
                      {lang === 'ar' ? meta.descAr : meta.descEn}
                    </p>
                  </div>
                </MotionCard>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {(Object.keys(STORE_CATEGORY_META) as StoreListingCategory[]).map((catKey, i) => {
              const meta = STORE_CATEGORY_META[catKey];
              return (
                <MotionCard
                  key={catKey}
                  as="div"
                  staggerIndex={i}
                  onClick={() => navigate(`/b/store?cat=${catKey}`)}
                  className="rounded-[12px] p-4 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 hover:border-[#0F5B4A] cursor-pointer space-y-2"
                >
                  <Store className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" />
                  <p className="text-sm font-bold">{lang === 'ar' ? meta.ar : meta.en}</p>
                </MotionCard>
              );
            })}
          </div>
        )}
      </section>

      {/* Offers Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold flex items-center gap-2">
            <Gift className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{c.home.offersStrip}</span>
          </h3>
          <button
            type="button"
            onClick={() => navigate('/b/offers')}
            className="text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A] underline cursor-pointer"
          >
            {c.home.viewAll}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {offers.map((offer, i) => (
            <MotionCard
              key={offer.id}
              as="article"
              staggerIndex={i}
              onClick={() => navigate(offer.targetRoute)}
              className="rounded-[12px] p-4 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 cursor-pointer flex flex-col justify-between gap-2.5"
            >
              <div>
                <span className="inline-block px-2 py-0.5 rounded-[6px] bg-[#FFD60A] text-[#12352C] text-[11px] font-extrabold mb-2">
                  {lang === 'ar' ? offer.validityAr : offer.validityEn}
                </span>
                <h4 className="font-heading text-sm font-bold">
                  {lang === 'ar' ? offer.titleAr : offer.titleEn}
                </h4>
                <p className="text-xs opacity-80 mt-1 leading-relaxed">
                  {lang === 'ar' ? offer.detailsAr : offer.detailsEn}
                </p>
              </div>
            </MotionCard>
          ))}
        </div>
      </section>

      <BuyerQrDealModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onConfirmed={() => {
          void loadData();
        }}
      />
    </div>
  );
}
