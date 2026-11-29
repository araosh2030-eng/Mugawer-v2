import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Gift,
  Grid2x2,
  HelpCircle,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  PlusCircle,
  Recycle,
  ShoppingCart,
  Store,
  Sun,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCitizenAuth } from '../CitizenAuthContext';
import { CITIZEN_NAV_ITEMS, getCitizenCopy, type CitizenNavKey } from '../citizenI18n';
import { BrandLogo } from '../../components/BrandLogo';
import { formatEgp } from '../../lib/money';

const SIDEBAR_STORAGE_KEY = 'mugawer_citizen_sidebar_collapsed';

const NAV_ICONS: Record<CitizenNavKey, React.ComponentType<{ className?: string }>> = {
  home: Home,
  sell: Recycle,
  store: Store,
  newListing: PlusCircle,
  myListings: Package,
  storeChat: MessageSquare,
  storeCart: ShoppingCart,
  categories: Grid2x2,
  offers: Gift,
  orders: ClipboardList,
  wallet: Wallet,
  points: Award,
  account: User,
  support: HelpCircle,
};

interface FloatingTooltipState {
  label: string;
  top: number;
  anchorX: number;
}

interface CitizenShellProps {
  activePath: string;
  children: React.ReactNode;
}

/**
 * Full Citizens Web App Layout:
 * - Desktop: Collapsible floating glass sidebar rail (like a vertical floating navbar),
 *   with rounded corners on all edges and clear margin from top, bottom, and screen edge
 *   (RIGHT edge in Arabic RTL, LEFT edge in English LTR).
 * - Collapsed state: slim tall rail showing user's profile picture at the top + nav icons only,
 *   with hover tooltips showing each page name and state persisted in localStorage.
 * - Mobile/tablet (< lg): slide-over drawer.
 */
export function CitizenShell({ activePath, children }: CitizenShellProps) {
  const { lang, dir, toggleLang, theme, toggleTheme, navigate } = useApp();
  const { user, walletBalancePiasters, pointsBalance, unreadChatsCount, logout } = useCitizenAuth();
  const c = getCitizenCopy(lang);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [tooltip, setTooltip] = useState<FloatingTooltipState | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (!collapsed) {
      setTooltip(null);
    }
  }, [collapsed]);

  const currentNav =
    CITIZEN_NAV_ITEMS.find((item) => item.path === activePath) ?? CITIZEN_NAV_ITEMS[0];

  const handleNavClick = (to: string) => {
    setDrawerOpen(false);
    setTooltip(null);
    navigate(to);
  };

  const handleLogout = async () => {
    setTooltip(null);
    await logout();
    navigate('/login');
  };

  const showCollapsedTip = (label: string, el: HTMLElement) => {
    if (!collapsed) return;
    const rect = el.getBoundingClientRect();
    const railRect = asideRef.current?.getBoundingClientRect();
    // In RTL, sidebar is on the right so tooltip opens to its LEFT (railRect.left - 10).
    // In LTR, sidebar is on the left so tooltip opens to its RIGHT (railRect.right + 10).
    const anchorX =
      dir === 'rtl'
        ? (railRect ? railRect.left : rect.left) - 10
        : (railRect ? railRect.right : rect.right) + 10;
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
      anchorX,
    });
  };

  const hideCollapsedTip = () => setTooltip(null);

  const toggleCollapseLabel = collapsed
    ? lang === 'ar'
      ? 'توسيع القائمة الجانبية'
      : 'Expand sidebar'
    : lang === 'ar'
      ? 'طي القائمة الجانبية'
      : 'Collapse sidebar';

  // Directional collapse chevron icon matching RTL (right sidebar) & LTR (left sidebar)
  const CollapseIcon =
    dir === 'rtl'
      ? collapsed
        ? ChevronLeft
        : ChevronRight
      : collapsed
        ? ChevronRight
        : ChevronLeft;

  const renderUserAvatar = (sizeClass = 'w-9 h-9 text-sm') => {
    if (!user) return null;
    if (user.photo) {
      return (
        <img
          src={user.photo}
          alt={user.firstName}
          className={`${sizeClass} rounded-full object-cover border-2 border-[#FFD60A]/80 shrink-0`}
        />
      );
    }
    return (
      <span
        className={`${sizeClass} font-heading rounded-full bg-[#FFD60A] text-[#12352C] font-bold inline-flex items-center justify-center shrink-0 shadow-xs`}
      >
        {user.firstName.charAt(0).toUpperCase()}
      </span>
    );
  };

  const renderSidebarContent = (isDesktopRail: boolean) => {
    const isMini = isDesktopRail && collapsed;

    return (
      <div
        className={`flex flex-col h-full text-[#F3EAD8] overflow-hidden ${
          isDesktopRail
            ? 'rounded-[22px] bg-[#0F5B4A]/88 dark:bg-[#08382E]/86 backdrop-blur-xl border border-[#F3EAD8]/22 shadow-[0_14px_40px_rgba(10,66,55,0.28)]'
            : 'bg-[#0F5B4A] dark:bg-[#08382E] border-e border-[#F3EAD8]/15'
        }`}
      >
        {/* Top Header: Expanded = BrandLogo + Toggle | Collapsed = User Avatar + Expand Button */}
        {isMini ? (
          <div className="py-3.5 px-2 flex flex-col items-center gap-2.5 border-b border-[#F3EAD8]/14 shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('/b/account')}
              onMouseEnter={(e) =>
                showCollapsedTip(
                  user ? `${user.firstName} ${user.secondName}` : c.nav.account,
                  e.currentTarget
                )
              }
              onMouseLeave={hideCollapsedTip}
              onFocus={(e) =>
                showCollapsedTip(
                  user ? `${user.firstName} ${user.secondName}` : c.nav.account,
                  e.currentTarget
                )
              }
              onBlur={hideCollapsedTip}
              aria-label={c.nav.account}
              className="rounded-full focus:outline-none focus:ring-2 focus:ring-[#FFD60A] cursor-pointer"
            >
              {renderUserAvatar('w-10 h-10 text-sm')}
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              onMouseEnter={(e) => showCollapsedTip(toggleCollapseLabel, e.currentTarget)}
              onMouseLeave={hideCollapsedTip}
              onFocus={(e) => showCollapsedTip(toggleCollapseLabel, e.currentTarget)}
              onBlur={hideCollapsedTip}
              aria-label={toggleCollapseLabel}
              aria-expanded={false}
              className="w-9 h-9 rounded-[12px] bg-[#0A4237]/75 hover:bg-[#FFD60A] text-[#FFD60A] hover:text-[#12352C] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <CollapseIcon className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            <div className="h-16 px-4 flex items-center justify-between gap-2 border-b border-[#F3EAD8]/14 shrink-0">
              <button
                type="button"
                onClick={() => handleNavClick('/b/home')}
                className="inline-flex items-center gap-2 text-start cursor-pointer min-w-0"
              >
                <BrandLogo
                  variant="navbar"
                  onDarkSurface={true}
                  showWordmark={true}
                  showTagline={false}
                  wordmarkTone="cream"
                />
              </button>

              {isDesktopRail ? (
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  aria-label={toggleCollapseLabel}
                  aria-expanded={true}
                  title={toggleCollapseLabel}
                  className="w-8 h-8 rounded-[10px] bg-[#0A4237]/65 hover:bg-[#FFD60A] text-[#F3EAD8] hover:text-[#12352C] inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <CollapseIcon className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label={c.close}
                  className="lg:hidden p-1.5 rounded-[8px] hover:bg-[#0A4237] text-[#F3EAD8] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Citizen Identity Strip (Expanded) */}
            {user && (
              <button
                type="button"
                onClick={() => handleNavClick('/b/account')}
                className="w-full px-4 py-3 border-b border-[#F3EAD8]/14 bg-[#0A4237]/45 hover:bg-[#0A4237]/70 transition-colors shrink-0 text-start cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  {renderUserAvatar('w-9 h-9 text-sm')}
                  <div className="min-w-0">
                    <p className="font-heading text-sm font-bold truncate">
                      {user.firstName} {user.secondName}
                    </p>
                    <p className="font-ui num-ltr text-[11px] text-[#F3EAD8]/75 truncate">
                      @{user.username}
                    </p>
                  </div>
                </div>
              </button>
            )}
          </>
        )}

        {/* 14 Sidebar Navigation Links */}
        <nav
          aria-label={c.appTag}
          onScroll={hideCollapsedTip}
          className={`flex-1 overflow-y-auto py-3 space-y-1 ${isMini ? 'px-2' : 'px-3'}`}
        >
          {CITIZEN_NAV_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.key];
            const isActive = activePath === item.path;
            const label = c.nav[item.key];
            const unreadBadge = item.key === 'storeChat' && unreadChatsCount > 0 ? unreadChatsCount : 0;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleNavClick(item.path)}
                onMouseEnter={(e) =>
                  showCollapsedTip(
                    unreadBadge > 0 ? `${label} (${unreadBadge})` : label,
                    e.currentTarget
                  )
                }
                onMouseLeave={hideCollapsedTip}
                onFocus={(e) =>
                  showCollapsedTip(
                    unreadBadge > 0 ? `${label} (${unreadBadge})` : label,
                    e.currentTarget
                  )
                }
                onBlur={hideCollapsedTip}
                aria-current={isActive ? 'page' : undefined}
                aria-label={isMini ? label : undefined}
                className={`font-ui relative w-full flex items-center rounded-[12px] text-sm font-semibold transition-colors cursor-pointer ${
                  isMini
                    ? 'justify-center h-10 px-0'
                    : 'gap-3 px-3 py-2.5 text-start'
                } ${
                  isActive
                    ? 'bg-[#FFD60A] text-[#12352C] font-bold shadow-xs'
                    : 'text-[#F3EAD8]/90 hover:bg-[#0A4237]/80 hover:text-[#F3EAD8]'
                }`}
              >
                <Icon
                  className={`${isMini ? 'w-5 h-5' : 'w-4 h-4'} shrink-0 ${
                    isActive ? 'text-[#12352C]' : 'text-[#FFD60A]/90'
                  }`}
                />
                {!isMini && <span className="truncate flex-1">{label}</span>}
                {unreadBadge > 0 && (
                  <span
                    data-testid="sidebar-chat-unread-badge"
                    className={`num-ltr inline-flex items-center justify-center rounded-full text-[10px] font-extrabold leading-none ${
                      isMini
                        ? 'absolute top-1 end-1 min-w-[16px] h-4 px-1'
                        : 'min-w-[20px] h-5 px-1.5 shrink-0'
                    } ${
                      isActive
                        ? 'bg-[#0F5B4A] text-[#F3EAD8]'
                        : 'bg-[#FFD60A] text-[#12352C]'
                    }`}
                  >
                    {unreadBadge > 99 ? '99+' : unreadBadge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Utility Links */}
        <div
          className={`border-t border-[#F3EAD8]/14 space-y-1.5 shrink-0 ${
            isMini ? 'p-2 flex flex-col items-center' : 'p-3'
          }`}
        >
          <button
            type="button"
            onClick={() => handleNavClick('/')}
            onMouseEnter={(e) => showCollapsedTip(c.backToSite, e.currentTarget)}
            onMouseLeave={hideCollapsedTip}
            onFocus={(e) => showCollapsedTip(c.backToSite, e.currentTarget)}
            onBlur={hideCollapsedTip}
            aria-label={isMini ? c.backToSite : undefined}
            className={`w-full flex items-center rounded-[12px] text-xs font-semibold text-[#F3EAD8]/85 hover:bg-[#0A4237]/80 transition-colors cursor-pointer ${
              isMini ? 'justify-center h-9 px-0' : 'gap-2.5 px-3 py-2'
            }`}
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            {!isMini && <span className="truncate">{c.backToSite}</span>}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            onMouseEnter={(e) => showCollapsedTip(c.signOut, e.currentTarget)}
            onMouseLeave={hideCollapsedTip}
            onFocus={(e) => showCollapsedTip(c.signOut, e.currentTarget)}
            onBlur={hideCollapsedTip}
            aria-label={isMini ? c.signOut : undefined}
            className={`w-full flex items-center rounded-[12px] text-xs font-semibold text-[#FFD60A] hover:bg-[#0A4237]/80 transition-colors cursor-pointer ${
              isMini ? 'justify-center h-9 px-0' : 'gap-2.5 px-3 py-2'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!isMini && <span className="truncate">{c.signOut}</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      dir={dir}
      className="min-h-screen w-full flex bg-[#F3EAD8] dark:bg-[#0A332A] text-[#12352C] dark:text-[#F3EAD8] overflow-x-clip"
    >
      {/* Desktop Floating Collapsible Glass Sidebar (RIGHT in AR RTL, LEFT in EN LTR, never touches screen edges) */}
      <aside
        ref={asideRef}
        data-testid="citizen-sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={`hidden lg:block shrink-0 sticky top-0 h-screen py-3 ps-3 pe-1 z-40 transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          collapsed ? 'w-[86px]' : 'w-[276px]'
        }`}
      >
        {renderSidebarContent(true)}
      </aside>

      {/* Fixed Hover Tooltip for Collapsed Rail (never clipped by nav scroll, zero horizontal overflow) */}
      {collapsed && tooltip && (
        <div
          role="tooltip"
          style={{
            top: `${tooltip.top}px`,
            left: `${tooltip.anchorX}px`,
            transform: dir === 'rtl' ? 'translate(-100%, -50%)' : 'translate(0, -50%)',
          }}
          className="hidden lg:block fixed z-50 pointer-events-none px-3 py-1.5 rounded-[10px] bg-[#12352C] dark:bg-[#FFD60A] text-[#F3EAD8] dark:text-[#12352C] text-xs font-bold whitespace-nowrap shadow-lg border border-[#F3EAD8]/15"
        >
          {tooltip.label}
        </div>
      )}

      {/* Mobile Drawer Overlay */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">
            {renderSidebarContent(false)}
          </div>
          <button
            type="button"
            aria-label={c.close}
            onClick={() => setDrawerOpen(false)}
            className="flex-1 bg-[#08241E]/60 backdrop-blur-xs cursor-pointer"
          />
        </div>
      )}

      {/* Main App Workspace — smoothly adjusts width as the floating sidebar collapses/expands */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-[#F3EAD8]/95 dark:bg-[#0A332A]/95 backdrop-blur-md border-b border-[#12352C]/12 dark:border-[#F3EAD8]/12 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={c.menu}
              className="lg:hidden p-2 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="font-ui text-xs font-semibold text-[#0F5B4A] dark:text-[#FFD60A]">
                {c.appTag}
              </p>
              <h1 data-testid="citizen-page-title" className="font-heading text-base sm:text-lg font-bold truncate py-0.5">
                {c.nav[currentNav.key]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact Wallet & Points Live Readout */}
            <button
              type="button"
              onClick={() => navigate('/b/wallet')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/12 dark:border-[#F3EAD8]/15 text-xs font-bold hover:border-[#0F5B4A] cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-[#0F5B4A] dark:text-[#FFD60A]" />
              <span>
                <span className="num-ltr">{formatEgp(walletBalancePiasters)}</span> {c.currency}
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/b/points')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-bold hover:bg-[#0A4237] cursor-pointer"
            >
              <Award className="w-3.5 h-3.5 text-[#FFD60A]" />
              <span>
                <span className="num-ltr">{pointsBalance}</span> {c.pointsUnit}
              </span>
            </button>

            {/* Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="h-9 px-3 rounded-[10px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 text-xs font-bold hover:border-[#0F5B4A] cursor-pointer"
            >
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="h-9 w-9 rounded-[10px] bg-white dark:bg-[#0D4D3F] border border-[#12352C]/15 dark:border-[#F3EAD8]/20 inline-flex items-center justify-center hover:border-[#0F5B4A] cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#FFD60A]" />
              ) : (
                <Moon className="w-4 h-4 text-[#0F5B4A]" />
              )}
            </button>
          </div>
        </header>

        {/* Workspace Page Container */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 py-6 overflow-x-clip">
          {children}
        </main>
      </div>
    </div>
  );
}
