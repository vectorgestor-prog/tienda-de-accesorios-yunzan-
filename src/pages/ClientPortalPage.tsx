import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  Lock,
  LogOut,
  Receipt,
  Shield,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { KYCStatus } from '../types';
import { formatBytes, formatMoney, formatVes, sanitizeUrl } from '../utils/formatters';
import { getSignedKycUrl, uploadWebPImage } from '../utils/imageCompressor';

function extractReadableError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) {
        const inner = parsed.error.toLowerCase();
        if (inner.includes('permission') || inner.includes('insufficient')) {
          return 'Permisos insuficientes o datos incompletos al guardar. Verifica tu sesión y que todos los campos obligatorios sean válidos.';
        }
        return parsed.error;
      }
    } catch {
      // Ignore malformed JSON
    }
  }
  return raw;
}

const KYC_LABELS: Record<KYCStatus, { label: string; desc: string; colorClass: string }> = {
  unsubmitted: {
    label: 'Sin verificar',
    desc: 'Completa tus datos de contacto, documento de identidad y selfie para activar beneficios mayoristas y despacho prioritario.',
    colorClass: 'text-[#18181B]/70',
  },
  pending: {
    label: 'En revisión KYC',
    desc: 'Nuestro equipo está validando tus documentos. Recibirás confirmación muy pronto.',
    colorClass: 'text-amber-700',
  },
  verified: {
    label: 'Identidad Verificada (KYC)',
    desc: 'Tu cuenta CRM está verificada para compras al detal, mayoristas y atención prioritaria.',
    colorClass: 'text-emerald-700',
  },
  rejected: {
    label: 'Requiere corrección',
    desc: 'Por favor actualiza los datos indicados y vuelve a cargar imágenes legibles de tu documento.',
    colorClass: 'text-[#B91C1C]',
  },
};

export const ClientPortalPage: React.FC = () => {
  const {
    authSession,
    loginWithGoogle,
    logout,
    crmCustomers,
    orders,
    invoices,
    setSelectedInvoice,
    transactions,
    upsertMyCRMProfile,
    settings,
  } = useStore();

  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const myCrm = authSession
    ? crmCustomers.find((c) => c.user_id === authSession.userId) || null
    : null;

  const [crmForm, setCrmForm] = useState({
    full_name: '',
    business_name: '',
    phone: '',
    address: '',
    city: '',
    document_type: 'V' as 'V' | 'E' | 'J' | 'Pasaporte',
    document_number: '',
    kyc_id_front_path: '',
    kyc_selfie_path: '',
  });
  const [idPreview, setIdPreview] = useState('');
  const [selfiePreview, setSelfiePreview] = useState('');
  const [compressionNote, setCompressionNote] = useState('');
  const [savingMsg, setSavingMsg] = useState('');
  const [savingError, setSavingError] = useState('');
  const [savingBusy, setSavingBusy] = useState(false);
  const [uploadingField, setUploadingField] = useState<'front' | 'selfie' | null>(null);

  const isDirtyRef = useRef(false);
  const lastHydratedKeyRef = useRef('');

  useEffect(() => {
    if (!authSession) {
      isDirtyRef.current = false;
      lastHydratedKeyRef.current = '';
      setCrmForm({
        full_name: '',
        business_name: '',
        phone: '',
        address: '',
        city: '',
        document_type: 'V',
        document_number: '',
        kyc_id_front_path: '',
        kyc_selfie_path: '',
      });
      setIdPreview('');
      setSelfiePreview('');
      return;
    }

    const syncKey = `${authSession.userId}::${myCrm?.updated_at || 'new'}`;
    if (syncKey === lastHydratedKeyRef.current) return;
    if (isDirtyRef.current && lastHydratedKeyRef.current.startsWith(`${authSession.userId}::`)) {
      return;
    }

    lastHydratedKeyRef.current = syncKey;
    if (myCrm) {
      setCrmForm({
        full_name: myCrm.full_name,
        business_name: myCrm.business_name,
        phone: myCrm.phone,
        address: myCrm.address,
        city: myCrm.city,
        document_type: myCrm.document_type,
        document_number: myCrm.document_number,
        kyc_id_front_path: myCrm.kyc_id_front_path,
        kyc_selfie_path: myCrm.kyc_selfie_path,
      });
      void getSignedKycUrl(myCrm.kyc_id_front_path).then((url) => setIdPreview(sanitizeUrl(url)));
      void getSignedKycUrl(myCrm.kyc_selfie_path).then((url) => setSelfiePreview(sanitizeUrl(url)));
    } else {
      setCrmForm((prev) => ({ ...prev, full_name: prev.full_name || authSession.fullName }));
    }
  }, [myCrm, authSession]);

  const updateCrmField = <K extends keyof typeof crmForm>(key: K, value: (typeof crmForm)[K]) => {
    isDirtyRef.current = true;
    setSavingMsg('');
    setSavingError('');
    setCrmForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setAuthError(extractReadableError(err, 'No se pudo iniciar sesión con Google.'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleKycUpload = async (
    field: 'kyc_id_front_path' | 'kyc_selfie_path',
    file: File | undefined
  ) => {
    if (!file || !authSession || myCrm?.kyc_status === 'verified') return;
    const slot = field === 'kyc_id_front_path' ? 'front' : 'selfie';
    setUploadingField(slot);
    setSavingMsg('');
    setSavingError('');
    try {
      const { pathOrUrl, compressed } = await uploadWebPImage(
        file,
        'kyc-docs',
        authSession.userId
      );
      const safePreview = sanitizeUrl(compressed.dataUrl);
      isDirtyRef.current = true;
      setCrmForm((prev) => ({ ...prev, [field]: pathOrUrl }));
      if (field === 'kyc_id_front_path') setIdPreview(safePreview);
      else setSelfiePreview(safePreview);

      setCompressionNote(
        `Imagen optimizada a WebP (${compressed.width}x${compressed.height}px): ${formatBytes(
          compressed.originalBytes
        )} → ${formatBytes(compressed.compressedBytes)}`
      );
    } catch (err) {
      setSavingError(extractReadableError(err, 'Error procesando la imagen KYC.'));
    } finally {
      setUploadingField(null);
    }
  };

  const handleClearKycImage = (field: 'kyc_id_front_path' | 'kyc_selfie_path') => {
    if (isKycVerified || uploadingField !== null) return;
    isDirtyRef.current = true;
    setSavingMsg('');
    setSavingError('');
    setCompressionNote('');
    setCrmForm((prev) => ({ ...prev, [field]: '' }));
    if (field === 'kyc_id_front_path') setIdPreview('');
    else setSelfiePreview('');
  };

  const isKycVerified = myCrm?.kyc_status === 'verified';
  const normalizedPhoneDigits = crmForm.phone.replace(/\D/g, '');
  const normalizedDocNumber = crmForm.document_number.replace(/\s+/g, '').trim();
  const kycReadinessChecks = [
    { label: 'Nombre completo', ok: crmForm.full_name.trim().length >= 2 },
    {
      label: 'Teléfono / WhatsApp',
      ok: crmForm.phone.trim().length >= 6 && normalizedPhoneDigits.length >= 7,
    },
    { label: 'Ciudad', ok: crmForm.city.trim().length >= 2 },
    { label: 'Dirección de entrega', ok: crmForm.address.trim().length >= 5 },
    {
      label: 'Documento (5-40 caract., sin espacios)',
      ok: /^[A-Za-z0-9.\-]{5,40}$/.test(normalizedDocNumber),
    },
    { label: 'Foto documento frontal', ok: crmForm.kyc_id_front_path.trim().length >= 20 },
    { label: 'Selfie o comprobante', ok: crmForm.kyc_selfie_path.trim().length >= 20 },
  ];
  const isKycReady = kycReadinessChecks.every((item) => item.ok);

  const handleSaveCrmAndKyc = async (submitKycForReview: boolean) => {
    setSavingMsg('');
    setSavingError('');

    if (crmForm.full_name.trim().length < 2) {
      setSavingError('Ingresa tu nombre completo antes de guardar.');
      return;
    }

    if (submitKycForReview && !isKycReady) {
      const missing = kycReadinessChecks.filter((c) => !c.ok).map((c) => c.label);
      setSavingError(`Completa los siguientes requisitos KYC antes de enviar: ${missing.join(', ')}.`);
      return;
    }

    setSavingBusy(true);
    try {
      const saved = await upsertMyCRMProfile({
        ...crmForm,
        kyc_status: submitKycForReview ? 'pending' : myCrm?.kyc_status || 'unsubmitted',
        kyc_submitted_at: submitKycForReview ? new Date().toISOString() : myCrm?.kyc_submitted_at,
      });
      isDirtyRef.current = false;
      lastHydratedKeyRef.current = `${authSession?.userId || ''}::${saved.updated_at}`;
      setSavingMsg(
        submitKycForReview
          ? 'Perfil guardado y documentos KYC enviados para verificación.'
          : isKycVerified
          ? 'Datos de contacto y entrega actualizados correctamente.'
          : 'Datos guardados correctamente.'
      );
    } catch (err) {
      setSavingError(extractReadableError(err, 'No se pudo guardar tu perfil.'));
    } finally {
      setSavingBusy(false);
    }
  };

  if (!authSession) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-[#18181B]/10 rounded-xl p-7 sm:p-9 shadow-xs space-y-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-[#9A7B36]">
              Portal de Clientes CRM & KYC
            </p>
            <h1 className="font-serif text-3xl font-semibold text-[#18181B] mt-1">
              Mi Cuenta Yunzan
            </h1>
            <p className="text-sm text-[#18181B]/70 mt-2">
              Accede con tu cuenta de Google para gestionar tus direcciones, verificar tu identidad
              (KYC), ver tus facturas digitales y revisar tus pedidos.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-[#B91C1C]">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={authBusy}
            onClick={handleGoogleSignIn}
            className="w-full py-3.5 px-4 rounded-md bg-[#18181B] text-[#FAF7F2] text-sm font-semibold hover:bg-[#9A7B36] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {authBusy ? 'Conectando...' : 'Continuar con Google'}
          </button>

          <p className="text-xs text-[#18181B]/60 text-center">
            También puedes comprar directamente desde el carrito y confirmar por WhatsApp sin crear cuenta.
          </p>
        </div>
      </div>
    );
  }

  const kycStatus: KYCStatus = myCrm?.kyc_status || 'unsubmitted';
  const kycInfo = KYC_LABELS[kycStatus];
  const safeMyPhone = myCrm?.phone?.trim() || '';
  const hasMatchablePhone = safeMyPhone.length >= 6;
  const myOrders = orders.filter(
    (o) =>
      o.customer_user_id === authSession.userId ||
      (hasMatchablePhone && o.customer_phone === safeMyPhone)
  );
  const myInvoices = invoices.filter(
    (inv) =>
      inv.customer_user_id === authSession.userId ||
      (hasMatchablePhone && inv.customer_phone === safeMyPhone)
  );
  const myTransactions = transactions.filter(
    (t) =>
      t.customer_user_id === authSession.userId ||
      (hasMatchablePhone && t.customer_phone === safeMyPhone)
  );

  const safeIdPreview = sanitizeUrl(idPreview);
  const safeSelfiePreview = sanitizeUrl(selfiePreview);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Header Bar */}
      <div className="bg-[#18181B] text-[#FAF7F2] rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#C9A962]">
            Panel Personalizado de Cliente
          </p>
          <h1 className="font-serif text-3xl font-semibold mt-1">
            Hola, {myCrm?.full_name || authSession.fullName}
          </h1>
          <p className="text-xs text-[#FAF7F2]/70 mt-1">
            {authSession.email} · Segmento:{' '}
            <strong className="text-[#C9A962]">{myCrm?.segment || 'Minorista'}</strong>
            {myCrm && myCrm.discount_percent > 0 && (
              <> · Descuento asignado: {myCrm.discount_percent}%</>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-[#FAF7F2]/25 text-xs font-medium hover:border-[#C9A962] hover:text-[#C9A962] self-start md:self-auto cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Cerrar Sesión
        </button>
      </div>

      {/* KYC Status Banner */}
      <div className="bg-white border border-[#18181B]/10 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {kycStatus === 'verified' ? (
            <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
          ) : kycStatus === 'pending' ? (
            <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          ) : kycStatus === 'rejected' ? (
            <AlertCircle className="w-6 h-6 text-[#B91C1C] shrink-0 mt-0.5" />
          ) : (
            <Shield className="w-6 h-6 text-[#9A7B36] shrink-0 mt-0.5" />
          )}
          <div>
            <p className={`text-sm font-semibold ${kycInfo.colorClass}`}>{kycInfo.label}</p>
            <p className="text-xs text-[#18181B]/70 mt-0.5">{kycInfo.desc}</p>
            {kycStatus === 'pending' && myCrm?.kyc_submitted_at && (
              <p className="text-[11px] text-[#18181B]/60 mt-1">
                Enviado el{' '}
                {new Date(myCrm.kyc_submitted_at).toLocaleDateString('es-VE', {
                  dateStyle: 'medium',
                })}
              </p>
            )}
            {kycStatus === 'verified' && myCrm?.kyc_verified_at && (
              <p className="text-[11px] text-emerald-700 mt-1">
                Verificado el{' '}
                {new Date(myCrm.kyc_verified_at).toLocaleDateString('es-VE', {
                  dateStyle: 'medium',
                })}
              </p>
            )}
            {kycStatus === 'rejected' && myCrm?.kyc_rejection_reason && (
              <p className="text-xs text-[#B91C1C] mt-1 font-medium">
                Motivo: {myCrm.kyc_rejection_reason}
              </p>
            )}
          </div>
        </div>

        {myCrm && myCrm.credit_limit > 0 && (
          <div className="text-left sm:text-right shrink-0">
            <p className="text-xs text-[#18181B]/60">Cupo Mayorista Aprobado</p>
            <p className="font-mono text-lg font-bold tabular-nums text-[#18181B]">
              {formatMoney(myCrm.credit_limit, settings.currency_symbol)}
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: CRM Profile + KYC Upload */}
        <div className="lg:col-span-7 bg-white border border-[#18181B]/10 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#18181B]/10">
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#9A7B36]" />
              <h2 className="font-serif text-xl font-semibold text-[#18181B]">
                Datos CRM y Verificación KYC
              </h2>
            </div>
            {isKycVerified && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">
                <Lock className="w-3 h-3" />
                Identidad Bloqueada
              </span>
            )}
          </div>

          {isKycVerified && (
            <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900">
              Tus documentos de identidad verificados permanecen protegidos y bloqueados contra alteraciones.
              Puedes actualizar libremente tus datos de contacto y dirección de entrega.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Nombre completo *
              </label>
              <input
                type="text"
                maxLength={160}
                value={crmForm.full_name}
                onChange={(e) => updateCrmField('full_name', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Empresa / Comercio (opcional)
              </label>
              <input
                type="text"
                maxLength={160}
                value={crmForm.business_name}
                onChange={(e) => updateCrmField('business_name', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Tipo de Documento
              </label>
              <select
                value={crmForm.document_type}
                disabled={isKycVerified}
                onChange={(e) =>
                  updateCrmField('document_type', e.target.value as 'V' | 'E' | 'J' | 'Pasaporte')
                }
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <option value="V">Cédula (V)</option>
                <option value="E">Extranjero (E)</option>
                <option value="J">RIF Jurídico (J)</option>
                <option value="Pasaporte">Pasaporte</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Número de Documento
              </label>
              <input
                type="text"
                maxLength={40}
                disabled={isKycVerified}
                value={crmForm.document_number}
                onChange={(e) => updateCrmField('document_number', e.target.value.replace(/\s+/g, ''))}
                placeholder="Ej. 19.482.310"
                className="w-full px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#18181B]/15 rounded-md disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Teléfono / WhatsApp
              </label>
              <input
                type="tel"
                maxLength={40}
                value={crmForm.phone}
                onChange={(e) => updateCrmField('phone', e.target.value)}
                placeholder="Ej. 0424-0000000"
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">Ciudad</label>
              <input
                type="text"
                maxLength={100}
                value={crmForm.city}
                onChange={(e) => updateCrmField('city', e.target.value)}
                placeholder="Ej. Caracas"
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                Dirección de entrega predeterminada
              </label>
              <input
                type="text"
                maxLength={400}
                value={crmForm.address}
                onChange={(e) => updateCrmField('address', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F2] border border-[#18181B]/15 rounded-md"
              />
            </div>
          </div>

          {/* KYC Upload Slots (WebP max 800px) */}
          <div className="pt-4 border-t border-[#18181B]/10 space-y-3">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#9A7B36]" />
              <h3 className="text-sm font-semibold text-[#18181B]">
                Documentos KYC (compresión automática a WebP)
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  className={`block border border-dashed border-[#18181B]/25 rounded-lg p-4 text-center bg-[#FAF7F2] ${
                    isKycVerified || uploadingField !== null
                      ? 'opacity-75 cursor-not-allowed'
                      : 'cursor-pointer hover:border-[#C9A962]'
                  }`}
                >
                  <input
                    type="file"
                    accept="image/*"
                    disabled={isKycVerified || uploadingField !== null}
                    className="hidden"
                    onChange={(e) => {
                      void handleKycUpload('kyc_id_front_path', e.target.files?.[0]);
                      e.currentTarget.value = '';
                    }}
                  />
                  {safeIdPreview ? (
                    <img
                      src={safeIdPreview}
                      alt="Documento de identidad"
                      className="w-full h-28 object-cover rounded mb-2"
                    />
                  ) : (
                    <Upload className="w-6 h-6 text-[#9A7B36] mx-auto mb-2" />
                  )}
                  <span className="text-xs font-medium text-[#18181B]">
                    {uploadingField === 'front' ? 'Optimizando imagen...' : 'Cédula / RIF Frontal'}
                  </span>
                </label>
                {!isKycVerified && safeIdPreview && (
                  <button
                    type="button"
                    disabled={uploadingField !== null}
                    onClick={() => handleClearKycImage('kyc_id_front_path')}
                    className="text-[11px] font-medium text-[#B91C1C] hover:underline cursor-pointer"
                  >
                    Quitar foto frontal
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  className={`block border border-dashed border-[#18181B]/25 rounded-lg p-4 text-center bg-[#FAF7F2] ${
                    isKycVerified || uploadingField !== null
                      ? 'opacity-75 cursor-not-allowed'
                      : 'cursor-pointer hover:border-[#C9A962]'
                  }`}
                >
                  <input
                    type="file"
                    accept="image/*"
                    disabled={isKycVerified || uploadingField !== null}
                    className="hidden"
                    onChange={(e) => {
                      void handleKycUpload('kyc_selfie_path', e.target.files?.[0]);
                      e.currentTarget.value = '';
                    }}
                  />
                  {safeSelfiePreview ? (
                    <img
                      src={safeSelfiePreview}
                      alt="Selfie con documento"
                      className="w-full h-28 object-cover rounded mb-2"
                    />
                  ) : (
                    <Upload className="w-6 h-6 text-[#9A7B36] mx-auto mb-2" />
                  )}
                  <span className="text-xs font-medium text-[#18181B]">
                    {uploadingField === 'selfie'
                      ? 'Optimizando imagen...'
                      : 'Selfie o Comprobante Comercial'}
                  </span>
                </label>
                {!isKycVerified && safeSelfiePreview && (
                  <button
                    type="button"
                    disabled={uploadingField !== null}
                    onClick={() => handleClearKycImage('kyc_selfie_path')}
                    className="text-[11px] font-medium text-[#B91C1C] hover:underline cursor-pointer"
                  >
                    Quitar selfie / comprobante
                  </button>
                )}
              </div>
            </div>

            {!isKycVerified && (
              <div className="p-3 rounded-lg bg-[#FAF7F2] border border-[#18181B]/10">
                <p className="text-[11px] font-semibold text-[#18181B]/75 mb-1.5">
                  Requisitos para verificación KYC:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {kycReadinessChecks.map((check) => (
                    <span
                      key={check.label}
                      className={`text-[11px] flex items-center gap-1.5 ${
                        check.ok ? 'text-emerald-700 font-medium' : 'text-[#18181B]/55'
                      }`}
                    >
                      <span>{check.ok ? '✓' : '○'}</span>
                      <span>{check.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {compressionNote && (
              <p className="text-xs font-mono text-emerald-700">{compressionNote}</p>
            )}
            {savingError && (
              <p className="text-xs font-medium text-[#B91C1C] bg-red-50 p-2.5 rounded border border-red-200">
                {savingError}
              </p>
            )}
            {savingMsg && (
              <p className="text-xs font-medium text-emerald-800 bg-emerald-50 p-2.5 rounded border border-emerald-200">
                {savingMsg}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={savingBusy || uploadingField !== null}
              onClick={() => handleSaveCrmAndKyc(false)}
              className="px-4 py-2.5 rounded-md border border-[#18181B]/20 text-xs font-semibold text-[#18181B] hover:bg-[#F3EDE2] disabled:opacity-45 cursor-pointer"
            >
              {savingBusy
                ? 'Guardando...'
                : isKycVerified
                ? 'Guardar Datos de Entrega'
                : 'Guardar Datos'}
            </button>
            {!isKycVerified && (
              <button
                type="button"
                disabled={savingBusy || uploadingField !== null || !isKycReady}
                onClick={() => handleSaveCrmAndKyc(true)}
                className="px-5 py-2.5 rounded-md bg-[#18181B] text-[#FAF7F2] text-xs font-semibold hover:bg-[#9A7B36] disabled:opacity-45 cursor-pointer"
              >
                {kycStatus === 'pending'
                  ? 'Actualizar Verificación KYC'
                  : kycStatus === 'rejected'
                  ? 'Reenviar Verificación KYC'
                  : 'Enviar Verificación KYC'}
              </button>
            )}
          </div>
        </div>

        {/* Right: Client's Orders & Completed Transactions History */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#18181B]/10 rounded-xl p-6 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#18181B] pb-3 border-b border-[#18181B]/10">
              Mis Pedidos Recientes
            </h2>

            {myOrders.length === 0 ? (
              <p className="text-sm text-[#18181B]/65 py-6 text-center">
                Aún no tienes pedidos asociados a este perfil.
              </p>
            ) : (
              <div className="space-y-3">
                {myOrders.map((ord) => {
                  const linkedInv = myInvoices.find((i) => i.order_code === ord.order_code);
                  return (
                    <div
                      key={ord.id}
                      className="p-4 rounded-lg border border-[#18181B]/10 bg-[#FAF7F2] flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-mono text-sm font-bold text-[#18181B]">{ord.order_code}</p>
                        <p className="text-xs text-[#18181B]/60 mt-0.5">
                          {ord.status} ·{' '}
                          <span className="tabular-nums font-semibold text-[#18181B]">
                            {formatMoney(ord.total, settings.currency_symbol)}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#18181B]/55 mt-0.5">
                          {ord.payment_method_label || ord.order_source || 'Web Oficial'} · Socio:{' '}
                          <span className="font-mono text-[#9A7B36]">
                            {ord.partner_code || settings.partner_code}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {linkedInv && (
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(linkedInv)}
                            className="px-2.5 py-1.5 rounded border border-[#18181B]/20 text-xs font-medium text-[#18181B] hover:bg-white whitespace-nowrap cursor-pointer"
                          >
                            Factura
                          </button>
                        )}
                        <Link
                          to={`/seguir?code=${encodeURIComponent(ord.order_code)}`}
                          className="px-3 py-1.5 rounded bg-[#18181B] text-[#FAF7F2] text-xs font-medium hover:bg-[#9A7B36] whitespace-nowrap shrink-0"
                        >
                          Seguir
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#18181B]/10 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#18181B]/10">
              <FileText className="w-5 h-5 text-[#9A7B36]" />
              <h2 className="font-serif text-xl font-semibold text-[#18181B]">
                Mis Facturas Digitales (SENIAT)
              </h2>
            </div>

            {myInvoices.length === 0 ? (
              <p className="text-sm text-[#18181B]/65 py-6 text-center">
                Aún no tienes facturas digitales emitidas en este perfil.
              </p>
            ) : (
              <div className="space-y-3">
                {myInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-4 rounded-lg border border-[#18181B]/10 bg-[#FAF7F2] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-[#18181B]">
                        Factura N° {inv.invoice_number} · {inv.order_code}
                      </p>
                      <p className="text-[11px] text-[#18181B]/60 mt-0.5 truncate">
                        Ctrl: <span className="font-mono">{inv.control_number}</span> · {inv.payment_method_label}
                      </p>
                      <p className="text-xs font-mono font-semibold text-[#18181B] mt-1 tabular-nums">
                        {formatMoney(inv.total_usd, settings.currency_symbol)} ·{' '}
                        <span className="text-[#9A7B36]">
                          {formatVes(inv.total_usd, inv.bcv_rate)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#18181B] text-[#FAF7F2] text-xs font-medium hover:bg-[#9A7B36] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#C9A962]" />
                      Ver / PDF
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#18181B]/10 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-[#18181B]/10">
              <Receipt className="w-5 h-5 text-[#9A7B36]" />
              <h2 className="font-serif text-xl font-semibold text-[#18181B]">
                Historial de Transacciones Completadas
              </h2>
            </div>

            {myTransactions.length === 0 ? (
              <p className="text-sm text-[#18181B]/65 py-6 text-center">
                Aquí aparecerán tus transacciones completadas al entregarse cada pedido.
              </p>
            ) : (
              <div className="space-y-3">
                {myTransactions.map((txn) => (
                  <div
                    key={txn.id}
                    className="p-4 rounded-lg border border-emerald-700/20 bg-[#FAF7F2] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#18181B]">
                        {txn.transaction_ref}
                      </span>
                      <span className="font-mono text-sm font-bold tabular-nums text-emerald-700">
                        {formatMoney(txn.total, settings.currency_symbol)}
                      </span>
                    </div>
                    <p className="text-xs text-[#18181B]/70">
                      Pedido <span className="font-mono font-medium">{txn.order_code}</span> ·{' '}
                      {new Date(txn.completed_at).toLocaleDateString('es-VE', {
                        dateStyle: 'medium',
                      })}
                    </p>
                    <p className="text-[11px] text-[#18181B]/55">
                      {txn.order_source} · Socio:{' '}
                      <span className="font-mono font-semibold text-[#9A7B36]">
                        {txn.partner_code}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
