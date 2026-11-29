import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { HERO_SLIDES } from '../data/heroSlides';
import { useApp } from '../context/AppContext';

export function HeroCarousel() {
  const { lang, dir, t } = useApp();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isPausedByInteraction, setIsPausedByInteraction] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const touchStartX = useRef<number | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mql.matches);
    sync();
    mql.addEventListener('change', sync);
    return () => mql.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!isPlaying || isPausedByInteraction || reducedMotion) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5000);

    return () => window.clearInterval(timer);
  }, [isPlaying, isPausedByInteraction, reducedMotion]);

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsPausedByInteraction(true);
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartX.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartX.current = null;
    setIsPausedByInteraction(false);

    if (startX === null || endX === null) return;
    const deltaX = endX - startX;
    if (Math.abs(deltaX) < 36) return;

    if (dir === 'rtl') {
      if (deltaX > 0) goNext();
      else goPrev();
    } else {
      if (deltaX < 0) goNext();
      else goPrev();
    }
  };

  const handleDotKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = dir === 'rtl'
        ? (index - 1 + HERO_SLIDES.length) % HERO_SLIDES.length
        : (index + 1) % HERO_SLIDES.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = dir === 'rtl'
        ? (index + 1) % HERO_SLIDES.length
        : (index - 1 + HERO_SLIDES.length) % HERO_SLIDES.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = HERO_SLIDES.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      setActiveIndex(nextIdx);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const currentSlide = HERO_SLIDES[activeIndex];
  const caption = currentSlide[lang].caption;

  return (
    <div
      className="relative w-full max-w-[calc(54svh*16/9)] mx-auto"
      role="region"
      aria-roledescription="carousel"
      aria-label={lang === 'ar' ? 'عرض مصوّر لمنصة مُجاور' : 'Mugawer illustrated showcase'}
      onMouseEnter={() => setIsPausedByInteraction(true)}
      onMouseLeave={() => setIsPausedByInteraction(false)}
    >
      {/* 16:9 Stage with 5 uploaded slides */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="animate-levitate relative w-full aspect-video rounded-lg overflow-hidden bg-[#0A4237] border border-[#F3EAD8]/25 shadow-[0_18px_48px_rgba(10,66,55,0.42)] select-none"
      >
        {HERO_SLIDES.map((slide, index) => {
          const isCurrent = index === activeIndex;
          const isFailed = failedImages[slide.id];
          return (
            <div
              key={slide.id}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 transition-opacity duration-500 ease-out ${
                isCurrent ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              {isFailed ? (
                <div className="w-full h-full bg-[#F3EAD8] text-[#12352C] flex items-center justify-center p-8 text-center">
                  <p className="font-semibold text-base max-w-md">{slide[lang].caption}</p>
                </div>
              ) : (
                <img
                  src={slide.image}
                  alt={slide[lang].alt}
                  loading={index === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  onError={() => setFailedImages((prev) => ({ ...prev, [slide.id]: true }))}
                  className="w-full h-full object-cover"
                  draggable={false}
                />
              )}
            </div>
          );
        })}

        {/* Compact high-contrast caption pill/box using brand palette only */}
        <div className="absolute inset-x-3 bottom-3 z-20 flex items-end justify-between gap-2.5 pointer-events-none">
          <div className="bg-[#0A4237]/95 text-[#F3EAD8] border border-[#F3EAD8]/30 rounded-[14px] px-3.5 py-2 shadow-[0_8px_22px_rgba(10,66,55,0.45)] max-w-[calc(100%-4.75rem)]">
            <p className="text-xs sm:text-sm font-semibold leading-snug text-start">
              {caption}
            </p>
          </div>
          <span className="num-ltr bg-[#0A4237]/95 text-[#FFD60A] border border-[#F3EAD8]/30 rounded-[14px] px-2.5 py-1.5 text-xs font-bold shrink-0 shadow-[0_6px_18px_rgba(10,66,55,0.4)]">
            {activeIndex + 1} / {HERO_SLIDES.length}
          </span>
        </div>
      </div>

      {/* Carousel Controls Below Frame */}
      <div className="mt-4 flex items-center justify-between gap-4">
        <div
          className="flex items-center gap-2"
          role="tablist"
          aria-label={t.hero.slideCounterLabel}
        >
          {HERO_SLIDES.map((slide, index) => {
            const selected = index === activeIndex;
            return (
              <button
                key={slide.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                tabIndex={selected ? 0 : -1}
                aria-selected={selected}
                aria-label={`${t.hero.slideCounterLabel} ${index + 1}: ${slide[lang].caption}`}
                onClick={() => setActiveIndex(index)}
                onKeyDown={(e) => handleDotKeyDown(e, index)}
                className={`h-2.5 rounded-[999px] transition-all duration-200 cursor-pointer ${
                  selected
                    ? 'w-8 bg-[#FFD60A]'
                    : 'w-2.5 bg-[#F3EAD8]/50 hover:bg-[#F3EAD8]/80'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {!reducedMotion && (
            <button
              type="button"
              onClick={() => setIsPlaying((prev) => !prev)}
              aria-label={isPlaying ? t.common.pause : t.common.play}
              aria-pressed={!isPlaying}
              className="btn-interactive h-9 w-9 rounded-capsule bg-emerald-deep/80 hover:bg-emerald-tint text-secondary border border-secondary/20 inline-flex items-center justify-center cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={goPrev}
            aria-label={t.common.prev}
            className="btn-interactive h-9 w-9 rounded-capsule bg-emerald-deep/80 hover:bg-emerald-tint text-secondary border border-secondary/20 inline-flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 icon-directional" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label={t.common.next}
            className="btn-interactive h-9 w-9 rounded-capsule bg-emerald-deep/80 hover:bg-emerald-tint text-secondary border border-secondary/20 inline-flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 icon-directional" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
