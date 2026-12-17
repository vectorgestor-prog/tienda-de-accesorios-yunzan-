import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Maximize2,
  MessageCircle,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';
import { CRMCustomer, CustomerSegment, KYCStatus } from '../types';
import { buildCustomerWhatsAppUrl, formatMoney, sanitizeUrl } from '../utils/formatters';
import { getSignedKycUrl } from '../utils/imageCompressor';

function extractAdminReadableError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // Ignore parse error
    }
  }
  return raw;
}

export const AdminCRMPanel: React.FC = () => {
  const { crmCustomers, orders, adminUpdateCRMCustomer, settings } = useStore();
  const { t, trKycStatus, trSegment, trOrderStatus } = useI18n();
  const [search, setSearch] = useState('');
  const [kycFilter, setKycFilter] = useState<'all' | KYCStatus>('all');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const selectedClient = crmCustomers.find((c) => c.id === selectedClientId) ?? null;
  const [signedFrontUrl, setSignedFrontUrl] = useState('');
  const [signedSelfieUrl, setSignedSelfieUrl] = useState('');
  const [previewModal, setPreviewModal] = useState<{ title: string; url: string } | null>(null);

  const [segment, setSegment] = useState<CustomerSegment>('Minorista');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [creditLimit, setCreditLimit] = useState(0);
  const [tagsText, setTagsText] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [statusFeedback, setStatusFeedback] = useState('');
  const [statusError, setStatusError] = useState('');
  const [savingBusy, setSavingBusy] = useState(false);

  useEffect(() => {
    if (!selectedClient) return;
    setSegment(selectedClient.segment);
    setDiscountPercent(selectedClient.discount_percent);
    setCreditLimit(selectedClient.credit_limit);
    setTagsText(selectedClient.tags.join(', '));
    setInternalNotes(selectedClient.internal_notes);
    setRejectionReason(selectedClient.kyc_rejection_reason);
    setStatusFeedback('');
    setStatusError('');

    void getSignedKycUrl(selectedClient.kyc_id_front_path).then((u) =>
      setSignedFrontUrl(sanitizeUrl(u))
    );
    void getSignedKycUrl(selectedClient.kyc_selfie_path).then((u) =>
      setSignedSelfieUrl(sanitizeUrl(u))
    );
  }, [selectedClient]);

  const filtered = crmCustomers.filter((c) => {
    if (kycFilter !== 'all' && c.kyc_status !== kycFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${c.full_name} ${c.email} ${c.business_name} ${c.document_number}`
      .toLowerCase()
      .includes(q);
  });

  const handleSaveControls = async (nextKyc?: KYCStatus) => {
    if (!selectedClient || savingBusy) return;
    setStatusFeedback('');
    setStatusError('');

    const trimmedReason = rejectionReason.trim();
    if (nextKyc === 'rejected' && trimmedReason.length < 3) {
      setStatusError(t.crm.errRejectionReason);
      return;
    }

    const hasCompleteKycDocs =
      /^[A-Za-z0-9.\-]{5,40}$/.test((selectedClient.document_number || '').replace(/\s+/g, '').trim()) &&
      (selectedClient.kyc_id_front_path || '').trim().length >= 20 &&
      (selectedClient.kyc_selfie_path || '').trim().length >= 20 &&
      (selectedClient.phone || '').trim().length >= 6 &&
      (selectedClient.city || '').trim().length >= 2 &&
      (selectedClient.address || '').trim().length >= 5;

    if (nextKyc === 'verified' && selectedClient.kyc_status !== 'verified' && !hasCompleteKycDocs) {
      setStatusError(t.crm.errIncompleteDocs);
      return;
    }

    const patch: Partial<CRMCustomer> = {
      segment,
      discount_percent: Math.min(60, Math.max(0, Number(discountPercent) || 0)),
      credit_limit: Math.max(0, Number(creditLimit) || 0),
      tags: tagsText
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 20),
      internal_notes: internalNotes.trim().slice(0, 1000),
    };

    if (nextKyc === 'verified') {
      patch.kyc_status = 'verified';
      patch.kyc_rejection_reason = '';
      patch.kyc_verified_at = new Date().toISOString();
    } else if (nextKyc === 'rejected') {
      patch.kyc_status = 'rejected';
      patch.kyc_rejection_reason = trimmedReason;
      patch.kyc_verified_at = null;
    }

    setSavingBusy(true);
    try {
      await adminUpdateCRMCustomer(selectedClient.id, patch);
      if (nextKyc === 'verified') setRejectionReason('');
      setStatusFeedback(
        nextKyc === 'verified'
          ? t.crm.msgKycApproved
          : nextKyc === 'rejected'
          ? t.crm.msgKycRejected
          : t.crm.msgClientUpdated
      );
    } catch (err) {
      setStatusError(extractAdminReadableError(err, t.crm.errUpdateCrm));
    } finally {
      setSavingBusy(false);
    }
  };

  const clientPhone = selectedClient?.phone?.trim() || '';
  const clientOrders = selectedClient
    ? orders.filter(
        (o) =>
          o.customer_user_id === selectedClient.user_id ||
          (clientPhone.length >= 6 && o.customer_phone === clientPhone)
      )
    : [];

  return (
    <div className="space-y-6 text-white">
      <div className="crystal-panel rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="w-4 h-4 text-[#F3D37A]/70 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.crm.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-sm crystal-input rounded-md"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-black/40 border border-white/15 rounded-lg overflow-x-auto w-full sm:w-auto">
          {(
            [
              { id: 'all', label: t.crm.filterAll },
              { id: 'pending', label: t.crm.filterPending },
              { id: 'verified', label: t.crm.filterVerified },
              { id: 'rejected', label: t.crm.filterRejected },
              { id: 'unsubmitted', label: t.crm.filterUnsubmitted },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKycFilter(tab.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                kycFilter === tab.id
                  ? 'crystal-crimson text-white'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="crystal-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-black/45 text-xs uppercase text-[#F3D37A] border-b border-white/15">
              <tr>
                <th className="px-4 py-3 font-semibold">{t.crm.colClient}</th>
                <th className="px-4 py-3 font-semibold">{t.crm.colDoc}</th>
                <th className="px-4 py-3 font-semibold">{t.crm.colSegment}</th>
                <th className="px-4 py-3 font-semibold">{t.crm.colKycStatus}</th>
                <th className="px-4 py-3 font-semibold text-right">{t.crm.colBenefit}</th>
                <th className="px-4 py-3 font-semibold text-right">{t.crm.colAction}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-white/60">
                    {t.crm.emptyTable}
                  </td>
                </tr>
              ) : (
                filtered.map((client) => (
                  <tr key={client.id} className="hover:bg-white/[0.06] transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-medium text-white">{client.full_name}</p>
                      <p className="text-xs text-white/60">
                        {client.business_name || client.email}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-white/90">
                      {client.document_number
                        ? `${client.document_type}-${client.document_number}`
                        : t.crm.unregisteredDoc}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-white">
                      {trSegment(client.segment)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span
                        className={
                          client.kyc_status === 'verified'
                            ? 'text-emerald-300'
                            : client.kyc_status === 'pending'
                            ? 'text-[#F3D37A]'
                            : client.kyc_status === 'rejected'
                            ? 'text-[#FCA5A5]'
                            : 'text-white/55'
                        }
                      >
                        {trKycStatus(client.kyc_status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#F3D37A]">
                      {client.discount_percent}% {t.crm.discountShort} ·{' '}
                      {formatMoney(client.credit_limit, settings.currency_symbol)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedClientId(client.id)}
                        className="px-3 py-1.5 rounded crystal-crimson text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        {t.crm.openControlBtn}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedClient && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
          onClick={() => setSelectedClientId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-[#0B090E]/92 backdrop-blur-2xl h-full overflow-y-auto p-6 sm:p-8 shadow-2xl border-l border-[#D4AF37]/30 space-y-6 text-white"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/15">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#F3D37A] font-semibold">
                  {t.crm.drawerEyebrow}
                </p>
                <h3 className="font-serif text-2xl font-semibold text-white mt-0.5">
                  {selectedClient.full_name}
                </h3>
                <p className="text-xs text-white/70 mt-1">
                  {selectedClient.email} · {selectedClient.phone || t.crm.noPhone} ·{' '}
                  {selectedClient.city || t.crm.noCity}
                </p>
                {selectedClient.address && (
                  <p className="text-[11px] text-white/60 mt-0.5">{selectedClient.address}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedClientId(null)}
                aria-label={t.crm.closeDrawerAria}
                className="p-2 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="crystal-card rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-[#F3D37A]" />
                  <h4 className="font-serif text-lg font-semibold text-white">
                    {t.crm.kycSectionTitle}
                  </h4>
                </div>
                <span className="font-mono text-xs text-[#F3D37A]">
                  {selectedClient.document_type}-{selectedClient.document_number || 'N/A'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-white/15 rounded-lg p-2.5 bg-black/45">
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-[11px] font-medium text-white/70">
                      {t.crm.frontDocLabel}
                    </p>
                    {signedFrontUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewModal({ title: t.crm.frontDocLabel, url: signedFrontUrl })
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-[#F3D37A] hover:underline cursor-pointer"
                      >
                        <Maximize2 className="w-3 h-3" />
                        {t.crm.zoomBtn}
                      </button>
                    )}
                  </div>
                  {signedFrontUrl ? (
                    <img
                      src={signedFrontUrl}
                      alt={t.crm.frontDocLabel}
                      onClick={() =>
                        setPreviewModal({ title: t.crm.frontDocLabel, url: signedFrontUrl })
                      }
                      className="w-full h-36 object-cover rounded cursor-zoom-in"
                    />
                  ) : (
                    <div className="h-36 flex items-center justify-center text-xs text-white/45">
                      {t.crm.noFrontDoc}
                    </div>
                  )}
                </div>
                <div className="border border-white/15 rounded-lg p-2.5 bg-black/45">
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-[11px] font-medium text-white/70">
                      {t.crm.selfieDocLabel}
                    </p>
                    {signedSelfieUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewModal({
                            title: t.crm.selfieDocLabel,
                            url: signedSelfieUrl,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-[#F3D37A] hover:underline cursor-pointer"
                      >
                        <Maximize2 className="w-3 h-3" />
                        {t.crm.zoomBtn}
                      </button>
                    )}
                  </div>
                  {signedSelfieUrl ? (
                    <img
                      src={signedSelfieUrl}
                      alt={t.crm.selfieDocLabel}
                      onClick={() =>
                        setPreviewModal({
                          title: t.crm.selfieDocLabel,
                          url: signedSelfieUrl,
                        })
                      }
                      className="w-full h-36 object-cover rounded cursor-zoom-in"
                    />
                  ) : (
                    <div className="h-36 flex items-center justify-center text-xs text-white/45">
                      {t.crm.noSelfieDoc}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.crm.rejectionNoteLabel}
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder={t.crm.rejectionNotePlaceholder}
                  className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={savingBusy}
                  onClick={() => handleSaveControls('verified')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-700/85 border border-emerald-400/50 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {t.crm.approveKycBtn}
                </button>
                <button
                  type="button"
                  disabled={savingBusy}
                  onClick={() => handleSaveControls('rejected')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md crystal-crimson text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  {t.crm.rejectKycBtn}
                </button>
              </div>
            </div>

            <div className="crystal-card rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#F3D37A]" />
                <h4 className="font-serif text-lg font-semibold text-white">
                  {t.crm.rulesTitle}
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.crm.segmentLabel}
                  </label>
                  <select
                    value={segment}
                    onChange={(e) => setSegment(e.target.value as CustomerSegment)}
                    className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                  >
                    <option value="Minorista">{trSegment('Minorista')}</option>
                    <option value="Mayorista">{trSegment('Mayorista')}</option>
                    <option value="VIP">{trSegment('VIP')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.crm.discountLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={discountPercent}
                    onChange={(e) =>
                      setDiscountPercent(Math.min(60, Math.max(0, Number(e.target.value) || 0)))
                    }
                    className="w-full px-3 py-2 text-xs font-mono crystal-input rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">
                    {t.crm.creditLimitLabel} ({settings.currency_symbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 text-xs font-mono crystal-input rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.crm.tagsLabel}
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-white/80 mb-1">
                  {t.crm.notesLabel}
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs crystal-input rounded-md"
                />
              </div>

              {statusError && (
                <p className="text-xs font-medium text-[#FCA5A5] bg-[#7F1D1D]/45 border border-[#DC2626]/60 rounded p-2.5">
                  {statusError}
                </p>
              )}
              {statusFeedback && (
                <p className="text-xs font-medium text-emerald-200 bg-emerald-950/60 border border-emerald-500/40 rounded p-2.5">
                  {statusFeedback}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={savingBusy}
                  onClick={() => handleSaveControls()}
                  className="px-4 py-2 rounded-md crystal-gold text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingBusy ? t.crm.savingBtn : t.crm.saveClientConfigBtn}
                </button>

                {selectedClient.phone && (
                  <a
                    href={buildCustomerWhatsAppUrl(
                      selectedClient.phone,
                      `Hola ${selectedClient.full_name}, te escribimos de ${settings.store_name} respecto a tu cuenta CRM.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-700/85 border border-emerald-400/50 text-white text-xs font-semibold hover:bg-emerald-700"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    {t.crm.writeWhatsappBtn}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            <div className="crystal-card rounded-xl p-5 space-y-3">
              <h4 className="font-serif text-lg font-semibold text-white">
                {t.crm.ordersHistoryTitle} ({clientOrders.length})
              </h4>
              {clientOrders.length === 0 ? (
                <p className="text-xs text-white/60">{t.crm.noClientOrders}</p>
              ) : (
                <div className="divide-y divide-white/10">
                  {clientOrders.map((ord) => (
                    <div key={ord.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-mono font-bold text-white">
                          {ord.order_code}
                        </span>{' '}
                        ·{' '}
                        <span className="text-[#F3D37A] font-medium">
                          {trOrderStatus(ord.status)}
                        </span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-white">
                        {formatMoney(ord.total, settings.currency_symbol)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {previewModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={() => setPreviewModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="crystal-dark rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/15">
              <p className="text-sm font-semibold text-white">{previewModal.title}</p>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                aria-label={t.crm.closeZoomAria}
                className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-black/50 flex items-center justify-center">
              <img
                src={sanitizeUrl(previewModal.url)}
                alt={previewModal.title}
                className="max-h-[75vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
