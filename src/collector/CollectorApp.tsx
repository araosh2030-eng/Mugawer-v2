import { useApp } from '../context/AppContext';
import { useCitizenAuth } from '../citizen/CitizenAuthContext';
import { PageErrorBoundary } from '../components/PageErrorBoundary';
import { CollectorProvider } from './CollectorContext';
import { CollectorAuthGate } from './components/CollectorAuthGate';
import { CollectorShell } from './components/CollectorShell';
import { CollectorDashboardPage } from './pages/CollectorDashboardPage';
import { BrowseAreasPage } from './pages/BrowseAreasPage';
import { RequestDetailPage } from './pages/RequestDetailPage';
import { MyJobsPage } from './pages/MyJobsPage';
import { RoundPage } from './pages/RoundPage';
import { CollectorWalletPage } from './pages/CollectorWalletPage';
import { FleetPage } from './pages/FleetPage';
import { ReportsPage } from './pages/ReportsPage';
import {
  CollectorAccountPage,
  CollectorSupportPage,
} from './pages/CollectorAccountSupportPages';

function CollectorRouterInner() {
  const { path, lang, navigate } = useApp();
  const { user, loading, logout } = useCitizenAuth();
  const isAr = lang !== 'en';

  if (loading) {
    return (
      <div className="min-h-screen w-full bg-[#0F5B4A] text-[#F3EAD8] flex items-center justify-center p-6">
        <p className="text-sm font-bold">{isAr ? 'جاري تحميل لوحة جهة الجمع...' : 'Loading collector workspace...'}</p>
      </div>
    );
  }

  if (!user) {
    return <CollectorAuthGate />;
  }

  // Strict role isolation: citizens & restaurants cannot access /d/*
  if (user.role !== 'collector_org') {
    const homeRoute = user.role === 'business' ? '/c/dashboard' : '/b/home';
    return (
      <div className="min-h-screen w-full bg-[#0F5B4A] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-[20px] bg-[#FBF6EA] text-[#12352C] p-6 space-y-4 text-start shadow-2xl">
          <h1 className="font-heading text-xl font-bold text-[#0F5B4A]">
            {isAr ? 'هذا القسم مخصص لشركات ومحلات الجمع فقط' : 'Collection Organisations Section Only'}
          </h1>
          <p className="text-sm opacity-85">
            {isAr
              ? 'أنت مسجّل الدخول حالياً بحساب آخر. يمكنك الانتقال إلى قسمك أو تسجيل الخروج للدخول بحساب جهة جمع.'
              : 'You are currently signed in with a different role. Go to your own section or sign out to log in as a collection organisation.'}
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => navigate(homeRoute)}
              className="flex-1 h-11 px-4 rounded-[12px] bg-[#FFD60A] text-[#12352C] text-xs font-extrabold cursor-pointer"
            >
              {isAr ? 'الانتقال إلى قسمي' : 'Go to My Section'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/d/dashboard');
              }}
              className="h-11 px-4 rounded-[12px] bg-[#0F5B4A] text-[#F3EAD8] text-xs font-extrabold cursor-pointer"
            >
              {isAr ? 'تبديل الحساب' : 'Switch Account'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderPage = () => {
    if (path === '/d' || path === '/d/' || path === '/d/dashboard') {
      return <CollectorDashboardPage />;
    }
    if (path === '/d/areas') {
      return <BrowseAreasPage />;
    }
    const reqMatch = path.match(/^\/d\/requests\/([^/]+)$/);
    if (reqMatch) {
      return <RequestDetailPage requestId={decodeURIComponent(reqMatch[1])} />;
    }
    if (path === '/d/my-jobs') {
      return <MyJobsPage />;
    }
    if (path === '/d/round') {
      return <RoundPage />;
    }
    if (path === '/d/wallet') {
      return <CollectorWalletPage />;
    }
    if (path === '/d/fleet') {
      return <FleetPage />;
    }
    if (path === '/d/reports') {
      return <ReportsPage />;
    }
    if (path === '/d/account') {
      return <CollectorAccountPage />;
    }
    if (path === '/d/support') {
      return <CollectorSupportPage />;
    }
    return <CollectorDashboardPage />;
  };

  return (
    <CollectorShell activePath={path}>
      <PageErrorBoundary lang={lang} resetKey={path}>
        {renderPage()}
      </PageErrorBoundary>
    </CollectorShell>
  );
}

export function CollectorApp() {
  return (
    <CollectorProvider>
      <CollectorRouterInner />
    </CollectorProvider>
  );
}
