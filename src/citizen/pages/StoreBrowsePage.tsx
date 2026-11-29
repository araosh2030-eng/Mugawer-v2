import React, { useEffect, useState } from 'react';
import {
  MapPin,
  MessageSquare,
  Phone,
  PlusCircle,
  QrCode,
  Search,
  ShoppingCart,
  Store,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCitizenAuth } from '../CitizenAuthContext';
import { getCitizenCopy, STORE_CATEGORY_META } from '../citizenI18n';
import { citizenApi, getFriendlyApiError, type StoreListing } from '../api';
import type { StoreListingCategory } from '../../lib/citizenRules';
import { formatEgp } from '../../lib/money';
import { MotionCard } from '../../components/MotionPrimitives';
import { BuyerQrDealModal } from '../components/QrCodeModal';
import { LoadMoreButton } from '../components/LoadMoreButton';
import { RetryBanner } from '../components/RetryBanner';

const STORE_CATS = Object.keys(STORE_CATEGORY_META) as StoreListingCategory[];

export function StoreBrowsePage() {
  const { lang, searchParams, navigate } = useApp();
  const { user } = useCitizenAuth();
  const c = getCitizenCopy(lang);

  const [category, setCategory] = useState<string>(searchParams.get('cat') || 'all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sort, setSort] = useState<string>('newest');
  const [query, setQuery] = useState<string>('');

  const [listings, setListings] = useState<StoreListing[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cartIds, setCartIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<StoreListing | null>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrPrefillToken, setQrPrefillToken] = useState('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const loadStore = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [listRes, cartRes] = await Promise.all([
        citizenApi.getListings({ category, type: typeFilter, q: query.trim(), sort, limit: 20 }),
        citizenApi.getCart({ limit: 50 }),
      ]);
      setListings(listRes.listings);
      setNextCursor(listRes.nextCursor);
      setCartIds(new Set(cartRes.items.map((it) => it.listing.id)));
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const listRes = await citizenApi.getListings({
        category,
        type: typeFilter,
        q: query.trim(),
        sort,
        limit: 20,
        cursor: nextCursor,
      });
      setListings((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...listRes.listings.filter((item) => !seen.has(item.id))];
      });
      setNextCursor(listRes.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStore();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [category, typeFilter, sort, query]);

  const handleToggleCart = async (listing: StoreListing) => {
    setActionNotice(null);
    if (cartIds.has(listing.id)) {
      await citizenApi.removeFromCart(listing.id);
      setCartIds((prev) => {
        const next = new Set(prev);
        next.delete(listing.id);
        return next;
      });
    } else {
      try {
        await citizenApi.addToCart(listing.id);
        setCartIds((prev) => new Set(prev).add(listing.id));
        setActionNotice(
          lang === 'ar' ? 'تمت الإضافة لسلة متجر التبادل.' : 'Saved to Exchange Store cart.'
        );
      } catch (err: unknown) {
        setActionNotice(getFriendlyApiError(err, lang));
      }
    }
  };

  const handleStartChat = async (listing: StoreListing) => {
    try {
      const greeting =
        lang === 'ar'
          ? `أهلاً، مهتم بإعلان "${listing.title}". هل ما زال متاحاً؟`
          : `Hi, I am interested in "${listing.title}". Is it still available?`;
      const res = await citizenApi.startChat(listing.id, greeting);
      setSelected(null);
      navigate(`/b/store/chat?chatId=${res.chatId}`);
    } catch (err: unknown) {
      setActionNotice(getFriendlyApiError(err, lang));
    }
  };

  const openQrForListing = (listing?: StoreListing) => {
    setSelected(null);
    setQrPrefillToken(listing?.qrToken ?? '');
    setQrModalOpen(true);
  };

  return (
    <div className="space-y-5 text-start">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold flex items-center gap-2">
            <Store className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
            <span>{c.store.title}</span>
          </h2>
          <p className="text-xs sm:text-sm opacity-80 mt-1">{c.store.subtitle}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openQrForListing()}
            className="btn-interactive inline-flex items-center gap-1.5 px-4 h-10 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span>{c.store.scanQrBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/b/store/new')}
            className="btn-interactive inline-flex items-center gap-1.5 px-4 h-10 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-bold cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-[#FFD60A]" />
            <span>{c.store.newListingBtn}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-[14px] p-4 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-5 relative">
          <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 opacity-60" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={c.store.searchPlaceholder}
            className="w-full h-10 ps-9 pe-3 rounded-[10px] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
          />
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label={c.store.listingCategory}
          className="lg:col-span-3 h-10 px-3 rounded-[10px] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-xs font-bold"
        >
          <option value="all">{c.store.allCategories}</option>
          {STORE_CATS.map((catKey) => (
            <option key={catKey} value={catKey}>
              {STORE_CATEGORY_META[catKey][lang]}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label={c.store.listingType}
          className="lg:col-span-2 h-10 px-3 rounded-[10px] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-xs font-bold"
        >
          <option value="all">{c.store.allTypes}</option>
          <option value="sale">{c.store.typeSale}</option>
          <option value="exchange">{c.store.typeExchange}</option>
        </select>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          aria-label="Sort listings"
          className="lg:col-span-2 h-10 px-3 rounded-[10px] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-xs font-bold"
        >
          <option value="newest">{c.store.sortNewest}</option>
          <option value="price_asc">{c.store.sortLowHigh}</option>
          <option value="price_desc">{c.store.sortHighLow}</option>
        </select>
      </div>

      {actionNotice && (
        <div className="rounded-[10px] px-4 py-2.5 bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold">
          {actionNotice}
        </div>
      )}

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadStore()}
          retrying={loading}
        />
      )}

      {/* Listings Grid */}
      {loading ? (
        <p className="text-sm opacity-75">{c.loading}</p>
      ) : listings.length === 0 ? (
        <div className="rounded-[14px] p-8 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 text-center">
          <p className="font-accent type-accent text-[#0F5B4A] dark:text-[#FFD60A]">
            {c.store.noListings}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {listings.map((item, idx) => {
            const isMine = user?.id === item.sellerId;
            const inCart = cartIds.has(item.id);
            const cover = item.photos[0] || '/assets/store/desk.jpg';

            return (
              <MotionCard
                key={item.id}
                as="article"
                staggerIndex={idx}
                float={false}
                className="rounded-[14px] overflow-hidden bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setSelected(item)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-[#0A4237]/10 cursor-pointer block text-start"
                >
                  <img
                    src={cover}
                    alt={item.title}
                    className="w-full h-full object-cover hover:scale-103 transition-transform duration-300"
                  />
                  <span className="absolute top-2.5 start-2.5 px-2.5 py-1 rounded-[8px] bg-[#0F5B4A]/92 text-[#FFD60A] text-[11px] font-extrabold">
                    {item.type === 'exchange' ? c.store.typeExchange : c.store.typeSale}
                  </span>
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <button
                      type="button"
                      onClick={() => setSelected(item)}
                      className="font-heading text-base font-bold hover:underline text-start cursor-pointer"
                    >
                      {item.title}
                    </button>
                    <p className="font-heading num-ltr text-lg font-bold text-[#0F5B4A] dark:text-[#FFD60A] mt-1">
                      {formatEgp(item.pricePiasters)} {c.currency}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-80 mt-1.5">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {item.area}
                      </span>
                      <span>· {item.condition}</span>
                    </div>
                  </div>

                  {!isMine && (
                    <div className="flex items-center gap-2 pt-2 border-t border-[#12352C]/10 dark:border-[#F3EAD8]/10">
                      <button
                        type="button"
                        onClick={() => handleToggleCart(item)}
                        className={`flex-1 h-9 rounded-[8px] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          inCart
                            ? 'bg-[#0F5B4A] text-[#FFD60A]'
                            : 'bg-[#F3EAD8] dark:bg-[#0A4237] hover:bg-[#0F5B4A] hover:text-[#F3EAD8]'
                        }`}
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>{inCart ? c.store.savedInCart : c.store.saveToCart}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelected(item)}
                        className="px-3 h-9 rounded-[8px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer"
                      >
                        {lang === 'ar' ? 'التفاصيل' : 'Details'}
                      </button>
                    </div>
                  )}
                </div>
              </MotionCard>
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

      {/* Listing Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-[#0A251F]/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={selected.title}
        >
          <div className="w-full max-w-xl rounded-[16px] bg-white dark:bg-[#0D4D3F] text-ink dark:text-[#F3EAD8] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 shadow-2xl overflow-hidden my-auto">
            <div className="relative aspect-[16/10] bg-[#0A4237]/15">
              <img
                src={selected.photos[0] || '/assets/store/desk.jpg'}
                alt={selected.title}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label={c.close}
                className="absolute top-3 end-3 w-9 h-9 rounded-full bg-[#0A251F]/80 text-[#F3EAD8] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-start">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-heading text-xl font-bold">{selected.title}</h3>
                  <p className="text-xs opacity-75 mt-0.5">
                    {selected.condition} · {selected.area}
                  </p>
                </div>
                <p className="font-heading num-ltr text-xl font-bold text-[#0F5B4A] dark:text-[#FFD60A] shrink-0">
                  {formatEgp(selected.pricePiasters)} {c.currency}
                </p>
              </div>

              <p className="text-sm leading-relaxed opacity-90">{selected.description}</p>

              <div className="rounded-[12px] p-3.5 bg-[#F3EAD8]/70 dark:bg-[#0A4237] text-xs space-y-1.5">
                <p className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" />
                  <span className="font-bold">{c.store.seller}:</span> {selected.sellerName}
                </p>
                <p className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" />
                  <span className="font-bold">{c.store.meetingPlace}:</span>{' '}
                  {selected.meetingPlace}
                </p>
                {selected.phoneVisible && selected.sellerPhone && (
                  <p className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" />
                    <span className="font-bold">{c.store.phoneLabel}:</span>{' '}
                    <span className="num-ltr">{selected.sellerPhone}</span>
                  </p>
                )}
                {import.meta.env.DEV && selected.isDemoNeighbor && selected.qrToken && (
                  <p className="pt-1.5 border-t border-[#12352C]/10 dark:border-[#F3EAD8]/15 text-[#0F5B4A] dark:text-[#FFD60A] font-bold">
                    {c.store.demoQrHint}{' '}
                    <span className="num-ltr font-mono">{selected.qrToken}</span>
                  </p>
                )}
              </div>

              {user?.id !== selected.sellerId && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleToggleCart(selected)}
                    className="h-10 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    <span>
                      {cartIds.has(selected.id) ? c.store.savedInCart : c.store.saveToCart}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartChat(selected)}
                    className="h-10 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 text-[#FFD60A]" />
                    <span>{c.store.startChat}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openQrForListing(selected)}
                    className="h-10 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>{c.store.confirmViaQr}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <BuyerQrDealModal
        open={qrModalOpen}
        initialToken={qrPrefillToken}
        onClose={() => {
          setQrModalOpen(false);
          setQrPrefillToken('');
        }}
        onConfirmed={() => {
          void loadStore();
        }}
      />
    </div>
  );
}
