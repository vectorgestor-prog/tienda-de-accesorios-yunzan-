import { useEffect, useState } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ProductDetailModal } from './components/ProductDetailModal';
import { WhatsAppFab } from './components/WhatsAppFab';
import { StoreProvider } from './context/StoreContext';
import { AdminPage } from './pages/AdminPage';
import { ClientPortalPage } from './pages/ClientPortalPage';
import { HomePage } from './pages/HomePage';
import { TrackOrderPage } from './pages/TrackOrderPage';

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <StoreProvider>
      <HashRouter>
        <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#18181B]">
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

          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/seguir" element={<TrackOrderPage />} />
              <Route path="/cliente" element={<ClientPortalPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="*" element={<HomePage />} />
            </Routes>
          </main>

          <Footer />
          <CartDrawer />
          <ProductDetailModal />
          <WhatsAppFab />
          <OfflineIndicator />
        </div>
      </HashRouter>
    </StoreProvider>
  );
}
