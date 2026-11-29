import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Lightbulb,
  MapPin,
  Minus,
  Plus,
  Recycle,
  Sparkles,
  Upload,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCitizenCopy, RECYCLABLE_CATEGORY_META } from '../citizenI18n';
import {
  citizenApi,
  createIdempotencyKey,
  getFriendlyApiError,
  type CatalogItem,
  type SavedAddress,
  type SuggestedItemRecord,
} from '../api';
import {
  calculateSellRequestTotalsPiasters,
  type MainRecyclableCategory,
  type PaymentPreference,
  type SellItemInput,
} from '../../lib/citizenRules';
import { formatEgp, multiplyPiasters } from '../../lib/money';
import { SERVICE_AREA_UNAVAILABLE_MESSAGE } from '../../config/serviceAreas';
import { MotionCard } from '../../components/MotionPrimitives';
import { MapPinPreview } from '../components/MapPinPreview';
import { RecyclableCategoryIcon } from '../components/CategoryIcon';
import { CatalogItemPhoto } from '../components/CatalogItemPhoto';
import { LoadMoreButton } from '../components/LoadMoreButton';
import { RetryBanner } from '../components/RetryBanner';
import { readAndCompressImage } from '../components/photoUtils';

const CATEGORIES: MainRecyclableCategory[] = [
  'metals',
  'paper_wood',
  'plastic_glass',
  'oil',
  'electronics',
  'textiles',
  'other',
];

interface DraftLine {
  quantity: number;
  inputUnit: 'kg' | 'g' | 'piece';
}

export function SellRequestPage() {
  const { lang, searchParams, navigate } = useApp();
  const c = getCitizenCopy(lang);

  const initialCat = (searchParams.get('cat') as MainRecyclableCategory) || 'metals';
  const [activeCat, setActiveCat] = useState<MainRecyclableCategory>(
    CATEGORIES.includes(initialCat) ? initialCat : 'metals'
  );
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestedItemRecord[]>([]);
  const [suggestionsNextCursor, setSuggestionsNextCursor] = useState<string | null>(null);
  const [loadingMoreSuggestions, setLoadingMoreSuggestions] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [lines, setLines] = useState<Record<string, DraftLine>>({});
  const [step, setStep] = useState<'select' | 'review'>('select');

  // Review step fields
  const [addressMode, setAddressMode] = useState<'saved' | 'new'>('saved');
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [newAddrText, setNewAddrText] = useState('');
  const [newAddrLat, setNewAddrLat] = useState<number | null>(null);
  const [newAddrLng, setNewAddrLng] = useState<number | null>(null);
  const [newAddrGov, setNewAddrGov] = useState<string>('');
  const [newAddrCountry, setNewAddrCountry] = useState<string>('');
  const [newAddrAllowed, setNewAddrAllowed] = useState<boolean>(true);
  const [paymentPreference, setPaymentPreference] = useState<PaymentPreference>('cash');

  // "Other" suggested item form (NOT sold directly)
  const [otherName, setOtherName] = useState('');
  const [otherQty, setOtherQty] = useState('');
  const [otherDetails, setOtherDetails] = useState('');
  const [otherPhoto, setOtherPhoto] = useState('');
  const [otherSavedMsg, setOtherSavedMsg] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitIdemRef = useRef<{ signature: string; key: string } | null>(null);

  const loadInitialData = async () => {
    setLoadingInitial(true);
    setLoadError(null);
    try {
      const [catRes, addrRes, sugRes] = await Promise.all([
        citizenApi.getCatalog({ limit: 50 }),
        citizenApi.getAddresses(),
        citizenApi.getSuggestedItems({ limit: 20 }),
      ]);
      setCatalog(catRes.items);
      setAddresses(addrRes.addresses);
      setSuggestions(sugRes.items);
      setSuggestionsNextCursor(sugRes.nextCursor);
      if (addrRes.addresses.length > 0) {
        setSelectedAddressId(addrRes.addresses[0].id);
      } else {
        setAddressMode('new');
      }
    } catch (err: unknown) {
      setLoadError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingInitial(false);
    }
  };

  const handleLoadMoreSuggestions = async () => {
    if (!suggestionsNextCursor || loadingMoreSuggestions) return;
    setLoadingMoreSuggestions(true);
    try {
      const sugRes = await citizenApi.getSuggestedItems({
        limit: 20,
        cursor: suggestionsNextCursor,
      });
      setSuggestions((prev) => {
        const seen = new Set(prev.map((s) => s.id));
        return [...prev, ...sugRes.items.filter((s) => !seen.has(s.id))];
      });
      setSuggestionsNextCursor(sugRes.nextCursor);
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoadingMoreSuggestions(false);
    }
  };

  useEffect(() => {
    void loadInitialData();
  }, []);

  const selectedItems = useMemo<SellItemInput[]>(() => {
    const out: SellItemInput[] = [];
    for (const item of catalog) {
      const draft = lines[item.id];
      if (!draft || draft.quantity <= 0) continue;
      out.push({
        catalogItemId: item.id,
        nameAr: item.nameAr,
        nameEn: item.nameEn,
        category: item.category,
        unit: item.unit,
        inputUnit: item.unit === 'piece' ? 'piece' : draft.inputUnit,
        quantity: draft.quantity,
        unitPricePiasters: item.pricePiasters,
      });
    }
    return out;
  }, [catalog, lines]);

  const totals = useMemo(() => calculateSellRequestTotalsPiasters(selectedItems), [selectedItems]);

  const adjustItem = (item: CatalogItem, delta: number) => {
    setError(null);
    setLines((prev) => {
      const existing = prev[item.id] ?? {
        quantity: 0,
        inputUnit: item.unit === 'piece' ? 'piece' : 'kg',
      };
      const stepAmt = item.unit === 'piece' ? 1 : existing.inputUnit === 'g' ? 250 : 0.5;
      const nextQty = Math.max(0, Number((existing.quantity + delta * stepAmt).toFixed(2)));
      return {
        ...prev,
        [item.id]: { ...existing, quantity: nextQty },
      };
    });
  };

  const toggleUnit = (item: CatalogItem, nextUnit: 'kg' | 'g') => {
    if (item.unit === 'piece') return;
    setLines((prev) => {
      const existing = prev[item.id] ?? { quantity: 0, inputUnit: 'kg' };
      if (existing.inputUnit === nextUnit) return prev;
      const converted =
        nextUnit === 'g'
          ? Math.round(existing.quantity * 1000)
          : Number((existing.quantity / 1000).toFixed(2));
      return {
        ...prev,
        [item.id]: { quantity: converted, inputUnit: nextUnit },
      };
    });
  };

  const handleOtherPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndCompressImage(file, 720, 0.72);
      setOtherPhoto(dataUrl);
    } catch {
      // ignore invalid
    }
  };

  const handleSaveSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOtherSavedMsg(false);
    if (otherName.trim().length < 2 || !otherQty.trim()) {
      setError(
        lang === 'ar'
          ? 'اكتب اسم الصنف المقترح والكمية التقريبية.'
          : 'Please enter the suggested item name and approximate quantity.'
      );
      return;
    }
    try {
      const res = await citizenApi.createSuggestedItem({
        name: otherName.trim(),
        quantity: otherQty.trim(),
        details: otherDetails.trim(),
        photo: otherPhoto || undefined,
      });
      setSuggestions((prev) => [res.item, ...prev]);
      setOtherName('');
      setOtherQty('');
      setOtherDetails('');
      setOtherPhoto('');
      setOtherSavedMsg(true);
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    }
  };

  const handleSubmitRequest = async () => {
    setError(null);
    if (selectedItems.length === 0) {
      setError(c.sell.emptySelection);
      return;
    }

    let addressSnapshot = '';
    let addressId: string | null = null;

    if (addressMode === 'saved') {
      const found = addresses.find((a) => a.id === selectedAddressId);
      if (!found) {
        setError(lang === 'ar' ? 'اختر عنوان الاستلام.' : 'Please pick a pickup address.');
        return;
      }
      addressId = found.id;
      addressSnapshot = `${found.label}: ${found.text}`;
    } else {
      if (newAddrText.trim().length < 4) {
        setError(lang === 'ar' ? 'اكتب عنوان الاستلام بالتفصيل.' : 'Please enter a full address.');
        return;
      }
      if (!newAddrAllowed) {
        setError(SERVICE_AREA_UNAVAILABLE_MESSAGE[lang]);
        return;
      }
      addressSnapshot = newAddrText.trim();
    }

    const requestPayload = {
      items: selectedItems.map((it) => ({
        catalogItemId: it.catalogItemId,
        quantity: it.quantity,
        inputUnit: it.inputUnit,
      })),
      addressId,
      addressSnapshot,
      lat: addressMode === 'new' ? newAddrLat : null,
      lng: addressMode === 'new' ? newAddrLng : null,
      governorate: addressMode === 'new' ? newAddrGov || undefined : undefined,
      countryCode: addressMode === 'new' ? newAddrCountry || undefined : undefined,
      paymentPreference,
    };
    const payloadSignature = JSON.stringify(requestPayload);
    if (!submitIdemRef.current || submitIdemRef.current.signature !== payloadSignature) {
      submitIdemRef.current = { signature: payloadSignature, key: createIdempotencyKey() };
    }
    const idempotencyKey = submitIdemRef.current.key;

    setSubmitting(true);
    try {
      await citizenApi.createSellRequest(requestPayload, idempotencyKey);
      submitIdemRef.current = null;
      navigate('/b/orders');
    } catch (err: unknown) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const filteredCatalog = catalog.filter((item) => item.category === activeCat);

  return (
    <div className="space-y-6 text-start">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold">{c.sell.title}</h2>
          <p className="text-sm opacity-80 mt-1">{c.sell.subtitle}</p>
        </div>

        {/* Step Toggle Indicator */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStep('select')}
            className={`px-3.5 py-2 rounded-[10px] text-xs font-bold cursor-pointer ${
              step === 'select'
                ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                : 'bg-white dark:bg-[#0D4D3F] border border-[#12352C]/15 dark:border-[#F3EAD8]/20'
            }`}
          >
            {c.sell.stepSelect}
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedItems.length === 0) {
                setError(c.sell.emptySelection);
                return;
              }
              setError(null);
              setStep('review');
            }}
            className={`px-3.5 py-2 rounded-[10px] text-xs font-bold cursor-pointer ${
              step === 'review'
                ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                : 'bg-white dark:bg-[#0D4D3F] border border-[#12352C]/15 dark:border-[#F3EAD8]/20'
            }`}
          >
            {c.sell.stepReview}
          </button>
        </div>
      </div>

      {/* Live Estimated Running Total Banner (ALWAYS visible before submitting) */}
      <div className="rounded-[14px] p-4 sm:p-5 bg-[#0F5B4A] text-[#F3EAD8] border border-[#F3EAD8]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[#FFD60A]">{c.sell.estimateBanner}</p>
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="num-ltr text-3xl font-extrabold text-[#FFD60A]">
              {formatEgp(totals.estimatedTotalPiasters)} {c.currency}
            </span>
            <span className="text-xs opacity-85 num-ltr">
              ({selectedItems.length}{' '}
              {lang === 'ar' ? 'أصناف مختارة' : 'items selected'} · {totals.totalWeightKg}{' '}
              {c.kgUnit})
            </span>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-[#F3EAD8]/90 pt-0.5">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#FFD60A]" />
              {c.sell.freePickupBadge}
            </span>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#FFD60A]" />
              {c.sell.pointsHint}
            </span>
          </div>
        </div>

        {step === 'select' ? (
          <button
            type="button"
            onClick={() => {
              if (selectedItems.length === 0) {
                setError(c.sell.emptySelection);
                return;
              }
              setError(null);
              setStep('review');
            }}
            className="btn-interactive px-6 h-11 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold shrink-0 cursor-pointer"
          >
            {c.sell.reviewBtn}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setStep('select')}
            className="px-5 h-10 rounded-[10px] bg-[#0A4237] hover:bg-[#08382E] text-[#F3EAD8] text-xs font-bold border border-[#F3EAD8]/20 shrink-0 cursor-pointer"
          >
            {c.sell.backToItems}
          </button>
        )}
      </div>

      {loadError && (
        <RetryBanner
          lang={lang}
          message={loadError}
          onRetry={() => void loadInitialData()}
          retrying={loadingInitial}
        />
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[10px] p-3 bg-red-50 dark:bg-[#0D4D3F] border border-red-300 dark:border-[#FFD60A] text-xs font-bold text-red-700 dark:text-[#FFD60A]"
        >
          {error}
        </div>
      )}

      {step === 'select' ? (
        <div className="space-y-5">
          {/* 7 Category Tabs */}
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((catKey) => {
              const meta = RECYCLABLE_CATEGORY_META[catKey];
              const isSelected = activeCat === catKey;
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => setActiveCat(catKey)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] text-xs font-bold border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                      : 'bg-white dark:bg-[#0D4D3F] border-[#12352C]/12 dark:border-[#F3EAD8]/15 hover:border-[#0F5B4A]'
                  }`}
                >
                  <RecyclableCategoryIcon
                    cat={catKey}
                    className={`w-5 h-5 ${isSelected ? 'text-[#FFD60A]' : 'text-[#0F5B4A] dark:text-[#FFD60A]'}`}
                  />
                  <span>{lang === 'ar' ? meta.ar : meta.en}</span>
                </button>
              );
            })}
          </div>

          {/* Catalog Items Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCatalog.map((item, idx) => {
              const draft = lines[item.id] ?? {
                quantity: 0,
                inputUnit: item.unit === 'piece' ? 'piece' : 'kg',
              };
              const isKg = item.unit === 'kg';
              const effectiveUnits =
                isKg && draft.inputUnit === 'g' ? draft.quantity / 1000 : draft.quantity;
              const lineTotalPiasters =
                effectiveUnits > 0 ? multiplyPiasters(item.pricePiasters, effectiveUnits) : 0;

              return (
                <MotionCard
                  key={item.id}
                  as="div"
                  staggerIndex={idx}
                  interactive={false}
                  float={false}
                  className={`rounded-[14px] p-4 bg-white dark:bg-[#0D4D3F] border transition-colors flex flex-col justify-between gap-3 ${
                    draft.quantity > 0
                      ? 'border-[#0F5B4A] dark:border-[#FFD60A] ring-1 ring-[#0F5B4A]/20'
                      : 'border-[#12352C]/12 dark:border-[#F3EAD8]/15'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <CatalogItemPhoto
                        imageUrl={item.imageUrl}
                        alt={lang === 'ar' ? item.nameAr : item.nameEn}
                        category={item.category}
                        isCutout={item.isCutout}
                        size="md"
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold leading-snug">
                          {lang === 'ar' ? item.nameAr : item.nameEn}
                        </h3>
                        <p className="num-ltr text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A] mt-0.5">
                          {formatEgp(item.pricePiasters)} {c.currency} /{' '}
                          {item.unit === 'kg' ? c.kgUnit : c.pieceUnit}
                        </p>
                      </div>
                    </div>

                    {isKg && (
                      <div className="inline-flex rounded-[8px] p-0.5 bg-[#F3EAD8] dark:bg-[#0A4237] text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => toggleUnit(item, 'kg')}
                          className={`px-2 py-1 rounded-[6px] cursor-pointer ${
                            draft.inputUnit === 'kg'
                              ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                              : 'opacity-75'
                          }`}
                        >
                          {c.kgUnit}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleUnit(item, 'g')}
                          className={`px-2 py-1 rounded-[6px] cursor-pointer ${
                            draft.inputUnit === 'g'
                              ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                              : 'opacity-75'
                          }`}
                        >
                          {c.gUnit}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* (+)/(-) Quantity Controls */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#12352C]/10 dark:border-[#F3EAD8]/10">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.nameEn}`}
                        onClick={() => adjustItem(item, -1)}
                        className="w-8 h-8 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] hover:bg-[#0F5B4A] hover:text-[#F3EAD8] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        step={item.unit === 'piece' ? 1 : draft.inputUnit === 'g' ? 50 : 0.5}
                        value={draft.quantity || ''}
                        placeholder="0"
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          setLines((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, quantity: v },
                          }));
                        }}
                        aria-label={lang === 'ar' ? item.nameAr : item.nameEn}
                        className="num-ltr w-20 h-8 text-center rounded-[8px] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm font-bold"
                      />
                      <button
                        type="button"
                        aria-label={`Increase ${item.nameEn}`}
                        onClick={() => adjustItem(item, 1)}
                        className="w-8 h-8 rounded-[8px] bg-[#0F5B4A] text-[#F3EAD8] hover:bg-[#0A4237] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <span className="num-ltr text-xs font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                      {lineTotalPiasters > 0
                        ? `${formatEgp(lineTotalPiasters)} ${c.currency}`
                        : '—'}
                    </span>
                  </div>
                </MotionCard>
              );
            })}
          </div>

          {/* "Other" Suggested Item Panel — NOT sold directly */}
          <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 space-y-4">
            <div className="flex items-start gap-2.5">
              <Lightbulb className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-extrabold">{c.sell.otherTitle}</h3>
                <p className="text-xs font-medium text-[#0F5B4A] dark:text-[#FFD60A] mt-1 bg-[#F3EAD8] dark:bg-[#0A4237] px-3 py-2 rounded-[8px]">
                  {c.sell.otherNotice}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveSuggestion} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="other-name" className="block text-xs font-bold mb-1">
                  {c.sell.otherName} *
                </label>
                <input
                  id="other-name"
                  type="text"
                  value={otherName}
                  onChange={(e) => setOtherName(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: بطاريات سيارات قديمة' : 'e.g. Old car batteries'}
                  className="w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
                />
              </div>
              <div>
                <label htmlFor="other-qty" className="block text-xs font-bold mb-1">
                  {c.sell.otherQty} *
                </label>
                <input
                  id="other-qty"
                  type="text"
                  value={otherQty}
                  onChange={(e) => setOtherQty(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: 2 قطعة أو 5 كيلو' : 'e.g. 2 pieces or 5 kg'}
                  className="w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="other-details" className="block text-xs font-bold mb-1">
                  {c.sell.otherDetails}
                </label>
                <textarea
                  id="other-details"
                  rows={2}
                  value={otherDetails}
                  onChange={(e) => setOtherDetails(e.target.value)}
                  className="w-full p-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/40 dark:bg-[#0A4237] text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-[10px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{c.sell.otherPhoto}</span>
                  <input type="file" accept="image/*" onChange={handleOtherPhoto} className="sr-only" />
                </label>
                {otherPhoto && (
                  <img
                    src={otherPhoto}
                    alt="Suggestion preview"
                    className="h-10 w-10 rounded-[8px] object-cover border border-[#0F5B4A]/30"
                  />
                )}
                <button
                  type="submit"
                  className="px-5 h-10 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-bold cursor-pointer ms-auto"
                >
                  {c.sell.otherSubmit}
                </button>
              </div>
            </form>

            {otherSavedMsg && (
              <p className="text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                ✓ {c.sell.otherSaved}
              </p>
            )}

            {suggestions.length > 0 && (
              <div className="pt-3 border-t border-[#12352C]/10 dark:border-[#F3EAD8]/10 space-y-2">
                <p className="text-xs font-bold opacity-80">{c.sell.mySuggestions}</p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <span
                      key={s.id}
                      className="px-3 py-1.5 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-semibold"
                    >
                      {s.name} ({s.quantity})
                    </span>
                  ))}
                </div>
                <LoadMoreButton
                  lang={lang}
                  hasMore={Boolean(suggestionsNextCursor)}
                  loading={loadingMoreSuggestions}
                  onLoadMore={() => void handleLoadMoreSuggestions()}
                />
              </div>
            )}
          </div>
        </div>
      ) : (
        /* STEP 2: Review, Pickup Address, Payment Preference (Cash prominently next to Wallet) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-5">
            {/* Pickup Address */}
            <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                  <span>{c.sell.pickupAddressTitle}</span>
                </h3>
                <div className="inline-flex p-0.5 rounded-[8px] bg-[#F3EAD8] dark:bg-[#0A4237] text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setAddressMode('saved')}
                    disabled={addresses.length === 0}
                    className={`px-3 py-1 rounded-[6px] cursor-pointer disabled:opacity-40 ${
                      addressMode === 'saved' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
                    }`}
                  >
                    {c.sell.savedAddresses}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddressMode('new')}
                    className={`px-3 py-1 rounded-[6px] cursor-pointer ${
                      addressMode === 'new' ? 'bg-[#0F5B4A] text-[#F3EAD8]' : ''
                    }`}
                  >
                    {c.sell.useNewAddress}
                  </button>
                </div>
              </div>

              {addressMode === 'saved' && addresses.length > 0 ? (
                <div className="space-y-2">
                  {addresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`flex items-start gap-3 p-3.5 rounded-[10px] border cursor-pointer ${
                        selectedAddressId === addr.id
                          ? 'border-[#0F5B4A] bg-[#F3EAD8]/60 dark:bg-[#0A4237]'
                          : 'border-[#12352C]/15 dark:border-[#F3EAD8]/15'
                      }`}
                    >
                      <input
                        type="radio"
                        name="pickup-addr"
                        checked={selectedAddressId === addr.id}
                        onChange={() => setSelectedAddressId(addr.id)}
                        className="mt-1 accent-[#0F5B4A]"
                      />
                      <div>
                        <p className="text-sm font-bold">{addr.label}</p>
                        <p className="text-xs opacity-80">{addr.text}</p>
                      </div>
                    </label>
                  ))}
                </div>
              ) : (
                <MapPinPreview
                  address={newAddrText}
                  lat={newAddrLat}
                  lng={newAddrLng}
                  onChange={(next) => {
                    setNewAddrText(next.address);
                    setNewAddrLat(next.lat);
                    setNewAddrLng(next.lng);
                    if (next.governorate !== undefined) setNewAddrGov(next.governorate);
                    if (next.countryCode !== undefined) setNewAddrCountry(next.countryCode);
                    if (next.serviceAreaAllowed !== undefined) {
                      setNewAddrAllowed(next.serviceAreaAllowed);
                    }
                  }}
                  inputId="sell-new-address"
                />
              )}
            </div>

            {/* Payment Preference: Cash on Pickup prominently next to Wallet */}
            <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-3">
              <h3 className="text-base font-extrabold">{c.sell.paymentTitle}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentPreference('cash')}
                  aria-pressed={paymentPreference === 'cash'}
                  className={`p-4 rounded-[12px] border text-start transition-colors cursor-pointer space-y-1.5 ${
                    paymentPreference === 'cash'
                      ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                      : 'bg-[#F3EAD8]/40 dark:bg-[#0A4237] border-[#12352C]/15 dark:border-[#F3EAD8]/20'
                  }`}
                >
                  <Banknote className="w-6 h-6 text-[#FFD60A]" />
                  <p className="text-sm font-extrabold">{c.sell.cashOnPickup}</p>
                  <p className="text-xs opacity-85 leading-relaxed">{c.sell.cashDesc}</p>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentPreference('wallet')}
                  aria-pressed={paymentPreference === 'wallet'}
                  className={`p-4 rounded-[12px] border text-start transition-colors cursor-pointer space-y-1.5 ${
                    paymentPreference === 'wallet'
                      ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                      : 'bg-[#F3EAD8]/40 dark:bg-[#0A4237] border-[#12352C]/15 dark:border-[#F3EAD8]/20'
                  }`}
                >
                  <Wallet className="w-6 h-6 text-[#FFD60A]" />
                  <p className="text-sm font-extrabold">{c.sell.walletPayout}</p>
                  <p className="text-xs opacity-85 leading-relaxed">{c.sell.walletDesc}</p>
                </button>
              </div>
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="lg:col-span-5">
            <div className="rounded-[14px] p-5 bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 space-y-4">
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <Recycle className="w-4 h-4 text-[#0F5B4A] dark:text-[#FFD60A]" />
                <span>{lang === 'ar' ? 'ملخص الأصناف' : 'Selected Items Summary'}</span>
              </h3>

              <ul className="divide-y divide-[#12352C]/10 dark:divide-[#F3EAD8]/10 text-sm">
                {selectedItems.map((it) => {
                  const eff = it.inputUnit === 'g' ? it.quantity / 1000 : it.quantity;
                  const subPiasters = multiplyPiasters(it.unitPricePiasters ?? 0, eff);
                  return (
                    <li key={it.catalogItemId} className="py-2.5 flex justify-between gap-2">
                      <div>
                        <p className="font-bold">{lang === 'ar' ? it.nameAr : it.nameEn}</p>
                        <p className="num-ltr text-xs opacity-75">
                          {it.quantity}{' '}
                          {it.inputUnit === 'piece'
                            ? c.pieceUnit
                            : it.inputUnit === 'g'
                              ? c.gUnit
                              : c.kgUnit}
                        </p>
                      </div>
                      <span className="num-ltr font-bold">
                        {formatEgp(subPiasters)} {c.currency}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <div className="pt-3 border-t border-[#12352C]/15 dark:border-[#F3EAD8]/15 space-y-1.5">
                <div className="flex justify-between text-base font-extrabold">
                  <span>{c.sell.estimateBanner}</span>
                  <span className="num-ltr text-[#0F5B4A] dark:text-[#FFD60A]">
                    {formatEgp(totals.estimatedTotalPiasters)} {c.currency}
                  </span>
                </div>
                <p className="text-xs opacity-75">{c.sell.freePickupBadge}</p>
              </div>

              <button
                type="button"
                onClick={handleSubmitRequest}
                disabled={submitting || (addressMode === 'new' && !newAddrAllowed)}
                className="btn-interactive w-full h-12 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-60"
              >
                {submitting ? c.loading : c.sell.submitRequest}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
