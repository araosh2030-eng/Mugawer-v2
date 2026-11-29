import { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { initSmoothScroll, refreshScrollTriggers } from './lib/smoothScroll';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { CitizensPage } from './pages/CitizensPage';
import { AboutPage } from './pages/AboutPage';
import { ServicesPage } from './pages/ServicesPage';
import { StorePreviewPage } from './pages/StorePreviewPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ApplyRiderPage } from './pages/ApplyRiderPage';
import { ContactPage, PrivacyPage, TermsPage } from './pages/LegalPages';

import { CitizenAuthProvider } from './citizen/CitizenAuthContext';
import { CitizenApp } from './citizen/CitizenApp';
import { BusinessApp } from './business/BusinessApp';
import { CollectorApp } from './collector/CollectorApp';
import { PageErrorBoundary } from './components/PageErrorBoundary';

function PublicRouterView() {
  const { path, dir, lang } = useApp();
  const isCitizenApp = path === '/b' || path.startsWith('/b/');
  const isBusinessApp = path === '/c' || path.startsWith('/c/');
  const isCollectorApp = path === '/d' || path.startsWith('/d/');

  // Initialize Lenis smooth scroll once at the app root and bind to GSAP ScrollTrigger
  useEffect(() => {
    const cleanup = initSmoothScroll();
    const onLoad = () => refreshScrollTriggers();
    window.addEventListener('load', onLoad);
    return () => {
      window.removeEventListener('load', onLoad);
      cleanup();
    };
  }, []);

  // Keep ScrollTrigger geometry accurate after route or RTL/LTR direction changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      refreshScrollTriggers();
    }, 100);
    return () => window.clearTimeout(timer);
  }, [path, dir]);

  if (isCitizenApp) {
    return <CitizenApp />;
  }

  if (isBusinessApp) {
    return <BusinessApp />;
  }

  if (isCollectorApp) {
    return <CollectorApp />;
  }

  const renderPage = () => {
    switch (path) {
      case '/':
        return <HomePage />;
      case '/citizens':
        return <CitizensPage />;
      case '/about':
        return <AboutPage />;
      case '/services':
        return <ServicesPage />;
      case '/store-preview':
        return <StorePreviewPage />;
      case '/login':
        return <LoginPage />;
      case '/register':
        return <RegisterPage />;
      case '/apply-rider':
        return <ApplyRiderPage />;
      case '/legal/terms':
        return <TermsPage />;
      case '/legal/privacy':
        return <PrivacyPage />;
      case '/contact':
        return <ContactPage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-primary dark:bg-emerald-deep overflow-x-clip">
      <Navbar />
      <main className="flex-1 w-full overflow-x-clip">
        <PageErrorBoundary lang={lang} resetKey={path}>
          {renderPage()}
        </PageErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <CitizenAuthProvider>
          <PublicRouterView />
        </CitizenAuthProvider>
      </AppProvider>
    </MotionConfig>
  );
}
