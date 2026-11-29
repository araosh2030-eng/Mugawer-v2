import React, { useEffect, useState } from 'react';
import type { MainRecyclableCategory } from '../../lib/citizenRules';
import { RecyclableCategoryIcon } from './CategoryIcon';

interface CatalogItemPhotoProps {
  imageUrl?: string;
  alt: string;
  category: MainRecyclableCategory;
  size?: 'sm' | 'md';
  isCutout?: boolean;
}

/**
 * Consistent rounded-square product photo for catalog recyclable items.
 * - Lazy-loaded with descriptive localized alt text.
 * - Prefers clean white/light backdrop for PNG cut-outs or crisp rounded-square crop.
 * - Gracefully falls back to the matching category icon if the image URL fails to load.
 */
export function CatalogItemPhoto({
  imageUrl,
  alt,
  category,
  size = 'md',
  isCutout = false,
}: CatalogItemPhotoProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  const boxClass = size === 'sm' ? 'w-10 h-10 rounded-[10px]' : 'w-14 h-14 rounded-[12px]';
  const fallbackIconClass = size === 'sm' ? 'w-5 h-5' : 'w-7 h-7';

  if (!imageUrl || failed) {
    return (
      <span
        data-fallback="true"
        className={`${boxClass} bg-[#F3EAD8] dark:bg-[#0A4237] text-[#0F5B4A] dark:text-[#FFD60A] border border-[#12352C]/10 dark:border-[#F3EAD8]/15 inline-flex items-center justify-center shrink-0`}
      >
        <RecyclableCategoryIcon cat={category} className={fallbackIconClass} strokeWidth={1.7} />
      </span>
    );
  }

  return (
    <span
      className={`${boxClass} bg-white dark:bg-[#F3EAD8] border border-[#12352C]/12 dark:border-[#F3EAD8]/25 overflow-hidden inline-flex items-center justify-center shrink-0 shadow-2xs`}
    >
      <img
        src={imageUrl}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={`w-full h-full ${isCutout ? 'object-contain p-1' : 'object-cover'}`}
      />
    </span>
  );
}
