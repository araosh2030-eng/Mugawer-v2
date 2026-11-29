import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Briefcase,
  Building2,
  Compass,
  Globe,
  HelpCircle,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  Route,
  Settings,
  Star,
  Store,
  Sun,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCitizenAuth } from '../../citizen/CitizenAuthContext';
import { BrandLogo } from '../../components/BrandLogo';
import { useCollector } from '../CollectorContext';
import { getCollectorCopy } from '../collectorI18n';
import { CollectorBackdrop } from './CollectorBackdrop';

interface CollectorShellProps {
  activePath: string;
  children: React.ReactNode;
}

type BottomTabId = 'areas' | 'my-jobs' | 'round' | 'wallet' | 'more';

function getActiveTab(path: string, moreOpen: boolean): BottomTabId {
  if (moreOpen) return 'more';
  if (
    path === '/d' ||
    path === '/d/' ||
    path === '/d/dashboard' ||
    path === '/d/areas' ||
    path.startsWith('/d/requests/')
  ) {
    return 'areas';
  }
  if (path === '/d/my-jobs') return 'my-jobs';
  if (path === '/d/round') return 'round';
  if (path === '/d/wallet') return 'wallet';
  return 'more';
}

export function CollectorShell({ activePath, children }: CollectorShellProps) {
  const { lang, setLang, dir, theme, toggleTheme, navigate } = useApp();
  const { logout } = useCitizenAuth();
  const { org } = useCollector();
  const c = getCollectorCopy(lang);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    setMoreOpen(false);
  }, [activePath]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const activeTab = getActiveTab(activePath, moreOpen);

  const bottomItems: Array<{
    id: BottomTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    route?: string;
  }> = [
    { id: 'areas', label: c.nav.areas, icon: MapIcon, route: '/d/dashboard' },
    { id: 'my-jobs', label: c.nav.myJobs, icon: Briefcase, route: '/d/my-jobs' },
    { id: 'round', label: c.nav.round, icon: Route, route: '/d/round' },
    { id: 'wallet', label: c.nav.wallet, icon: Wallet, route: '/d/wallet' },
    { id: 'more', label: c.nav.more, icon: Menu },
  ];

  const moreLinks: Array<{
    label: string;
    route: string;
    icon: React.ComponentType<{ className?: string }>;
    highlight?: boolean;
  }> = [
    { label: c.moreMenu.browseAll, route: '/d/areas', icon: Compass, highlight: true },
    { label: c.moreMenu.fleet, route: '/d/fleet', icon: Truck },
    { label: c.moreMenu.reports, route: '/d/reports', icon: BarChart3 },
    { label: c.moreMenu.account, route: '/d/account', icon: Settings },
    { label: c.moreMenu.support, route: '/d/support', icon: HelpCircle },
  ];

  const handleLogout = async () => {
    setMoreOpen(false);
    await logout();
    navigate('/login');
  };

  return (
    <div
      dir={dir}
      className="relative min-h-screen w-full bg-[#F3EAD8] dark:bg-[#08382E] text-[#12352C] dark:text-[#F3EAD8] flex flex-col overflow-x-clip"
    >
      <CollectorBackdrop />

      {/* Emerald-Forward Street-Utility Top Bar (distinct from Restaurants' cream header) */}
      <header className="no-print sticky top-0 z-30 w-full bg-[#0F5B4A] dark:bg-[#0A4237] text-[#F3EAD8] border-b border-[#F3EAD8]/15 shadow-[0_6px_20px_rgba(10,66,55,0.22)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/d/dashboard')}
              className="rounded-[12px] bg-[#F3EAD8] p-1.5 shrink-0 cursor-pointer"
              aria-label={c.isAr ? 'مُجاور - الرئيسية لجهات الجمع' : 'Mugawer - Collectors Home'}
            >
              <BrandLogo variant="navbar" onDarkSurface={false} showWordmark={false} />
            </button>
            <div className="min-w-0 text-start">
              <div className="flex items-center gap-2">
                <span className="font-heading text-sm sm:text-base font-bold truncate text-[#FFFFFF]">
                  {org?.orgName ?? (c.isAr ? 'جهة جمع مُجاور' : 'Mugawer Collector Org')}
                </span>
                {org && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] bg-[#FFD60A] text-[#12352C] text-[11px] font-extrabold shrink-0">
                    {org.kind === 'company' ? (
                      <Building2 className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Store className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span>{org.kind === 'company' ? c.orgKinds.shortCompany : c.orgKinds.shortShop}</span>
                  </span>
                )}
              </div>
              {org && (
                <div className="flex items-center gap-2 text-[11px] text-[#F3EAD8]/85 truncate">
                  <span className="truncate">{org.responsibleName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 font-bold text-[#FFD60A] num-ltr shrink-0">
                    <Star className="w-3 h-3 fill-[#FFD60A] text-[#FFD60A]" aria-hidden="true" />
                    {org.ratingScore.toFixed(1)}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
              aria-label={c.isAr ? 'تبديل اللغة إلى الإنجليزية' : 'Switch language to Arabic'}
              className="h-9 px-2.5 rounded-[10px] bg-[#0A4237] hover:bg-[#14584A] border border-[#F3EAD8]/20 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#FFD60A]" aria-hidden="true" />
              <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={c.isAr ? 'تبديل الوضع الليلي' : 'Toggle theme'}
              className="w-9 h-9 rounded-[10px] bg-[#0A4237] hover:bg-[#14584A] border border-[#F3EAD8]/20 inline-flex items-center justify-center cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#FFD60A]" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-[#F3EAD8]" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area — generous pb-36 sm:pb-40 guarantees zero overlap with bottom nav */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-36 sm:pb-40 text-start">
        {children}
      </main>

      {/* More Bottom Sheet */}
      <AnimatePresence>
        {moreOpen && (
          <>
            <motion.div
              key="col-more-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setMoreOpen(false)}
              className="no-print fixed inset-0 z-40 bg-[#0A4237]/60"
              aria-hidden="true"
            />
            <motion.div
              key="col-more-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={c.moreMenu.title}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="no-print fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
            >
              <div className="w-full max-w-xl rounded-[20px] bg-[#FBF6EA] dark:bg-[#0D4D3F] text-[#12352C] dark:text-[#F3EAD8] border border-[#0F5B4A]/25 dark:border-[#F3EAD8]/20 shadow-[0_16px_40px_rgba(10,66,55,0.38)] p-5 max-h-[78vh] overflow-y-auto">
                <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-[#0F5B4A]/15 dark:border-[#F3EAD8]/15">
                  <div>
                    <h2 className="font-heading text-base font-bold">{c.moreMenu.title}</h2>
                    {org && (
                      <p className="text-xs opacity-80 mt-0.5 flex items-center gap-1.5">
                        <span>{org.orgName}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5 font-bold text-[#0F5B4A] dark:text-[#FFD60A] num-ltr">
                          <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                          {org.ratingScore.toFixed(1)} ({org.ratingCount})
                        </span>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setMoreOpen(false)}
                    aria-label={c.close}
                    className="w-10 h-10 rounded-[12px] bg-[#F3EAD8] dark:bg-[#0A4237] inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {moreLinks.map((item) => {
                    const Icon = item.icon;
                    const isCurrent = activePath === item.route;
                    return (
                      <button
                        key={item.route}
                        type="button"
                        onClick={() => {
                          setMoreOpen(false);
                          navigate(item.route);
                        }}
                        className={`min-h-[48px] px-3.5 py-3 rounded-[14px] flex items-center gap-2.5 text-start font-bold text-sm cursor-pointer transition-colors ${
                          item.highlight
                            ? 'bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C]'
                            : isCurrent
                              ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                              : 'bg-[#F3EAD8] dark:bg-[#0A4237] hover:bg-[#EDE0C8] dark:hover:bg-[#14584A]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 pt-3 border-t border-[#0F5B4A]/15 dark:border-[#F3EAD8]/15 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      navigate('/');
                    }}
                    className="text-xs font-bold text-[#0F5B4A] dark:text-[#FFD60A] underline cursor-pointer"
                  >
                    {c.backToSite}
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#0F5B4A]/10 hover:bg-[#0F5B4A]/20 text-[#12352C] dark:text-[#FFD60A] text-xs font-extrabold cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{c.moreMenu.logout}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Bottom Navigation Bar — Solid #0F5B4A on ALL screen sizes, 5 items, animated canary pill */}
      <nav
        aria-label={c.isAr ? 'التنقل الرئيسي لجهات الجمع' : 'Collectors primary navigation'}
        data-testid="collector-bottom-nav"
        className="no-print fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pointer-events-none"
      >
        <div className="pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 p-1.5 rounded-[22px] bg-[#0F5B4A] dark:bg-[#0A4237] border border-[#F3EAD8]/25 shadow-[0_12px_32px_rgba(10,66,55,0.42)] max-w-full">
          {bottomItems.map((item) => {
            const Icon = item.icon;
            const isSelected = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                layout
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => {
                  if (item.id === 'more') {
                    setMoreOpen((prev) => !prev);
                  } else if (item.route) {
                    setMoreOpen(false);
                    navigate(item.route);
                  }
                }}
                aria-label={item.label}
                aria-current={isSelected && item.id !== 'more' ? 'page' : undefined}
                aria-expanded={item.id === 'more' ? moreOpen : undefined}
                data-selected={isSelected ? 'true' : 'false'}
                className={`min-h-[46px] min-w-[46px] px-3 rounded-[16px] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-[#FFD60A] ${
                  isSelected
                    ? 'bg-[#FFD60A] text-[#12352C] font-extrabold shadow-sm px-4'
                    : 'text-[#F3EAD8] hover:text-[#FFD60A] hover:bg-[#0A4237]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <AnimatePresence initial={false} mode="popLayout">
                  {isSelected && (
                    <motion.span
                      key={`col-label-${item.id}`}
                      initial={{ opacity: 0, width: 0 }}
                      animate={{ opacity: 1, width: 'auto' }}
                      exit={{ opacity: 0, width: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="font-ui text-xs sm:text-sm font-extrabold whitespace-nowrap overflow-hidden"
                    >
                      {item.label}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
