import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Globe2,
  Lock,
  Printer,
  Scale,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { DEFAULT_LEGAL_CERTIFICATES } from '../data/seedData';
import { useStore } from '../context/StoreContext';
import { LegalCertificateCategory, LegalCertificateConfig, LegalCertificateStatus } from '../types';
import { sanitizeUrl } from '../utils/formatters';

const CATEGORY_META: Record<
  LegalCertificateCategory,
  { label: string; icon: React.ReactNode }
> = {
  fiscal: { label: 'Fiscal y Tributario', icon: <Building2 className="w-4 h-4" /> },
  comercial: { label: 'Comercio Electrónico', icon: <Scale className="w-4 h-4" /> },
  origen: { label: 'Origen y Calidad Zhu Jai', icon: <Globe2 className="w-4 h-4" /> },
  privacidad: { label: 'Privacidad y KYC (AML)', icon: <FileCheck2 className="w-4 h-4" /> },
  seguridad: { label: 'Seguridad y Cifrado', icon: <Lock className="w-4 h-4" /> },
  calidad: { label: 'Garantía e Higiene', icon: <Award className="w-4 h-4" /> },
};

const STATUS_LABELS: Record<LegalCertificateStatus, { label: string; className: string }> = {
  vigente: { label: 'Vigente', className: 'text-emerald-300' },
  verificado: { label: 'Verificado', className: 'text-[#F3D37A]' },
  en_tramite: { label: 'En actualización', className: 'text-white/75' },
};

function computeCertificateFingerprint(cert: LegalCertificateConfig, rif: string): string {
  const seed = `${cert.id}|${cert.code}|${rif}|${cert.issued_at}|${cert.issuer}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `YZ-${h1.toString(16).toUpperCase().padStart(8, '0')}-${h2
    .toString(16)
    .toUpperCase()
    .padStart(8, '0')}`;
}

export const LegalCompliancePage: React.FC = () => {
  const { settings } = useStore();
  const [activeCategory, setActiveCategory] = useState<'all' | LegalCertificateCategory>('all');
  const [selectedCert, setSelectedCert] = useState<LegalCertificateConfig | null>(null);

  const certificates = useMemo(() => {
    const raw =
      Array.isArray(settings.legal_certificates) && settings.legal_certificates.length > 0
        ? settings.legal_certificates
        : DEFAULT_LEGAL_CERTIFICATES;
    return raw.filter((c) => c.active !== false);
  }, [settings.legal_certificates]);

  const filteredCertificates = useMemo(() => {
    if (activeCategory === 'all') return certificates;
    return certificates.filter((c) => c.category === activeCategory);
  }, [certificates, activeCategory]);

  const logoSrc = sanitizeUrl(settings.logo_url);
  const effectiveRif = settings.fiscal_rif || 'J-50482910-3';
  const effectiveRazonSocial = settings.fiscal_razon_social || settings.store_name;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10 text-white">
      {/* Cabecera Ejecutiva de Blindaje Jurídico */}
      <section className="crystal-dark rounded-2xl p-6 sm:p-10 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Centro de Cumplimiento Legal y Certificaciones</span>
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-white text-balance">
              Certificados Oficiales y Blindaje Jurídico de la Plataforma
            </h1>
            <p className="text-sm text-white/80 leading-relaxed">
              Marco normativo, fiscal, contractual, de protección de datos KYC y garantía de
              origen internacional aplicable a todas las operaciones realizadas en{' '}
              <strong className="text-white">{effectiveRazonSocial}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/cliente"
              className="px-4 py-2.5 rounded-lg border border-white/20 bg-white/10 text-xs font-semibold text-white hover:border-[#D4AF37] transition-colors whitespace-nowrap"
            >
              Portal KYC y Facturas
            </Link>
            <Link
              to="/"
              className="crystal-gold px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap"
            >
              Volver al Catálogo
            </Link>
          </div>
        </div>

        {/* Resumen Jurídico Corporativo sin Píldoras */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-5 border-t border-white/15 text-xs">
          <div>
            <p className="text-white/55">Razón Social Titular</p>
            <p className="font-semibold text-white mt-0.5">{effectiveRazonSocial}</p>
          </div>
          <div>
            <p className="text-white/55">Registro de Información Fiscal (RIF)</p>
            <p className="font-mono font-semibold text-[#F3D37A] mt-0.5">{effectiveRif}</p>
          </div>
          <div>
            <p className="text-white/55">Domicilio Fiscal y Jurisdicción</p>
            <p className="font-medium text-white mt-0.5">{settings.store_address}</p>
          </div>
          <div>
            <p className="text-white/55">Respaldo de Origen Internacional</p>
            <p className="font-semibold text-white mt-0.5">
              Socio Comercial Zhu Jai (Zhuhai, China)
            </p>
          </div>
        </div>
      </section>

      {/* Filtros de Certificados */}
      <section aria-label="Certificados de la plataforma" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A]">
              Registro de Cumplimiento
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white mt-1">
              Certificados Emitidos y Protocolos Activos ({filteredCertificates.length})
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-white/[0.07] border border-white/15 rounded-xl overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                activeCategory === 'all'
                  ? 'crystal-crimson text-white'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Todos
            </button>
            {(Object.keys(CATEGORY_META) as LegalCertificateCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                  activeCategory === cat
                    ? 'crystal-crimson text-white'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {CATEGORY_META[cat].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCertificates.map((cert) => {
            const catMeta = CATEGORY_META[cert.category] || CATEGORY_META.comercial;
            const statusMeta = STATUS_LABELS[cert.status] || STATUS_LABELS.vigente;
            const safeDocUrl = sanitizeUrl(cert.document_url || '');
            const fingerprint = computeCertificateFingerprint(cert, effectiveRif);

            return (
              <article
                key={cert.id}
                className="crystal-card rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#F3D37A] font-medium">
                      {catMeta.icon}
                      <span>{catMeta.label}</span>
                    </span>
                    <span className={`font-semibold tabular-nums ${statusMeta.className}`}>
                      {statusMeta.label}
                    </span>
                  </div>

                  <h3 className="font-serif text-xl font-semibold text-white leading-snug">
                    {cert.title}
                  </h3>

                  <div className="text-xs text-white/60 space-y-0.5">
                    <p className="truncate">{cert.issuer}</p>
                    <p className="font-mono text-[11px] text-white/75">
                      Folio: {cert.code} · Emisión: {cert.issued_at}
                    </p>
                  </div>

                  <p className="text-xs text-white/80 leading-relaxed">{cert.summary}</p>
                </div>

                <div className="pt-4 border-t border-white/12 flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] text-white/50 truncate">
                    {fingerprint}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {safeDocUrl && (
                      <a
                        href={safeDocUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/20 bg-white/[0.07] text-[11px] font-medium text-white hover:border-[#D4AF37]"
                      >
                        <span>Respaldo</span>
                        <ExternalLink className="w-3 h-3 text-[#F3D37A]" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedCert(cert)}
                      className="crystal-crimson px-3.5 py-1.5 rounded-lg text-[11px] font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      Ver Certificado
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Cláusulas de Blindaje Jurídico Integral */}
      <section className="crystal-panel rounded-2xl p-6 sm:p-10 space-y-8">
        <div className="pb-4 border-b border-white/15">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A]">
            Cláusulas Contractuales Vinculantes
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white mt-1">
            Marco Jurídico de Operación, Privacidad, Higiene y Jurisdicción
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-sm">
          <article id="terminos" className="space-y-2.5">
            <h3 className="font-serif text-xl font-semibold text-white">
              01. Términos y Condiciones de Contratación Electrónica
            </h3>
            <p className="text-xs text-white/80 leading-relaxed">
              Toda orden emitida a través del carrito genera un mensaje de datos vinculante con
              código único <span className="font-mono text-[#F3D37A]">YZ</span> y factura digital
              conforme a la <strong>Ley sobre Mensajes de Datos y Firmas Electrónicas</strong>. Los
              precios publicados en dólares estadounidenses ({settings.currency_symbol}) se liquidan
              a la tasa oficial vigente del Banco Central de Venezuela (BCV) o mediante métodos
              habilitados (Binance USDT / divisas con IGTF del {settings.igtf_percent}% cuando
              corresponda según ley).
            </p>
            <p className="text-xs text-white/75 leading-relaxed">
              La empresa se reserva el derecho de validar la acreditación efectiva de transferencias,
              Pago Móvil, Zelle o Binance Pay antes de liberar el despacho, así como de anular
              órdenes con referencias duplicadas, alteradas o sospecha fundada de fraude.
            </p>
          </article>

          <article id="privacidad" className="space-y-2.5">
            <h3 className="font-serif text-xl font-semibold text-white">
              02. Privacidad, Protección de Datos y Debida Diligencia KYC
            </h3>
            <p className="text-xs text-white/80 leading-relaxed">
              Los datos suministrados en el Portal CRM, facturación y verificación de identidad KYC
              (cédula, RIF, pasaporte, fotografía de documento y selfie) son tratados bajo estricta
              confidencialidad y principio de finalidad limitada: validar la titularidad del
              comprador, emitir comprobantes fiscales SENIAT, habilitar cupos mayoristas y prevenir
              suplantación de identidad o legitimación de capitales (AML/CFT).
            </p>
            <p className="text-xs text-white/75 leading-relaxed">
              Cada perfil KYC se aísla mediante reglas Zero-Trust vinculadas al identificador único
              autenticado del usuario y queda inalterable tras su aprobación. No vendemos ni cedemos
              bases de datos a terceros ajenos al despacho logístico.
            </p>
          </article>

          <article id="garantia" className="space-y-2.5">
            <h3 className="font-serif text-xl font-semibold text-white">
              03. Política de Higiene Capilar, Garantía y Devoluciones
            </h3>
            <p className="text-xs text-white/80 leading-relaxed">
              Por razones estrictas de salubridad e higiene personal, las{' '}
              <strong>pelucas, mallas lace front, extensiones y accesorios de contacto capilar</strong>{' '}
              no admiten cambios ni devoluciones si el empaque higiénico fue abierto, la malla
              frontal fue recortada, peinada, teñida, lavada o sometida a calor o químicos.
            </p>
            <p className="text-xs text-white/75 leading-relaxed">
              La garantía cubre exclusivamente defectos comprobables de manufactura reportados dentro
              de las <strong>48 horas hábiles siguientes a la entrega</strong>, adjuntando código de
              pedido, factura digital y registro fotográfico o audiovisual de apertura sin alteración
              del sello de seguridad.
            </p>
          </article>

          <article id="jurisdiccion" className="space-y-2.5">
            <h3 className="font-serif text-xl font-semibold text-white">
              04. Alianza Zhu Jai, Propiedad Intelectual y Jurisdicción
            </h3>
            <p className="text-xs text-white/80 leading-relaxed">
              La plataforma cuenta con respaldo comercial directo de su socio proveedor en China{' '}
              <strong className="text-[#F3D37A]">Zhu Jai</strong>, asegurando control de origen en
              materias primas y lotes mayoristas. Todo el software, interfaz, signos distintivos,
              catálogo y material fotográfico pertenecen a {effectiveRazonSocial} y sus licenciantes,
              prohibiéndose su copia o explotación no autorizada.
            </p>
            <p className="text-xs text-white/75 leading-relaxed">
              En encomiendas enviadas por agencias de transporte externas, la responsabilidad por
              demoras, hurtos o siniestros en tránsito recae sobre la empresa transportista elegida
              por el comprador, entregando guía rastreable de despacho. Para cualquier controversia,
              las partes fijan como domicilio especial y exclusivo la ciudad de{' '}
              <strong>Caracas, Distrito Capital, República Bolivariana de Venezuela</strong>, con
              conciliación administrativa previa ante el comercio.
            </p>
          </article>
        </div>
      </section>

      {/* Modal Imprimible de Certificado Electrónico */}
      {selectedCert && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="yunzan-cert-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
          onClick={() => setSelectedCert(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-[#D4AF37]/60 overflow-hidden my-auto max-h-[94vh] overflow-y-auto"
          >
            <div className="no-print px-6 py-3.5 bg-[#0B090E] text-white border-b border-[#D4AF37]/35 flex items-center justify-between gap-4">
              <span className="text-xs uppercase tracking-widest font-semibold text-[#F3D37A]">
                Certificado Electrónico Verificable
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="crystal-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCert(null)}
                  aria-label="Cerrar certificado"
                  className="p-1.5 rounded hover:bg-white/15 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              id="yunzan-printable-certificate"
              className="p-7 sm:p-10 bg-white text-[#18181B] space-y-6"
            >
              <div className="border-2 border-[#D4AF37] rounded-xl p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#18181B]/15">
                  <div className="flex items-center gap-3.5">
                    {logoSrc && (
                      <div className="w-12 h-12 rounded-full overflow-hidden border border-[#D4AF37] bg-[#991B1B] shrink-0">
                        <img
                          src={logoSrc}
                          alt={effectiveRazonSocial}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover scale-[1.07]"
                        />
                      </div>
                    )}
                    <div>
                      <p className="text-[11px] uppercase tracking-widest text-[#9A7B36] font-bold">
                        Acreditación Corporativa y Cumplimiento
                      </p>
                      <h2
                        id="yunzan-cert-modal-title"
                        className="font-serif text-xl font-bold text-[#18181B]"
                      >
                        {effectiveRazonSocial}
                      </h2>
                      <p className="font-mono text-xs text-[#18181B]/75">RIF: {effectiveRif}</p>
                    </div>
                  </div>

                  <div className="sm:text-right text-xs">
                    <p className="font-mono font-bold text-[#B91C1C]">FOLIO: {selectedCert.code}</p>
                    <p className="text-[#18181B]/70 mt-0.5">
                      Emisión: <strong className="font-mono">{selectedCert.issued_at}</strong>
                    </p>
                    {selectedCert.expires_at && (
                      <p className="text-[#18181B]/70">
                        Vigencia: <strong className="font-mono">{selectedCert.expires_at}</strong>
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#9A7B36]">
                    {CATEGORY_META[selectedCert.category]?.label || 'Cumplimiento Legal'}
                  </p>
                  <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#18181B] leading-tight">
                    {selectedCert.title}
                  </h3>
                  <p className="text-sm text-[#18181B]/85 leading-relaxed">
                    {selectedCert.summary}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#18181B]/15 text-xs">
                  <div>
                    <p className="text-[#18181B]/60">Entidad / Marco Emisor</p>
                    <p className="font-semibold text-[#18181B] mt-0.5">{selectedCert.issuer}</p>
                  </div>
                  <div>
                    <p className="text-[#18181B]/60">Domicilio Declarado</p>
                    <p className="font-medium text-[#18181B] mt-0.5">{settings.store_address}</p>
                  </div>
                </div>

                <div className="bg-[#FAF7F2] border border-[#18181B]/12 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-[#18181B]">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      Estado:{' '}
                      <strong>
                        {STATUS_LABELS[selectedCert.status]?.label || 'Vigente'}
                      </strong>{' '}
                      · Código de integridad:{' '}
                      <span className="font-mono font-semibold">
                        {computeCertificateFingerprint(selectedCert, effectiveRif)}
                      </span>
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-serif font-semibold text-[#9A7B36] shrink-0">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Yunzan · Zhu Jai</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
