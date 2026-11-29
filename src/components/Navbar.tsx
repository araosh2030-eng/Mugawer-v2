import { useEffect, useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from './BrandLogo';
import { Link } from './Link';

export function Navbar() {
  const { lang, toggleLang, theme, toggleTheme, t, path } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { to: '/', label: t.nav.home },
    { to: '/citizens', label: t.nav.citizens },
    { to: '/services', label: t.nav.services },
    { to: '/store-preview', label: t.nav.storePreview },
    { to: '/about', label: t.nav.about },
  ];

  useEffect(() => {
    setMobileOpen(false);
  }, [path]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const isDark = theme === 'dark';

  return (
    <header className="fixed top-0 inset-x-0 z-50 px-3 sm:px-6 pt-3 sm:pt-4 pointer-events-none">
      <div className="w-full max-w-[min(94%,82rem)] mx-auto pointer-events-auto">
        <nav
          aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Main navigation'}
          className="glass-navbar h-[4rem] rounded-[999px] px-3 sm:px-5 flex items-center justify-between gap-3 sm:gap-4"
        >
          {/* Brand Zone — fixed rem logo slot (90% root scale) with zero tile in light and dark */}
          <Link
            to="/"
            className="inline-flex items-center h-[2.75rem] shrink-0 rounded-[999px] focus-visible:outline-2"
            aria-label={lang === 'ar' ? 'مُجاور — الصفحة الرئيسية' : 'Mugawer — Home'}
          >
            <BrandLogo
              variant="navbar"
              onDarkSurface={isDark}
              showWordmark={true}
              showTagline={false}
              wordmarkTone={isDark ? 'cream' : 'ink'}
            />
          </Link>

          {/* Desktop Navigation Links */}
          <ul className="hidden lg:flex items-center gap-6 list-none m-0 p-0">
            {navLinks.map((item) => {
              const active = path === item.to;
              return (
                <li key={item.to} className="shrink-0">
                  <Link
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={`font-ui relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                      active
                        ? isDark
                          ? 'text-[#FFD60A] font-semibold'
                          : 'text-[#0F5B4A] font-semibold'
                        : isDark
                          ? 'text-[#F3EAD8] hover:text-[#FFD60A]'
                          : 'text-[#12352C] hover:text-[#0F5B4A]'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className={`block h-[2px] w-full rounded-full mt-0.5 ${
                          isDark ? 'bg-[#FFD60A]' : 'bg-[#0F5B4A]'
                        }`}
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Controls + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {/* AR/EN Capsule Switch */}
            <button
              type="button"
              onClick={toggleLang}
              aria-label={t.nav.langSwitchAria}
              className={`btn-interactive h-9 px-3 rounded-capsule text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
                isDark
                  ? 'border-secondary/25 bg-dark-surface text-secondary hover:bg-emerald-tint'
                  : 'border-primary/20 bg-secondary text-ink hover:bg-cream-warm'
              }`}
            >
              {t.nav.langSwitchLabel}
            </button>

            {/* Dark/Light Capsule Switch */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t.nav.themeToggleAria}
              aria-pressed={isDark}
              className={`btn-interactive h-9 px-3 rounded-capsule inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
                isDark
                  ? 'border-secondary/25 bg-dark-surface text-secondary hover:bg-emerald-tint'
                  : 'border-primary/20 bg-secondary text-ink hover:bg-cream-warm'
              }`}
            >
              {isDark ? <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              <span className="hidden sm:inline">{isDark ? t.nav.themeLight : t.nav.themeDark}</span>
            </button>

            {/* Primary Login CTA (Canary with Ink text) */}
            <Link
              to="/login"
              className="font-ui btn-interactive hidden sm:inline-flex items-center justify-center h-9 px-4 rounded-capsule bg-accent hover:bg-accent-hover text-ink text-sm font-semibold whitespace-nowrap shrink-0"
            >
              {t.nav.login}
            </Link>

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
              className={`btn-interactive lg:hidden h-10 w-10 rounded-capsule inline-flex items-center justify-center cursor-pointer ${
                isDark
                  ? 'bg-dark-surface text-secondary hover:bg-emerald-tint'
                  : 'bg-secondary text-ink hover:bg-cream-warm'
              }`}
            >
              {mobileOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
        </nav>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div
            id="mobile-nav-drawer"
            className={`lg:hidden mt-2 rounded-lg p-4 border shadow-float ${
              isDark
                ? 'bg-emerald-deep border-secondary/20 text-secondary'
                : 'bg-white border-cream-warm text-ink'
            }`}
          >
            <ul className="flex flex-col gap-1 list-none m-0 p-0">
              {navLinks.map((item) => {
                const active = path === item.to;
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      aria-current={active ? 'page' : undefined}
                      className={`block px-4 py-3 rounded-[14px] text-base font-medium transition-colors ${
                        active
                          ? isDark
                            ? 'bg-[#14584A] text-[#FFD60A] font-semibold'
                            : 'bg-[#F3EAD8] text-[#0F5B4A] font-semibold'
                          : isDark
                            ? 'text-[#F3EAD8] hover:bg-[#0E4A3D]'
                            : 'text-[#12352C] hover:bg-[#F3EAD8]/70'
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 pt-3 border-t border-current/15 grid grid-cols-2 gap-2">
              <Link
                to="/login"
                className="inline-flex items-center justify-center py-3 px-4 rounded-[14px] bg-[#FFD60A] hover:bg-[#F0C400] text-[#12352C] text-sm font-semibold"
              >
                {t.nav.login}
              </Link>
              <Link
                to="/register"
                className={`inline-flex items-center justify-center py-3 px-4 rounded-[14px] text-sm font-semibold border ${
                  isDark
                    ? 'border-[#F3EAD8]/30 text-[#F3EAD8] hover:bg-[#14584A]'
                    : 'border-[#0F5B4A]/25 text-[#0F5B4A] hover:bg-[#F3EAD8]'
                }`}
              >
                {t.nav.register}
              </Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
