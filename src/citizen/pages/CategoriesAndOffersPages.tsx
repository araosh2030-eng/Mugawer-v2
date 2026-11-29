import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Gift, Recycle, Store } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getCitizenCopy,
  RECYCLABLE_CATEGORY_META,
  STORE_CATEGORY_META,
} from '../citizenI18n';
import {
  citizenApi,
  getFriendlyApiError,
  type CatalogItem,
  type CitizenOffer,
} from '../api';
import { MotionCard } from '../../components/MotionPrimitives';
import { RecyclableCategoryIcon } from '../components/CategoryIcon';
import { CatalogItemPhoto } from '../components/CatalogItemPhoto';
import { LoadMoreButton } from '../components/LoadMoreButton';
import { RetryBanner } from '../components/RetryBanner';
import type { MainRecyclableCategory, StoreListingCategory } from '../../lib/citizenRules';
import { formatEgp } from '../../lib/money';

export function CategoriesPage() {
  const { lang, dir, navigate } = useApp();
  const c = getCitizenCopy(lang);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await citizenApi.getCatalog({ limit: 50 });
      setCatalog(res.items);
      setLastUpdated(res.lastUpdated ?? null);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, []);

  const DirArrow = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-8 text-start">
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold flex items-center gap-2">
              <Recycle className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" />
              <span>{c.home.recyclablesTab}</span>
            </h2>
            <p className="text-xs opacity-75 mt-0.5">
              {lang === 'ar'
                ? 'اضغط على أي تصنيف لفتح طلب بيع المخلفات بالأسعار الثابتة.'
                : 'Select any category to start a recyclables sell request with fixed rates.'}
            </p>
          </div>
          {lastUpdated && (
            <span className="num-ltr text-[11px] font-semibold opacity-70">
              {lang === 'ar' ? `آخر تحديث للأسعار: ${lastUpdated}` : `Rates updated: ${lastUpdated}`}
            </span>
          )}
        </div>

        {loadError && (
          <RetryBanner
            lang={lang}
            message={loadError}
            onRetry={() => void loadCatalog()}
            retrying={loading}
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(Object.keys(RECYCLABLE_CATEGORY_META) as MainRecyclableCategory[]).map((catKey, i) => {
            const meta = RECYCLABLE_CATEGORY_META[catKey];
            const items = catalog.filter((it) => it.category === catKey);
            return (
              <MotionCard
                key={catKey}
                as="article"
                staggerIndex={i}
                onClick={() => navigate(`/b/sell?cat=${catKey}`)}
                className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-14 h-14 rounded-[14px] bg-[#F3EAD8] dark:bg-[#0A4237] text-[#0F5B4A] dark:text-[#FFD60A] inline-flex items-center justify-center shrink-0">
                        <RecyclableCategoryIcon cat={catKey} className="w-10 h-10" />
                      </span>
                      <div>
                        <h3 className="text-base font-extrabold">
                          {lang === 'ar' ? meta.ar : meta.en}
                        </h3>
                        <p className="text-xs opacity-80 mt-0.5">
                          {lang === 'ar' ? meta.descAr : meta.descEn}
                        </p>
                      </div>
                    </div>
                    <DirArrow className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A] shrink-0 mt-1" />
                  </div>
                  {items.length > 0 && (
                    <ul className="pt-2.5 space-y-2 text-xs border-t border-[#12352C]/10 dark:border-[#F3EAD8]/10">
                      {items.map((it) => (
                        <li key={it.id} className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <CatalogItemPhoto
                              imageUrl={it.imageUrl}
                              alt={lang === 'ar' ? it.nameAr : it.nameEn}
                              category={it.category}
                              isCutout={it.isCutout}
                              size="sm"
                            />
                            <span className="truncate font-semibold">
                              {lang === 'ar' ? it.nameAr : it.nameEn}
                            </span>
                          </div>
                          <span className="num-ltr font-bold text-[#0F5B4A] dark:text-[#FFD60A] shrink-0">
                            {formatEgp(it.pricePiasters)} {c.currency}/
                            {it.unit === 'kg' ? c.kgUnit : c.pieceUnit}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </MotionCard>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <Store className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{c.home.usedItemsTab}</span>
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {(Object.keys(STORE_CATEGORY_META) as StoreListingCategory[]).map((catKey, i) => {
            const meta = STORE_CATEGORY_META[catKey];
            return (
              <MotionCard
                key={catKey}
                as="div"
                staggerIndex={i}
                onClick={() => navigate(`/b/store?cat=${catKey}`)}
                className="rounded-[12px] p-4 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 cursor-pointer flex items-center justify-between gap-2"
              >
                <span className="text-sm font-bold">{lang === 'ar' ? meta.ar : meta.en}</span>
                <DirArrow className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A] shrink-0" />
              </MotionCard>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function OffersPage() {
  const { lang, dir, navigate } = useApp();
  const c = getCitizenCopy(lang);
  const [offers, setOffers] = useState<CitizenOffer[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadOffers = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await citizenApi.getOffers({ limit: 20 });
      setOffers(res.offers);
      setNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMoreOffers = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await citizenApi.getOffers({ limit: 20, cursor: nextCursor });
      setOffers((prev) => {
        const seen = new Set(prev.map((o) => o.id));
        return [...prev, ...res.offers.filter((o) => !seen.has(o.id))];
      });
      setNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void loadOffers();
  }, []);

  const DirArrow = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-5 text-start">
      <div>
        <h2 className="font-poster type-poster-banner flex items-center gap-2">
          <Gift className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.home.offersStrip}</span>
        </h2>
      </div>

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadOffers()}
          retrying={loading}
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {offers.map((offer, idx) => (
          <MotionCard
            key={offer.id}
            as="article"
            staggerIndex={idx}
            className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <span className="inline-block px-2.5 py-1 rounded-[6px] bg-[#FFD60A] text-[#12352C] text-xs font-bold">
                {lang === 'ar' ? offer.validityAr : offer.validityEn}
              </span>
              <h3 className="font-heading text-lg font-bold">
                {lang === 'ar' ? offer.titleAr : offer.titleEn}
              </h3>
              <p className="text-sm opacity-85 leading-relaxed">
                {lang === 'ar' ? offer.detailsAr : offer.detailsEn}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(offer.targetRoute)}
              className="self-start inline-flex items-center gap-1.5 px-4 h-10 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-bold cursor-pointer"
            >
              <span>{lang === 'ar' ? 'استفد من العرض' : 'Open Offer'}</span>
              <DirArrow className="w-3.5 h-3.5 text-[#FFD60A]" />
            </button>
          </MotionCard>
        ))}
      </div>

      <LoadMoreButton
        lang={lang}
        hasMore={Boolean(nextCursor)}
        loading={loadingMore}
        onLoadMore={() => void handleLoadMoreOffers()}
      />
    </div>
  );
}
