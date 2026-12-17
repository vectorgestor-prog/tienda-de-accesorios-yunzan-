import { Suspense, lazy, useEffect, useState } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { MapsProvider } from './components/MapsProvider';
import { Navbar } from './components/Navbar';
import { OptionsSidebar, SidebarEdgeTab } from './components/OptionsSidebar';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PartnerNoticeBanner } from './components/PartnerNoticeBanner';
import { ProductDetailModal } from './components/ProductDetailModal';
import { RatesBar } from './components/RatesBar';
import { WhatsAppFab } from './components/WhatsAppFab';
import { I18nProvider, useI18n } from './context/I18nContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { recordGlobalWebClick } from './lib/analyticsTracker';
import { HomePage } from './pages/HomePage';

const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const ClientPortalPage = lazy(() =>
  import('./pages/ClientPortalPage').then((m) => ({ default: m.ClientPortalPage }))
);
const TrackOrderPage = lazy(() =>
  import('./pages/TrackOrderPage').then((m) => ({ default: m.TrackOrderPage }))
);
const InvoiceModal = lazy(() =>
  import('./components/InvoiceModal').then((m) => ({ default: m.InvoiceModal }))
);
const LegalCompliancePage = lazy(() =>
  import('./pages/LegalCompliancePage').then((m) => ({ default: m.LegalCompliancePage }))
);

function RouteLoadingFallback() {
  const { t } = useI18n();
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 flex items-center justify-center">
      <div className="crystal-panel px-5 py-3 rounded-xl flex items-center gap-3 text-sm text-white/85 font-medium">
        <span className="w-4 h-4 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
        <span>{t.common.loadingModule}</span>
      </div>
    </div>
  );
}

function GlobalInvoiceOverlay() {
  const { selectedInvoice, setSelectedInvoice, settings } = useStore();
  if (!selectedInvoice) return null;
  return (
    <Suspense fallback={null}>
      <InvoiceModal
        invoice={selectedInvoice}
        logoUrl={settings.logo_url}
        currencySymbol={settings.currency_symbol}
        onClose={() => setSelectedInvoice(null)}
      />
    </Suspense>
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      recordGlobalWebClick(e.target);
    };
    document.addEventListener('click', handleGlobalClick, { capture: true, passive: true });
    return () => {
      document.removeEventListener('click', handleGlobalClick, { capture: true });
    };
  }, []);

  return (
    <ErrorBoundary>
      <I18nProvider>
        <StoreProvider>
          <MapsProvider>
          <HashRouter>
            <div className="min-h-screen flex flex-col yunzan-crystal-canvas text-white">
              {mapsQuotaExceeded && (
                <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
                  <span>
                    Google Maps Platform quota reached. If you are the app owner, visit{' '}
                    <a
                      href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline font-semibold text-amber-950 hover:text-amber-800"
                    >
                      maps developer site
                    </a>{' '}
                    for instructions to update your account.
                  </span>
                </div>
              )}

              <Navbar />
              <RatesBar />
              <PartnerNoticeBanner />

              <div className="flex-1 flex flex-col lg:flex-row min-w-0">
                <OptionsSidebar />
                <main className="flex-1 min-w-0">
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <Routes>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/seguir" element={<TrackOrderPage />} />
                      <Route path="/cliente" element={<ClientPortalPage />} />
                      <Route path="/legal" element={<LegalCompliancePage />} />
                      <Route path="/admin" element={<AdminPage />} />
                      <Route path="*" element={<HomePage />} />
                    </Routes>
                  </Suspense>
                </main>
              </div>

              <Footer />
              <SidebarEdgeTab />
              <CartDrawer />
              <ProductDetailModal />
              <GlobalInvoiceOverlay />
              <WhatsAppFab />
              <OfflineIndicator />
            </div>
          </HashRouter>
        </MapsProvider>
      </StoreProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
