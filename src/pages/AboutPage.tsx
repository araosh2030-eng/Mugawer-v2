import { useRef } from 'react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from '../components/BrandLogo';
import { SectionTransition } from '../components/SectionTransition';
import { SectionBackdrop } from '../components/SectionBackdrop';
import { Link } from '../components/Link';
import { MotionCard, Reveal } from '../components/MotionPrimitives';
import { useSectionSlideOver } from '../lib/sectionReveal';

export function AboutPage() {
  const { dir, t } = useApp();
  const pageRef = useRef<HTMLDivElement>(null);

  useSectionSlideOver(pageRef, [dir]);

  return (
    <div ref={pageRef} data-slide-stack className="relative w-full overflow-x-clip">
      {/* Header — dark logo directly on emerald, zero tile */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[1]">
        <section className="relative bg-primary dark:bg-emerald-deep text-secondary pt-[clamp(5.5rem,10svh,7rem)] pb-[clamp(2.25rem,5svh,3.5rem)] overflow-hidden">
          <SectionBackdrop theme="leaves" surface="emerald" />
          <div data-slide-stage className="relative z-10 container-fluid grid grid-cols-1 lg:grid-cols-12 gap-10 items-center origin-center">
            <Reveal className="lg:col-span-7 text-start space-y-4">
              <h1 className="type-display text-white">{t.aboutPage.heading}</h1>
              <p className="text-base sm:text-lg text-secondary/90 leading-relaxed max-w-2xl">
                {t.aboutPage.subheading}
              </p>
            </Reveal>
            <Reveal delay={0.08} className="lg:col-span-5 flex justify-center">
              <BrandLogo
                variant="hero-block"
                onDarkSurface={true}
                showWordmark={true}
                showTagline={true}
                wordmarkTone="cream"
              />
            </Reveal>
          </div>
        </section>
      </div>

      {/* Street-interview story */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[2]">
        <SectionTransition from="emerald" to="cream" variant={0} />
        <section className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-secondary dark:bg-dark-surface text-ink dark:text-secondary overflow-hidden">
          <SectionBackdrop theme="paper" surface="cream" />
          <div data-slide-stage className="relative z-10 origin-center">
            <Reveal className="container-narrow text-start space-y-6">
              <h2 className="type-h1 text-ink dark:text-secondary">{t.aboutPage.storyHeading}</h2>
              <div className="space-y-4 text-base leading-relaxed text-ink/85 dark:text-secondary/90">
                {t.aboutPage.storyParagraphs.map((para) => (
                  <p key={para}>{para}</p>
                ))}
              </div>
            </Reveal>
          </div>
        </section>
      </div>

      {/* Five Pillars — editorial numbered split */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[3]">
        <SectionTransition from="cream" to="emerald" variant={1} />
        <section className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-primary dark:bg-emerald-deep text-secondary overflow-hidden">
          <SectionBackdrop theme="oil" surface="emerald" />
          <div data-slide-stage className="relative z-10 container-fluid origin-center">
            <Reveal>
              <h2 className="type-h1 mb-10 text-start text-white">{t.aboutPage.pillarsHeading}</h2>
            </Reveal>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {t.aboutPage.pillars.map((pillar, idx) => (
                <MotionCard
                  key={pillar.title}
                  as="article"
                  staggerIndex={idx}
                  className={`rounded-lg p-6 sm:p-7 bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/10 dark:border-secondary/15 text-start ${
                    idx === 0 ? 'md:col-span-2' : ''
                  }`}
                >
                  <span className="num-ltr block text-sm font-bold text-primary dark:text-accent mb-2">
                    0{idx + 1}
                  </span>
                  <h3 className="text-lg font-semibold mb-2 text-ink dark:text-secondary">
                    {pillar.title}
                  </h3>
                  <p className="text-base text-ink/85 dark:text-secondary/85 leading-relaxed max-w-3xl">
                    {pillar.desc}
                  </p>
                </MotionCard>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Honesty & Privacy — LAST SECTION BEFORE FOOTER: STRICT NORMAL FLOW */}
      <div data-slide-tail="true" className="relative z-[10]">
        <SectionTransition from="emerald" to="cream" variant={2} />
        <section className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-secondary dark:bg-dark-surface text-ink dark:text-secondary overflow-hidden">
          <SectionBackdrop theme="electronics" surface="cream" />
          <div className="relative z-10 container-narrow">
            <MotionCard
              as="div"
              className="rounded-lg p-7 sm:p-9 bg-white dark:bg-dark-card border border-ink/12 dark:border-secondary/15 text-start space-y-4"
            >
              <h2 className="type-h2 text-ink dark:text-secondary">
                {t.aboutPage.privacyHeading}
              </h2>
              <p className="text-base text-ink/85 dark:text-secondary/85 leading-relaxed">
                {t.aboutPage.privacyBody}
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  to="/citizens"
                  className="btn-interactive inline-flex items-center justify-center py-3 px-5 rounded-md bg-accent hover:bg-accent-hover text-ink text-base font-bold"
                >
                  {t.sections.citizens.cta}
                </Link>
                <Link
                  to="/contact"
                  className="btn-interactive inline-flex items-center justify-center py-3 px-5 rounded-md bg-secondary hover:bg-cream-warm dark:bg-emerald-deep dark:hover:bg-emerald-tint text-ink dark:text-secondary text-base font-semibold"
                >
                  {t.footer.contact}
                </Link>
              </div>
            </MotionCard>
          </div>
        </section>

        <SectionTransition from="cream" to="footer" variant={0} />
      </div>
    </div>
  );
}
