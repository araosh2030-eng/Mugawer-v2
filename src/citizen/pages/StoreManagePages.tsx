import React, { useEffect, useState } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  MessageSquare,
  Package,
  PlusCircle,
  QrCode,
  ShoppingCart,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCitizenCopy, STORE_CATEGORY_META } from '../citizenI18n';
import { citizenApi, getFriendlyApiError, type CartEntry, type StoreListing } from '../api';
import type { ListingType, StoreListingCategory } from '../../lib/citizenRules';
import { egpToPiasters, formatEgp, MoneyValidationError } from '../../lib/money';
import { MapPinPreview } from '../components/MapPinPreview';
import { readAndCompressImage, SAMPLE_STORE_PHOTOS } from '../components/photoUtils';
import { BuyerQrDealModal, SellerQrModal } from '../components/QrCodeModal';
import { LoadMoreButton } from '../components/LoadMoreButton';
import { RetryBanner } from '../components/RetryBanner';
import { MotionCard } from '../../components/MotionPrimitives';

const STORE_CATS = Object.keys(STORE_CATEGORY_META) as StoreListingCategory[];

// ============================================================================
// 1. NEW LISTING PAGE (/b/store/new)
// ============================================================================
export function NewListingPage() {
  const { lang, navigate } = useApp();
  const c = getCitizenCopy(lang);

  const [photos, setPhotos] = useState<string[]>([SAMPLE_STORE_PHOTOS[0].src]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<StoreListingCategory>('appliances');
  const [price, setPrice] = useState('');
  const [condition, setCondition] = useState('');
  const [description, setDescription] = useState('');
  const [area, setArea] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [meetingPlace, setMeetingPlace] = useState('');
  const [type, setType] = useState<ListingType>('sale');
  const [phoneVisible, setPhoneVisible] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || photos.length >= 4) return;
    try {
      const compressed = await readAndCompressImage(file, 880, 0.78);
      setPhotos((prev) => [...prev, compressed].slice(0, 4));
    } catch {
      setError(lang === 'ar' ? 'اختر ملف صورة صالح.' : 'Please select a valid image file.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numPrice = Number(price);
    if (title.trim().length < 3 || !condition.trim() || !area.trim() || !meetingPlace.trim()) {
      setError(
        lang === 'ar'
          ? 'أكمل العنوان والحالة والمنطقة ومكان المقابلة.'
          : 'Please complete title, condition, area, and meeting place.'
      );
      return;
    }
    let pricePiasters: number;
    try {
      pricePiasters = egpToPiasters(numPrice);
    } catch (err: unknown) {
      if (err instanceof MoneyValidationError) {
        setError(lang === 'ar' ? err.errorAr : err.errorEn);
      } else {
        setError(lang === 'ar' ? 'أدخل سعراً صحيحاً.' : 'Please enter a valid price.');
      }
      return;
    }

    setSubmitting(true);
    try {
      await citizenApi.createListing({
        title: title.trim(),
        category,
        pricePiasters,
        condition: condition.trim(),
        description: description.trim(),
        area: area.trim(),
        meetingPlace: meetingPlace.trim(),
        lat,
        lng,
        phoneVisible,
        type,
        photos,
      });
      navigate('/b/store/my-listings');
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5 text-start">
      <div>
        <h2 className="text-2xl font-extrabold flex items-center gap-2">
          <PlusCircle className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.store.newTitle}</span>
        </h2>
        <p className="text-sm opacity-80 mt-1">{c.store.newSubtitle}</p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[10px] p-3 bg-red-50 dark:bg-[#0D4D3F] border border-red-300 dark:border-[#FFD60A] text-xs font-bold text-red-700 dark:text-[#FFD60A]"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-[14px] p-5 sm:p-6 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-5"
      >
        {/* Photos */}
        <div className="space-y-2.5">
          <p className="text-sm font-bold">{c.store.photosLabel}</p>
          <div className="flex flex-wrap gap-2.5">
            {photos.map((src, idx) => (
              <div
                key={`${src.slice(0, 24)}-${idx}`}
                className="relative w-24 h-24 rounded-[10px] overflow-hidden border border-[#12352C]/15"
              >
                <img src={src} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove photo"
                  className="absolute top-1 end-1 w-6 h-6 rounded-full bg-[#0A251F]/85 text-[#F3EAD8] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}

            {photos.length < 4 && (
              <label className="w-24 h-24 rounded-[10px] border-2 border-dashed border-[#0F5B4A]/40 dark:border-[#FFD60A]/40 flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer hover:bg-[#F3EAD8]/40 dark:hover:bg-[#0A4237]">
                <Upload className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                <span>{c.store.uploadPhoto}</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="sr-only" />
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] opacity-75">{c.store.useSamplePhoto}:</span>
            {SAMPLE_STORE_PHOTOS.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => {
                  if (!photos.includes(sp.src) && photos.length < 4) {
                    setPhotos((prev) => [...prev, sp.src]);
                  } else {
                    setPhotos([sp.src]);
                  }
                }}
                className="px-2.5 py-1 rounded-[6px] bg-[#F3EAD8] dark:bg-[#0A4237] text-[11px] font-semibold cursor-pointer"
              >
                {lang === 'ar' ? sp.labelAr : sp.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Title & Category */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="nl-title" className="block text-sm font-semibold mb-1.5">
              {c.store.listingTitle} *
            </label>
            <input
              id="nl-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: ميكروويف شارب 25 لتر' : 'e.g. Sharp 25L Microwave'}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>

          <div>
            <label htmlFor="nl-cat" className="block text-sm font-semibold mb-1.5">
              {c.store.listingCategory} *
            </label>
            <select
              id="nl-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as StoreListingCategory)}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            >
              {STORE_CATS.map((catKey) => (
                <option key={catKey} value={catKey}>
                  {STORE_CATEGORY_META[catKey][lang]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="nl-price" className="block text-sm font-semibold mb-1.5">
              {c.store.listingPrice} *
            </label>
            <input
              id="nl-price"
              type="number"
              min={0}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="850"
              className="num-ltr w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>

          <div>
            <label htmlFor="nl-cond" className="block text-sm font-semibold mb-1.5">
              {c.store.listingCondition} *
            </label>
            <input
              id="nl-cond"
              type="text"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              placeholder={lang === 'ar' ? 'ممتازة — استعمال خفيف' : 'Excellent — lightly used'}
              className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
            />
          </div>
        </div>

        {/* Listing Type */}
        <div className="space-y-1.5">
          <p className="text-sm font-semibold">{c.store.listingType}</p>
          <div className="grid grid-cols-2 gap-2.5 max-w-xs">
            <button
              type="button"
              onClick={() => setType('sale')}
              className={`h-10 rounded-[10px] text-xs font-bold border cursor-pointer ${
                type === 'sale'
                  ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                  : 'bg-[#F3EAD8]/40 dark:bg-[#0A4237] border-[#12352C]/15'
              }`}
            >
              {c.store.typeSale}
            </button>
            <button
              type="button"
              onClick={() => setType('exchange')}
              className={`h-10 rounded-[10px] text-xs font-bold border cursor-pointer ${
                type === 'exchange'
                  ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                  : 'bg-[#F3EAD8]/40 dark:bg-[#0A4237] border-[#12352C]/15'
              }`}
            >
              {c.store.typeExchange}
            </button>
          </div>
        </div>

        {/* Description */}
        <div>
          <label htmlFor="nl-desc" className="block text-sm font-semibold mb-1.5">
            {c.store.listingDescription}
          </label>
          <textarea
            id="nl-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
          />
        </div>

        {/* Area + GPS Location (shows public area name only on listings) */}
        <MapPinPreview
          address={area}
          lat={lat}
          lng={lng}
          onChange={(next) => {
            setArea(next.publicArea || next.address);
            setLat(next.lat);
            setLng(next.lng);
          }}
          addressLabel={`${c.store.listingArea} *`}
          placeholder={lang === 'ar' ? 'مثال: المعادي الجديدة' : 'e.g. New Maadi, Cairo'}
          inputId="nl-area"
          publicAreaOnly={true}
        />

        {/* Meeting place */}
        <div>
          <label htmlFor="nl-meeting" className="block text-sm font-semibold mb-1.5">
            {c.store.listingMeeting} *
          </label>
          <input
            id="nl-meeting"
            type="text"
            value={meetingPlace}
            onChange={(e) => setMeetingPlace(e.target.value)}
            placeholder={
              lang === 'ar'
                ? 'مثال: أمام محطة مترو المعادي أو مدخل النادي'
                : 'e.g. Maadi Metro Station entrance'
            }
            className="w-full h-11 px-3.5 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
          />
        </div>

        {/* Optional phone visibility */}
        <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={phoneVisible}
            onChange={(e) => setPhoneVisible(e.target.checked)}
            className="w-4 h-4 accent-[#0F5B4A]"
          />
          <span>{c.store.phoneVisibleToggle}</span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="btn-interactive w-full h-12 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-60"
        >
          {submitting ? c.loading : c.store.publishBtn}
        </button>
      </form>
    </div>
  );
}

// ============================================================================
// 2. MY LISTINGS PAGE (/b/store/my-listings)
// ============================================================================
export function MyListingsPage() {
  const { lang, navigate } = useApp();
  const c = getCitizenCopy(lang);

  const [tab, setTab] = useState<'active' | 'sold' | 'hidden'>('active');
  const [listings, setListings] = useState<StoreListing[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [qrListing, setQrListing] = useState<StoreListing | null>(null);
  const [editing, setEditing] = useState<StoreListing | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editMeeting, setEditMeeting] = useState('');

  const loadMine = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await citizenApi.getListings({ mine: true, limit: 20 });
      setListings(res.listings);
      setNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMoreMine = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await citizenApi.getListings({ mine: true, limit: 20, cursor: nextCursor });
      setListings((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...res.listings.filter((item) => !seen.has(item.id))];
      });
      setNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void loadMine();
  }, []);

  const filtered = listings.filter((l) => l.status === tab);

  const handleToggleHide = async (item: StoreListing) => {
    const nextStatus = item.status === 'hidden' ? 'active' : 'hidden';
    await citizenApi.updateListing(item.id, { status: nextStatus });
    void loadMine();
  };

  const handleDelete = async (id: string) => {
    await citizenApi.deleteListing(id);
    void loadMine();
  };

  const openEdit = (item: StoreListing) => {
    setEditing(item);
    setEditTitle(item.title);
    setEditPrice(formatEgp(item.pricePiasters));
    setEditMeeting(item.meetingPlace);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    let nextPricePiasters = editing.pricePiasters;
    try {
      nextPricePiasters = egpToPiasters(Number(editPrice));
    } catch {
      nextPricePiasters = editing.pricePiasters;
    }
    await citizenApi.updateListing(editing.id, {
      title: editTitle.trim(),
      pricePiasters: nextPricePiasters,
      meetingPlace: editMeeting.trim(),
    });
    setEditing(null);
    void loadMine();
  };

  return (
    <div className="space-y-5 text-start">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-extrabold flex items-center gap-2">
          <Package className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.store.myListingsTitle}</span>
        </h2>

        <button
          type="button"
          onClick={() => navigate('/b/store/new')}
          className="inline-flex items-center gap-1.5 px-4 h-10 rounded-[10px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{c.store.newListingBtn}</span>
        </button>
      </div>

      {/* Tabs: Active / Sold / Hidden */}
      <div className="inline-flex p-1 rounded-[10px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15">
        {(['active', 'sold', 'hidden'] as const).map((tKey) => (
          <button
            key={tKey}
            type="button"
            onClick={() => setTab(tKey)}
            className={`px-4 py-1.5 rounded-[8px] text-xs font-bold cursor-pointer ${
              tab === tKey ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
            }`}
          >
            {tKey === 'active'
              ? c.store.tabActive
              : tKey === 'sold'
                ? c.store.tabSold
                : c.store.tabHidden}{' '}
            ({listings.filter((l) => l.status === tKey).length})
          </button>
        ))}
      </div>

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadMine()}
          retrying={loading}
        />
      )}

      {loading ? (
        <p className="text-sm opacity-75">{c.loading}</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-[14px] p-8 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 text-center text-sm opacity-80">
          {c.store.noListings}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item, idx) => (
            <MotionCard
              key={item.id}
              as="article"
              staggerIndex={idx}
              interactive={false}
              float={false}
              className="rounded-[14px] p-4 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 flex flex-col justify-between gap-3"
            >
              <div className="flex gap-3.5">
                <img
                  src={item.photos[0] || '/assets/store/desk.jpg'}
                  alt={item.title}
                  className="w-24 h-24 rounded-[10px] object-cover shrink-0 bg-[#0A4237]/10"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-extrabold truncate">{item.title}</h3>
                  <p className="num-ltr text-base font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {formatEgp(item.pricePiasters)} {c.currency}
                  </p>
                  <p className="text-xs opacity-75 mt-1 truncate">{item.meetingPlace}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#12352C]/10 dark:border-[#F3EAD8]/10">
                {item.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => setQrListing(item)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 h-9 rounded-[8px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-extrabold cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>{c.store.openSaleQr}</span>
                  </button>
                )}

                {item.status !== 'sold' && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="px-3 h-9 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{c.store.editBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleHide(item)}
                      className="px-3 h-9 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {item.status === 'hidden' ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>{c.store.unhideBtn}</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>{c.store.hideBtn}</span>
                        </>
                      )}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="px-3 h-9 rounded-[8px] border border-red-300 dark:border-red-400/40 text-red-700 dark:text-red-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{c.store.deleteBtn}</span>
                </button>
              </div>
            </MotionCard>
          ))}
        </div>
      )}

      <LoadMoreButton
        lang={lang}
        hasMore={Boolean(nextCursor)}
        loading={loadingMore}
        onLoadMore={() => void handleLoadMoreMine()}
      />

      {/* Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-[#0A251F]/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-[16px] bg-white dark:bg-[#0D4D3F] p-6 space-y-4 text-start"
          >
            <h3 className="text-lg font-extrabold">{c.store.editBtn}</h3>
            <div>
              <label className="block text-xs font-bold mb-1">{c.store.listingTitle}</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">{c.store.listingPrice}</label>
              <input
                type="number"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                className="num-ltr w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">{c.store.listingMeeting}</label>
              <input
                type="text"
                value={editMeeting}
                onChange={(e) => setEditMeeting(e.target.value)}
                className="w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 h-10 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer"
              >
                {c.cancel}
              </button>
              <button
                type="submit"
                className="px-5 h-10 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold cursor-pointer"
              >
                {c.save}
              </button>
            </div>
          </form>
        </div>
      )}

      <SellerQrModal listing={qrListing} onClose={() => setQrListing(null)} />
    </div>
  );
}

// ============================================================================
// 3. STORE CART PAGE (/b/store/cart — Store-only saved items)
// ============================================================================
export function StoreCartPage() {
  const { lang, navigate } = useApp();
  const c = getCitizenCopy(lang);
  const [items, setItems] = useState<CartEntry[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);

  const loadCart = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await citizenApi.getCart({ limit: 20 });
      setItems(res.items);
      setNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMoreCart = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await citizenApi.getCart({ limit: 20, cursor: nextCursor });
      setItems((prev) => {
        const seen = new Set(prev.map((it) => it.cartItemId));
        return [...prev, ...res.items.filter((it) => !seen.has(it.cartItemId))];
      });
      setNextCursor(res.nextCursor);
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void loadCart();
  }, []);

  const handleRemove = async (listingId: string) => {
    await citizenApi.removeFromCart(listingId);
    setItems((prev) => prev.filter((it) => it.listing.id !== listingId));
  };

  const handleChat = async (listing: StoreListing) => {
    const res = await citizenApi.startChat(
      listing.id,
      lang === 'ar'
        ? `أهلاً، حفظت إعلان "${listing.title}" في السلة وعايز أنسق المقابلة.`
        : `Hi, I saved "${listing.title}" in my cart and would like to arrange pickup.`
    );
    navigate(`/b/store/chat?chatId=${res.chatId}`);
  };

  return (
    <div className="space-y-5 text-start">
      <div>
        <h2 className="text-2xl font-extrabold flex items-center gap-2">
          <ShoppingCart className="w-6 h-6 text-[#0F5B4A] dark:text-[#FFD60A]" />
          <span>{c.store.cartTitle}</span>
        </h2>
        <p className="text-xs font-semibold text-[#0F5B4A] dark:text-[#FFD60A] mt-1.5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 px-3.5 py-2 rounded-[10px]">
          {c.store.cartNote}
        </p>
      </div>

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadCart()}
          retrying={loading}
        />
      )}

      {loading ? (
        <p className="text-sm opacity-75">{c.loading}</p>
      ) : items.length === 0 ? (
        <div className="rounded-[14px] p-8 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 text-center space-y-3">
          <p className="text-sm opacity-80">{c.store.cartEmpty}</p>
          <button
            type="button"
            onClick={() => navigate('/b/store')}
            className="px-5 h-10 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold cursor-pointer"
          >
            {c.nav.store}
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((entry, idx) => (
            <MotionCard
              key={entry.cartItemId}
              as="article"
              staggerIndex={idx}
              interactive={false}
              float={false}
              className="rounded-[14px] p-4 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5">
                <img
                  src={entry.listing.photos[0] || '/assets/store/desk.jpg'}
                  alt={entry.listing.title}
                  className="w-20 h-20 rounded-[10px] object-cover shrink-0"
                />
                <div>
                  <h3 className="text-base font-extrabold">{entry.listing.title}</h3>
                  <p className="num-ltr text-base font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                    {formatEgp(entry.listing.pricePiasters)} {c.currency}
                  </p>
                  <p className="text-xs opacity-75">
                    {entry.listing.sellerName} · {entry.listing.area}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleChat(entry.listing)}
                  className="px-3.5 h-9 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#FFD60A]" />
                  <span>{c.store.startChat}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrToken(entry.listing.qrToken ?? '')}
                  className="px-3.5 h-9 rounded-[8px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{c.store.confirmViaQr}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(entry.listing.id)}
                  aria-label="Remove from cart"
                  className="p-2 rounded-[8px] border border-red-300 text-red-700 dark:text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </MotionCard>
          ))}
        </div>
      )}

      <LoadMoreButton
        lang={lang}
        hasMore={Boolean(nextCursor)}
        loading={loadingMore}
        onLoadMore={() => void handleLoadMoreCart()}
      />

      <BuyerQrDealModal
        open={qrToken !== null}
        initialToken={qrToken ?? ''}
        onClose={() => setQrToken(null)}
        onConfirmed={() => {
          void loadCart();
        }}
      />
    </div>
  );
}
