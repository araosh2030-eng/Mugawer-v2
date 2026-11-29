import { Check } from 'lucide-react';
import type { SubscriptionTier } from '../data/demoData';
import { useApp } from '../context/AppContext';
import { Link } from './Link';
import { MotionCard } from './MotionPrimitives';

interface TierCardProps {
  tier: SubscriptionTier;
  layout?: 'featured' | 'secondary' | 'strip';
  reveal?: 'motion' | 'gsap' | 'none';
  staggerIndex?: number;
}

export function TierCard({
  tier,
  layout,
  reveal = 'motion',
  staggerIndex = 0,
}: TierCardProps) {
  const { lang, t } = useApp();
  const copy = tier[lang];
  const resolvedLayout = layout ?? (tier.highlighted ? 'featured' : 'secondary');

  if (resolvedLayout === 'strip') {
    return (
      <MotionCard
        as="article"
        reveal={reveal}
        staggerIndex={staggerIndex}
        className="rounded-lg p-6 sm:p-7 bg-white dark:bg-dark-card text-ink dark:text-secondary border border-primary/20 dark:border-secondary/25 text-start"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 lg:max-w-md">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h3 className="font-heading type-h2 text-ink dark:text-secondary">{copy.name}</h3>
              <span className="font-heading tabular-nums text-lg font-bold text-primary dark:text-accent">
                {copy.priceLabel}
              </span>
            </div>
            <p className="font-ui text-base text-ink/85 dark:text-secondary/90 leading-relaxed">
              {copy.subtitle}
            </p>
          </div>

          <ul className="flex flex-wrap gap-x-6 gap-y-2 list-none p-0 m-0 flex-1">
            {copy.perks.map((perk) => (
              <li key={perk} className="flex items-start gap-2 text-base text-ink dark:text-secondary">
                <Check className="w-4 h-4 mt-1.5 text-primary dark:text-accent shrink-0" aria-hidden="true" />
                <span>{perk}</span>
              </li>
            ))}
          </ul>

          <div className="shrink-0">
            <Link
              to={`/register?role=business&tier=${tier.id}`}
              className="btn-interactive font-ui w-full lg:w-auto inline-flex items-center justify-center py-3.5 px-6 rounded-md text-base font-semibold bg-primary hover:bg-emerald-deep text-secondary dark:bg-secondary dark:hover:bg-cream-warm dark:text-ink disabled:opacity-60"
            >
              {copy.cta}
            </Link>
          </div>
        </div>
      </MotionCard>
    );
  }

  const isFeatured = resolvedLayout === 'featured';

  return (
    <MotionCard
      as="article"
      reveal={reveal}
      staggerIndex={staggerIndex}
      className={`rounded-lg flex flex-col justify-between text-start ${
        isFeatured
          ? 'p-7 sm:p-9 bg-primary dark:bg-emerald-deep text-secondary border-2 border-accent/70 shadow-[0_18px_44px_rgba(10,66,55,0.32)]'
          : 'p-6 sm:p-7 bg-white dark:bg-dark-card text-ink dark:text-secondary border-2 border-primary/25 dark:border-secondary/30 shadow-[0_8px_24px_rgba(15,91,74,0.10)]'
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3
            className={
              isFeatured
                ? 'font-heading type-h1 text-[1.75rem] sm:text-[2rem] text-secondary'
                : 'font-heading type-h2 text-ink dark:text-secondary'
            }
          >
            {copy.name}
          </h3>
          {isFeatured && (
            <span className="font-ui text-sm font-semibold text-accent">
              {t.tiers.popularLabel}
            </span>
          )}
        </div>

        <div
          className={`font-heading tabular-nums font-bold mb-2 text-start ${
            isFeatured
              ? 'text-3xl sm:text-4xl text-accent'
              : 'text-2xl sm:text-3xl text-primary dark:text-accent'
          }`}
        >
          {copy.priceLabel}
        </div>

        <p
          className={`font-ui text-base mb-6 leading-relaxed ${
            isFeatured
              ? 'text-secondary/95'
              : 'text-ink/90 dark:text-secondary/90'
          }`}
        >
          {copy.subtitle}
        </p>

        <ul className="space-y-3 mb-8 list-none p-0 m-0">
          {copy.perks.map((perk) => (
            <li
              key={perk}
              className={`flex items-start gap-2.5 text-base ${
                isFeatured ? 'text-secondary' : 'text-ink dark:text-secondary'
              }`}
            >
              <Check
                className={`w-4 h-4 mt-1.5 shrink-0 ${
                  isFeatured ? 'text-accent' : 'text-primary dark:text-accent'
                }`}
                aria-hidden="true"
              />
              <span>{perk}</span>
            </li>
          ))}
        </ul>
      </div>

      <Link
        to={`/register?role=business&tier=${tier.id}`}
        className={`btn-interactive font-ui w-full inline-flex items-center justify-center py-3.5 px-6 rounded-md text-base font-semibold disabled:opacity-60 ${
          isFeatured
            ? 'bg-accent hover:bg-accent-hover text-ink'
            : 'bg-primary hover:bg-emerald-deep text-secondary dark:bg-secondary dark:hover:bg-cream-warm dark:text-ink'
        }`}
      >
        {copy.cta}
      </Link>
    </MotionCard>
  );
}
