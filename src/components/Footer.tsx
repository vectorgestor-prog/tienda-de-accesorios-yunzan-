import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, MessageCircle, ShieldCheck, Truck, Wifi, WifiOff } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { normalizeWhatsappNumber, sanitizeUrl } from '../utils/formatters';
import { sanitizeExternalSocialUrl, SocialPlatformIcon } from '../utils/socialLinks';
import { PWAInstallButton } from './PWAInstallButton';

export const Footer: React.FC = () => {
  const { settings, offlineModeEnabled, effectiveOffline, toggleOfflineMode } = useStore();
  const waNumber = normalizeWhatsappNumber(settings.whatsapp_number);
  const logoSrc = sanitizeUrl(settings.logo_url);

  return (
    <footer className="bg-[#18181B] text-[#FAF7F2] border-t border-[#C9A962]/20">
      {/* Trust Strip */}
      <div className="border-b border-[#FAF7F2]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#C9A962] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-serif text-lg font-semibold">Compra Segura</h3>
              <p className="text-xs text-[#FAF7F2]/70 mt-1">
                Registro CRM verificado y confirmación directa por WhatsApp sin intermediarios.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Truck className="w-5 h-5 text-[#C9A962] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-serif text-lg font-semibold">Envío Rápido y Protegido</h3>
              <p className="text-xs text-[#FAF7F2]/70 mt-1">
                Empaque higiénico en malla satinada y caja protectora para pelucas y accesorios en todo el país.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MessageCircle className="w-5 h-5 text-[#C9A962] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-serif text-lg font-semibold">Atención Personalizada</h3>
              <p className="text-xs text-[#FAF7F2]/70 mt-1">
                Asesoría al detal y mayorista por WhatsApp y seguimiento en línea con código YZ.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Columns */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-5 space-y-3">
          <div className="flex items-center gap-3">
            {logoSrc && (
              <img
                src={logoSrc}
                alt={settings.store_name}
                referrerPolicy="no-referrer"
                className="h-11 w-11 object-contain rounded bg-white p-1"
              />
            )}
            <div>
              <p className="font-serif text-xl font-semibold text-[#FAF7F2]">
                {settings.store_name}
              </p>
              <p className="text-xs text-[#C9A962]">{settings.tagline}</p>
            </div>
          </div>
          <p className="text-xs text-[#FAF7F2]/65 max-w-md leading-relaxed">
            {settings.store_address}
          </p>
          <div className="pt-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton variant="footer" />
              <button
                type="button"
                onClick={() => void toggleOfflineMode()}
                aria-pressed={offlineModeEnabled}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  offlineModeEnabled
                    ? 'border-[#C9A962] bg-[#C9A962] text-[#18181B]'
                    : 'border-[#FAF7F2]/25 text-[#FAF7F2] hover:border-[#C9A962]'
                }`}
              >
                {effectiveOffline ? (
                  <WifiOff className="w-3.5 h-3.5" />
                ) : (
                  <Wifi className="w-3.5 h-3.5 text-[#C9A962]" />
                )}
                <span>{offlineModeEnabled ? 'Modo Offline: Activo' : 'Activar Modo Offline'}</span>
              </button>
            </div>
            <p className="text-[11px] text-[#FAF7F2]/55">
              Disponible para instalar en Android, iPhone, iPad, Mac y PC con catálogo offline.
            </p>
          </div>
        </div>

        <div className="md:col-span-3 space-y-2 text-sm">
          <p className="text-xs uppercase tracking-widest text-[#C9A962] font-medium mb-2">
            Navegación
          </p>
          <Link to="/" className="block text-[#FAF7F2]/75 hover:text-[#C9A962] transition-colors">
            Catálogo Completo
          </Link>
          <Link
            to="/seguir"
            className="block text-[#FAF7F2]/75 hover:text-[#C9A962] transition-colors"
          >
            Seguir mi Pedido
          </Link>
          <Link
            to="/cliente"
            className="block text-[#FAF7F2]/75 hover:text-[#C9A962] transition-colors"
          >
            Portal CRM y Verificación KYC
          </Link>
          <Link
            to="/admin"
            className="block text-[#FAF7F2]/75 hover:text-[#C9A962] transition-colors"
          >
            Panel Súper Usuario
          </Link>
        </div>

        <div className="md:col-span-4 space-y-3 text-sm">
          <p className="text-xs uppercase tracking-widest text-[#C9A962] font-medium mb-2">
            Contacto Directo
          </p>
          <p className="text-[#FAF7F2]/75 text-xs">{settings.store_hours}</p>
          <a
            href={`https://wa.me/${waNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 mt-2 px-4 py-2 rounded-md bg-[#C9A962] text-[#18181B] text-xs font-semibold hover:bg-[#d8b973] transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            Escribir por WhatsApp
          </a>

          {(() => {
            const activeSocials = (settings.social_links || []).filter(
              (s) => s.active && sanitizeExternalSocialUrl(s.url).url
            );
            if (activeSocials.length === 0) return null;
            return (
              <div className="pt-3 border-t border-[#FAF7F2]/10 space-y-2">
                <p className="text-[11px] uppercase tracking-widest text-[#C9A962] font-medium">
                  Únete y Síguenos
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeSocials.map((soc) => {
                    const safeHref = sanitizeExternalSocialUrl(soc.url).url;
                    if (!safeHref) return null;
                    return (
                      <a
                        key={soc.id}
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[#FAF7F2]/20 bg-[#FAF7F2]/5 text-xs font-medium text-[#FAF7F2] hover:border-[#C9A962] hover:text-[#C9A962] transition-colors"
                      >
                        <SocialPlatformIcon platform={soc.platform} className="w-3.5 h-3.5 text-[#C9A962] shrink-0" />
                        <span>{soc.label}</span>
                        <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Required Developer Signature */}
      <div className="border-t border-[#FAF7F2]/10 bg-[#111113]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 text-center text-xs text-[#FAF7F2]/70">
          Desarrollado por Carlos Smith Zambrano Gonzalez – Desarrollo de Software |
          empresaalhadiqainvest@gmail.com | WhatsApp 0422-0273766
        </div>
      </div>
    </footer>
  );
};
