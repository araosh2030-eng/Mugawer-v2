import { useEffect, useId, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useApp } from '../context/AppContext';

gsap.registerPlugin(ScrollTrigger);

export type SurfaceTone = 'emerald' | 'cream' | 'footer';

interface SectionTransitionProps {
  from: 'emerald' | 'cream';
  to: SurfaceTone;
  variant?: 0 | 1 | 2;
}

const LIGHT_HEX: Record<SurfaceTone, string> = {
  emerald: '#0F5B4A',
  cream: '#F3EAD8',
  footer: '#0A4237',
};

const DARK_HEX: Record<SurfaceTone, string> = {
  emerald: '#0A4237',
  cream: '#0E4A3D',
  footer: '#0A4237',
};

/**
 * Shared seamless vector transition between every pair of sections (PART 4b + PART 8).
 * - Zero CSS/SVG blur filters or muddy edge glows: clean layered organic vector shapes only.
 * - Multi-layer stepped organic lobes and overlapping circles melt the top color into the bottom color.
 * - Negative margin (-my-[2px]) and overscanned top/bottom anchors eliminate 1px seams at any zoom.
 * - Quiet, clearly visible curved downward arcs & arrows (2.5px stroke, 42–55% palette opacity).
 * - GSAP ScrollTrigger drives direction-aware shape parallax drift and scroll-linked arrow draw
 *   (automatically disabled under prefers-reduced-motion).
 */
export function SectionTransition({
  from,
  to,
  variant = 0,
}: SectionTransitionProps) {
  const { theme, dir } = useApp();
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement>(null);
  const isDark = theme === 'dark';

  const topHex = isDark ? DARK_HEX[from] : LIGHT_HEX[from];
  const bottomHex = isDark ? DARK_HEX[to] : LIGHT_HEX[to];

  // Clean, stepped DESIGN.md palette tones between top and bottom (zero turquoise, zero white in dark)
  const layer1Hex = isDark
    ? '#0F5B4A'
    : from === 'emerald' && to === 'footer'
      ? '#0D4F41'
      : from === 'emerald'
        ? '#1B7360'
        : '#EDE0C8';

  const layer2Hex = isDark
    ? '#14584A'
    : from === 'emerald' && to === 'footer'
      ? '#0A4237'
      : from === 'emerald'
        ? '#EDE0C8'
        : '#1B7360';

  // High-readability yet quiet palette color for curved flow arcs and arrows (42–56% opacity)
  const primaryArrowHex = isDark
    ? '#F3EAD8'
    : from === 'emerald' && to === 'footer'
      ? '#F3EAD8'
      : '#0F5B4A';

  const accentArrowHex = isDark
    ? '#FFD60A'
    : from === 'emerald' && to === 'footer'
      ? '#F3EAD8'
      : from === 'emerald'
        ? '#F3EAD8'
        : '#12352C';

  // Smooth palette-only vertical gradient backdrop (zero blur)
  const gradId = `st-bg-${uid}`;

  // Distinct organic multi-lobe vector contours per variant (overscanned past y=-4 and y=204)
  const topBackLobe =
    variant === 0
      ? 'M-60,-6 L1500,-6 L1500,82 C1320,144 1140,34 920,98 C710,158 510,42 290,110 C150,152 40,104 -60,84 Z'
      : variant === 1
        ? 'M-60,-6 L1500,-6 L1500,104 C1310,40 1100,148 850,86 C620,28 400,144 160,82 C60,56 -10,74 -60,94 Z'
        : 'M-60,-6 L1500,-6 L1500,88 C1260,152 1030,44 770,104 C520,162 280,42 -60,108 Z';

  const topFrontLobe =
    variant === 0
      ? 'M-60,-6 L1500,-6 L1500,52 C1330,106 1160,18 960,68 C760,118 560,24 340,76 C190,112 70,74 -60,58 Z'
      : variant === 1
        ? 'M-60,-6 L1500,-6 L1500,68 C1320,22 1120,108 890,58 C650,12 430,104 195,54 C90,32 10,48 -60,64 Z'
        : 'M-60,-6 L1500,-6 L1500,56 C1280,112 1050,24 810,70 C550,118 310,20 -60,72 Z';

  const bottomBackLobe =
    variant === 0
      ? 'M-60,206 L1500,206 L1500,112 C1280,62 1050,154 810,102 C560,50 320,148 -60,98 Z'
      : variant === 1
        ? 'M-60,206 L1500,206 L1500,96 C1250,152 1010,64 760,118 C500,170 250,74 -60,124 Z'
        : 'M-60,206 L1500,206 L1500,120 C1230,66 980,148 720,98 C460,48 220,144 -60,108 Z';

  const bottomFrontLobe =
    variant === 0
      ? 'M-60,206 L1500,206 L1500,146 C1270,108 1050,178 800,136 C550,94 310,176 -60,138 Z'
      : variant === 1
        ? 'M-60,206 L1500,206 L1500,134 C1260,176 1010,104 750,148 C495,186 245,112 -60,152 Z'
        : 'M-60,206 L1500,206 L1500,150 C1220,106 980,172 720,132 C465,92 225,172 -60,142 Z';

  // Downward-guiding curved flow arrows + gentle sweeping arc
  const primaryArrowPath =
    variant === 1
      ? 'M 648 26 C 622 82, 714 114, 720 168'
      : 'M 792 26 C 818 82, 726 114, 720 168';

  const primaryChevronPath =
    variant === 1
      ? 'M 708 156 L 720 170 L 732 155'
      : 'M 708 155 L 720 170 L 732 156';

  const secondaryArrowPath =
    variant === 0
      ? 'M 1110 38 C 1088 88, 1144 118, 1126 160'
      : variant === 1
        ? 'M 330 38 C 352 88, 296 118, 314 160'
        : 'M 1048 40 C 1026 90, 1082 118, 1066 160';

  const secondaryChevronPath =
    variant === 0
      ? 'M 1115 149 L 1126 162 L 1138 150'
      : variant === 1
        ? 'M 302 150 L 314 162 L 325 149'
        : 'M 1055 149 L 1066 162 L 1078 150';

  const flowArcPath =
    variant === 1
      ? 'M 360 66 C 530 132, 870 68, 1120 128'
      : 'M 290 126 C 540 62, 890 138, 1140 72';

  // GSAP ScrollTrigger living parallax drift & arrow draw (respects reduced motion & RTL)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const dirSign = dir === 'rtl' ? -1 : 1;
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const layerA = el.querySelector<SVGGElement>('[data-st-layer="a"]');
      const layerB = el.querySelector<SVGGElement>('[data-st-layer="b"]');
      const circles = el.querySelector<SVGGElement>('[data-st-layer="circles"]');
      const arrowsGroup = el.querySelector<SVGGElement>('[data-st-arrows="group"]');
      const drawPaths = Array.from(
        el.querySelectorAll<SVGPathElement>('[data-st-draw="true"]')
      );

      // Prepare vector stroke-draw lengths cleanly
      drawPaths.forEach((p) => {
        const len = typeof p.getTotalLength === 'function' ? p.getTotalLength() : 220;
        gsap.set(p, { strokeDasharray: len, strokeDashoffset: len * 0.45 });
      });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: el,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.6,
        },
      });

      if (layerA) {
        tl.fromTo(
          layerA,
          { x: -24 * dirSign, y: -4 },
          { x: 24 * dirSign, y: 6, ease: 'none' },
          0
        );
      }

      if (layerB) {
        tl.fromTo(
          layerB,
          { x: 22 * dirSign, y: 5 },
          { x: -22 * dirSign, y: -5, ease: 'none' },
          0
        );
      }

      if (circles) {
        tl.fromTo(
          circles,
          { x: -16 * dirSign, y: -6 },
          { x: 18 * dirSign, y: 8, ease: 'none' },
          0
        );
      }

      if (arrowsGroup) {
        tl.fromTo(
          arrowsGroup,
          { y: -8, opacity: 0.72 },
          { y: 10, opacity: 1, ease: 'none' },
          0
        );
      }

      if (drawPaths.length > 0) {
        tl.to(
          drawPaths,
          { strokeDashoffset: 0, ease: 'none', stagger: 0.08 },
          0.05
        );
      }
    });

    return () => {
      mm.revert();
    };
  }, [dir, variant]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative w-full h-[108px] sm:h-[188px] overflow-hidden pointer-events-none select-none -my-[2px]"
      style={{ backgroundColor: bottomHex }}
    >
      <svg
        viewBox="0 0 1440 200"
        preserveAspectRatio="none"
        className={`w-full h-full block ${dir === 'rtl' ? 'scale-x-[-1]' : ''}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={topHex} />
            <stop offset="100%" stopColor={bottomHex} />
          </linearGradient>
        </defs>

        {/* Clean gradient foundation */}
        <rect x="-20" y="-4" width="1480" height="208" fill={`url(#${gradId})`} />

        {/* Layer 1: Wide background organic lobes stepping gently out of topHex */}
        <g data-st-layer="a">
          <path d={topBackLobe} fill={layer1Hex} fillOpacity={isDark ? '0.52' : '0.42'} />
          <path d={bottomBackLobe} fill={layer2Hex} fillOpacity={isDark ? '0.46' : '0.48'} />
        </g>

        {/* Layer 2: Overlapping rounded organic circles of varied sizes (zero blur, soft low-contrast overlaps) */}
        <g data-st-layer="circles">
          <ellipse
            cx={variant === 1 ? '260' : '190'}
            cy="92"
            rx="210"
            ry="58"
            fill={layer1Hex}
            fillOpacity={isDark ? '0.42' : '0.34'}
          />
          <ellipse
            cx={variant === 2 ? '680' : '560'}
            cy="108"
            rx="250"
            ry="62"
            fill={layer2Hex}
            fillOpacity={isDark ? '0.48' : '0.44'}
          />
          <ellipse
            cx={variant === 0 ? '990' : '1060'}
            cy="94"
            rx="220"
            ry="56"
            fill={layer1Hex}
            fillOpacity={isDark ? '0.38' : '0.30'}
          />
          <ellipse
            cx={variant === 1 ? '1260' : '1310'}
            cy="118"
            rx="190"
            ry="54"
            fill={bottomHex}
            fillOpacity="0.52"
          />
          <ellipse
            cx={variant === 0 ? '390' : '820'}
            cy="126"
            rx="230"
            ry="52"
            fill={bottomHex}
            fillOpacity="0.48"
          />
        </g>

        {/* Layer 3: Sculpted foreground organic anchor lobes seamlessly matching topHex & bottomHex */}
        <g data-st-layer="b">
          <path d={topFrontLobe} fill={topHex} />
          <path d={bottomFrontLobe} fill={bottomHex} />
        </g>

        {/* Edge overscan strips ensuring 0px sub-pixel hairline seam at top & bottom */}
        <rect x="-20" y="-4" width="1480" height="8" fill={topHex} />
        <rect x="-20" y="196" width="1480" height="8" fill={bottomHex} />

        {/* Quiet, clearly visible curved flow arc & downward arrows (2.5px stroke, 42–55% opacity) */}
        <g
          data-st-arrows="group"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            data-st-draw="true"
            d={flowArcPath}
            stroke={accentArrowHex}
            strokeWidth="2"
            strokeOpacity={isDark ? '0.38' : '0.42'}
            strokeDasharray="6 8"
          />
          <path
            data-st-draw="true"
            d={primaryArrowPath}
            stroke={primaryArrowHex}
            strokeWidth="2.5"
            strokeOpacity={isDark ? '0.52' : '0.54'}
          />
          <path
            d={primaryChevronPath}
            stroke={primaryArrowHex}
            strokeWidth="2.5"
            strokeOpacity={isDark ? '0.52' : '0.54'}
          />
          <path
            data-st-draw="true"
            d={secondaryArrowPath}
            stroke={accentArrowHex}
            strokeWidth="2.25"
            strokeOpacity={isDark ? '0.44' : '0.48'}
          />
          <path
            d={secondaryChevronPath}
            stroke={accentArrowHex}
            strokeWidth="2.25"
            strokeOpacity={isDark ? '0.44' : '0.48'}
          />
        </g>
      </svg>
    </div>
  );
}
