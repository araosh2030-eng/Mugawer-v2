import React from 'react';

export type BackdropTheme = 'leaves' | 'paper' | 'oil' | 'electronics';
export type BackdropSurface = 'emerald' | 'cream';

interface SectionBackdropProps {
  theme: BackdropTheme;
  surface: BackdropSurface;
}

/**
 * Very sparse, flat-style brand-palette background motifs drifting slowly behind
 * section content. Always pointer-events: none, aria-hidden, low opacity, and
 * positioned in outer perimeter gutters & open opposite-heading whitespace so
 * headings, text, and cards stay completely unobstructed on desktop & mobile.
 */
export function SectionBackdrop({ theme, surface }: SectionBackdropProps) {
  const isEmerald = surface === 'emerald';

  // Brand-palette colors tuned for clean visibility without distracting from content
  const primaryFill = isEmerald
    ? 'text-secondary/22 dark:text-secondary/20'
    : 'text-primary/14 dark:text-secondary/18';
  const secondaryFill = isEmerald
    ? 'text-emerald-tint/55 dark:text-emerald-tint/45'
    : 'text-emerald-tint/18 dark:text-emerald-tint/45';
  const accentFill = isEmerald
    ? 'text-accent/26 dark:text-accent/24'
    : 'text-accent/30 dark:text-accent/24';
  const strokeTone = isEmerald
    ? 'stroke-secondary/28 dark:stroke-secondary/24'
    : 'stroke-primary/20 dark:stroke-secondary/22';

  return (
    <div
      aria-hidden="true"
      data-section-backdrop={theme}
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
    >
      {theme === 'leaves' && (
        <>
          {/* Top-end open corner leaf (opposite reading-start heading) */}
          <svg
            viewBox="0 0 80 80"
            fill="none"
            className={`bg-drift-item bg-drift-a hidden sm:block absolute top-10 end-[2.5%] w-16 h-16 lg:w-20 lg:h-20 ${primaryFill}`}
          >
            <path
              d="M66 14C42 14 22 28 16 54C15 58 14 63 14 66C17 66 22 65 26 64C52 58 66 38 66 14Z"
              fill="currentColor"
            />
            <path
              d="M16 64C28 52 44 36 60 20"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.55"
            />
            <path
              d="M34 46L32 32M45 35L56 33"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.45"
            />
          </svg>

          {/* Mid-start outer edge leaf */}
          <svg
            viewBox="0 0 80 80"
            fill="none"
            className={`bg-drift-item bg-drift-b hidden md:block absolute top-[48%] start-[1%] w-14 h-14 ${accentFill}`}
          >
            <path
              d="M18 18C38 14 58 26 64 48C65 52 66 57 66 60C63 60 58 59 54 58C32 52 20 34 18 18Z"
              fill="currentColor"
            />
            <path
              d="M63 57C50 46 37 33 23 23"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.5"
            />
          </svg>

          {/* Lower-end gentle leaf */}
          <svg
            viewBox="0 0 80 80"
            fill="none"
            className={`bg-drift-item bg-drift-c absolute bottom-5 end-[2%] sm:end-[5%] w-11 h-11 sm:w-16 sm:h-16 ${secondaryFill}`}
          >
            <path
              d="M60 18C40 20 24 34 20 56C20 60 19 63 19 65C21 65 24 64 28 64C48 60 60 44 60 18Z"
              fill="currentColor"
            />
            <path
              d="M21 63C33 50 45 38 56 24"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.5"
            />
          </svg>

          {/* Lower-start small leaf */}
          <svg
            viewBox="0 0 80 80"
            fill="none"
            className={`bg-drift-item bg-drift-a hidden lg:block absolute bottom-10 start-[3%] w-12 h-12 ${primaryFill}`}
            style={{ animationDelay: '-5s' }}
          >
            <path
              d="M58 16C38 18 24 32 18 52C17 56 17 59 17 62C20 62 23 61 27 60C47 55 58 38 58 16Z"
              fill="currentColor"
            />
          </svg>
        </>
      )}

      {theme === 'paper' && (
        <>
          {/* Upper-end plain paper sheet (in open space opposite heading) */}
          <svg
            viewBox="0 0 72 88"
            fill="none"
            className={`bg-drift-item bg-drift-a hidden sm:block absolute top-8 end-[3%] w-14 h-18 lg:w-16 lg:h-20 ${primaryFill}`}
          >
            <path
              d="M10 6H46L62 22V80C62 81.6569 60.6569 83 59 83H10C8.34315 83 7 81.6569 7 80V9C7 7.34315 8.34315 6 10 6Z"
              fill="currentColor"
            />
            <path d="M46 6V22H62L46 6Z" fill="currentColor" opacity="0.45" />
          </svg>

          {/* Mid-start outer gutter plain paper sheet */}
          <svg
            viewBox="0 0 72 88"
            fill="none"
            className={`bg-drift-item bg-drift-b hidden md:block absolute top-[46%] start-[0.75%] w-12 h-16 lg:w-14 lg:h-18 ${primaryFill}`}
          >
            <path
              d="M12 8H45L60 23V79C60 80.6569 58.6569 82 57 82H12C10.3431 82 9 80.6569 9 79V11C9 9.34315 10.3431 8 12 8Z"
              fill="currentColor"
            />
            <path d="M45 8V23H60L45 8Z" fill="currentColor" opacity="0.4" />
          </svg>

          {/* Lower-end drifting plain paper */}
          <svg
            viewBox="0 0 72 88"
            fill="none"
            className={`bg-drift-item bg-drift-c absolute bottom-4 end-[2%] sm:bottom-6 sm:end-[4%] w-10 h-12 sm:w-14 sm:h-16 ${accentFill}`}
          >
            <path
              d="M10 6H46L62 22V80C62 81.6569 60.6569 83 59 83H10C8.34315 83 7 81.6569 7 80V9C7 7.34315 8.34315 6 10 6Z"
              fill="currentColor"
            />
            <path d="M46 6V22H62L46 6Z" fill="currentColor" opacity="0.4" />
          </svg>

          {/* Upper-end secondary smaller paper sheet (clear of reading-start heading) */}
          <svg
            viewBox="0 0 72 88"
            fill="none"
            className={`bg-drift-item bg-drift-a hidden lg:block absolute top-14 end-[18%] w-11 h-14 ${secondaryFill}`}
            style={{ animationDelay: '-6s' }}
          >
            <path
              d="M12 8H45L60 23V79C60 80.6569 58.6569 82 57 82H12C10.3431 82 9 80.6569 9 79V11C9 9.34315 10.3431 8 12 8Z"
              fill="currentColor"
            />
            <path d="M45 8V23H60L45 8Z" fill="currentColor" opacity="0.45" />
          </svg>
        </>
      )}

      {theme === 'oil' && (
        <>
          {/* Upper-end classic cooking-oil bottle (open opposite-heading space) */}
          <svg
            viewBox="0 0 76 112"
            fill="none"
            className={`bg-drift-item bg-drift-a hidden sm:block absolute top-8 end-[2.5%] w-14 h-20 lg:w-16 lg:h-24 ${primaryFill}`}
          >
            <rect x="30" y="6" width="16" height="8" rx="3" fill="currentColor" />
            <path
              d="M32 14H44V26C44 30 56 36 58 46V94C58 100.627 52.6274 106 46 106H30C23.3726 106 18 100.627 18 94V46C20 36 32 30 32 26V14Z"
              fill="currentColor"
            />
            <path
              d="M22 58H54V93C54 97.4183 50.4183 101 46 101H30C25.5817 101 22 97.4183 22 93V58Z"
              className="fill-accent/70"
            />
            <path
              d="M38 69C38 69 44 76 44 80.5C44 83.8137 41.3137 86.5 38 86.5C34.6863 86.5 32 83.8137 32 80.5C32 76 38 69 38 69Z"
              fill="currentColor"
              opacity="0.55"
            />
          </svg>

          {/* Mid-start outer gutter oil jerrycan */}
          <svg
            viewBox="0 0 92 104"
            fill="none"
            className={`bg-drift-item bg-drift-b hidden md:block absolute top-[44%] start-[0.75%] w-16 h-20 lg:w-18 lg:h-22 ${primaryFill}`}
          >
            <rect x="20" y="8" width="16" height="9" rx="3" fill="currentColor" />
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M22 18H64C72.8366 18 80 25.1634 80 34V86C80 92.6274 74.6274 98 68 98H24C17.3726 98 12 92.6274 12 86V28C12 22.4772 16.4772 18 22 18ZM46 27C43.7909 27 42 28.7909 42 31V35C42 37.2091 43.7909 39 46 39H64C66.2091 39 68 37.2091 68 35V31C68 28.7909 66.2091 27 64 27H46Z"
              fill="currentColor"
            />
            <rect x="18" y="56" width="56" height="34" rx="6" className="fill-accent/65" />
          </svg>

          {/* Lower-end smaller oil bottle (outer edge) */}
          <svg
            viewBox="0 0 76 112"
            fill="none"
            className={`bg-drift-item bg-drift-c absolute bottom-4 end-[1.5%] w-10 h-14 sm:w-13 sm:h-18 ${primaryFill}`}
          >
            <rect x="30" y="6" width="16" height="8" rx="3" fill="currentColor" />
            <path
              d="M32 14H44V26C44 30 56 36 58 46V94C58 100.627 52.6274 106 46 106H30C23.3726 106 18 100.627 18 94V46C20 36 32 30 32 26V14Z"
              fill="currentColor"
            />
            <path
              d="M22 64H54V93C54 97.4183 50.4183 101 46 101H30C25.5817 101 22 97.4183 22 93V64Z"
              className="fill-accent/65"
            />
          </svg>

          {/* Upper-end inner open space oil jerrycan (never behind heading) */}
          <svg
            viewBox="0 0 92 104"
            fill="none"
            className={`bg-drift-item bg-drift-a hidden lg:block absolute top-10 end-[18%] w-15 h-17 ${secondaryFill}`}
            style={{ animationDelay: '-7s' }}
          >
            <rect x="20" y="8" width="16" height="9" rx="3" fill="currentColor" />
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M22 18H64C72.8366 18 80 25.1634 80 34V86C80 92.6274 74.6274 98 68 98H24C17.3726 98 12 92.6274 12 86V28C12 22.4772 16.4772 18 22 18ZM46 27C43.7909 27 42 28.7909 42 31V35C42 37.2091 43.7909 39 46 39H64C66.2091 39 68 37.2091 68 35V31C68 28.7909 66.2091 27 64 27H46Z"
              fill="currentColor"
            />
            <rect x="18" y="60" width="56" height="28" rx="6" className="fill-accent/55" />
          </svg>
        </>
      )}

      {theme === 'electronics' && (
        <>
          {/* Upper-end retro CRT monitor (opposite reading-start heading) */}
          <svg
            viewBox="0 0 104 92"
            fill="none"
            className={`bg-drift-item bg-drift-a hidden sm:block absolute top-8 end-[2.5%] w-20 h-16 lg:w-24 lg:h-20 ${primaryFill}`}
          >
            <rect x="8" y="10" width="88" height="60" rx="10" fill="currentColor" />
            <rect x="18" y="19" width="68" height="40" rx="5" className="fill-accent/60" />
            <rect x="38" y="70" width="28" height="8" rx="2" fill="currentColor" />
            <rect x="24" y="78" width="56" height="7" rx="3.5" fill="currentColor" />
            <circle cx="78" cy="64" r="2.5" className="fill-accent/90" />
          </svg>

          {/* Mid-start outer gutter classic brick keypad mobile phone */}
          <svg
            viewBox="0 0 64 112"
            fill="none"
            className={`bg-drift-item bg-drift-b hidden md:block absolute top-[45%] start-[0.6%] w-11 h-20 lg:w-13 lg:h-22 ${primaryFill}`}
          >
            <rect x="44" y="6" width="6" height="16" rx="3" fill="currentColor" />
            <rect x="10" y="18" width="44" height="86" rx="10" fill="currentColor" />
            <rect x="17" y="28" width="30" height="24" rx="4" className="fill-accent/65" />
            <rect x="18" y="60" width="7" height="6" rx="1.5" className="fill-secondary/70 dark:fill-ink/50" />
            <rect x="28.5" y="60" width="7" height="6" rx="1.5" className="fill-secondary/70 dark:fill-ink/50" />
            <rect x="39" y="60" width="7" height="6" rx="1.5" className="fill-secondary/70 dark:fill-ink/50" />
            <rect x="18" y="71" width="7" height="6" rx="1.5" className="fill-secondary/70 dark:fill-ink/50" />
            <rect x="28.5" y="71" width="7" height="6" rx="1.5" className="fill-secondary/70 dark:fill-ink/50" />
            <rect x="39" y="71" width="7" height="6" rx="1.5" className="fill-secondary/70 dark:fill-ink/50" />
            <rect x="18" y="82" width="7" height="6" rx="1.5" className="fill-secondary/70 dark:fill-ink/50" />
            <rect x="28.5" y="82" width="7" height="6" rx="1.5" className="fill-secondary/70 dark:fill-ink/50" />
            <rect x="39" y="82" width="7" height="6" rx="1.5" className="fill-secondary/70 dark:fill-ink/50" />
          </svg>

          {/* Lower-end coiled power cable & two-prong plug */}
          <svg
            viewBox="0 0 112 84"
            fill="none"
            className={`bg-drift-item bg-drift-c absolute bottom-3 end-[2%] sm:bottom-5 sm:end-[3.5%] w-16 h-12 sm:w-20 sm:h-16 ${primaryFill}`}
          >
            <path
              d="M14 58C14 36 32 22 48 34C60 43 48 64 36 56C24 48 36 20 62 24C78 26 84 36 86 44"
              className={strokeTone}
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
            <rect x="78" y="42" width="16" height="18" rx="4" fill="currentColor" />
            <rect x="81" y="60" width="3.5" height="10" rx="1.5" className="fill-accent/80" />
            <rect x="87.5" y="60" width="3.5" height="10" rx="1.5" className="fill-accent/80" />
          </svg>

          {/* Upper-end inner open space compact keyboard silhouette (never behind heading) */}
          <svg
            viewBox="0 0 112 64"
            fill="none"
            className={`bg-drift-item bg-drift-a hidden lg:block absolute top-14 end-[18%] w-20 h-12 ${primaryFill}`}
            style={{ animationDelay: '-6s' }}
          >
            <rect x="6" y="12" width="100" height="42" rx="8" fill="currentColor" />
            <rect x="14" y="20" width="10" height="7" rx="1.5" className="fill-secondary/65 dark:fill-ink/45" />
            <rect x="28" y="20" width="10" height="7" rx="1.5" className="fill-secondary/65 dark:fill-ink/45" />
            <rect x="42" y="20" width="10" height="7" rx="1.5" className="fill-secondary/65 dark:fill-ink/45" />
            <rect x="56" y="20" width="10" height="7" rx="1.5" className="fill-secondary/65 dark:fill-ink/45" />
            <rect x="70" y="20" width="10" height="7" rx="1.5" className="fill-secondary/65 dark:fill-ink/45" />
            <rect x="84" y="20" width="14" height="7" rx="1.5" className="fill-accent/70" />
            <rect x="14" y="33" width="16" height="7" rx="1.5" className="fill-secondary/65 dark:fill-ink/45" />
            <rect x="34" y="33" width="44" height="7" rx="1.5" className="fill-secondary/65 dark:fill-ink/45" />
            <rect x="82" y="33" width="16" height="7" rx="1.5" className="fill-secondary/65 dark:fill-ink/45" />
          </svg>
        </>
      )}
    </div>
  );
}
