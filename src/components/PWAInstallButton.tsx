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
      ? 'Descargar App'
      : variant === 'mobile-menu'
      ? 'Descargar App (Android / iPhone / Mac / PC)'
      : 'Descargar como App (Celular / Mac / PC)';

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
                    Aplicación Web Instalable (PWA)
                  </p>
                  <h3
                    id="pwa-install-title"
                    className="font-serif text-2xl font-semibold text-white mt-0.5"
                  >
                    Descargar en tu dispositivo
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Cerrar guía de instalación"
                  className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {justInstalled && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>¡Aplicación instalada! Ya puedes abrirla desde tu pantalla de inicio.</span>
                </div>
              )}

              {isInstallable && (
                <div className="p-3.5 rounded-xl bg-white/[0.08] border border-[#D4AF37]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs">
                    <p className="font-semibold text-white">
                      Instalación directa disponible en tu {PLATFORM_LABELS[platform]}
                    </p>
                    <p className="text-white/70 mt-0.5">
                      Instala el ícono directo sin pasar por tiendas de aplicaciones.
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
                    <span>Instalar Ahora</span>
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
                    <p className="font-semibold text-sm text-white">
                      Cómo instalar en celular Android
                    </p>
                    <ol className="list-decimal pl-4 space-y-1">
                      <li>
                        Abre esta tienda desde <strong>Google Chrome</strong> o{' '}
                        <strong>Samsung Internet</strong>.
                      </li>
                      <li>
                        Toca el menú <strong>⋮</strong> (arriba a la derecha) o el aviso inferior de
                        instalación.
                      </li>
                      <li>
                        Selecciona <strong>&ldquo;Instalar aplicación&rdquo;</strong> o{' '}
                        <strong>&ldquo;Agregar a la pantalla principal&rdquo;</strong> y confirma.
                      </li>
                    </ol>
                  </>
                )}

                {selectedTab === 'ios' && (
                  <>
                    <p className="font-semibold text-sm text-white">
                      Cómo instalar en iPhone o iPad (iOS)
                    </p>
                    <ol className="list-decimal pl-4 space-y-1">
                      <li>
                        Abre esta tienda en el navegador <strong>Safari</strong>.
                      </li>
                      <li>
                        Pulsa el botón <strong>Compartir</strong> (cuadro con flecha hacia arriba) en
                        la barra de Safari.
                      </li>
                      <li>
                        Desliza hacia abajo, elige <strong>&ldquo;Agregar a inicio&rdquo;</strong> y
                        pulsa <strong>Agregar</strong>.
                      </li>
                    </ol>
                  </>
                )}

                {selectedTab === 'mac' && (
                  <>
                    <p className="font-semibold text-sm text-white">
                      Cómo instalar en Mac (macOS)
                    </p>
                    <ol className="list-decimal pl-4 space-y-1">
                      <li>
                        <strong>En Safari (macOS Sonoma o superior):</strong> ve al menú superior{' '}
                        <strong>Archivo → Agregar al Dock...</strong> (o pulsa{' '}
                        <strong>Compartir → Agregar al Dock</strong>).
                      </li>
                      <li>
                        <strong>En Google Chrome o Edge:</strong> haz clic en el ícono de{' '}
                        <strong>Instalar</strong> en el lado derecho de la barra de direcciones (o
                        menú <strong>⋮ → Guardar y compartir → Instalar página como app</strong>).
                      </li>
                    </ol>
                  </>
                )}

                {selectedTab === 'pc' && (
                  <>
                    <p className="font-semibold text-sm text-white">
                      Cómo instalar en PC (Windows / Linux)
                    </p>
                    <ol className="list-decimal pl-4 space-y-1">
                      <li>
                        Abre esta tienda en <strong>Google Chrome</strong> o{' '}
                        <strong>Microsoft Edge</strong>.
                      </li>
                      <li>
                        Haz clic en el ícono de <strong>Instalar aplicación</strong> ubicado a la
                        derecha de la barra de direcciones.
                      </li>
                      <li>
                        También puedes ir al menú <strong>⋮ / ⋯ → Aplicaciones → Instalar este sitio
                        como aplicación</strong> para crear el acceso directo en el Escritorio.
                      </li>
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
                  Entendido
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
          ? 'Sin conexión — Modo Offline activo'
          : offlineModeEnabled
          ? 'Modo Offline manual activo'
          : `${pendingSyncCount} cambio(s) listos para sincronizar`}
        {effectiveOffline && pendingSyncCount > 0 ? ` (${pendingSyncCount} pendiente(s))` : ''}
      </span>

      {offlineModeEnabled && isOnline && (
        <button
          type="button"
          onClick={() => void toggleOfflineMode(false)}
          className="crystal-gold px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer"
        >
          Volver a línea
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
          <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar'}</span>
        </button>
      )}
    </div>
  );
};
