import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  Copy,
  KeyRound,
  QrCode,
  Sparkles,
  Tag,
  Upload,
  Wallet,
  Banknote,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCitizenCopy } from '../citizenI18n';
import {
  citizenApi,
  createIdempotencyKey,
  type DiscountVoucher,
  type StoreListing,
} from '../api';
import { useCitizenAuth } from '../CitizenAuthContext';
import { calculateQrDealSettlementPiasters, type PaymentPreference } from '../../lib/citizenRules';
import { formatEgp } from '../../lib/money';

interface SellerQrModalProps {
  listing: StoreListing | null;
  onClose: () => void;
}

export function SellerQrModal({ listing, onClose }: SellerQrModalProps) {
  const { lang } = useApp();
  const c = getCitizenCopy(lang);
  const [activeToken, setActiveToken] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  useEffect(() => {
    if (!listing) {
      setActiveToken('');
      setQrDataUrl('');
      setTokenError(null);
      return;
    }

    let active = true;
    setTokenError(null);
    setQrDataUrl('');

    const loadToken = async () => {
      try {
        const issued = await citizenApi.issueListingQr(listing.id);
        if (!active) return;
        setActiveToken(issued.qrToken);
        const url = await QRCode.toDataURL(issued.qrToken, {
          width: 260,
          margin: 2,
          color: { dark: '#0F5B4A', light: '#F3EAD8' },
        });
        if (active) setQrDataUrl(url);
      } catch (err: unknown) {
        if (!active) return;
        if (listing.qrToken) {
          setActiveToken(listing.qrToken);
          QRCode.toDataURL(listing.qrToken, {
            width: 260,
            margin: 2,
            color: { dark: '#0F5B4A', light: '#F3EAD8' },
          })
            .then((url) => {
              if (active) setQrDataUrl(url);
            })
            .catch(() => {
              if (active) setQrDataUrl('');
            });
        } else {
          setTokenError(err instanceof Error ? err.message : 'Could not issue QR token.');
        }
      }
    };

    void loadToken();
    return () => {
      active = false;
    };
  }, [listing]);

  if (!listing) return null;

  const displayToken = activeToken || listing.qrToken || '';

  const handleCopy = async () => {
    if (!displayToken) return;
    try {
      await navigator.clipboard.writeText(displayToken);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A251F]/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={c.qr.sellerWindowTitle}
    >
      <div className="w-full max-w-md rounded-[16px] bg-white dark:bg-[#0D4D3F] text-ink dark:text-[#F3EAD8] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 shadow-2xl p-6 text-start space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" aria-hidden="true" />
              <span>{c.qr.sellerWindowTitle}</span>
            </h2>
            <p className="text-xs text-[#12352C]/75 dark:text-[#F3EAD8]/80 mt-1">
              {c.qr.sellerWindowSub}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={c.close}
            className="p-1.5 rounded-[8px] hover:bg-[#F3EAD8] dark:hover:bg-[#0A4237] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-[12px] p-4 bg-[#F3EAD8] dark:bg-[#0A4237] flex flex-col items-center gap-3">
          <div className="text-center">
            <p className="font-bold text-sm text-[#12352C] dark:text-[#F3EAD8]">{listing.title}</p>
            <p className="num-ltr text-base font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
              {formatEgp(listing.pricePiasters)} {c.currency}
            </p>
          </div>

          {tokenError ? (
            <p
              role="alert"
              className="text-xs font-semibold text-red-700 dark:text-[#FFD60A] text-center p-3"
            >
              {tokenError}
            </p>
          ) : qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={displayToken}
              className="w-52 h-52 rounded-[10px] border-2 border-[#0F5B4A]/30 bg-[#F3EAD8] p-1"
            />
          ) : (
            <div className="w-52 h-52 rounded-[10px] bg-[#0F5B4A]/10 flex items-center justify-center text-sm">
              {c.loading}
            </div>
          )}

          <div className="w-full rounded-[10px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] text-[#12352C]/70 dark:text-[#F3EAD8]/75">
                {c.qr.shortCodeLabel}
              </p>
              <p className="num-ltr font-mono text-xs sm:text-sm font-extrabold tracking-wide break-all text-[#0F5B4A] dark:text-[#FFD60A]">
                {displayToken || '...'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!displayToken}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{copied ? c.qr.copied : c.qr.copyCode}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-11 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-sm font-bold cursor-pointer"
        >
          {c.close}
        </button>
      </div>
    </div>
  );
}

interface BuyerQrDealModalProps {
  open: boolean;
  initialToken?: string;
  onClose: () => void;
  onConfirmed?: () => void;
}

export function BuyerQrDealModal({
  open,
  initialToken = '',
  onClose,
  onConfirmed,
}: BuyerQrDealModalProps) {
  const { lang } = useApp();
  const c = getCitizenCopy(lang);
  const { walletBalancePiasters, setBalances } = useCitizenAuth();

  const [codeInput, setCodeInput] = useState(initialToken);
  const [listing, setListing] = useState<StoreListing | null>(null);
  const [vouchers, setVouchers] = useState<DiscountVoucher[]>([]);
  const [selectedVoucherId, setSelectedVoucherId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentPreference>('cash');
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedDeal, setConfirmedDeal] = useState<{
    listingTitle: string;
    buyerCashDuePiasters: number;
    buyerWalletDebitPiasters: number;
    sellerWalletCreditPiasters: number;
    discountAppliedPiasters: number;
    buyerPointsEarned: number;
  } | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const confirmIdemRef = useRef<{ signature: string; key: string } | null>(null);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    setConfirmedDeal(null);
    setError(null);
    setCameraMessage(null);
    setSelectedVoucherId('');
    setPaymentMethod('cash');
    setListing(null);
    setCodeInput(initialToken);
    confirmIdemRef.current = null;

    // Load active discount vouchers so buyer can apply one immediately
    citizenApi
      .getPoints()
      .then((res) => {
        setVouchers(res.vouchers.filter((v) => v.status === 'active'));
      })
      .catch(() => {
        setVouchers([]);
      });

    if (initialToken.trim()) {
      void lookupCode(initialToken.trim());
    }

    return () => {
      stopCamera();
    };
  }, [open, initialToken]);

  const lookupCode = async (rawToken: string) => {
    const token = rawToken.trim().toUpperCase();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await citizenApi.lookupQrDeal(token);
      setListing(res.listing);
      setCodeInput(token);
      stopCamera();
    } catch (err: unknown) {
      setListing(null);
      setError(err instanceof Error ? err.message : 'Invalid QR code.');
    } finally {
      setLoading(false);
    }
  };

  const handleStartCamera = async () => {
    setCameraMessage(null);
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraMessage(c.qr.cameraUnavailable);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        void videoRef.current.play();

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const scanFrame = () => {
          if (!videoRef.current || !streamRef.current) return;
          if (videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA && ctx) {
            canvas.width = videoRef.current.videoWidth;
            canvas.height = videoRef.current.videoHeight;
            ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height);
            if (decoded?.data) {
              void lookupCode(decoded.data);
              return;
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      }, 120);
    } catch {
      setCameraMessage(c.qr.cameraUnavailable);
    }
  };

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        if (decoded?.data) {
          void lookupCode(decoded.data);
        } else {
          setError(
            lang === 'ar'
              ? 'لم نتمكن من قراءة كود QR من هذه الصورة. جرّب إدخال الرمز المختصر.'
              : 'Could not detect a QR code in that image. Try entering the short code.'
          );
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  if (!open) return null;

  const activeVoucher = vouchers.find((v) => v.id === selectedVoucherId) ?? null;
  const settlement = listing
    ? calculateQrDealSettlementPiasters(
        listing.pricePiasters,
        paymentMethod,
        activeVoucher?.valuePiasters ?? 0
      )
    : null;

  const handleConfirm = async () => {
    if (!listing || !codeInput.trim()) return;
    const payload = {
      qrToken: codeInput.trim(),
      paymentMethod,
      voucherId: activeVoucher ? activeVoucher.id : null,
    };
    const sig = JSON.stringify(payload);
    if (!confirmIdemRef.current || confirmIdemRef.current.signature !== sig) {
      confirmIdemRef.current = { signature: sig, key: createIdempotencyKey() };
    }
    const idempotencyKey = confirmIdemRef.current.key;

    setConfirming(true);
    setError(null);
    try {
      const res = await citizenApi.confirmQrDeal(payload, idempotencyKey);
      confirmIdemRef.current = null;
      setBalances({
        walletBalancePiasters: res.walletBalancePiasters,
        pointsBalance: res.pointsBalance,
      });
      setConfirmedDeal({
        listingTitle: res.deal.listingTitle,
        buyerCashDuePiasters: res.deal.buyerCashDuePiasters,
        buyerWalletDebitPiasters: res.deal.buyerWalletDebitPiasters,
        sellerWalletCreditPiasters: res.deal.sellerWalletCreditPiasters,
        discountAppliedPiasters: res.deal.discountAppliedPiasters,
        buyerPointsEarned: res.deal.buyerPointsEarned,
      });
      onConfirmed?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Deal confirmation failed.');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A251F]/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={c.qr.buyerModalTitle}
    >
      <div className="w-full max-w-lg rounded-[16px] bg-white dark:bg-[#0D4D3F] text-ink dark:text-[#F3EAD8] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 shadow-2xl p-6 text-start space-y-4 my-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#0F5B4A] dark:text-[#FFD60A]" aria-hidden="true" />
              <span>{c.qr.buyerModalTitle}</span>
            </h2>
            <p className="text-xs text-[#12352C]/75 dark:text-[#F3EAD8]/80 mt-1">
              {c.qr.buyerModalSub}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label={c.close}
            className="p-1.5 rounded-[8px] hover:bg-[#F3EAD8] dark:hover:bg-[#0A4237] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedDeal ? (
          <div className="rounded-[12px] p-5 bg-[#F3EAD8] dark:bg-[#0A4237] space-y-3">
            <div className="flex items-center gap-2.5 text-[#0F5B4A] dark:text-[#FFD60A]">
              <CheckCircle2 className="w-7 h-7 shrink-0" />
              <div>
                <h3 className="text-base font-bold">{c.qr.dealSuccessTitle}</h3>
                <p className="text-xs opacity-90">{c.qr.dealSuccessSub}</p>
              </div>
            </div>
            <div className="rounded-[10px] bg-white dark:bg-[#0D4D3F] p-3.5 text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="opacity-75">{c.store.listingTitle}</span>
                <span className="font-bold">{confirmedDeal.listingTitle}</span>
              </div>
              {confirmedDeal.discountAppliedPiasters > 0 && (
                <div className="flex justify-between text-[#0F5B4A] dark:text-[#FFD60A]">
                  <span>{c.qr.summaryDiscount}</span>
                  <span className="num-ltr font-bold">
                    -{formatEgp(confirmedDeal.discountAppliedPiasters)} {c.currency}
                  </span>
                </div>
              )}
              {confirmedDeal.buyerWalletDebitPiasters > 0 && (
                <div className="flex justify-between">
                  <span>{c.qr.summaryYouPayWallet}</span>
                  <span className="num-ltr font-bold">
                    {formatEgp(confirmedDeal.buyerWalletDebitPiasters)} {c.currency}
                  </span>
                </div>
              )}
              {confirmedDeal.buyerCashDuePiasters > 0 && (
                <div className="flex justify-between">
                  <span>{c.qr.summaryYouPayCash}</span>
                  <span className="num-ltr font-bold">
                    {formatEgp(confirmedDeal.buyerCashDuePiasters)} {c.currency}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-[#12352C]/10 dark:border-[#F3EAD8]/15 font-bold text-[#0F5B4A] dark:text-[#FFD60A]">
                <span>{c.qr.summaryPoints}</span>
                <span className="num-ltr">+{confirmedDeal.buyerPointsEarned} {c.pointsUnit}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full h-11 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-sm font-bold cursor-pointer"
            >
              {c.close}
            </button>
          </div>
        ) : (
          <>
            {/* Camera / Upload / Short-code controls */}
            {!listing && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={cameraActive ? stopCamera : handleStartCamera}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] text-[#F3EAD8] text-xs font-bold cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-[#FFD60A]" aria-hidden="true" />
                    <span>{cameraActive ? c.qr.stopCamera : c.qr.startCamera}</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/60 dark:bg-[#0A4237] text-xs font-semibold cursor-pointer">
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>{c.qr.uploadQrImage}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadQrImage}
                      className="sr-only"
                    />
                  </label>
                </div>

                {cameraActive && (
                  <div className="relative rounded-[12px] overflow-hidden bg-black aspect-video">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-6 border-2 border-[#FFD60A]/80 rounded-[12px] pointer-events-none" />
                  </div>
                )}

                {cameraMessage && (
                  <p className="text-xs text-[#12352C]/80 dark:text-[#F3EAD8]/85 bg-[#F3EAD8] dark:bg-[#0A4237] p-2.5 rounded-[8px]">
                    {cameraMessage}
                  </p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void lookupCode(codeInput);
                  }}
                  className="space-y-2"
                >
                  <label htmlFor="qr-short-code" className="block text-xs font-bold">
                    {c.qr.enterShortCode}
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <KeyRound className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 opacity-60" />
                      <input
                        id="qr-short-code"
                        type="text"
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                        placeholder="MGW-..."
                        className="num-ltr w-full h-11 ps-9 pe-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] font-mono text-sm uppercase"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading || !codeInput.trim()}
                      className="px-4 h-11 rounded-[10px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-bold cursor-pointer disabled:opacity-60"
                    >
                      {loading ? '...' : c.qr.lookupBtn}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="text-xs font-semibold text-red-700 dark:text-[#FFD60A] bg-red-50 dark:bg-[#0A4237] border border-red-200 dark:border-[#FFD60A]/40 rounded-[8px] p-2.5"
              >
                {error}
              </p>
            )}

            {/* Found Listing -> Payment + Voucher + Confirm */}
            {listing && settlement && (
              <div className="space-y-4">
                <div className="rounded-[12px] p-3.5 bg-[#F3EAD8] dark:bg-[#0A4237] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold">{listing.title}</p>
                    <p className="text-xs opacity-80">
                      {c.store.seller}: {listing.sellerName} · {listing.area}
                    </p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="num-ltr text-base font-extrabold text-[#0F5B4A] dark:text-[#FFD60A]">
                      {formatEgp(listing.pricePiasters)} {c.currency}
                    </p>
                    <button
                      type="button"
                      onClick={() => setListing(null)}
                      className="text-[11px] underline opacity-75 cursor-pointer"
                    >
                      {lang === 'ar' ? 'تغيير الكود' : 'Change code'}
                    </button>
                  </div>
                </div>

                {/* Payment Method */}
                <div className="space-y-2">
                  <p className="text-xs font-bold">{c.qr.choosePayment}</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      aria-pressed={paymentMethod === 'cash'}
                      className={`p-3 rounded-[10px] border text-start transition-colors cursor-pointer ${
                        paymentMethod === 'cash'
                          ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                          : 'bg-[#F3EAD8]/40 dark:bg-[#0A4237] border-[#12352C]/15 dark:border-[#F3EAD8]/20'
                      }`}
                    >
                      <Banknote className="w-4 h-4 mb-1 text-[#FFD60A]" aria-hidden="true" />
                      <p className="text-xs font-bold">{c.qr.payCash}</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('wallet')}
                      aria-pressed={paymentMethod === 'wallet'}
                      className={`p-3 rounded-[10px] border text-start transition-colors cursor-pointer ${
                        paymentMethod === 'wallet'
                          ? 'bg-[#0F5B4A] text-[#F3EAD8] border-[#0F5B4A]'
                          : 'bg-[#F3EAD8]/40 dark:bg-[#0A4237] border-[#12352C]/15 dark:border-[#F3EAD8]/20'
                      }`}
                    >
                      <Wallet className="w-4 h-4 mb-1 text-[#FFD60A]" aria-hidden="true" />
                      <p className="text-xs font-bold">{c.qr.payWallet}</p>
                      <p className="num-ltr text-[11px] opacity-80 mt-0.5">
                        {formatEgp(walletBalancePiasters)} {c.currency}
                      </p>
                    </button>
                  </div>
                </div>

                {/* Optional Points Discount Voucher */}
                <div className="space-y-1.5">
                  <label htmlFor="qr-voucher-select" className="text-xs font-bold flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" aria-hidden="true" />
                    <span>{c.qr.applyVoucher}</span>
                  </label>
                  <select
                    id="qr-voucher-select"
                    value={selectedVoucherId}
                    onChange={(e) => setSelectedVoucherId(e.target.value)}
                    className="w-full h-10 px-3 rounded-[10px] border border-[#12352C]/20 dark:border-[#F3EAD8]/25 bg-[#F3EAD8]/45 dark:bg-[#0A4237] text-sm"
                  >
                    <option value="">{c.qr.noVoucher}</option>
                    {vouchers.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code} — -{formatEgp(v.valuePiasters)} {c.currency} ({v.pointsSpent}{' '}
                        {c.pointsUnit})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Live Settlement Breakdown */}
                <div className="rounded-[12px] p-3.5 bg-[#F3EAD8]/60 dark:bg-[#0A4237] border border-[#12352C]/10 dark:border-[#F3EAD8]/15 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span>{c.qr.summaryPrice}</span>
                    <span className="num-ltr font-bold">
                      {formatEgp(settlement.listingPricePiasters)} {c.currency}
                    </span>
                  </div>
                  {settlement.discountAppliedPiasters > 0 && (
                    <div className="flex justify-between text-[#0F5B4A] dark:text-[#FFD60A] font-semibold">
                      <span>{c.qr.summaryDiscount}</span>
                      <span className="num-ltr">
                        -{formatEgp(settlement.discountAppliedPiasters)} {c.currency}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-[#12352C]/15 dark:border-[#F3EAD8]/15 text-sm font-extrabold">
                    <span>
                      {paymentMethod === 'wallet' ? c.qr.summaryYouPayWallet : c.qr.summaryYouPayCash}
                    </span>
                    <span className="num-ltr">
                      {formatEgp(
                        paymentMethod === 'wallet'
                          ? settlement.buyerWalletDebitPiasters
                          : settlement.buyerCashDuePiasters
                      )}{' '}
                      {c.currency}
                    </span>
                  </div>
                  {settlement.sellerWalletCreditPiasters > 0 && (
                    <div className="flex justify-between opacity-85">
                      <span>{c.qr.summarySellerGets}</span>
                      <span className="num-ltr font-semibold">
                        +{formatEgp(settlement.sellerWalletCreditPiasters)} {c.currency}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1 text-[#0F5B4A] dark:text-[#FFD60A] font-bold">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {c.qr.summaryPoints}
                    </span>
                    <span>{c.qr.bothGet40}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={confirming}
                  className="w-full h-12 rounded-[12px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {confirming ? c.loading : c.qr.confirmDealBtn}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
