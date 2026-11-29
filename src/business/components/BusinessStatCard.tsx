import React from 'react';

export type BusinessStatVariant = 'wallet' | 'requests' | 'revenue' | 'impact';

interface BusinessStatCardProps {
  variant: BusinessStatVariant;
  label: string;
  value: React.ReactNode;
  unit?: string;
  subtitle?: React.ReactNode;
  onClick?: () => void;
}

const VARIANT_STYLES: Record<
  BusinessStatVariant,
  {
    surface: string;
    iconTile: string;
    iconColor: string;
  }
> = {
  wallet: {
    surface:
      'bg-[#FBF6EA] border-[#E9DCC3] dark:bg-[#0D4D3F] dark:border-[#F3EAD8]/18',
    iconTile: 'bg-[#F3EAD8] dark:bg-[#0A4237]',
    iconColor: 'text-[#0F5B4A] dark:text-[#FFD60A]',
  },
  requests: {
    surface:
      'bg-[#FBF6EA] border-[#E9DCC3] dark:bg-[#0D4D3F] dark:border-[#F3EAD8]/18',
    iconTile: 'bg-[#F3EAD8] dark:bg-[#0A4237]',
    iconColor: 'text-[#0F5B4A] dark:text-[#FFD60A]',
  },
  revenue: {
    surface:
      'bg-[#FBF6EA] border-[#E9DCC3] dark:bg-[#0D4D3F] dark:border-[#F3EAD8]/18',
    iconTile: 'bg-[#FFD60A] dark:bg-[#FFD60A]',
    iconColor: 'text-[#12352C] dark:text-[#12352C]',
  },
  impact: {
    surface:
      'bg-[#FBF6EA] border-[#E9DCC3] dark:bg-[#0D4D3F] dark:border-[#F3EAD8]/18',
    iconTile: 'bg-[#0F5B4A] dark:bg-[#0A4237]',
    iconColor: 'text-[#FFD60A] dark:text-[#FFD60A]',
  },
};

function StatGlyph({ variant }: { variant: BusinessStatVariant }) {
  switch (variant) {
    case 'wallet':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-6 h-6"
          aria-hidden="true"
        >
          <path d="M19 7V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" />
          <path d="M3 8h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v0a2 2 0 0 1 2-2h6" />
          <circle cx="16.5" cy="14" r="0.8" fill="currentColor" />
        </svg>
      );
    case 'requests':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-6 h-6"
          aria-hidden="true"
        >
          <path d="M3 6h11v10H3z" />
          <path d="M14 9h4l3 3v4h-7V9z" />
          <circle cx="7.5" cy="17.5" r="2" />
          <circle cx="17.5" cy="17.5" r="2" />
        </svg>
      );
    case 'revenue':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-6 h-6"
          aria-hidden="true"
        >
          <path d="M4 19h16" />
          <path d="M6 15l4-4 3 2.5L19 7" />
          <path d="M15 7h4v4" />
          <circle cx="7" cy="8" r="2.2" />
        </svg>
      );
    case 'impact':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-6 h-6"
          aria-hidden="true"
        >
          <path d="M19 5c-7 0-12 3.8-13 11 4.5 1.2 9.5-.2 12-4.2C19.6 10.1 20 7.4 19 5z" />
          <path d="M5 19c1.5-3.5 4.8-6.4 9.2-8.2" />
        </svg>
      );
  }
}

/**
 * Tinted business stat card with 40px rounded SVG icon tile,
 * 28px–32px bold emerald numbers, 13px muted emerald labels,
 * soft layered emerald shadow, and 180ms 2px hover lift.
 */
export function BusinessStatCard({
  variant,
  label,
  value,
  unit,
  subtitle,
  onClick,
}: BusinessStatCardProps) {
  const styles = VARIANT_STYLES[variant];
  const baseClass = `biz-card-shadow biz-card-hover rounded-[20px] p-4 sm:p-5 border text-start w-full min-h-[132px] h-full flex flex-col justify-between gap-3 ${styles.surface}`;

  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-[13px] leading-snug font-semibold text-[#0F5B4A]/65 dark:text-[#F3EAD8]/75 pt-1">
          {label}
        </span>
        <span
          className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${styles.iconTile} ${styles.iconColor}`}
        >
          <StatGlyph variant={variant} />
        </span>
      </div>

      <div>
        <div
          data-testid="business-stat-value"
          className="font-heading num-ltr text-[28px] sm:text-[31px] leading-tight font-bold text-[#0F5B4A] dark:text-[#F3EAD8]"
        >
          {value}
          {unit && (
            <span className="font-ui text-[13px] font-bold text-[#0F5B4A]/70 dark:text-[#FFD60A] ms-1.5">
              {unit}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="text-[12px] leading-snug font-medium text-[#0F5B4A]/65 dark:text-[#F3EAD8]/70 mt-1.5">
            {subtitle}
          </p>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        data-stat-card={variant}
        className={`${baseClass} cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFD60A]`}
      >
        {content}
      </button>
    );
  }

  return (
    <div data-stat-card={variant} className={baseClass}>
      {content}
    </div>
  );
}
