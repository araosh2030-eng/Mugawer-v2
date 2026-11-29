import { AlertCircle, RotateCcw } from 'lucide-react';
import type { Lang } from '../../data/translations';

interface RetryBannerProps {
  lang: Lang;
  message?: string | null;
  onRetry: () => void;
  retrying?: boolean;
}

/**
 * Compact inline retry banner shown when a page's data fetch fails.
 * Matches Mugawer brand styling and never exposes raw technical stack traces.
 */
export function RetryBanner({ lang, message, onRetry, retrying = false }: RetryBannerProps) {
  const isAr = lang !== 'en';
  const fallback = isAr
    ? 'تعذر تحميل البيانات حالياً. تحقق من الاتصال وحاول مرة أخرى.'
    : 'Could not load data right now. Please check your connection and try again.';

  return (
    <div
      role="alert"
      className="rounded-[12px] p-3.5 bg-white dark:bg-[#0D4D3F] border border-red-300 dark:border-[#FFD60A]/60 flex flex-wrap items-center justify-between gap-3 text-start shadow-xs"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertCircle className="w-4 h-4 text-red-600 dark:text-[#FFD60A] shrink-0" />
        <p className="text-xs sm:text-sm font-bold text-[#12352C] dark:text-[#F3EAD8]">
          {message || fallback}
        </p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-[10px] bg-[#0F5B4A] hover:bg-[#0A4237] dark:bg-[#FFD60A] dark:hover:bg-[#F0C400] text-[#F3EAD8] dark:text-[#12352C] text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-60 shrink-0"
      >
        <RotateCcw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
        <span>{isAr ? 'حاول مرة أخرى' : 'Retry'}</span>
      </button>
    </div>
  );
}
