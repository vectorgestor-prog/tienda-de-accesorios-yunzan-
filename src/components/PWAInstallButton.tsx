import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Download,
  Laptop,
  Monitor,
  RefreshCw,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';
import { InstallPlatform, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'footer' | 'mobile-menu';
  onAction?: () => void;
}

const PLATFORM_LABELS: Record<InstallPlatform, string> = {
  android: 'Android',
  ios: 'iPhone / iPad',
  mac: 'Mac',
  pc: 'PC (Windows / Linux)',
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'footer',
  onAction,
}) => {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const { t } = useI18n();
  const [showGuide, setShowGuide] = useState(false);
  const [selectedTab, setSelectedTab] = useState<InstallPlatform>(platform);
  const [justInstalled, setJustInstalled] = useState(false);

  useEffect(() => {
    setSelectedTab(platform);
  }, [platform]);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        setJustInstalled(true);
        onAction?.();
        return;
      }
    }
    setSelectedTab(platform);
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'navbar'
      ? 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#D4AF37]/50 text-white bg-white/10 backdrop-blur-md hover:bg-white/15 hover:border-[#F3D37A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'mobile-menu'
      ? 'w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-[#D4AF37]/50 bg-white/10 text-sm font-medium text-white hover:bg-white/15 transition-colors cursor-pointer'
      : 'inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-[#D4AF37]/50 text-white bg-white/10 hover:bg-white/15 hover:border-[#F3D37A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  const buttonLabel =
    variant === 'navbar'
      ? t.pwa.btnNavbar
      : variant === 'mobile-menu'
      ? t.pwa.btnMobile
      : t.pwa.btnFooter;

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <Download className="w-3.5 h-3.5 text-[#F3D37A]" />
        <span>{buttonLabel}</span>
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
            onClick={() => setShowGuide(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-install-title"
              onClick={(e) => e.stopPropagation()}
              className="crystal-dark w-full max-w-lg rounded-2xl p-6 text-white space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-[#F3D37A] font-semibold">
                    {t.pwa.eyebrow}
                  </p>
                  <h3
                    id="pwa-install-title"
                    className="font-serif text-2xl font-semibold text-white mt-0.5"
                  >
                    {t.pwa.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label={t.pwa.closeAria}
                  className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {justInstalled && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t.pwa.installedMsg}</span>
                </div>
              )}

              {isInstallable && (
                <div className="p-3.5 rounded-xl bg-white/[0.08] border border-[#D4AF37]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs">
                    <p className="font-semibold text-white">
                      {t.pwa.directInstallPrefix} {PLATFORM_LABELS[platform]}
                    </p>
                    <p className="text-white/70 mt-0.5">
                      {t.pwa.directInstallSub}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const accepted = await install();
                      if (accepted) {
                        setJustInstalled(true);
                        onAction?.();
                      }
                    }}
                    className="crystal-crimson inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#F3D37A]" />
                    <span>{t.pwa.installNow}</span>
                  </button>
                </div>
              )}

              {/* Selector de Plataforma */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'android', label: 'Android', icon: Smartphone },
                    { id: 'ios', label: 'iPhone / iPad', icon: Smartphone },
                    { id: 'mac', label: 'Mac', icon: Laptop },
                    { id: 'pc', label: 'PC', icon: Monitor },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = selectedTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedTab(id)}
                      className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'crystal-crimson text-white border-[#D4AF37]'
                          : 'bg-white/10 text-white/80 border-white/15 hover:border-[#D4AF37]/50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Instrucciones según dispositivo */}
              <div className="bg-black/45 border border-white/15 rounded-xl p-4 text-xs text-white/85 space-y-2 leading-relaxed">
                {selectedTab === 'android' && (
                  <>
                    <p className="font-semibold text-sm text-white">{t.pwa.androidTitle}</p>
                    <ol className="list-decimal pl-4 space-y-1">
                      {t.pwa.androidSteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </>
                )}

                {selectedTab === 'ios' && (
                  <>
                    <p className="font-semibold text-sm text-white">{t.pwa.iosTitle}</p>
                    <ol className="list-decimal pl-4 space-y-1">
                      {t.pwa.iosSteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </>
                )}

                {selectedTab === 'mac' && (
                  <>
                    <p className="font-semibold text-sm text-white">{t.pwa.macTitle}</p>
                    <ol className="list-decimal pl-4 space-y-1">
                      {t.pwa.macSteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </>
                )}

                {selectedTab === 'pc' && (
                  <>
                    <p className="font-semibold text-sm text-white">{t.pwa.pcTitle}</p>
                    <ol className="list-decimal pl-4 space-y-1">
                      {t.pwa.pcSteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setShowGuide(false);
                    onAction?.();
                  }}
                  className="crystal-gold px-5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                >
                  {t.common.understood}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const {
    isOnline,
    offlineModeEnabled,
    pendingSyncCount,
    isSyncing,
    toggleOfflineMode,
    syncPendingChanges,
  } = useStore();
  const { t } = useI18n();

  const effectiveOffline = !isOnline || offlineModeEnabled;
  if (!effectiveOffline && pendingSyncCount === 0) return null;

  return (
    <div
      role="status"
      className="crystal-dark fixed bottom-4 left-4 z-50 flex flex-wrap items-center gap-2.5 rounded-xl border-[#D4AF37]/60 px-3.5 py-2 text-xs font-medium text-white shadow-xl max-w-[calc(100vw-2rem)]"
    >
      {effectiveOffline ? (
        <WifiOff className="w-3.5 h-3.5 text-[#F3D37A] shrink-0" />
      ) : (
        <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      )}
      <span>
        {!isOnline
          ? t.pwa.offlineNoConn
          : offlineModeEnabled
          ? t.pwa.offlineManual
          : `${pendingSyncCount} ${t.pwa.offlinePendingChanges}`}
        {effectiveOffline && pendingSyncCount > 0
          ? ` (${pendingSyncCount} ${t.pwa.offlinePendingSuffix})`
          : ''}
      </span>

      {offlineModeEnabled && isOnline && (
        <button
          type="button"
          onClick={() => void toggleOfflineMode(false)}
          className="crystal-gold px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer"
        >
          {t.pwa.backOnline}
        </button>
      )}

      {!effectiveOffline && pendingSyncCount > 0 && (
        <button
          type="button"
          disabled={isSyncing}
          onClick={() => void syncPendingChanges()}
          className="crystal-gold inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>{isSyncing ? t.pwa.syncing : t.pwa.sync}</span>
        </button>
      )}
    </div>
  );
};
