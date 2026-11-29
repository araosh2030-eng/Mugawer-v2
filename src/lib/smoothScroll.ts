import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

let lenisInstance: Lenis | null = null;
let tickerCallback: ((time: number) => void) | null = null;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Computes the true static document Y-position of an element even when it sits
 * inside a `position: sticky` slide-over layer, so anchor links always land
 * accurately regardless of current scroll position or RTL direction.
 */
function getStaticDocumentTop(el: HTMLElement): number {
  const stickyLayer = el.closest<HTMLElement>('[data-slide-layer]');
  if (stickyLayer && stickyLayer.parentElement) {
    const stack = stickyLayer.parentElement;
    const stackTop = stack.getBoundingClientRect().top + window.scrollY;
    let offsetInStack = 0;
    let sibling = stack.firstElementChild as HTMLElement | null;
    while (sibling && sibling !== stickyLayer) {
      offsetInStack += sibling.offsetHeight;
      sibling = sibling.nextElementSibling as HTMLElement | null;
    }
    const offsetInLayer =
      el.getBoundingClientRect().top - stickyLayer.getBoundingClientRect().top;
    return Math.max(0, Math.round(stackTop + offsetInStack + offsetInLayer));
  }

  return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY));
}

export function initSmoothScroll(): () => void {
  if (typeof window === 'undefined') return () => {};

  const mql = window.matchMedia('(prefers-reduced-motion: reduce)');

  const destroy = () => {
    if (tickerCallback) {
      gsap.ticker.remove(tickerCallback);
      tickerCallback = null;
    }
    if (lenisInstance) {
      lenisInstance.destroy();
      lenisInstance = null;
    }
  };

  const setup = () => {
    destroy();
    if (mql.matches) {
      ScrollTrigger.refresh();
      return;
    }

    const lenis = new Lenis({
      lerp: 0.085,
      wheelMultiplier: 0.95,
      smoothWheel: true,
      syncTouch: false,
    });

    lenisInstance = lenis;
    lenis.on('scroll', ScrollTrigger.update);

    tickerCallback = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);
  };

  setup();
  mql.addEventListener('change', setup);

  return () => {
    mql.removeEventListener('change', setup);
    destroy();
  };
}

export function scrollToTarget(
  target: string | number | HTMLElement,
  options?: { immediate?: boolean; offset?: number }
): void {
  if (typeof window === 'undefined') return;
  const reduced = prefersReducedMotion();
  const immediate = Boolean(options?.immediate || reduced);
  const offset = options?.offset ?? -80;

  let resolvedY: number | null = null;
  if (typeof target === 'number') {
    resolvedY = target;
  } else {
    const el =
      typeof target === 'string'
        ? document.getElementById(target.replace(/^#/, '')) ??
          (document.querySelector(target) as HTMLElement | null)
        : target;
    if (el) {
      resolvedY = Math.max(0, getStaticDocumentTop(el) + offset);
    }
  }

  if (resolvedY === null) return;

  if (lenisInstance && !reduced) {
    lenisInstance.scrollTo(resolvedY, { immediate });
    return;
  }

  window.scrollTo({ top: resolvedY, left: 0, behavior: immediate ? 'auto' : 'smooth' });
}

export function refreshScrollTriggers(): void {
  if (typeof window === 'undefined') return;
  window.requestAnimationFrame(() => {
    ScrollTrigger.refresh();
  });
}
