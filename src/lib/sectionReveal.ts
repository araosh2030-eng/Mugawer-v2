import { useEffect, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { computeStickyTop } from './cardFloat';
export { computeCardFloatTiming, computeStickyTop, type CardFloatTiming } from './cardFloat';

gsap.registerPlugin(ScrollTrigger);

/**
 * Coordinates silky, RTL-safe section slide-over reveals across all layers marked
 * with `data-slide-layer` inside a `[data-slide-stack]` wrapper.
 *
 * Uses native CSS `position: sticky` (`.slide-sticky-layer`) with dynamic
 * `--slide-sticky-top` offsets instead of GSAP `pin: true` (`position: fixed`).
 * This completely eliminates:
 *  - Arabic RTL horizontal jump/slip on first scroll,
 *  - pin-entry/exit snap stutter,
 *  - tall-section cutoff on shorter screens (1366x768, 1024x768),
 *  - overlap over normal-flow tail sections and the footer.
 */
export function useSectionSlideOver(
  containerRef: RefObject<HTMLElement | null>,
  deps: ReadonlyArray<unknown> = []
) {
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();

    // Desktop & Tablet (>= 768px): native CSS sticky layers + smooth scrubbed GPU hand-off
    mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      const layers = Array.from(root.querySelectorAll<HTMLElement>('[data-slide-layer]'));
      const cleanups: Array<() => void> = [];

      const updateStickyOffsets = () => {
        const vh = window.innerHeight;
        layers.forEach((layer) => {
          const topOffset = computeStickyTop(layer.offsetHeight, vh);
          layer.style.setProperty('--slide-sticky-top', `${topOffset}px`);
        });
      };

      updateStickyOffsets();

      let ro: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(() => {
          updateStickyOffsets();
        });
        layers.forEach((layer) => ro?.observe(layer));
      }

      const onResize = () => {
        updateStickyOffsets();
        ScrollTrigger.refresh();
      };
      window.addEventListener('resize', onResize, { passive: true });

      layers.forEach((layer) => {
        const isHero = layer.getAttribute('data-slide-layer') === 'hero';
        const stage = layer.querySelector<HTMLElement>('[data-slide-stage]');
        const heroCopy = isHero ? layer.querySelector<HTMLElement>('[data-hero-copy]') : null;
        const heroVisual = isHero ? layer.querySelector<HTMLElement>('[data-hero-visual]') : null;
        const nextEl = layer.nextElementSibling as HTMLElement | null;

        if (!nextEl || !stage) return;

        const animatedEls = [stage, heroCopy, heroVisual].filter(Boolean) as HTMLElement[];
        const setWillChange = (active: boolean) => {
          animatedEls.forEach((el) => {
            el.style.willChange = active ? 'transform, opacity' : 'auto';
          });
        };

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: nextEl,
            start: 'top bottom',
            end: 'top top',
            scrub: 0.45,
            invalidateOnRefresh: true,
            onToggle: (self) => setWillChange(self.isActive),
          },
        });

        tl.fromTo(
          stage,
          { scale: 1, opacity: 1, yPercent: 0 },
          {
            scale: isHero ? 0.94 : 0.96,
            opacity: isHero ? 0.56 : 0.68,
            yPercent: isHero ? 3 : 2,
            ease: 'none',
          },
          0
        );

        // Subtle desktop-only hero depth parallax as Section 2 rises smoothly
        if (isHero && window.innerWidth >= 1024) {
          if (heroCopy) {
            tl.fromTo(heroCopy, { yPercent: 0 }, { yPercent: -4, ease: 'none' }, 0);
          }
          if (heroVisual) {
            tl.fromTo(heroVisual, { yPercent: 0 }, { yPercent: 6, ease: 'none' }, 0);
          }
        }

        cleanups.push(() => setWillChange(false));
      });

      return () => {
        window.removeEventListener('resize', onResize);
        ro?.disconnect();
        layers.forEach((layer) => layer.style.removeProperty('--slide-sticky-top'));
        cleanups.forEach((fn) => fn());
      };
    });

    // Mobile (< 768px): lightweight GPU-only hand-off with zero sticky pinning
    mm.add('(max-width: 767px) and (prefers-reduced-motion: no-preference)', () => {
      const layers = Array.from(root.querySelectorAll<HTMLElement>('[data-slide-layer]'));
      layers.forEach((layer) => {
        const stage = layer.querySelector<HTMLElement>('[data-slide-stage]');
        const nextEl = layer.nextElementSibling as HTMLElement | null;
        if (!stage || !nextEl) return;

        gsap.fromTo(
          stage,
          { scale: 1, opacity: 1, y: 0 },
          {
            scale: 0.98,
            opacity: 0.82,
            y: 10,
            ease: 'none',
            scrollTrigger: {
              trigger: nextEl,
              start: 'top 92%',
              end: 'top 25%',
              scrub: 0.45,
              invalidateOnRefresh: true,
            },
          }
        );
      });
    });

    // Soft, gentle GSAP Card Cascades (GPU transform + opacity only, 0.72s glide-in)
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const cascadeGroups = Array.from(
        root.querySelectorAll<HTMLElement>('[data-gsap-cascade]')
      );

      cascadeGroups.forEach((group) => {
        const cards = Array.from(group.querySelectorAll<HTMLElement>('[data-gsap-card="true"]'));
        if (cards.length === 0) return;

        gsap.set(cards, { opacity: 0, y: 16 });

        ScrollTrigger.create({
          trigger: group,
          start: 'top 92%',
          once: true,
          onEnter: () => {
            gsap.to(cards, {
              opacity: 1,
              y: 0,
              duration: 0.72,
              stagger: 0.09,
              ease: 'power2.out',
              clearProps: 'transform,opacity,willChange',
            });
          },
        });
      });
    });

    return () => {
      mm.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
