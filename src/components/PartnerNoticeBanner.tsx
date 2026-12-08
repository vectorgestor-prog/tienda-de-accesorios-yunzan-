import React, { useEffect, useState } from 'react';
import { Award, Building2, CheckCircle2, Globe2, ShieldCheck, X } from 'lucide-react';

const DISMISS_KEY = 'yunzan_zhujai_notice_dismissed_v1';

export const PartnerNoticeBanner: React.FC = () => {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  };

  if (dismissed && !modalOpen) {
    return null;
  }

  return (
    <>
      {!dismissed && (
        <aside
          aria-label="Aviso de alianza comercial internacional"
          className="no-print relative bg-gradient-to-r from-[#1A090D]/90 via-[#0C0A0F]/92 to-[#1D1508]/90 backdrop-blur-xl border-b border-[#D4AF37]/35 text-white"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-md crystal-crimson flex items-center justify-center shrink-0 text-[#F3D37A] mt-0.5 sm:mt-0">
                <Globe2 className="w-3.5 h-3.5" />
              </span>
              <p className="text-white/90 leading-snug">
                <strong className="font-semibold text-[#F3D37A]">
                  Respaldo Comercial Internacional
                </strong>
                <span className="text-white/35 mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>
                  Esta empresa y plataforma cuentan con el apoyo estratégico del socio comercial chino{' '}
                  <strong className="text-white font-semibold">Zhu Jai</strong>, garantizando
                  productos seleccionados de gran calidad al detal y mayor.
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="px-3 py-1 rounded-lg border border-[#D4AF37]/50 bg-[#D4AF37]/12 hover:bg-[#D4AF37]/22 text-[11px] font-semibold text-[#F3D37A] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              >
                Ver respaldo
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Cerrar notificación de socio comercial"
                className="p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="zhujai-partner-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="crystal-dark w-full max-w-xl rounded-2xl p-6 sm:p-8 space-y-6 text-white relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/15">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl crystal-crimson flex items-center justify-center shrink-0 text-[#F3D37A]">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A]">
                    Alianza Estratégica Internacional
                  </p>
                  <h2
                    id="zhujai-partner-modal-title"
                    className="font-serif text-2xl sm:text-3xl font-semibold text-white mt-0.5 text-balance"
                  >
                    Respaldo Comercial Zhu Jai
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar ventana"
                className="p-2 rounded-lg text-white/65 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-white/85 leading-relaxed">
              Nuestra empresa y plataforma digital operan con el apoyo institucional y logístico de
              nuestro socio comercial en China, <strong className="text-[#F3D37A]">Zhu Jai</strong>{' '}
              (Zhuhai, China), consolidando un canal directo de suministro internacional que asegura
              autenticidad, acabado superior y disponibilidad continua para clientes y aliados
              mayoristas.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-white/15">
              <div className="space-y-1.5">
                <Award className="w-4 h-4 text-[#F3D37A]" />
                <h3 className="font-serif text-base font-semibold text-white">
                  Estándar Superior
                </h3>
                <p className="text-xs text-white/70 leading-relaxed">
                  Curaduría rigurosa en fibras, cabello natural, acabados y accesorios de alta gama.
                </p>
              </div>

              <div className="space-y-1.5">
                <ShieldCheck className="w-4 h-4 text-[#F3D37A]" />
                <h3 className="font-serif text-base font-semibold text-white">
                  Origen Directo
                </h3>
                <p className="text-xs text-white/70 leading-relaxed">
                  Abastecimiento certificado con inspección previa antes de cada despacho comercial.
                </p>
              </div>

              <div className="space-y-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#F3D37A]" />
                <h3 className="font-serif text-base font-semibold text-white">
                  Respaldo al Mayor
                </h3>
                <p className="text-xs text-white/70 leading-relaxed">
                  Capacidad de reposición constante para pedidos corporativos, estilistas y tiendas.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-4">
              <p className="text-xs text-white/60">
                Calidad internacional respaldada en cada pedido.
              </p>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="crystal-gold px-5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
