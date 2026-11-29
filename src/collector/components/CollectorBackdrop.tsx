/**
 * Flat SVG brand-tinted recycling material drawings positioned cleanly in outer margins
 * at <= 16% opacity so they NEVER sit behind readable card text.
 * Uses strictly Mugawer brand hues (#0F5B4A, #FFD60A).
 */
export function CollectorBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Top-end oil drum + recycling arrows drawing (edge margin only) */}
      <svg
        viewBox="0 0 180 180"
        fill="none"
        className="hidden xl:block fixed top-24 end-4 w-36 h-36 opacity-[0.14] dark:opacity-[0.12] text-[#0F5B4A] dark:text-[#F3EAD8]"
      >
        <rect x="44" y="34" width="92" height="114" rx="14" stroke="currentColor" strokeWidth="3.5" />
        <line x1="38" y1="68" x2="142" y2="68" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="38" y1="114" x2="142" y2="114" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="90" cy="91" r="14" stroke="#FFD60A" strokeWidth="3.5" />
        <path d="M90 82v18M83 91h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="64" y="20" width="18" height="14" rx="4" stroke="currentColor" strokeWidth="3" />
        <rect x="104" y="24" width="12" height="10" rx="3" stroke="currentColor" strokeWidth="3" />
      </svg>

      {/* Bottom-start cardboard crate + metal scrap drawing */}
      <svg
        viewBox="0 0 200 200"
        fill="none"
        className="hidden xl:block fixed bottom-28 start-4 w-40 h-40 opacity-[0.14] dark:opacity-[0.12] text-[#0F5B4A] dark:text-[#F3EAD8]"
      >
        <path
          d="M36 74L100 42L164 74V146L100 176L36 146V74Z"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path d="M36 74L100 106L164 74" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round" />
        <line x1="100" y1="106" x2="100" y2="176" stroke="currentColor" strokeWidth="3.5" />
        <path d="M68 58L132 90" stroke="#FFD60A" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}
