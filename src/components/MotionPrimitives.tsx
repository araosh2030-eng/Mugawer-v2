import React, { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { computeCardFloatTiming } from '../lib/cardFloat';

export const REVEAL_EASE = [0.16, 1, 0.3, 1] as const;
export const REVEAL_DURATION = 0.72;
export const TAP_DURATION = 0.15;

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

/**
 * Soft once-on-enter glide reveal (0.72s ease-out, small y offset) so content
 * eases naturally into view while scrolling instead of snapping up abruptly.
 * Automatically static and immediately visible when prefers-reduced-motion is enabled.
 */
export function Reveal({ children, className = '', delay = 0, y = 16 }: RevealProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' as const }}
      transition={{ duration: REVEAL_DURATION, delay, ease: REVEAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface MotionCardProps {
  as?: 'article' | 'div' | 'li';
  /**
   * 'motion': uses Motion whileInView once-reveal (for standard cards).
   * 'gsap': defers entrance animation to a parent GSAP ScrollTrigger cascade so there is zero duplicate reveal.
   * 'none': no entrance reveal (e.g. inside modal or static container).
   */
  reveal?: 'motion' | 'gsap' | 'none';
  staggerIndex?: number;
  interactive?: boolean;
  float?: boolean;
  className?: string;
  children: React.ReactNode;
  onClick?: React.MouseEventHandler<HTMLElement>;
}

/**
 * Unified card surface with consistent, light motion treatment across the entire site:
 * - Coordinated gentle rise-in on first view (Motion whileInView or GSAP cascade, never duplicated).
 * - Soft up-and-down floating motion with desynchronized per-card timing & amplitude.
 * - Fine-pointer hover lift (3px) with opacity-animated palette-tinted shadow layer.
 * - Tap/press 0.97 scale at 150ms ease-out.
 * - Fully static and instant under prefers-reduced-motion.
 */
export function MotionCard({
  as = 'article',
  reveal = 'motion',
  staggerIndex = 0,
  interactive = true,
  float = true,
  className = '',
  children,
  onClick,
}: MotionCardProps) {
  const reduced = useReducedMotion();
  const cardId = useId();
  const shouldFloat = float && !reduced;
  const timing = computeCardFloatTiming(cardId, staggerIndex);

  const floatStyle = shouldFloat
    ? ({
        '--card-float-duration': `${timing.durationSec}s`,
        '--card-float-delay': `${timing.delaySec}s`,
        '--card-float-amp': `${timing.amplitudePx}px`,
      } as React.CSSProperties)
    : undefined;

  const baseClass = `${interactive ? 'card-interactive' : ''} ${
    shouldFloat ? 'card-float' : ''
  } ${className}`.trim();

  const innerContent = (
    <>
      {interactive && <span aria-hidden="true" className="card-interactive-shadow" />}
      {children}
    </>
  );

  // If reduced motion OR entrance is delegated to GSAP or disabled, render semantic tag without duplicate Motion whileInView
  if (reduced || reveal === 'gsap' || reveal === 'none') {
    const dataAttr = reveal === 'gsap' && !reduced ? { 'data-gsap-card': 'true' } : {};
    if (as === 'li') {
      return (
        <li className={baseClass} style={floatStyle} onClick={onClick} {...dataAttr}>
          {innerContent}
        </li>
      );
    }
    if (as === 'div') {
      return (
        <div className={baseClass} style={floatStyle} onClick={onClick} {...dataAttr}>
          {innerContent}
        </div>
      );
    }
    return (
      <article className={baseClass} style={floatStyle} onClick={onClick} {...dataAttr}>
        {innerContent}
      </article>
    );
  }

  const delay = Math.min(staggerIndex * 0.08, 0.32);
  const motionProps = {
    initial: { opacity: 0, y: 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 'some' as const },
    transition: { duration: REVEAL_DURATION, delay, ease: REVEAL_EASE },
    className: baseClass,
    style: floatStyle,
    onClick,
  };

  if (as === 'li') {
    return <motion.li {...motionProps}>{innerContent}</motion.li>;
  }
  if (as === 'div') {
    return <motion.div {...motionProps}>{innerContent}</motion.div>;
  }
  return <motion.article {...motionProps}>{innerContent}</motion.article>;
}
