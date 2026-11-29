import { useMemo, useRef, useState } from 'react';
import { Info, Search } from 'lucide-react';
import { DEMO_STORE_LISTINGS, type DemoStoreListing } from '../data/demoData';
import { useApp } from '../context/AppContext';
import { SectionTransition } from '../components/SectionTransition';
import { SectionBackdrop } from '../components/SectionBackdrop';
import { ListingCard, ListingDetailModal } from '../components/ListingCard';
import { MotionCard, Reveal } from '../components/MotionPrimitives';
import { useSectionSlideOver } from '../lib/sectionReveal';

type CategoryFilter = 'all' | DemoStoreListing['category'];

export function StorePreviewPage() {
  const { lang, dir, t } = useApp();
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [selectedListing, setSelectedListing] = useState<DemoStoreListing | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);

  useSectionSlideOver(pageRef, [dir]);

  const categories: Array<{ key: CategoryFilter; label: string }> = [
    { key: 'all', label: t.storeTeaser.allCategories },
    { key: 'appliances', label: t.storeTeaser.categories.appliances },
    { key: 'furniture', label: t.storeTeaser.categories.furniture },
    { key: 'mobility', label: t.storeTeaser.categories.mobility },
    { key: 'electronics', label: t.storeTeaser.categories.electronics },
  ];

  const filteredListings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEMO_STORE_LISTINGS.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      const copy = item[lang];
      return (
        copy.title.toLowerCase().includes(q) ||
        copy.area.toLowerCase().includes(q) ||
        copy.description.toLowerCase().includes(q) ||
        copy.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [category, query, lang]);

  return (
    <div ref={pageRef} data-slide-stack className="relative w-full overflow-x-clip">
      {/* Header — Native sticky slide-over layer 1 */}
      <div data-slide-layer="true" className="slide-sticky-layer relative z-[1]">
        <section className="relative bg-primary dark:bg-emerald-deep text-secondary pt-[clamp(5.5rem,10svh,7rem)] pb-[clamp(2.25rem,5svh,3.5rem)] overflow-hidden">
          <SectionBackdrop theme="electronics" surface="emerald" />
          <div data-slide-stage className="relative z-10 origin-center">
            <Reveal className="container-fluid text-start space-y-4">
              <p className="text-sm font-semibold text-accent">{t.storeTeaser.demoNotice}</p>
              <h1 className="type-display text-white">{t.storeTeaser.heading}</h1>
              <p className="text-base sm:text-lg text-secondary/90 max-w-2xl">
                {t.storeTeaser.subheading}
              </p>
            </Reveal>
          </div>
        </section>
      </div>

      {/* Filter bar + Grid — LAST SECTION BEFORE FOOTER: STRICT NORMAL FLOW */}
      <div data-slide-tail="true" className="relative z-[10]">
        <SectionTransition from="emerald" to="cream" variant={0} />
        <section className="relative py-[clamp(2.25rem,5svh,3.75rem)] bg-secondary dark:bg-dark-surface text-ink dark:text-secondary min-h-[55svh] overflow-hidden">
          <SectionBackdrop theme="paper" surface="cream" />
          <div className="relative z-10 container-fluid space-y-8">
            {/* P2P Notice */}
            <MotionCard
              as="div"
              className="rounded-lg p-5 bg-white dark:bg-dark-card border border-ink/10 dark:border-secondary/15 flex items-start gap-3 text-start text-base"
            >
              <Info className="w-5 h-5 text-primary dark:text-accent shrink-0 mt-1" aria-hidden="true" />
              <span>{t.storeTeaser.p2pNotice}</span>
            </MotionCard>

            {/* Search & Category chips */}
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="w-4 h-4 text-primary dark:text-accent absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.storeTeaser.searchPlaceholder}
                  aria-label={t.storeTeaser.searchPlaceholder}
                  className="w-full h-11 ps-10 pe-4 rounded-sm border border-ink/20 dark:border-secondary/25 bg-white dark:bg-dark-card text-ink dark:text-secondary text-base"
                />
              </div>

              <div
                role="group"
                aria-label={lang === 'ar' ? 'تصفية حسب التصنيف' : 'Filter by category'}
                className="flex flex-wrap items-center gap-2"
              >
                {categories.map((cat) => {
                  const active = category === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setCategory(cat.key)}
                      aria-pressed={active}
                      className={`btn-interactive h-10 px-4 rounded-sm text-sm font-semibold whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-primary dark:bg-accent text-secondary dark:text-ink'
                          : 'bg-white dark:bg-dark-card text-ink dark:text-secondary border border-ink/12 dark:border-secondary/15 hover:bg-cream-warm dark:hover:bg-emerald-tint'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Listings Grid or Empty State */}
            {filteredListings.length === 0 ? (
              <MotionCard
                as="div"
                className="rounded-lg p-10 bg-white dark:bg-dark-card text-start space-y-4"
              >
                <p className="text-base font-medium">{t.storeTeaser.emptyState}</p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('all');
                    setQuery('');
                  }}
                  className="btn-interactive py-2.5 px-5 rounded-md bg-accent hover:bg-accent-hover text-ink text-sm font-bold cursor-pointer"
                >
                  {t.storeTeaser.allCategories}
                </button>
              </MotionCard>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {filteredListings.map((listing, idx) => (
                  <ListingCard
                    key={listing.id}
                    listing={listing}
                    staggerIndex={idx}
                    onSelect={(item) => setSelectedListing(item)}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        <SectionTransition from="cream" to="footer" variant={1} />
      </div>

      <ListingDetailModal
        listing={selectedListing}
        onClose={() => setSelectedListing(null)}
      />
    </div>
  );
}
