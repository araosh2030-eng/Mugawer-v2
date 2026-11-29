import { useEffect, useState } from 'react';
import { MapPin, Phone, User, X } from 'lucide-react';
import type { DemoStoreListing } from '../data/demoData';
import { useApp } from '../context/AppContext';
import { formatWesternNumber } from '../utils/calculations';
import { Link } from './Link';
import { MotionCard } from './MotionPrimitives';

interface ListingCardProps {
  listing: DemoStoreListing;
  onSelect: (listing: DemoStoreListing) => void;
  staggerIndex?: number;
}

export function ListingCard({ listing, onSelect, staggerIndex = 0 }: ListingCardProps) {
  const { lang, t } = useApp();
  const [imgFailed, setImgFailed] = useState(false);
  const copy = listing[lang];

  return (
    <MotionCard
      as="article"
      reveal="motion"
      staggerIndex={staggerIndex}
      className="rounded-lg overflow-hidden bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/10 dark:border-secondary/15 flex flex-col justify-between text-start"
    >
      <div>
        <div className="relative aspect-[4/3] w-full bg-secondary dark:bg-emerald-deep overflow-hidden">
          {imgFailed ? (
            <div className="w-full h-full flex items-center justify-center p-4 text-center text-base font-semibold text-primary dark:text-secondary">
              {copy.title}
            </div>
          ) : (
            <img
              src={listing.image}
              alt={copy.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <div className="p-5">
          <p className="text-sm font-medium text-primary dark:text-accent mb-2">
            <span>{copy.categoryLabel}</span>
            <span aria-hidden="true"> · </span>
            <span>{copy.condition}</span>
            <span aria-hidden="true"> · </span>
            <span>{t.common.demoShort}</span>
          </p>

          <h3 className="font-heading text-base sm:text-lg font-semibold leading-snug mb-2 text-ink dark:text-secondary">
            {copy.title}
          </h3>

          <div className="font-heading num-ltr text-xl font-bold text-primary dark:text-accent mb-3">
            {formatWesternNumber(listing.priceEgp, 0)} {t.common.egp}
          </div>

          <div className="flex items-start gap-2 text-sm text-ink/85 dark:text-secondary/85">
            <MapPin className="w-4 h-4 text-primary dark:text-accent shrink-0 mt-0.5" aria-hidden="true" />
            <span>{copy.area}</span>
          </div>
        </div>
      </div>

      <div className="px-5 pb-5 pt-1">
        <button
          type="button"
          onClick={() => onSelect(listing)}
          className="btn-interactive w-full py-2.5 px-4 rounded-md bg-secondary hover:bg-cream-warm dark:bg-emerald-deep dark:hover:bg-emerald-tint text-ink dark:text-secondary text-sm font-semibold cursor-pointer"
        >
          {t.storeTeaser.viewDetails}
        </button>
      </div>
    </MotionCard>
  );
}

interface ListingDetailModalProps {
  listing: DemoStoreListing | null;
  onClose: () => void;
}

export function ListingDetailModal({ listing, onClose }: ListingDetailModalProps) {
  const { lang, t } = useApp();

  useEffect(() => {
    if (!listing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listing, onClose]);

  if (!listing) return null;
  const copy = listing[lang];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="listing-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-lg bg-white dark:bg-dark-card text-ink dark:text-secondary shadow-[0_20px_56px_rgba(10,66,55,0.45)] text-start"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative aspect-[16/10] w-full bg-secondary dark:bg-emerald-deep">
          <img
            src={listing.image}
            alt={copy.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="btn-interactive absolute top-3 end-3 h-10 w-10 rounded-capsule bg-secondary text-ink hover:bg-accent inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm font-semibold text-primary dark:text-accent">
            <span>{copy.categoryLabel}</span>
            <span aria-hidden="true"> · </span>
            <span>{copy.condition}</span>
            <span aria-hidden="true"> · </span>
            <span>{t.common.demoShort}</span>
          </p>

          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h3 id="listing-modal-title" className="font-heading type-h2 text-ink dark:text-secondary">
              {copy.title}
            </h3>
            <span className="font-heading num-ltr text-2xl font-bold text-primary dark:text-accent">
              {formatWesternNumber(listing.priceEgp, 0)} {t.common.egp}
            </span>
          </div>

          <p className="text-base text-ink/85 dark:text-secondary/90 leading-relaxed">
            {copy.description}
          </p>

          <div className="rounded-lg p-4 bg-secondary dark:bg-emerald-deep space-y-3 text-base">
            <div className="flex items-start gap-2.5">
              <User className="w-4 h-4 text-primary dark:text-accent mt-1 shrink-0" aria-hidden="true" />
              <div>
                <span className="font-semibold">{t.storeTeaser.modalSellerLabel}: </span>
                <span>{copy.sellerName}</span>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-primary dark:text-accent mt-1 shrink-0" aria-hidden="true" />
              <div>
                <span className="font-semibold">{t.storeTeaser.modalMeetingLabel}: </span>
                <span>
                  {copy.area} — {copy.meetingLocation}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Phone className="w-4 h-4 text-primary dark:text-accent mt-1 shrink-0" aria-hidden="true" />
              <div>
                <span className="font-semibold">{t.storeTeaser.modalPhoneLabel}: </span>
                {listing.demoPhone ? (
                  <bdi className="num-ltr font-semibold">{listing.demoPhone}</bdi>
                ) : (
                  <span>{t.storeTeaser.modalPhoneHidden}</span>
                )}
              </div>
            </div>
          </div>

          <p className="text-sm text-ink/85 dark:text-secondary/85">
            {t.storeTeaser.modalNoPaymentNote}
          </p>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-interactive py-2.5 px-4 rounded-md text-sm font-semibold text-ink dark:text-secondary bg-secondary dark:bg-emerald-deep cursor-pointer"
            >
              {t.common.close}
            </button>
            <Link
              to="/login"
              onClick={onClose}
              className="btn-interactive py-2.5 px-5 rounded-md text-sm font-semibold bg-accent hover:bg-accent-hover text-ink"
            >
              {t.storeTeaser.modalLoginCta}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
