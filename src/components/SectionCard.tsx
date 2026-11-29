import { ArrowRight, Check } from 'lucide-react';
import { Link } from './Link';
import { MotionCard } from './MotionPrimitives';

interface SectionCardProps {
  title: string;
  audience: string;
  description: string;
  highlights: string[];
  ctaLabel: string;
  href: string;
  statusLabel: string;
  reveal?: 'motion' | 'gsap' | 'none';
  staggerIndex?: number;
}

export function SectionCard({
  title,
  audience,
  description,
  highlights,
  ctaLabel,
  href,
  statusLabel,
  reveal = 'motion',
  staggerIndex = 0,
}: SectionCardProps) {
  return (
    <MotionCard
      as="article"
      reveal={reveal}
      staggerIndex={staggerIndex}
      className="h-full flex flex-col justify-between rounded-lg p-5 sm:p-6 lg:p-7 bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/12 dark:border-secondary/15 text-start"
    >
      <div>
        <p className="text-sm font-semibold text-primary dark:text-accent mb-2.5">
          <span>{audience}</span>
          <span aria-hidden="true"> · </span>
          <span>{statusLabel}</span>
        </p>

        <h3 className="font-heading type-h2 mb-3 text-ink dark:text-secondary">{title}</h3>

        <p className="font-ui text-base leading-relaxed mb-5 text-ink/85 dark:text-secondary/85">
          {description}
        </p>

        <ul className="space-y-2.5 mb-6 list-none p-0 m-0">
          {highlights.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-base text-ink dark:text-secondary">
              <Check
                className="w-4 h-4 mt-1.5 shrink-0 text-primary dark:text-accent"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <Link
          to={href}
          className="btn-interactive font-ui w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-md text-base font-semibold bg-secondary hover:bg-cream-warm dark:bg-emerald-deep dark:hover:bg-emerald-tint text-ink dark:text-secondary"
        >
          <span>{ctaLabel}</span>
          <ArrowRight className="w-4 h-4 icon-directional shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </MotionCard>
  );
}
