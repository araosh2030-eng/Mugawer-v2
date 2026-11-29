import { useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import { RESTAURANT_TIERS } from '../data/demoData';
import { useApp } from '../context/AppContext';
import { SectionTransition } from '../components/SectionTransition';
import { SectionBackdrop } from '../components/SectionBackdrop';
import { TierCard } from '../components/TierCard';
import { Link } from '../components/Link';
import { MotionCard, Reveal } from '../components/MotionPrimitives';
import { useSectionSlideOver } from '../lib/sectionReveal';

export function ServicesPage() {
  const { dir, t } = useApp();
  const pageRef = useRef<HTMLDivElement>(null);

  const premiumTier = RESTAURANT_TIERS.find((tier) => tier.id === 'premium') ?? RESTAURANT_TIERS[1];
  const proTier = RESTAURANT_TIERS.find((tier) => tier.id === 'pro') ?? RESTAURANT_TIERS[2];
  const payPerRequestTier =
    RESTAURANT_TIERS.find((tier) => tier.id === 'pay_per_request') ?? RESTAURANT_TIERS[0];

  useSectionSlideOver(pageRef, [dir]);

  return (
    <div ref={pageRef} data-slide-stack className="relative w-full overflow-x-clip">
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[1]">
        <section className="relative bg-primary dark:bg-emerald-deep text-secondary pt-[clamp(5.5rem,10svh,7rem)] pb-[clamp(2.25rem,5svh,3.5rem)] overflow-hidden">
          <SectionBackdrop theme="leaves" surface="emerald" />
          <div data-slide-stage className="relative z-10 origin-center">
            <Reveal className="container-fluid text-start space-y-4">
              <h1 className="type-display text-white">{t.servicesPage.heading}</h1>
              <p className="text-base sm:text-lg text-secondary/90 max-w-2xl">
                {t.servicesPage.subheading}
              </p>
              <p className="text-sm font-medium text-accent">{t.common.commissionShort}</p>
            </Reveal>
          </div>
        </section>
      </div>

      <div data-slide-layer="true" className="slide-sticky-layer relative z-[2]">
        <SectionTransition from="emerald" to="cream" variant={0} />
        <section className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-secondary dark:bg-dark-surface text-ink dark:text-secondary overflow-hidden">
          <SectionBackdrop theme="oil" surface="cream" />
          <div data-slide-stage className="relative z-10 container-fluid origin-center">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {t.servicesPage.cards.map((card, idx) => (
                <MotionCard
                  key={card.title}
                  as="article"
                  staggerIndex={idx}
                  className={`rounded-lg p-6 sm:p-7 flex flex-col justify-between text-start ${
                    idx === 0
                      ? 'md:col-span-2 bg-primary dark:bg-emerald-deep text-secondary shadow-[0_14px_38px_rgba(15,91,74,0.28)]'
                      : 'bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/10 dark:border-secondary/15'
                  }`}
                >
                  <div className="space-y-2.5 mb-6">
                    <h2 className="type-h2">{card.title}</h2>
                    <p
                      className={`text-base max-w-3xl leading-relaxed ${
                        idx === 0
                          ? 'text-secondary/90'
                          : 'text-ink/85 dark:text-secondary/85'
                      }`}
                    >
                      {card.desc}
                    </p>
                  </div>
                  <div>
                    <Link
                      to={card.href}
                      className={`btn-interactive inline-flex items-center gap-2 py-3 px-5 rounded-md text-base font-bold ${
                        idx === 0
                          ? 'bg-accent hover:bg-accent-hover text-ink'
                          : 'bg-secondary hover:bg-cream-warm dark:bg-emerald-deep dark:hover:bg-emerald-tint text-ink dark:text-secondary'
                      }`}
                    >
                      <span>{card.linkLabel}</span>
                      <ArrowRight className="w-4 h-4 icon-directional" aria-hidden="true" />
                    </Link>
                  </div>
                </MotionCard>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Subscription tiers overview — LAST SECTION BEFORE FOOTER: STRICT NORMAL FLOW */}
      <div data-slide-tail="true" className="relative z-[10]">
        <SectionTransition from="cream" to="emerald" variant={1} />
        <section className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-primary dark:bg-emerald-deep text-secondary overflow-hidden">
          <SectionBackdrop theme="electronics" surface="emerald" />
          <div className="relative z-10 container-fluid">
            <Reveal className="max-w-2xl mb-10 text-start">
              <h2 className="type-h1 mb-2 text-white">{t.tiers.heading}</h2>
              <p className="text-base text-secondary/90">{t.tiers.subheading}</p>
            </Reveal>
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 flex [&>article]:w-full">
                  <TierCard tier={premiumTier} layout="featured" staggerIndex={0} />
                </div>
                <div className="lg:col-span-5 flex [&>article]:w-full">
                  <TierCard tier={proTier} layout="secondary" staggerIndex={1} />
                </div>
              </div>
              <TierCard tier={payPerRequestTier} layout="strip" staggerIndex={2} />
            </div>
          </div>
        </section>

        <SectionTransition from="emerald" to="footer" variant={2} />
      </div>
    </div>
  );
}
