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
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';
import { LegalCertificateCategory, LegalCertificateConfig, LegalCertificateStatus } from '../types';
import { sanitizeUrl } from '../utils/formatters';

const CATEGORY_ICONS: Record<LegalCertificateCategory, React.ReactNode> = {
  fiscal: <Building2 className="w-4 h-4" />,
  comercial: <Scale className="w-4 h-4" />,
  origen: <Globe2 className="w-4 h-4" />,
  privacidad: <FileCheck2 className="w-4 h-4" />,
  seguridad: <Lock className="w-4 h-4" />,
  calidad: <Award className="w-4 h-4" />,
};

const STATUS_CLASSES: Record<LegalCertificateStatus, string> = {
  vigente: 'text-emerald-300',
  verificado: 'text-[#F3D37A]',
  en_tramite: 'text-white/75',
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
  const { t, trCert, trCertCategory, trCertStatus } = useI18n();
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

  const localizedSelectedCert = selectedCert ? trCert(selectedCert) : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10 text-white">
      {/* Cabecera Ejecutiva de Blindaje Jurídico */}
      <section className="crystal-dark rounded-2xl p-6 sm:p-10 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>{t.legal.eyebrow}</span>
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-white text-balance">
              {t.legal.title}
            </h1>
            <p className="text-sm text-white/80 leading-relaxed">
              {t.legal.subtitleBefore}{' '}
              <strong className="text-white">{effectiveRazonSocial}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/cliente"
              className="px-4 py-2.5 rounded-lg border border-white/20 bg-white/10 text-xs font-semibold text-white hover:border-[#D4AF37] transition-colors whitespace-nowrap"
            >
              {t.legal.portalLink}
            </Link>
            <Link
              to="/"
              className="crystal-gold px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap"
            >
              {t.common.backToCatalog}
            </Link>
          </div>
        </div>

        {/* Resumen Jurídico Corporativo sin Píldoras */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-5 border-t border-white/15 text-xs">
          <div>
            <p className="text-white/55">{t.legal.companyNameLabel}</p>
            <p className="font-semibold text-white mt-0.5">{effectiveRazonSocial}</p>
          </div>
          <div>
            <p className="text-white/55">{t.legal.rifLabel}</p>
            <p className="font-mono font-semibold text-[#F3D37A] mt-0.5">{effectiveRif}</p>
          </div>
          <div>
            <p className="text-white/55">{t.legal.domicileLabel}</p>
            <p className="font-medium text-white mt-0.5">{settings.store_address}</p>
          </div>
          <div>
            <p className="text-white/55">{t.legal.originSupportLabel}</p>
            <p className="font-semibold text-white mt-0.5">
              {t.legal.originSupportValue}
            </p>
          </div>
        </div>
      </section>

      {/* Filtros de Certificados */}
      <section aria-label={t.legal.registryTitle} className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D37A]">
              {t.legal.registryEyebrow}
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white mt-1">
              {t.legal.registryTitle} ({filteredCertificates.length})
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
              {t.legal.allCategories}
            </button>
            {(Object.keys(CATEGORY_ICONS) as LegalCertificateCategory[]).map((cat) => (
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
                {trCertCategory(cat)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCertificates.map((rawCert) => {
            const cert = trCert(rawCert);
            const catIcon = CATEGORY_ICONS[cert.category] || CATEGORY_ICONS.comercial;
            const statusClass = STATUS_CLASSES[cert.status] || STATUS_CLASSES.vigente;
            const safeDocUrl = sanitizeUrl(cert.document_url || '');
            const fingerprint = computeCertificateFingerprint(rawCert, effectiveRif);

            return (
              <article
                key={cert.id}
                className="crystal-card rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#F3D37A] font-medium">
                      {catIcon}
                      <span>{trCertCategory(cert.category)}</span>
                    </span>
                    <span className={`font-semibold tabular-nums ${statusClass}`}>
                      {trCertStatus(cert.status)}
                    </span>
                  </div>

                  <h3 className="font-serif text-xl font-semibold text-white leading-snug">
                    {cert.title}
                  </h3>

                  <div className="text-xs text-white/60 space-y-0.5">
                    <p className="truncate">{cert.issuer}</p>
                    <p className="font-mono text-[11px] text-white/75">
                      {t.legal.folioPrefix} {cert.code} · {t.legal.issuedPrefix} {cert.issued_at}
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
                        <span>{t.legal.backupBtn}</span>
                        <ExternalLink className="w-3 h-3 text-[#F3D37A]" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedCert(rawCert)}
                      className="crystal-crimson px-3.5 py-1.5 rounded-lg text-[11px] font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      {t.legal.viewCertBtn}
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
            {t.legal.clausesEyebrow}
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-white mt-1">
            {t.legal.clausesTitle}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-sm">
          <article id="terminos" className="space-y-2.5">
            <h3 className="font-serif text-xl font-semibold text-white">
              {t.legal.clause1Title}
            </h3>
            <p className="text-xs text-white/80 leading-relaxed">
              {t.legal.clause1P1}
            </p>
            <p className="text-xs text-white/75 leading-relaxed">
              {t.legal.clause1P2}
            </p>
          </article>

          <article id="privacidad" className="space-y-2.5">
            <h3 className="font-serif text-xl font-semibold text-white">
              {t.legal.clause2Title}
            </h3>
            <p className="text-xs text-white/80 leading-relaxed">
              {t.legal.clause2P1}
            </p>
            <p className="text-xs text-white/75 leading-relaxed">
              {t.legal.clause2P2}
            </p>
          </article>

          <article id="garantia" className="space-y-2.5">
            <h3 className="font-serif text-xl font-semibold text-white">
              {t.legal.clause3Title}
            </h3>
            <p className="text-xs text-white/80 leading-relaxed">
              {t.legal.clause3P1}
            </p>
            <p className="text-xs text-white/75 leading-relaxed">
              {t.legal.clause3P2}
            </p>
          </article>

          <article id="jurisdiccion" className="space-y-2.5">
            <h3 className="font-serif text-xl font-semibold text-white">
              {t.legal.clause4Title}
            </h3>
            <p className="text-xs text-white/80 leading-relaxed">
              {t.legal.clause4P1Prefix}{' '}
              <strong className="text-[#F3D37A]">Zhu Jai</strong> · {effectiveRazonSocial}{' '}
              {t.legal.clause4P1Suffix}
            </p>
            <p className="text-xs text-white/75 leading-relaxed">
              {t.legal.clause4P2}
            </p>
          </article>
        </div>
      </section>

      {/* Modal Imprimible de Certificado Electrónico */}
      {selectedCert && localizedSelectedCert && (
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
                {t.legal.modalTopTitle}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="crystal-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t.legal.printBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCert(null)}
                  aria-label={t.legal.closeCertAria}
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
                        {t.legal.accreditationEyebrow}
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
                    <p className="font-mono font-bold text-[#B91C1C]">
                      {t.legal.folioCaps} {localizedSelectedCert.code}
                    </p>
                    <p className="text-[#18181B]/70 mt-0.5">
                      {t.legal.issuedPrefix}{' '}
                      <strong className="font-mono">{localizedSelectedCert.issued_at}</strong>
                    </p>
                    {localizedSelectedCert.expires_at && (
                      <p className="text-[#18181B]/70">
                        {t.legal.validityPrefix}{' '}
                        <strong className="font-mono">{localizedSelectedCert.expires_at}</strong>
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#9A7B36]">
                    {trCertCategory(localizedSelectedCert.category)}
                  </p>
                  <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#18181B] leading-tight">
                    {localizedSelectedCert.title}
                  </h3>
                  <p className="text-sm text-[#18181B]/85 leading-relaxed">
                    {localizedSelectedCert.summary}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#18181B]/15 text-xs">
                  <div>
                    <p className="text-[#18181B]/60">{t.legal.issuerEntityLabel}</p>
                    <p className="font-semibold text-[#18181B] mt-0.5">
                      {localizedSelectedCert.issuer}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#18181B]/60">{t.legal.declaredAddressLabel}</p>
                    <p className="font-medium text-[#18181B] mt-0.5">{settings.store_address}</p>
                  </div>
                </div>

                <div className="bg-[#FAF7F2] border border-[#18181B]/12 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-[#18181B]">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      {t.legal.statusLabel}{' '}
                      <strong>
                        {trCertStatus(localizedSelectedCert.status)}
                      </strong>{' '}
                      · {t.legal.integrityCodeLabel}{' '}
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
