import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { TRANSLATIONS, type Lang, type Translations } from '../data/translations';
import { refreshScrollTriggers, scrollToTarget } from '../lib/smoothScroll';

export type Theme = 'light' | 'dark';

interface AppContextValue {
  lang: Lang;
  dir: 'rtl' | 'ltr';
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  t: Translations;
  path: string;
  searchParams: URLSearchParams;
  navigate: (to: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function parseLocation(): { path: string; search: string } {
  if (typeof window === 'undefined') {
    return { path: '/', search: '' };
  }
  return {
    path: window.location.pathname || '/',
    search: window.location.search || '',
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    if (typeof window === 'undefined') return 'ar';
    const saved = window.localStorage.getItem('mugawer-lang');
    return saved === 'en' ? 'en' : 'ar';
  });

  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window === 'undefined') return 'light';
    const saved = window.localStorage.getItem('mugawer-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [loc, setLoc] = useState(parseLocation);

  const dir: 'rtl' | 'ltr' = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute('lang', lang);
    html.setAttribute('dir', dir);
    window.localStorage.setItem('mugawer-lang', lang);
    document.title =
      lang === 'ar'
        ? 'مُجاور — سوق التدوير في منطقتك | MUGAWER'
        : 'MUGAWER — Neighborhood recycling marketplace';
  }, [lang, dir]);

  useEffect(() => {
    const html = document.documentElement;
    if (theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    window.localStorage.setItem('mugawer-theme', theme);
  }, [theme]);

  useEffect(() => {
    const handlePopState = () => {
      setLoc(parseLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const setLang = useCallback((next: Lang) => setLangState(next), []);
  const toggleLang = useCallback(() => setLangState((prev) => (prev === 'ar' ? 'en' : 'ar')), []);
  const setTheme = useCallback((next: Theme) => setThemeState(next), []);
  const toggleTheme = useCallback(() => setThemeState((prev) => (prev === 'light' ? 'dark' : 'light')), []);

  const navigate = useCallback((to: string) => {
    if (typeof window === 'undefined') return;
    if (to.startsWith('#')) {
      scrollToTarget(to, { offset: -88 });
      return;
    }

    const [pathAndQuery, hash] = to.split('#');
    const [rawPath, rawSearch] = pathAndQuery.split('?');
    const nextPath = rawPath || '/';
    const nextSearch = rawSearch ? `?${rawSearch}` : '';
    const fullUrl = `${nextPath}${nextSearch}${hash ? `#${hash}` : ''}`;

    window.history.pushState({}, '', fullUrl);
    setLoc({ path: nextPath, search: nextSearch });

    if (hash) {
      window.setTimeout(() => {
        scrollToTarget(`#${hash}`, { offset: -88 });
      }, 80);
    } else {
      scrollToTarget(0, { immediate: true });
    }
    window.setTimeout(() => {
      refreshScrollTriggers();
    }, 120);
  }, []);

  const searchParams = useMemo(() => new URLSearchParams(loc.search), [loc.search]);

  const value = useMemo<AppContextValue>(
    () => ({
      lang,
      dir,
      setLang,
      toggleLang,
      theme,
      setTheme,
      toggleTheme,
      t: TRANSLATIONS[lang],
      path: loc.path,
      searchParams,
      navigate,
    }),
    [lang, dir, setLang, toggleLang, theme, setTheme, toggleTheme, loc.path, searchParams, navigate]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within AppProvider');
  }
  return ctx;
}
