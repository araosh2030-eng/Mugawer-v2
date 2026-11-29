import { useRef, useState } from 'react';
import { ArrowRight, Info } from 'lucide-react';
import { DEMO_STORE_LISTINGS, type DemoStoreListing } from '../data/demoData';
import { HERO_SLIDES } from '../data/heroSlides';
import { useApp } from '../context/AppContext';
import { SectionTransition } from '../components/SectionTransition';
import { SectionBackdrop } from '../components/SectionBackdrop';
import { ListingCard, ListingDetailModal } from '../components/ListingCard';
import { Link } from '../components/Link';
import { MotionCard, Reveal } from '../components/MotionPrimitives';
import { useSectionSlideOver } from '../lib/sectionReveal';

export function CitizensPage() {
  const { lang, dir, t } = useApp();
  const [activeListing, setActiveListing] = useState<DemoStoreListing | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);

  const sortingIllustration = HERO_SLIDES[4];
  const [cashMethod, walletMethod, pointsMethod] = t.citizensPage.payoutMethods;

  useSectionSlideOver(pageRef, [dir]);

  return (
    <div ref={pageRef} data-slide-stack className="relative w-full overflow-x-clip">
      {/* 1. CITIZENS HERO — Native sticky slide-over layer 1 */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[1]">
        <section className="relative bg-primary dark:bg-emerald-deep text-secondary min-h-[clamp(30rem,76svh,44rem)] flex items-center pt-[clamp(5.25rem,9svh,6.75rem)] pb-[clamp(2rem,4.5svh,3rem)] overflow-hidden">
          <SectionBackdrop theme="leaves" surface="emerald" />
          <div data-slide-stage className="relative z-10 container-fluid origin-center">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <Reveal className="lg:col-span-5 text-start space-y-5">
                <p className="text-sm font-semibold text-accent">
                  {t.citizensPage.breadcrumb}
                </p>
                <h1 className="type-display text-white">{t.citizensPage.headline}</h1>
                <p className="text-base sm:text-lg text-secondary/90 leading-relaxed">
                  {t.citizensPage.subheading}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    to="/register?role=citizen"
                    className="btn-interactive inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-md bg-accent hover:bg-accent-hover text-ink text-base font-bold whitespace-nowrap"
                  >
                    <span>{t.citizensPage.primaryCta}</span>
                    <ArrowRight className="w-4 h-4 icon-directional" aria-hidden="true" />
                  </Link>
                  <Link
                    to="#citizens-workflow"
                    className="btn-interactive inline-flex items-center justify-center py-3.5 px-6 rounded-md border border-secondary/60 hover:bg-emerald-tint text-secondary text-base font-semibold whitespace-nowrap"
                  >
                    {t.citizensPage.secondaryCta}
                  </Link>
                </div>
              </Reveal>

              <Reveal delay={0.08} className="lg:col-span-7">
                <div className="rounded-lg overflow-hidden bg-emerald-deep border border-secondary/25 shadow-[0_18px_48px_rgba(10,66,55,0.42)]">
                  <img
                    src={sortingIllustration.image}
                    alt={sortingIllustration[lang].alt}
                    className="w-full aspect-video object-cover block"
                  />
                </div>
              </Reveal>
            </div>
          </div>
        </section>
      </div>

      {/* 2. WHY HOUSEHOLDS CHOOSE MUGAWER — Native sticky slide-over layer 2 */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[2]">
        <SectionTransition from="emerald" to="cream" variant={0} />
        <section
          aria-labelledby="citizens-why-heading"
          className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-secondary dark:bg-dark-surface text-ink dark:text-secondary overflow-hidden"
        >
          <SectionBackdrop theme="paper" surface="cream" />
          <div data-slide-stage className="relative z-10 container-fluid origin-center">
            <Reveal>
              <h2
                id="citizens-why-heading"
                className="type-h1 mb-10 text-start text-ink dark:text-secondary"
              >
                {t.citizensPage.whyHeading}
              </h2>
            </Reveal>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {t.citizensPage.whyItems.map((item, idx) => (
                <MotionCard
                  key={item.title}
                  as="article"
                  staggerIndex={idx}
                  className="rounded-lg p-6 sm:p-7 bg-white dark:bg-dark-card border border-ink/10 dark:border-secondary/15 text-start"
                >
                  <h3 className="type-h2 mb-2.5 text-ink dark:text-secondary">{item.title}</h3>
                  <p className="text-base text-ink/85 dark:text-secondary/85 leading-relaxed">
                    {item.body}
                  </p>
                </MotionCard>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* 3. 4-STEP PICKUP WORKFLOW — Native sticky slide-over layer 3 */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[3]">
        <SectionTransition from="cream" to="emerald" variant={1} />
        <section
          id="citizens-workflow"
          aria-labelledby="citizens-workflow-heading"
          className="relative scroll-mt-24 py-[clamp(2.25rem,5svh,3.75rem)] bg-primary dark:bg-emerald-deep text-secondary overflow-hidden"
        >
          <SectionBackdrop theme="oil" surface="emerald" />
          <div data-slide-stage className="relative z-10 container-fluid origin-center">
            <Reveal className="max-w-2xl mb-10 text-start">
              <h2 id="citizens-workflow-heading" className="type-h1 mb-3 text-white">
                {t.citizensPage.workflowHeading}
              </h2>
              <p className="text-base text-secondary/90">
                {t.citizensPage.workflowSubheading}
              </p>
            </Reveal>

            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 list-none m-0 p-0">
              {t.citizensPage.steps.map((step, idx) => (
                <MotionCard
                  key={step.num}
                  as="li"
                  staggerIndex={idx}
                  className="rounded-lg p-6 bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/10 dark:border-secondary/15 text-start"
                >
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="num-ltr text-2xl font-bold text-primary dark:text-accent">
                      {step.num}
                    </span>
                    <span className="text-sm font-semibold text-primary dark:text-secondary/85">
                      {step.state}
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold mb-2 text-ink dark:text-secondary">
                    {step.title}
                  </h3>
                  <p className="text-base text-ink/85 dark:text-secondary/85 leading-relaxed">
                    {step.desc}
                  </p>
                </MotionCard>
              ))}
            </ol>
          </div>
        </section>
      </div>

      {/* 4. PAYOUT METHODS & 0.5% COMMISSION DISCLOSURE — Native sticky slide-over layer 4 */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[4]">
        <SectionTransition from="emerald" to="cream" variant={2} />
        <section
          aria-labelledby="citizens-payouts-heading"
          className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-secondary dark:bg-dark-surface text-ink dark:text-secondary overflow-hidden"
        >
          <SectionBackdrop theme="electronics" surface="cream" />
          <div data-slide-stage className="relative z-10 container-fluid origin-center">
            <Reveal className="max-w-2xl mb-10 text-start">
              <h2
                id="citizens-payouts-heading"
                className="type-h1 mb-3 text-ink dark:text-secondary"
              >
                {t.citizensPage.payoutsHeading}
              </h2>
              <p className="text-base text-ink/85 dark:text-secondary/90">
                {t.citizensPage.payoutsSubheading}
              </p>
            </Reveal>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
              {cashMethod && (
                <MotionCard
                  as="article"
                  staggerIndex={0}
                  className="lg:col-span-7 rounded-lg p-7 bg-primary dark:bg-emerald-deep text-secondary text-start"
                >
                  <h3 className="type-h2 mb-2.5 text-accent">{cashMethod.title}</h3>
                  <p className="text-base text-secondary/90 leading-relaxed max-w-xl">
                    {cashMethod.detail}
                  </p>
                </MotionCard>
              )}
              {walletMethod && (
                <MotionCard
                  as="article"
                  staggerIndex={1}
                  className="lg:col-span-5 rounded-lg p-7 bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/12 dark:border-secondary/15 text-start"
                >
                  <h3 className="type-h2 mb-2.5 text-ink dark:text-secondary">
                    {walletMethod.title}
                  </h3>
                  <p className="text-base text-ink/85 dark:text-secondary/85 leading-relaxed">
                    {walletMethod.detail}
                  </p>
                </MotionCard>
              )}
            </div>

            {pointsMethod && (
              <MotionCard
                as="article"
                staggerIndex={2}
                className="rounded-lg p-6 bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/12 dark:border-secondary/15 text-start mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <h3 className="text-lg font-bold text-primary dark:text-accent shrink-0">
                  {pointsMethod.title}
                </h3>
                <p className="text-base text-ink/85 dark:text-secondary/85 leading-relaxed md:max-w-2xl">
                  {pointsMethod.detail}
                </p>
              </MotionCard>
            )}

            <MotionCard
              as="div"
              staggerIndex={3}
              className="rounded-lg p-5 sm:p-6 bg-primary dark:bg-emerald-deep text-secondary flex items-start gap-3 text-start"
            >
              <Info className="w-5 h-5 text-accent shrink-0 mt-1" aria-hidden="true" />
              <p className="text-base leading-relaxed">
                {t.citizensPage.walletDisclosureBox}
              </p>
            </MotionCard>
          </div>
        </section>
      </div>

      {/* 5 & 6. BOTTOM TAIL (EXCHANGE STORE + BOTTOM CITIZEN CTA): STRICT NORMAL FLOW — NEVER OVERLAP EACH OTHER OR FOOTER */}
      <div data-slide-tail="true" className="relative z-[10]">
        <SectionTransition from="cream" to="emerald" variant={0} />
        <section
          data-citizens-section="store"
          aria-labelledby="citizens-store-heading"
          className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-primary dark:bg-emerald-deep text-secondary overflow-hidden"
        >
          <SectionBackdrop theme="leaves" surface="emerald" />
          <div className="relative z-10 container-fluid">
            <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div className="max-w-2xl text-start">
                <p className="text-sm font-semibold text-accent mb-2">
                  {t.storeTeaser.demoNotice}
                </p>
                <h2 id="citizens-store-heading" className="type-h1 mb-3 text-white">
                  {t.storeTeaser.heading}
                </h2>
                <p className="text-base text-secondary/90">{t.storeTeaser.subheading}</p>
              </div>
              <Link
                to="/store-preview"
                className="btn-interactive inline-flex items-center justify-center gap-2 py-3 px-5 rounded-md bg-accent hover:bg-accent-hover text-ink text-base font-bold whitespace-nowrap shrink-0"
              >
                <span>{t.storeTeaser.viewAllCta}</span>
                <ArrowRight className="w-4 h-4 icon-directional" aria-hidden="true" />
              </Link>
            </Reveal>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {DEMO_STORE_LISTINGS.map((listing, idx) => (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                  staggerIndex={idx}
                  onSelect={(item) => setActiveListing(item)}
                />
              ))}
            </div>
          </div>
        </section>

        <SectionTransition from="emerald" to="cream" variant={1} />
        <section
          data-citizens-section="cta"
          className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-secondary dark:bg-dark-surface text-ink dark:text-secondary overflow-hidden"
        >
          <SectionBackdrop theme="paper" surface="cream" />
          <div className="relative z-10 container-narrow">
            <MotionCard
              as="div"
              className="rounded-lg p-7 sm:p-9 bg-white dark:bg-dark-card border border-ink/12 dark:border-secondary/15 flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
            >
              <div className="text-start max-w-xl">
                <h2 className="type-h1 mb-2 text-ink dark:text-secondary">
                  {t.citizensPage.bottomCtaHeading}
                </h2>
                <p className="text-base text-ink/85 dark:text-secondary/85">
                  {t.citizensPage.bottomCtaDesc}
                </p>
              </div>
              <Link
                to="/register?role=citizen"
                className="btn-interactive inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-md bg-accent hover:bg-accent-hover text-ink text-base font-bold whitespace-nowrap shrink-0"
              >
                <span>{t.citizensPage.bottomCtaButton}</span>
                <ArrowRight className="w-4 h-4 icon-directional" aria-hidden="true" />
              </Link>
            </MotionCard>
          </div>
        </section>

        <SectionTransition from="cream" to="footer" variant={2} />
      </div>

      <ListingDetailModal
        listing={activeListing}
        onClose={() => setActiveListing(null)}
      />
    </div>
  );
}
