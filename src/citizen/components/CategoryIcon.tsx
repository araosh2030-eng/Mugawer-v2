import React from 'react';
import {
  Box,
  Cpu,
  Droplets,
  FileText,
  Package,
  Shirt,
  Wrench,
} from 'lucide-react';
import type { MainRecyclableCategory } from '../../lib/citizenRules';

interface RecyclableCategoryIconProps {
  cat: MainRecyclableCategory;
  className?: string;
  strokeWidth?: number;
}

/**
 * Shared light-stroke category icon used consistently across:
 * - Home "Quick categories" cards (44px)
 * - Categories page cards (44px)
 * - Create Sell Request category tabs (20px)
 * - Graceful fallback when a catalog item photo fails to load
 */
export function RecyclableCategoryIcon({
  cat,
  className = 'w-11 h-11',
  strokeWidth = 1.65,
}: RecyclableCategoryIconProps) {
  switch (cat) {
    case 'metals':
      return <Wrench className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'paper_wood':
      return <FileText className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'plastic_glass':
      return <Package className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'oil':
      return <Droplets className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'electronics':
      return <Cpu className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'textiles':
      return <Shirt className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
    default:
      return <Box className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
  }
}
