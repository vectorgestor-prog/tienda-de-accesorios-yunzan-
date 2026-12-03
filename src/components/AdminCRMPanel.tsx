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
  const [search, setSearch] = useState('');
  const [kycFilter, setKycFilter] = useState<'all' | KYCStatus>('all');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const selectedClient = crmCustomers.find((c) => c.id === selectedClientId) ?? null;
  const [signedFrontUrl, setSignedFrontUrl] = useState('');
  const [signedSelfieUrl, setSignedSelfieUrl] = useState('');
  const [previewModal, setPreviewModal] = useState<{ title: string; url: string } | null>(null);

  // Editable personalized client control fields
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
      setStatusError('Indica el motivo del rechazo (mínimo 3 caracteres) para notificar al cliente.');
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
      setStatusError(
        'El cliente debe tener documento válido, teléfono, ciudad, dirección y ambas fotos KYC cargadas antes de aprobar.'
      );
      return;
    }

    const patch: Partial<CRMCustomer> = {
      segment,
      discount_percent: Math.min(60, Math.max(0, Number(discountPercent) || 0)),
      credit_limit: Math.max(0, Number(creditLimit) || 0),
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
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
          ? 'Verificación KYC aprobada y guardada.'
          : nextKyc === 'rejected'
          ? 'KYC marcado como rechazado con el motivo indicado.'
          : 'Panel personalizado del cliente actualizado.'
      );
    } catch (err) {
      setStatusError(extractAdminReadableError(err, 'No se pudo actualizar el control CRM/KYC.'));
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
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="bg-white border border-[#18181B]/10 rounded-lg p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="w-4 h-4 text-[#18181B]/45 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, documento o empresa..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3EDE2] rounded-lg overflow-x-auto w-full sm:w-auto">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'pending', label: 'KYC Pendiente' },
              { id: 'verified', label: 'Verificados' },
              { id: 'rejected', label: 'Rechazados' },
              { id: 'unsubmitted', label: 'Sin enviar' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKycFilter(tab.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                kycFilter === tab.id ? 'bg-white text-[#18181B] shadow-xs' : 'text-[#18181B]/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* CRM Table */}
      <div className="bg-white border border-[#18181B]/10 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F3EDE2] text-xs uppercase text-[#18181B]/70">
              <tr>
                <th className="px-4 py-3 font-semibold">Cliente / Comercio</th>
                <th className="px-4 py-3 font-semibold">Documento</th>
                <th className="px-4 py-3 font-semibold">Segmento</th>
                <th className="px-4 py-3 font-semibold">Estado KYC</th>
                <th className="px-4 py-3 font-semibold text-right">Beneficio / Cupo</th>
                <th className="px-4 py-3 font-semibold text-right">Gestión</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#18181B]/10">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#18181B]/60">
                    No hay clientes CRM registrados con este filtro.
                  </td>
                </tr>
              ) : (
                filtered.map((client) => (
                  <tr key={client.id} className="hover:bg-[#FAF7F2]/70 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#18181B]">{client.full_name}</p>
                      <p className="text-xs text-[#18181B]/60">
                        {client.business_name || client.email}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#18181B]">
                      {client.document_number
                        ? `${client.document_type}-${client.document_number}`
                        : 'Sin registrar'}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#18181B]">
                      {client.segment}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {client.kyc_status === 'verified' && (
                        <span className="text-emerald-700">Verificado</span>
                      )}
                      {client.kyc_status === 'pending' && (
                        <span className="text-amber-700">Pendiente</span>
                      )}
                      {client.kyc_status === 'rejected' && (
                        <span className="text-[#B91C1C]">Rechazado</span>
                      )}
                      {client.kyc_status === 'unsubmitted' && (
                        <span className="text-[#18181B]/50">Sin enviar</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {client.discount_percent}% dto. ·{' '}
                      {formatMoney(client.credit_limit, settings.currency_symbol)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedClientId(client.id)}
                        className="px-3 py-1.5 rounded bg-[#18181B] text-[#FAF7F2] text-xs font-medium hover:bg-[#9A7B36] cursor-pointer whitespace-nowrap"
                      >
                        Abrir Control
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Personalized Client Control Panel Drawer */}
      {selectedClient && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
          onClick={() => setSelectedClientId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-[#FAF7F2] h-full overflow-y-auto p-6 sm:p-8 shadow-2xl border-l border-[#18181B]/10 space-y-6"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#18181B]/10">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#9A7B36] font-semibold">
                  Panel de Control Personalizado
                </p>
                <h3 className="font-serif text-2xl font-semibold text-[#18181B] mt-0.5">
                  {selectedClient.full_name}
                </h3>
                <p className="text-xs text-[#18181B]/65 mt-1">
                  {selectedClient.email} · {selectedClient.phone || 'Sin teléfono'} ·{' '}
                  {selectedClient.city || 'Sin ciudad'}
                </p>
                {selectedClient.address && (
                  <p className="text-[11px] text-[#18181B]/60 mt-0.5">{selectedClient.address}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedClientId(null)}
                aria-label="Cerrar panel de cliente"
                className="p-2 rounded hover:bg-[#F3EDE2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* KYC Document Inspection */}
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-[#9A7B36]" />
                  <h4 className="font-serif text-lg font-semibold">Verificación KYC Segura</h4>
                </div>
                <span className="font-mono text-xs text-[#18181B]">
                  {selectedClient.document_type}-{selectedClient.document_number || 'N/A'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-[#18181B]/10 rounded p-2 bg-[#FAF7F2]">
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-[11px] font-medium text-[#18181B]/65">
                      Documento Frontal
                    </p>
                    {signedFrontUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewModal({ title: 'Documento Frontal KYC', url: signedFrontUrl })
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-[#9A7B36] hover:underline cursor-pointer"
                      >
                        <Maximize2 className="w-3 h-3" />
                        Ampliar
                      </button>
                    )}
                  </div>
                  {signedFrontUrl ? (
                    <img
                      src={signedFrontUrl}
                      alt="Documento frontal KYC"
                      onClick={() =>
                        setPreviewModal({ title: 'Documento Frontal KYC', url: signedFrontUrl })
                      }
                      className="w-full h-36 object-cover rounded cursor-zoom-in"
                    />
                  ) : (
                    <div className="h-36 flex items-center justify-center text-xs text-[#18181B]/45">
                      Sin documento cargado
                    </div>
                  )}
                </div>
                <div className="border border-[#18181B]/10 rounded p-2 bg-[#FAF7F2]">
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-[11px] font-medium text-[#18181B]/65">
                      Selfie / Registro Comercial
                    </p>
                    {signedSelfieUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewModal({
                            title: 'Selfie / Comprobante KYC',
                            url: signedSelfieUrl,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-[#9A7B36] hover:underline cursor-pointer"
                      >
                        <Maximize2 className="w-3 h-3" />
                        Ampliar
                      </button>
                    )}
                  </div>
                  {signedSelfieUrl ? (
                    <img
                      src={signedSelfieUrl}
                      alt="Selfie KYC"
                      onClick={() =>
                        setPreviewModal({
                          title: 'Selfie / Comprobante KYC',
                          url: signedSelfieUrl,
                        })
                      }
                      className="w-full h-36 object-cover rounded cursor-zoom-in"
                    />
                  ) : (
                    <div className="h-36 flex items-center justify-center text-xs text-[#18181B]/45">
                      Sin imagen cargada
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                  Observación / Motivo de rechazo (obligatorio al rechazar)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Ej. Foto borrosa o RIF vencido"
                  className="w-full px-3 py-2 text-xs bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={savingBusy}
                  onClick={() => handleSaveControls('verified')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Aprobar Verificación KYC
                </button>
                <button
                  type="button"
                  disabled={savingBusy}
                  onClick={() => handleSaveControls('rejected')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#B91C1C] text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  Rechazar KYC
                </button>
              </div>
            </div>

            {/* Commercial Controls */}
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#9A7B36]" />
                <h4 className="font-serif text-lg font-semibold">
                  Reglas Comerciales y CRM del Cliente
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                    Segmento
                  </label>
                  <select
                    value={segment}
                    onChange={(e) => setSegment(e.target.value as CustomerSegment)}
                    className="w-full px-3 py-2 text-xs bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                  >
                    <option value="Minorista">Minorista</option>
                    <option value="Mayorista">Mayorista</option>
                    <option value="VIP">VIP</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                    Descuento (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={discountPercent}
                    onChange={(e) =>
                      setDiscountPercent(Math.min(60, Math.max(0, Number(e.target.value) || 0)))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                    Cupo Crédito ({settings.currency_symbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                  Etiquetas CRM (separadas por coma)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                  Notas internas privadas
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
                />
              </div>

              {statusError && (
                <p className="text-xs font-medium text-[#B91C1C] bg-red-50 border border-red-200 rounded p-2.5">
                  {statusError}
                </p>
              )}
              {statusFeedback && (
                <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded p-2.5">
                  {statusFeedback}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={savingBusy}
                  onClick={() => handleSaveControls()}
                  className="px-4 py-2 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-semibold hover:bg-[#9A7B36] disabled:opacity-50 cursor-pointer"
                >
                  {savingBusy ? 'Guardando...' : 'Guardar Configuración del Cliente'}
                </button>

                {selectedClient.phone && (
                  <a
                    href={buildCustomerWhatsAppUrl(
                      selectedClient.phone,
                      `Hola ${selectedClient.full_name}, te escribimos de ${settings.store_name} respecto a tu cuenta CRM.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Escribir por WhatsApp
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {/* Client Order History */}
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-5 space-y-3">
              <h4 className="font-serif text-lg font-semibold">
                Historial de Pedidos ({clientOrders.length})
              </h4>
              {clientOrders.length === 0 ? (
                <p className="text-xs text-[#18181B]/60">Sin pedidos registrados aún.</p>
              ) : (
                <div className="divide-y divide-[#18181B]/10">
                  {clientOrders.map((ord) => (
                    <div key={ord.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-mono font-bold text-[#18181B]">
                          {ord.order_code}
                        </span>{' '}
                        · <span className="text-[#9A7B36] font-medium">{ord.status}</span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums">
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

      {/* KYC Zoom Inspection Modal */}
      {previewModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl max-w-2xl w-full overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#18181B]/10">
              <p className="text-sm font-semibold text-[#18181B]">{previewModal.title}</p>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                aria-label="Cerrar vista ampliada"
                className="p-1.5 rounded hover:bg-[#F3EDE2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#18181B]/5 flex items-center justify-center">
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
