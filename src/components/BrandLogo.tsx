import { LOGO_ASSETS } from '../data/demoData';
import { useApp } from '../context/AppContext';

interface BrandLogoProps {
  variant?: 'navbar' | 'footer' | 'hero-block';
  onDarkSurface?: boolean;
  showWordmark?: boolean;
  showTagline?: boolean;
  wordmarkTone?: 'ink' | 'cream';
}

/**
 * Renders the approved Mugawer PNG logo strictly following DESIGN.md:
 * - No tile, background, capsule, filter, invert, glow, or shadow behind the logo.
 * - Swaps only the transparent PNG src between light and dark/emerald surfaces.
 * - Uses 44x44px in navbar, 56x56px in footer, 240x240px in hero/about brand block.
 */
export function BrandLogo({
  variant = 'navbar',
  onDarkSurface = false,
  showWordmark = true,
  showTagline = false,
  wordmarkTone = 'ink',
}: BrandLogoProps) {
  const { lang, t } = useApp();

  const isLarge = variant === 'hero-block';
  const src = isLarge
    ? onDarkSurface
      ? LOGO_ASSETS.dark1024
      : LOGO_ASSETS.full1024
    : onDarkSurface
      ? LOGO_ASSETS.dark512
      : LOGO_ASSETS.standard512;

  const sizeClass =
    variant === 'hero-block'
      ? 'w-56 h-56 sm:w-60 sm:h-60'
      : variant === 'footer'
        ? 'w-14 h-14'
        : 'w-[2.75rem] h-[2.75rem]';

  const altText = showWordmark ? '' : lang === 'ar' ? 'مُجاور' : 'Mugawer';

  const imageEl = (
    <img
      src={src}
      alt={altText}
      className={`${sizeClass} object-contain shrink-0 block select-none`}
      draggable={false}
    />
  );

  if (isLarge) {
    return (
      <div className="inline-flex flex-col items-center gap-4">
        {imageEl}
        {showWordmark && (
          <div className="text-center">
            <div
              className={`font-brand-latin font-heading text-2xl font-bold ${
                wordmarkTone === 'cream' ? 'text-[#F3EAD8]' : 'text-[#12352C]'
              }`}
            >
              MUGAWER
            </div>
            {showTagline && (
              <div
                className={`font-accent type-accent mt-1 ${
                  wordmarkTone === 'cream' ? 'text-[#F3EAD8]/90' : 'text-[#12352C]/85'
                }`}
              >
                {t.common.tagline}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <span className="inline-flex items-center gap-2.5 shrink-0">
      {imageEl}
      {showWordmark && (
        <span className="flex flex-col leading-none text-start">
          <span
            data-testid="brand-wordmark"
            className={`font-brand-latin font-heading text-base font-bold whitespace-nowrap ${
              wordmarkTone === 'cream' ? 'text-[#F3EAD8]' : 'text-[#12352C]'
            }`}
          >
            MUGAWER
          </span>
          {showTagline && (
            <span
              className={`font-ui text-xs font-medium mt-1.5 whitespace-nowrap ${
                wordmarkTone === 'cream' ? 'text-[#F3EAD8]/85' : 'text-[#12352C]/85'
              }`}
            >
              {t.common.tagline}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
