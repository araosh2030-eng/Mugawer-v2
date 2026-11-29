import { ChevronDown, Loader2 } from 'lucide-react';
import type { Lang } from '../../data/translations';

interface LoadMoreButtonProps {
  lang: Lang;
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
  labelAr?: string;
  labelEn?: string;
}

/**
 * Cursor-pagination Load More button.
 * Hides itself cleanly when there are no more pages (`!hasMore`).
 */
export function LoadMoreButton({
  lang,
  hasMore,
  loading,
  onLoadMore,
  labelAr = 'عرض المزيد',
  labelEn = 'Load more',
}: LoadMoreButtonProps) {
  if (!hasMore) return null;
  const isAr = lang !== 'en';

  return (
    <div className="flex justify-center pt-2">
      <button
        type="button"
        onClick={onLoadMore}
        disabled={loading}
        className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-[12px] bg-white dark:bg-[#0D4D3F] hover:bg-[#0F5B4A] hover:text-[#F3EAD8] dark:hover:bg-[#FFD60A] dark:hover:text-[#12352C] text-[#12352C] dark:text-[#F3EAD8] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isAr ? 'جاري التحميل...' : 'Loading...'}</span>
          </>
        ) : (
          <>
            <span>{isAr ? labelAr : labelEn}</span>
            <ChevronDown className="w-4 h-4" />
          </>
        )}
      </button>
    </div>
  );
}
