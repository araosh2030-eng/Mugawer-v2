import React, { useEffect, useState } from 'react';

type MotifKind =
  | 'paper-sheet'
  | 'cardboard-box'
  | 'oil-bottle'
  | 'oil-tin'
  | 'wood-plank'
  | 'wood-crate';

interface BackdropPiece {
  id: string;
  kind: MotifKind;
  /** Desktop & mobile fixed viewport positioning */
  positionClass: string;
  /** Width in px (rendered via responsive Tailwind sizing, 90px–220px) */
  sizeClass: string;
  /** Base tilt between -12deg and +12deg */
  baseRotateDeg: number;
  /** Drift animation variant class */
  driftClass: string;
  /** Unique duration between 24s and 40s */
  durationSec: number;
  /** Negative delay so motion starts mid-cycle smoothly */
  delaySec: number;
  /** Show on mobile (exact 4 pieces: 2 paper/cardboard, 1 oil, 1 wood) */
  mobileVisible: boolean;
}

/**
 * 8 drawn flat SVG pieces for desktop:
 * - 3 Paper & cardboard (2 sheets, 1 box)
 * - 3 Used cooking oil (2 bottles, 1 tin)
 * - 2 Old wood (1 plank, 1 crate)
 * Mobile (390x844) shows 4 pieces (2 paper/cardboard, 1 oil, 1 wood) and hides the other 4 via CSS.
 */
const BACKDROP_PIECES: readonly BackdropPiece[] = [
  // 1. Paper sheet — top-left edge (visible on mobile + desktop)
  {
    id: 'paper-sheet-tl',
    kind: 'paper-sheet',
    positionClass: 'top-[8.5%] -left-[3%] md:top-[9%] md:left-[2%]',
    sizeClass: 'w-[96px] md:w-[152px]',
    baseRotateDeg: -9,
    driftClass: 'biz-float-a',
    durationSec: 28,
    delaySec: -4,
    mobileVisible: true,
  },
  // 2. Used cooking oil bottle — top-right edge (visible on mobile + desktop)
  {
    id: 'oil-bottle-tr',
    kind: 'oil-bottle',
    positionClass: 'top-[25%] -right-[2.5%] md:top-[12%] md:right-[2.5%]',
    sizeClass: 'w-[92px] md:w-[144px]',
    baseRotateDeg: 10,
    driftClass: 'biz-float-b',
    durationSec: 32,
    delaySec: -9,
    mobileVisible: true,
  },
  // 3. Cardboard box — mid-right gutter (desktop + mobile)
  {
    id: 'cardboard-box-mr',
    kind: 'cardboard-box',
    positionClass: 'top-[56%] -left-[3.5%] md:left-auto md:top-[47%] md:right-[1.8%]',
    sizeClass: 'w-[106px] md:w-[178px]',
    baseRotateDeg: -7,
    driftClass: 'biz-float-c',
    durationSec: 35,
    delaySec: -14,
    mobileVisible: true,
  },
  // 4. Wood crate — lower edge (visible on mobile + desktop)
  {
    id: 'wood-crate-bl',
    kind: 'wood-crate',
    positionClass: 'bottom-[11%] -right-[3%] md:right-auto md:left-[2.2%]',
    sizeClass: 'w-[112px] md:w-[184px]',
    baseRotateDeg: 8,
    driftClass: 'biz-float-d',
    durationSec: 37,
    delaySec: -11,
    mobileVisible: true,
  },
  // 5. Oil tin — mid-left gutter (desktop only)
  {
    id: 'oil-tin-ml',
    kind: 'oil-tin',
    positionClass: 'top-[41%] left-[1.5%]',
    sizeClass: 'w-[146px]',
    baseRotateDeg: 11,
    driftClass: 'biz-float-b',
    durationSec: 26,
    delaySec: -7,
    mobileVisible: false,
  },
  // 6. Wood plank — lower-right edge (desktop only)
  {
    id: 'wood-plank-br',
    kind: 'wood-plank',
    positionClass: 'bottom-[13%] right-[2.2%]',
    sizeClass: 'w-[196px]',
    baseRotateDeg: -11,
    driftClass: 'biz-float-a',
    durationSec: 39,
    delaySec: -18,
    mobileVisible: false,
  },
  // 7. Paper sheet — lower-center-left open canvas (desktop only)
  {
    id: 'paper-sheet-bc',
    kind: 'paper-sheet',
    positionClass: 'bottom-[8%] left-[25%]',
    sizeClass: 'w-[138px]',
    baseRotateDeg: 6,
    driftClass: 'biz-float-c',
    durationSec: 30,
    delaySec: -15,
    mobileVisible: false,
  },
  // 8. Oil bottle — lower-center-right open canvas (desktop only)
  {
    id: 'oil-bottle-bc',
    kind: 'oil-bottle',
    positionClass: 'bottom-[9%] right-[26%]',
    sizeClass: 'w-[126px]',
    baseRotateDeg: -8,
    driftClass: 'biz-float-d',
    durationSec: 34,
    delaySec: -6,
    mobileVisible: false,
  },
];

function PaperSheetSvg() {
  return (
    <svg viewBox="0 0 140 168" fill="none" className="w-full h-auto" aria-hidden="true">
      {/* Main flat paper sheet with folded top-right corner */}
      <path
        d="M22 14 H94 L122 42 V150 C122 153.3 119.3 156 116 156 H22 C18.7 156 16 153.3 16 150 V20 C16 16.7 18.7 14 22 14 Z"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.11"
      />
      <path
        d="M22 14 H94 L122 42 V150 C122 153.3 119.3 156 116 156 H22 C18.7 156 16 153.3 16 150 V20 C16 16.7 18.7 14 22 14 Z"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Folded corner triangle */}
      <path
        d="M94 14 V36 C94 39.3 96.7 42 100 42 H122 Z"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.15"
      />
      {/* Subtle flat document rules */}
      <line
        x1="34"
        y1="66"
        x2="100"
        y2="66"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.14"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1="34"
        y1="88"
        x2="104"
        y2="88"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.14"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1="34"
        y1="110"
        x2="82"
        y2="110"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.13"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CardboardBoxSvg() {
  return (
    <svg viewBox="0 0 180 156" fill="none" className="w-full h-auto" aria-hidden="true">
      {/* Top flaps */}
      <path
        d="M28 46 L42 22 H138 L152 46 Z"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.12"
      />
      {/* Main box body */}
      <rect
        x="24"
        y="46"
        width="132"
        height="92"
        rx="8"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.13"
      />
      <rect
        x="24"
        y="46"
        width="132"
        height="92"
        rx="8"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="3.5"
      />
      <path
        d="M28 46 L42 22 H138 L152 46"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Taped center seam */}
      <rect
        x="79"
        y="22"
        width="22"
        height="54"
        rx="3"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.14"
      />
      <line
        x1="90"
        y1="76"
        x2="90"
        y2="136"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.14"
        strokeWidth="3"
        strokeDasharray="6 6"
      />
      {/* Shipping mark lines */}
      <line
        x1="40"
        y1="112"
        x2="66"
        y2="112"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.14"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1="40"
        y1="122"
        x2="58"
        y2="122"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.12"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function OilBottleSvg() {
  return (
    <svg viewBox="0 0 132 184" fill="none" className="w-full h-auto" aria-hidden="true">
      {/* Bottle cap — tiny canary accent at 12% */}
      <rect
        x="48"
        y="12"
        width="36"
        height="16"
        rx="4"
        fill="#FFD60A"
        fillOpacity="0.12"
      />
      <rect
        x="48"
        y="12"
        width="36"
        height="16"
        rx="4"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="3"
      />
      {/* Bottle neck & shoulder + body */}
      <path
        d="M52 28 H80 V44 L104 66 C108 70 110 76 110 82 V160 C110 166.6 104.6 172 98 172 H34 C27.4 172 22 166.6 22 160 V82 C22 76 24 70 28 66 L52 44 V28 Z"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.11"
      />
      <path
        d="M52 28 H80 V44 L104 66 C108 70 110 76 110 82 V160 C110 166.6 104.6 172 98 172 H34 C27.4 172 22 166.6 22 160 V82 C22 76 24 70 28 66 L52 44 V28 Z"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Bottle label rectangle — tiny canary detail at 12% */}
      <rect
        x="34"
        y="88"
        width="64"
        height="48"
        rx="6"
        fill="#FFD60A"
        fillOpacity="0.12"
      />
      <rect
        x="34"
        y="88"
        width="64"
        height="48"
        rx="6"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="3"
      />
      {/* Flat oil drop inside label */}
      <path
        d="M66 98 C66 98 55 111 55 118 C55 124 60 128 66 128 C72 128 77 124 77 118 C77 111 66 98 66 98 Z"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.15"
      />
    </svg>
  );
}

function OilTinSvg() {
  return (
    <svg viewBox="0 0 156 168" fill="none" className="w-full h-auto" aria-hidden="true">
      {/* Top spout & ring pull */}
      <rect
        x="96"
        y="20"
        width="24"
        height="14"
        rx="3"
        fill="#FFD60A"
        fillOpacity="0.12"
      />
      <rect
        x="96"
        y="20"
        width="24"
        height="14"
        rx="3"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="3"
      />
      {/* Ring pull handle */}
      <circle
        cx="54"
        cy="23"
        r="9"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="3"
      />
      {/* Tin body */}
      <rect
        x="24"
        y="34"
        width="108"
        height="120"
        rx="10"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.11"
      />
      <rect
        x="24"
        y="34"
        width="108"
        height="120"
        rx="10"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="3.5"
      />
      {/* Tin rim bands */}
      <line
        x1="24"
        y1="52"
        x2="132"
        y2="52"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.14"
        strokeWidth="3"
      />
      <line
        x1="24"
        y1="136"
        x2="132"
        y2="136"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.14"
        strokeWidth="3"
      />
      {/* Center oil drop & label */}
      <rect
        x="42"
        y="68"
        width="72"
        height="52"
        rx="6"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.14"
        strokeWidth="2.8"
      />
      <path
        d="M78 78 C78 78 68 90 68 97 C68 102.5 72.5 107 78 107 C83.5 107 88 102.5 88 97 C88 90 78 78 78 78 Z"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.15"
      />
    </svg>
  );
}

function WoodPlankSvg() {
  return (
    <svg viewBox="0 0 210 88" fill="none" className="w-full h-auto" aria-hidden="true">
      {/* Flat wooden plank */}
      <rect
        x="10"
        y="16"
        width="190"
        height="56"
        rx="7"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.14"
      />
      <rect
        x="10"
        y="16"
        width="190"
        height="56"
        rx="7"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.16"
        strokeWidth="3.5"
      />
      {/* 3 thin wood grain lines */}
      <path
        d="M24 32 C66 28 112 36 184 31"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.16"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M22 45 C74 49 124 40 186 46"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M28 58 C82 55 130 62 182 57"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.14"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function WoodCrateSvg() {
  return (
    <svg viewBox="0 0 184 148" fill="none" className="w-full h-auto" aria-hidden="true">
      {/* Outer crate frame */}
      <rect
        x="16"
        y="18"
        width="152"
        height="112"
        rx="8"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.13"
      />
      <rect
        x="16"
        y="18"
        width="152"
        height="112"
        rx="8"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.16"
        strokeWidth="3.5"
      />
      {/* Vertical corner battens */}
      <rect
        x="16"
        y="18"
        width="20"
        height="112"
        rx="4"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.12"
      />
      <rect
        x="148"
        y="18"
        width="20"
        height="112"
        rx="4"
        className="fill-[#0F5B4A] dark:fill-[#F3EAD8]"
        fillOpacity="0.12"
      />
      {/* Horizontal slat dividers */}
      <line
        x1="36"
        y1="54"
        x2="148"
        y2="54"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.16"
        strokeWidth="3"
      />
      <line
        x1="36"
        y1="92"
        x2="148"
        y2="92"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.16"
        strokeWidth="3"
      />
      {/* Subtle grain lines on slats */}
      <path
        d="M44 36 C78 33 110 39 140 35"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M44 73 C80 76 112 70 140 74"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M44 111 C76 108 112 114 140 110"
        className="stroke-[#0F5B4A] dark:stroke-[#F3EAD8]"
        strokeOpacity="0.15"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MotifGlyph({ kind }: { kind: MotifKind }) {
  switch (kind) {
    case 'paper-sheet':
      return <PaperSheetSvg />;
    case 'cardboard-box':
      return <CardboardBoxSvg />;
    case 'oil-bottle':
      return <OilBottleSvg />;
    case 'oil-tin':
      return <OilTinSvg />;
    case 'wood-plank':
      return <WoodPlankSvg />;
    case 'wood-crate':
      return <WoodCrateSvg />;
  }
}

/**
 * Shared drawn SVG background mounted once inside BusinessShell.
 * Renders 8 flat recyclable motifs on desktop (3 paper/cardboard, 3 oil, 2 wood)
 * and 4 on mobile (2 paper/cardboard, 1 oil, 1 wood), pausing when tab is hidden
 * and staying static under prefers-reduced-motion.
 */
export function BusinessBackdrop() {
  const [paused, setPaused] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
  );

  useEffect(() => {
    const onVisibility = () => {
      setPaused(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return (
    <div
      aria-hidden="true"
      data-testid="business-backdrop"
      className={`no-print fixed inset-0 z-0 overflow-hidden pointer-events-none select-none ${
        paused ? 'biz-backdrop-paused' : ''
      }`}
    >
      {BACKDROP_PIECES.map((piece) => (
        <div
          key={piece.id}
          data-backdrop-piece={piece.id}
          data-backdrop-mobile={piece.mobileVisible ? 'true' : 'false'}
          className={`absolute ${piece.positionClass} ${piece.sizeClass} ${
            piece.mobileVisible ? 'block' : 'hidden md:block'
          }`}
          style={{ transform: `rotate(${piece.baseRotateDeg}deg)` }}
        >
          <div
            className={`biz-backdrop-drift ${piece.driftClass}`}
            style={{
              animationDuration: `${piece.durationSec}s`,
              animationDelay: `${piece.delaySec}s`,
            }}
          >
            <MotifGlyph kind={piece.kind} />
          </div>
        </div>
      ))}
    </div>
  );
}
