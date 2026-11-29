import { useRef, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import {
  DEMO_STORE_LISTINGS,
  RESTAURANT_TIERS,
  type DemoStoreListing,
} from '../data/demoData';
import { HERO_SLIDES } from '../data/heroSlides';
import { useApp } from '../context/AppContext';
import { HeroCarousel } from '../components/HeroCarousel';
import { SectionCard } from '../components/SectionCard';
import { SectionTransition } from '../components/SectionTransition';
import { SectionBackdrop } from '../components/SectionBackdrop';
import { TierCard } from '../components/TierCard';
import { ListingCard, ListingDetailModal } from '../components/ListingCard';
import { Link } from '../components/Link';
import { MotionCard, Reveal } from '../components/MotionPrimitives';
import { useSectionSlideOver } from '../lib/sectionReveal';

export function HomePage() {
  const { lang, dir, t } = useApp();
  const [activeListing, setActiveListing] = useState<DemoStoreListing | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);

  const premiumTier = RESTAURANT_TIERS.find((tier) => tier.id === 'premium') ?? RESTAURANT_TIERS[1];
  const proTier = RESTAURANT_TIERS.find((tier) => tier.id === 'pro') ?? RESTAURANT_TIERS[2];
  const payPerRequestTier =
    RESTAURANT_TIERS.find((tier) => tier.id === 'pay_per_request') ?? RESTAURANT_TIERS[0];
  const riderIllustration = HERO_SLIDES[1];

  useSectionSlideOver(pageRef, [dir]);

  return (
    <div ref={pageRef} data-slide-stack className="relative w-full overflow-x-clip">
      {/* 1. HERO (Emerald 60% dominant surface — native sticky slide-over layer 1) */}
      <div data-slide-layer="hero" className="slide-sticky-layer relative z-[1]">
        <section className="relative bg-primary dark:bg-emerald-deep text-secondary min-h-[clamp(32rem,82svh,48rem)] flex items-center pt-[clamp(5.25rem,9svh,6.75rem)] pb-[clamp(2rem,4.5svh,3rem)] overflow-hidden">
          <SectionBackdrop theme="leaves" surface="emerald" />
          <div
            data-slide-stage
            data-hero-stage
            className="relative z-10 container-fluid origin-center"
          >
            {/* Quiet honesty banner above hero content */}
            <p className="text-sm font-medium text-secondary/85 mb-6 text-start">
              {t.common.demoBanner}
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Hero Copy (6 cols) */}
              <div data-hero-copy className="lg:col-span-6 text-start space-y-6">
                <h1 data-testid="landing-hero-headline" className="font-poster type-poster text-white">
                  {t.hero.headline}
                </h1>
                <p data-testid="landing-hero-tagline" className="font-accent type-accent text-accent">
                  {t.common.tagline}
                </p>
                <p className="font-ui text-base sm:text-lg text-secondary/90 max-w-xl leading-relaxed">
                  {t.hero.subheadline}
                </p>

                {/* Primary (Canary) + Secondary (Cream outline -> Explore other sections via Lenis) CTAs */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    to="/citizens"
                    className="btn-interactive font-ui inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-md bg-accent hover:bg-accent-hover text-ink text-base font-semibold whitespace-nowrap"
                  >
                    <span>{t.hero.primaryCta}</span>
                    <ArrowRight className="w-4 h-4 icon-directional shrink-0" aria-hidden="true" />
                  </Link>
                  <Link
                    to="#sections"
                    className="btn-interactive font-ui inline-flex items-center justify-center py-3.5 px-6 rounded-md border border-secondary/60 hover:bg-emerald-tint text-secondary text-base font-semibold whitespace-nowrap"
                  >
                    {t.hero.secondaryCta}
                  </Link>
                </div>

                {/* Concrete product facts */}
                <ul className="space-y-2.5 pt-2 list-none m-0 p-0">
                  {t.hero.trustPoints.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-base text-secondary/90">
                      <Check className="w-4 h-4 text-accent shrink-0 mt-1.5" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 5-Slide Illustrated Carousel (6 cols) */}
              <div data-hero-visual className="lg:col-span-6">
                <HeroCarousel />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 2. THREE AUDIENCE SECTIONS — native sticky slide-over layer 2 */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[2]">
        <SectionTransition from="emerald" to="cream" variant={0} />
        <section
          id="sections"
          aria-labelledby="sections-heading"
          className="relative scroll-mt-24 py-[clamp(2.25rem,5svh,3.75rem)] bg-secondary dark:bg-dark-surface text-ink dark:text-secondary overflow-hidden"
        >
          <SectionBackdrop theme="paper" surface="cream" />
          <div data-slide-stage className="relative z-10 container-fluid origin-center">
            <Reveal className="max-w-2xl mb-10 text-start">
              <h2 id="sections-heading" className="font-poster type-poster-banner mb-3 text-ink dark:text-secondary">
                {t.sections.heading}
              </h2>
              <p className="font-ui text-base text-ink/85 dark:text-secondary/90">
                {t.sections.subheading}
              </p>
            </Reveal>

            <div
              data-gsap-cascade="sections"
              className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6 items-stretch"
            >
              <SectionCard
                reveal="gsap"
                staggerIndex={0}
                title={t.sections.citizens.title}
                audience={t.sections.citizens.audience}
                description={t.sections.citizens.description}
                highlights={t.sections.citizens.highlights}
                ctaLabel={t.sections.citizens.cta}
                href="/citizens"
                statusLabel={t.sections.citizens.statusLabel}
              />
              <SectionCard
                reveal="gsap"
                staggerIndex={1}
                title={t.sections.restaurants.title}
                audience={t.sections.restaurants.audience}
                description={t.sections.restaurants.description}
                highlights={t.sections.restaurants.highlights}
                ctaLabel={t.sections.restaurants.cta}
                href="/register?role=business"
                statusLabel={t.sections.restaurants.statusLabel}
              />
              <SectionCard
                reveal="gsap"
                staggerIndex={2}
                title={t.sections.collectors.title}
                audience={t.sections.collectors.audience}
                description={t.sections.collectors.description}
                highlights={t.sections.collectors.highlights}
                ctaLabel={t.sections.collectors.cta}
                href="/register?role=collector"
                statusLabel={t.sections.collectors.statusLabel}
              />
            </div>
          </div>
        </section>
      </div>

      {/* 3. "HOW TO REGISTER" — native sticky slide-over layer 3 */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[3]">
        <SectionTransition from="cream" to="emerald" variant={1} />
        <section
          aria-labelledby="login-as-heading"
          className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-primary dark:bg-emerald-deep text-secondary overflow-hidden"
        >
          <SectionBackdrop theme="oil" surface="emerald" />
          <div data-slide-stage className="relative z-10 container-fluid origin-center">
            <Reveal className="max-w-2xl mb-10 text-start">
              <h2 id="login-as-heading" className="font-poster type-poster-banner mb-3 text-white">
                {t.loginAsWhat.heading}
              </h2>
              <p className="font-ui text-base text-secondary/90 leading-relaxed">
                {t.loginAsWhat.subheading}
              </p>
            </Reveal>

            <div
              data-gsap-cascade="register"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
            >
              {/* Reading-start column (right in AR, left in EN): 3 equal stacked account cards */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                {t.loginAsWhat.items.map((item, idx) => (
                  <MotionCard
                    key={item.roleKey}
                    as="article"
                    reveal="gsap"
                    staggerIndex={idx}
                    className="rounded-lg p-6 bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/10 dark:border-secondary/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-start"
                  >
                    <div className="space-y-1.5 max-w-lg">
                      <h3 className="font-heading type-h2 text-ink dark:text-secondary">{item.title}</h3>
                      <p className="font-ui text-base text-ink/85 dark:text-secondary/85 leading-relaxed">
                        {item.fitFor}
                      </p>
                      <p className="font-ui text-sm font-semibold text-primary dark:text-accent">
                        {item.whatYouGet}
                      </p>
                    </div>
                    <Link
                      to={`/register?role=${item.roleKey}`}
                      className="btn-interactive font-ui inline-flex items-center justify-center gap-2 py-3 px-5 rounded-md bg-secondary hover:bg-cream-warm dark:bg-emerald-deep dark:hover:bg-emerald-tint text-ink dark:text-secondary text-sm font-semibold whitespace-nowrap shrink-0"
                    >
                      <span>{item.cta}</span>
                      <ArrowRight className="w-4 h-4 icon-directional" aria-hidden="true" />
                    </Link>
                  </MotionCard>
                ))}
              </div>

              {/* Opposite column (left in AR, right in EN): tuk-tuk / cart card alone, stretched to match stack height */}
              <div className="lg:col-span-5 flex">
                <MotionCard
                  as="article"
                  reveal="gsap"
                  staggerIndex={3}
                  className="w-full rounded-lg p-6 sm:p-7 bg-secondary dark:bg-dark-surface text-ink dark:text-secondary border border-ink/10 dark:border-secondary/15 flex flex-col justify-between gap-6 text-start"
                >
                  <div className="space-y-4">
                    <div className="rounded-md overflow-hidden bg-emerald-deep border border-ink/10 dark:border-secondary/20">
                      <img
                        src={riderIllustration.image}
                        alt={riderIllustration[lang].alt}
                        loading="lazy"
                        className="w-full aspect-video object-cover block"
                      />
                    </div>
                    <h3 className="font-heading type-h2 text-ink dark:text-secondary">
                      {t.loginAsWhat.riderBannerTitle}
                    </h3>
                    <p className="font-ui text-base text-ink/85 dark:text-secondary/90 leading-relaxed">
                      {t.loginAsWhat.riderBannerDesc}
                    </p>
                  </div>

                  <div>
                    <Link
                      to="/apply-rider"
                      className="btn-interactive font-ui w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-md bg-accent hover:bg-accent-hover text-ink text-base font-semibold whitespace-nowrap"
                    >
                      <span>{t.loginAsWhat.riderBannerCta}</span>
                      <ArrowRight className="w-4 h-4 icon-directional" aria-hidden="true" />
                    </Link>
                  </div>
                </MotionCard>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 4. RESTAURANT & SHOP SUBSCRIPTION TIERS — native sticky slide-over layer 4 */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[4]">
        <SectionTransition from="emerald" to="cream" variant={2} />
        <section
          id="subscriptions"
          aria-labelledby="tiers-heading"
          className="relative scroll-mt-24 py-[clamp(2.25rem,5svh,3.75rem)] bg-secondary dark:bg-dark-surface text-ink dark:text-secondary overflow-hidden"
        >
          <SectionBackdrop theme="electronics" surface="cream" />
          <div data-slide-stage className="relative z-10 container-fluid origin-center">
            <Reveal className="max-w-2xl mb-10 text-start">
              <h2 id="tiers-heading" className="font-poster type-poster-banner mb-3 text-ink dark:text-secondary">
                {t.tiers.heading}
              </h2>
              <p className="font-ui text-base text-ink/85 dark:text-secondary/90 mb-2">
                {t.tiers.subheading}
              </p>
              <p className="font-ui text-sm font-semibold text-primary dark:text-accent">
                {t.tiers.note}
              </p>
            </Reveal>

            <div data-gsap-cascade="tiers" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 flex [&>article]:w-full">
                  <TierCard tier={premiumTier} layout="featured" reveal="gsap" staggerIndex={0} />
                </div>
                <div className="lg:col-span-5 flex [&>article]:w-full">
                  <TierCard tier={proTier} layout="secondary" reveal="gsap" staggerIndex={1} />
                </div>
              </div>
              <TierCard tier={payPerRequestTier} layout="strip" reveal="gsap" staggerIndex={2} />
            </div>
          </div>
        </section>
      </div>

      {/* 5. EXCHANGE STORE MINI PREVIEW — LAST SECTION BEFORE FOOTER: STRICT NORMAL FLOW */}
      <div data-slide-tail="true" className="relative z-[10]">
        <SectionTransition from="cream" to="emerald" variant={0} />
        <section
          aria-labelledby="store-teaser-heading"
          className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-primary dark:bg-emerald-deep text-secondary overflow-hidden"
        >
          <SectionBackdrop theme="leaves" surface="emerald" />
          <div className="relative z-10 container-fluid">
            <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div className="max-w-2xl text-start">
                <p className="font-ui text-sm font-semibold text-accent mb-2">
                  {t.storeTeaser.demoNotice}
                </p>
                <h2 id="store-teaser-heading" className="font-poster type-poster-banner mb-3 text-white">
                  {t.storeTeaser.heading}
                </h2>
                <p className="font-ui text-base text-secondary/90">{t.storeTeaser.subheading}</p>
              </div>
              <Link
                to="/store-preview"
                className="btn-interactive font-ui inline-flex items-center justify-center gap-2 py-3 px-5 rounded-md bg-accent hover:bg-accent-hover text-ink text-base font-semibold whitespace-nowrap shrink-0"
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

        <SectionTransition from="emerald" to="footer" variant={1} />
      </div>

      <ListingDetailModal
        listing={activeListing}
        onClose={() => setActiveListing(null)}
      />
    </div>
  );
}
