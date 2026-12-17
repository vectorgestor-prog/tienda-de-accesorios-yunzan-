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
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';
import { KYCStatus } from '../types';
import { formatBytes, formatMoney, formatVes, sanitizeUrl } from '../utils/formatters';
import { getSignedKycUrl, uploadWebPImage } from '../utils/imageCompressor';

function extractReadableError(err: unknown, fallback: string, permissionMsg: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) {
        const inner = parsed.error.toLowerCase();
        if (inner.includes('permission') || inner.includes('insufficient')) {
          return permissionMsg;
        }
        return parsed.error;
      }
    } catch {
      // Ignore malformed JSON
    }
  }
  return raw;
}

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
  const { t, dateLocale, trOrderStatus, trSegment, trAttr } = useI18n();

  const kycLabels: Record<KYCStatus, { label: string; desc: string; colorClass: string }> = {
    unsubmitted: {
      label: t.clientPortal.kycUnsubmittedLabel,
      desc: t.clientPortal.kycUnsubmittedDesc,
      colorClass: 'text-white/80',
    },
    pending: {
      label: t.clientPortal.kycPendingLabel,
      desc: t.clientPortal.kycPendingDesc,
      colorClass: 'text-[#F3D37A]',
    },
    verified: {
      label: t.clientPortal.kycVerifiedLabel,
      desc: t.clientPortal.kycVerifiedDesc,
      colorClass: 'text-emerald-300',
    },
    rejected: {
      label: t.clientPortal.kycRejectedLabel,
      desc: t.clientPortal.kycRejectedDesc,
      colorClass: 'text-[#FCA5A5]',
    },
  };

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
  const [acceptedKycLegal, setAcceptedKycLegal] = useState(false);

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
      setAuthError(
        extractReadableError(err, t.clientPortal.errSaveProfile, t.clientPortal.errPermission)
      );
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
        `WebP (${compressed.width}x${compressed.height}px): ${formatBytes(
          compressed.originalBytes
        )} → ${formatBytes(compressed.compressedBytes)}`
      );
    } catch (err) {
      setSavingError(
        extractReadableError(err, t.clientPortal.errKycImg, t.clientPortal.errPermission)
      );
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
    { label: t.clientPortal.checkName, ok: crmForm.full_name.trim().length >= 2 },
    {
      label: t.clientPortal.checkPhone,
      ok: crmForm.phone.trim().length >= 6 && normalizedPhoneDigits.length >= 7,
    },
    { label: t.clientPortal.checkCity, ok: crmForm.city.trim().length >= 2 },
    { label: t.clientPortal.checkAddress, ok: crmForm.address.trim().length >= 5 },
    {
      label: t.clientPortal.checkDoc,
      ok: /^[A-Za-z0-9.\-]{5,40}$/.test(normalizedDocNumber),
    },
    { label: t.clientPortal.checkFront, ok: crmForm.kyc_id_front_path.trim().length >= 20 },
    { label: t.clientPortal.checkSelfie, ok: crmForm.kyc_selfie_path.trim().length >= 20 },
    { label: t.clientPortal.checkLegal, ok: acceptedKycLegal },
  ];
  const isKycReady = kycReadinessChecks.every((item) => item.ok);

  const handleSaveCrmAndKyc = async (submitKycForReview: boolean) => {
    setSavingMsg('');
    setSavingError('');

    if (crmForm.full_name.trim().length < 2) {
      setSavingError(t.clientPortal.errNameRequired);
      return;
    }

    if (submitKycForReview && !isKycReady) {
      const missing = kycReadinessChecks.filter((c) => !c.ok).map((c) => c.label);
      setSavingError(`${t.clientPortal.errKycIncompletePrefix} ${missing.join(', ')}.`);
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
          ? t.clientPortal.msgKycSent
          : isKycVerified
          ? t.clientPortal.msgDeliveryUpdated
          : t.clientPortal.msgDataSaved
      );
    } catch (err) {
      setSavingError(
        extractReadableError(err, t.clientPortal.errSaveProfile, t.clientPortal.errPermission)
      );
    } finally {
      setSavingBusy(false);
    }
  };

  if (!authSession) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-12 text-white">
        <div className="crystal-dark rounded-2xl p-7 sm:p-9 space-y-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-[#F3D37A]">
              {t.clientPortal.loginEyebrow}
            </p>
            <h1 className="font-serif text-3xl font-semibold text-white mt-1">
              {t.clientPortal.loginTitle}
            </h1>
            <p className="text-sm text-white/75 mt-2">{t.clientPortal.loginDesc}</p>
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-[#7F1D1D]/45 border border-[#DC2626]/60 text-xs text-[#FCA5A5]">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={authBusy}
            onClick={handleGoogleSignIn}
            className="w-full py-3.5 px-4 rounded-lg crystal-crimson text-white text-sm font-semibold disabled:opacity-50 transition-all cursor-pointer"
          >
            {authBusy ? t.clientPortal.connecting : t.clientPortal.continueGoogle}
          </button>

          <p className="text-xs text-white/60 text-center">{t.clientPortal.guestNote}</p>
        </div>
      </div>
    );
  }

  const kycStatus: KYCStatus = myCrm?.kyc_status || 'unsubmitted';
  const kycInfo = kycLabels[kycStatus];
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
    (txn) =>
      txn.customer_user_id === authSession.userId ||
      (hasMatchablePhone && txn.customer_phone === safeMyPhone)
  );

  const safeIdPreview = sanitizeUrl(idPreview);
  const safeSelfiePreview = sanitizeUrl(selfiePreview);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8 text-white">
      {/* Header Bar */}
      <div className="crystal-dark border-[#D4AF37]/35 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#F3D37A]">
            {t.clientPortal.greetingEyebrow}
          </p>
          <h1 className="font-serif text-3xl font-semibold text-white mt-1">
            {t.clientPortal.helloPrefix} {myCrm?.full_name || authSession.fullName}
          </h1>
          <p className="text-xs text-white/75 mt-1">
            {authSession.email} · {t.clientPortal.segmentLabel}{' '}
            <strong className="text-[#F3D37A]">
              {trSegment(myCrm?.segment || 'Minorista')}
            </strong>
            {myCrm && myCrm.discount_percent > 0 && (
              <>
                {' '}
                · {t.clientPortal.assignedDiscountLabel} {myCrm.discount_percent}%
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 border border-white/25 text-xs font-medium text-white hover:border-[#D4AF37] hover:text-[#F3D37A] self-start md:self-auto cursor-pointer transition-colors"
        >
          <LogOut className="w-4 h-4" />
          {t.clientPortal.logoutBtn}
        </button>
      </div>

      {/* KYC Status Banner */}
      <div className="crystal-panel rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {kycStatus === 'verified' ? (
            <CheckCircle2 className="w-6 h-6 text-emerald-300 shrink-0 mt-0.5" />
          ) : kycStatus === 'pending' ? (
            <Clock className="w-6 h-6 text-[#F3D37A] shrink-0 mt-0.5" />
          ) : kycStatus === 'rejected' ? (
            <AlertCircle className="w-6 h-6 text-[#FCA5A5] shrink-0 mt-0.5" />
          ) : (
            <Shield className="w-6 h-6 text-[#F3D37A] shrink-0 mt-0.5" />
          )}
          <div>
            <p className={`text-sm font-semibold ${kycInfo.colorClass}`}>{kycInfo.label}</p>
            <p className="text-xs text-white/70 mt-0.5">{kycInfo.desc}</p>
            {kycStatus === 'pending' && myCrm?.kyc_submitted_at && (
              <p className="text-[11px] text-white/60 mt-1">
                {t.clientPortal.submittedOnPrefix}{' '}
                {new Date(myCrm.kyc_submitted_at).toLocaleDateString(dateLocale, {
                  dateStyle: 'medium',
                })}
              </p>
            )}
            {kycStatus === 'verified' && myCrm?.kyc_verified_at && (
              <p className="text-[11px] text-emerald-300 mt-1">
                {t.clientPortal.verifiedOnPrefix}{' '}
                {new Date(myCrm.kyc_verified_at).toLocaleDateString(dateLocale, {
                  dateStyle: 'medium',
                })}
              </p>
            )}
            {kycStatus === 'rejected' && myCrm?.kyc_rejection_reason && (
              <p className="text-xs text-[#FCA5A5] mt-1 font-medium">
                {t.clientPortal.reasonPrefix} {myCrm.kyc_rejection_reason}
              </p>
            )}
          </div>
        </div>

        {myCrm && myCrm.credit_limit > 0 && (
          <div className="text-left sm:text-right shrink-0">
            <p className="text-xs text-white/60">{t.clientPortal.approvedCreditLabel}</p>
            <p className="font-mono text-lg font-bold tabular-nums text-[#F3D37A]">
              {formatMoney(myCrm.credit_limit, settings.currency_symbol)}
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: CRM Profile + KYC Upload */}
        <div className="lg:col-span-7 crystal-panel rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/15">
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#F3D37A]" />
              <h2 className="font-serif text-xl font-semibold text-white">
                {t.clientPortal.crmSectionTitle}
              </h2>
            </div>
            {isKycVerified && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-950/60 text-emerald-200 border border-emerald-500/40 text-[11px] font-semibold">
                <Lock className="w-3 h-3" />
                {t.clientPortal.identityLockedBadge}
              </span>
            )}
          </div>

          {isKycVerified && (
            <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200">
              {t.clientPortal.identityLockedBanner}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.clientPortal.fullNameLabel}
              </label>
              <input
                type="text"
                maxLength={160}
                value={crmForm.full_name}
                onChange={(e) => updateCrmField('full_name', e.target.value)}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.clientPortal.businessLabel}
              </label>
              <input
                type="text"
                maxLength={160}
                value={crmForm.business_name}
                onChange={(e) => updateCrmField('business_name', e.target.value)}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.clientPortal.docTypeLabel}
              </label>
              <select
                value={crmForm.document_type}
                disabled={isKycVerified}
                onChange={(e) =>
                  updateCrmField('document_type', e.target.value as 'V' | 'E' | 'J' | 'Pasaporte')
                }
                className="w-full px-3 py-2 text-sm crystal-input rounded-md disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <option value="V">{t.clientPortal.docTypeV}</option>
                <option value="E">{t.clientPortal.docTypeE}</option>
                <option value="J">{t.clientPortal.docTypeJ}</option>
                <option value="Pasaporte">{t.clientPortal.docTypeP}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.clientPortal.docNumberLabel}
              </label>
              <input
                type="text"
                maxLength={40}
                disabled={isKycVerified}
                value={crmForm.document_number}
                onChange={(e) => updateCrmField('document_number', e.target.value.replace(/\s+/g, ''))}
                placeholder={t.clientPortal.docNumberPlaceholder}
                className="w-full px-3 py-2 text-sm font-mono crystal-input rounded-md disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.clientPortal.phoneLabel}
              </label>
              <input
                type="tel"
                maxLength={40}
                value={crmForm.phone}
                onChange={(e) => updateCrmField('phone', e.target.value)}
                placeholder={t.clientPortal.phonePlaceholder}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.clientPortal.cityLabel}
              </label>
              <input
                type="text"
                maxLength={100}
                value={crmForm.city}
                onChange={(e) => updateCrmField('city', e.target.value)}
                placeholder={t.clientPortal.cityPlaceholder}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-white/80 mb-1">
                {t.clientPortal.addressLabel}
              </label>
              <input
                type="text"
                maxLength={400}
                value={crmForm.address}
                onChange={(e) => updateCrmField('address', e.target.value)}
                className="w-full px-3 py-2 text-sm crystal-input rounded-md"
              />
            </div>
          </div>

          {/* KYC Upload Slots (WebP max 800px) */}
          <div className="pt-4 border-t border-white/15 space-y-3">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#F3D37A]" />
              <h3 className="text-sm font-semibold text-white">{t.clientPortal.kycDocsTitle}</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  className={`block border border-dashed border-[#D4AF37]/40 rounded-lg p-4 text-center bg-black/35 ${
                    isKycVerified || uploadingField !== null
                      ? 'opacity-75 cursor-not-allowed'
                      : 'cursor-pointer hover:border-[#F3D37A]'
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
                      alt={t.clientPortal.frontIdLabel}
                      className="w-full h-28 object-cover rounded mb-2 border border-white/15"
                    />
                  ) : (
                    <Upload className="w-6 h-6 text-[#F3D37A] mx-auto mb-2" />
                  )}
                  <span className="text-xs font-medium text-white">
                    {uploadingField === 'front'
                      ? t.clientPortal.optimizingImg
                      : t.clientPortal.frontIdLabel}
                  </span>
                </label>
                {!isKycVerified && safeIdPreview && (
                  <button
                    type="button"
                    disabled={uploadingField !== null}
                    onClick={() => handleClearKycImage('kyc_id_front_path')}
                    className="text-[11px] font-medium text-[#FCA5A5] hover:underline cursor-pointer"
                  >
                    {t.clientPortal.removeFrontBtn}
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  className={`block border border-dashed border-[#D4AF37]/40 rounded-lg p-4 text-center bg-black/35 ${
                    isKycVerified || uploadingField !== null
                      ? 'opacity-75 cursor-not-allowed'
                      : 'cursor-pointer hover:border-[#F3D37A]'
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
                      alt={t.clientPortal.selfieLabel}
                      className="w-full h-28 object-cover rounded mb-2 border border-white/15"
                    />
                  ) : (
                    <Upload className="w-6 h-6 text-[#F3D37A] mx-auto mb-2" />
                  )}
                  <span className="text-xs font-medium text-white">
                    {uploadingField === 'selfie'
                      ? t.clientPortal.optimizingImg
                      : t.clientPortal.selfieLabel}
                  </span>
                </label>
                {!isKycVerified && safeSelfiePreview && (
                  <button
                    type="button"
                    disabled={uploadingField !== null}
                    onClick={() => handleClearKycImage('kyc_selfie_path')}
                    className="text-[11px] font-medium text-[#FCA5A5] hover:underline cursor-pointer"
                  >
                    {t.clientPortal.removeSelfieBtn}
                  </button>
                )}
              </div>
            </div>

            {!isKycVerified && (
              <div className="space-y-3">
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-black/40 border border-[#D4AF37]/30 text-xs text-white/85 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedKycLegal}
                    onChange={(e) => {
                      setAcceptedKycLegal(e.target.checked);
                      if (e.target.checked) setSavingError('');
                    }}
                    className="mt-0.5 accent-[#DC2626] shrink-0"
                  />
                  <span className="leading-relaxed">
                    {t.clientPortal.kycSwornBefore}{' '}
                    <Link to="/legal#privacidad" className="text-[#F3D37A] underline font-semibold">
                      {t.clientPortal.kycSwornLink}
                    </Link>
                    .
                  </span>
                </label>

                <div className="p-3 rounded-lg bg-black/35 border border-white/15">
                  <p className="text-[11px] font-semibold text-[#F3D37A] mb-1.5">
                    {t.clientPortal.kycChecklistTitle}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {kycReadinessChecks.map((check) => (
                      <span
                        key={check.label}
                        className={`text-[11px] flex items-center gap-1.5 ${
                          check.ok ? 'text-emerald-300 font-medium' : 'text-white/55'
                        }`}
                      >
                        <span>{check.ok ? '✓' : '○'}</span>
                        <span>{check.label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {compressionNote && (
              <p className="text-xs font-mono text-emerald-300">{compressionNote}</p>
            )}
            {savingError && (
              <p className="text-xs font-medium text-[#FCA5A5] bg-[#7F1D1D]/45 p-2.5 rounded border border-[#DC2626]/60">
                {savingError}
              </p>
            )}
            {savingMsg && (
              <p className="text-xs font-medium text-emerald-200 bg-emerald-950/60 p-2.5 rounded border border-emerald-500/40">
                {savingMsg}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={savingBusy || uploadingField !== null}
              onClick={() => handleSaveCrmAndKyc(false)}
              className="px-4 py-2.5 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white hover:border-[#D4AF37] hover:text-[#F3D37A] disabled:opacity-45 cursor-pointer transition-colors"
            >
              {savingBusy
                ? t.clientPortal.savingBtn
                : isKycVerified
                ? t.clientPortal.saveDeliveryBtn
                : t.clientPortal.saveDataBtn}
            </button>
            {!isKycVerified && (
              <button
                type="button"
                disabled={savingBusy || uploadingField !== null || !isKycReady}
                onClick={() => handleSaveCrmAndKyc(true)}
                className="px-5 py-2.5 rounded-lg crystal-crimson text-white text-xs font-semibold disabled:opacity-45 cursor-pointer transition-all"
              >
                {kycStatus === 'pending'
                  ? t.clientPortal.updateKycBtn
                  : kycStatus === 'rejected'
                  ? t.clientPortal.resendKycBtn
                  : t.clientPortal.submitKycBtn}
              </button>
            )}
          </div>
        </div>

        {/* Right: Client's Orders & Completed Transactions History */}
        <div className="lg:col-span-5 space-y-6">
          <div className="crystal-panel rounded-xl p-6 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-white pb-3 border-b border-white/15">
              {t.clientPortal.recentOrdersTitle}
            </h2>

            {myOrders.length === 0 ? (
              <p className="text-sm text-white/65 py-6 text-center">{t.clientPortal.noOrders}</p>
            ) : (
              <div className="space-y-3">
                {myOrders.map((ord) => {
                  const linkedInv = myInvoices.find((i) => i.order_code === ord.order_code);
                  return (
                    <div
                      key={ord.id}
                      className="p-4 rounded-xl crystal-card flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-mono text-sm font-bold text-white">{ord.order_code}</p>
                        <p className="text-xs text-white/65 mt-0.5">
                          {trOrderStatus(ord.status)} ·{' '}
                          <span className="tabular-nums font-semibold text-[#F3D37A]">
                            {formatMoney(ord.total, settings.currency_symbol)}
                          </span>
                        </p>
                        <p className="text-[11px] text-white/55 mt-0.5">
                          {ord.payment_method_label ||
                            trAttr(ord.order_source || t.common.officialWeb)}{' '}
                          · {t.common.partnerLabel}:{' '}
                          <span className="font-mono text-[#F3D37A]">
                            {ord.partner_code || settings.partner_code}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {linkedInv && (
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(linkedInv)}
                            className="px-2.5 py-1.5 rounded border border-white/20 bg-white/10 text-xs font-medium text-white hover:border-[#D4AF37] whitespace-nowrap cursor-pointer"
                          >
                            {t.clientPortal.invoiceBtn}
                          </button>
                        )}
                        <Link
                          to={`/seguir?code=${encodeURIComponent(ord.order_code)}`}
                          className="px-3 py-1.5 rounded crystal-crimson text-white text-xs font-medium whitespace-nowrap shrink-0"
                        >
                          {t.clientPortal.trackBtn}
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="crystal-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-white/15">
              <FileText className="w-5 h-5 text-[#F3D37A]" />
              <h2 className="font-serif text-xl font-semibold text-white">
                {t.clientPortal.myInvoicesTitle}
              </h2>
            </div>

            {myInvoices.length === 0 ? (
              <p className="text-sm text-white/65 py-6 text-center">{t.clientPortal.noInvoices}</p>
            ) : (
              <div className="space-y-3">
                {myInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-4 rounded-xl crystal-card flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-white">
                        {t.clientPortal.invoiceNoShort} {inv.invoice_number} · {inv.order_code}
                      </p>
                      <p className="text-[11px] text-white/60 mt-0.5 truncate">
                        {t.admin.ctrlPrefix}: <span className="font-mono">{inv.control_number}</span>{' '}
                        · {inv.payment_method_label}
                      </p>
                      <p className="text-xs font-mono font-semibold text-white mt-1 tabular-nums">
                        {formatMoney(inv.total_usd, settings.currency_symbol)} ·{' '}
                        <span className="text-[#F3D37A]">
                          {formatVes(inv.total_usd, inv.bcv_rate)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded crystal-crimson text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#F3D37A]" />
                      {t.clientPortal.viewPdfBtn}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="crystal-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-white/15">
              <Receipt className="w-5 h-5 text-[#F3D37A]" />
              <h2 className="font-serif text-xl font-semibold text-white">
                {t.clientPortal.myTransactionsTitle}
              </h2>
            </div>

            {myTransactions.length === 0 ? (
              <p className="text-sm text-white/65 py-6 text-center">
                {t.clientPortal.noTransactions}
              </p>
            ) : (
              <div className="space-y-3">
                {myTransactions.map((txn) => (
                  <div
                    key={txn.id}
                    className="p-4 rounded-xl crystal-card border-emerald-500/30 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-white">
                        {txn.transaction_ref}
                      </span>
                      <span className="font-mono text-sm font-bold tabular-nums text-emerald-300">
                        {formatMoney(txn.total, settings.currency_symbol)}
                      </span>
                    </div>
                    <p className="text-xs text-white/70">
                      {t.clientPortal.orderWord}{' '}
                      <span className="font-mono font-medium text-white">{txn.order_code}</span> ·{' '}
                      {new Date(txn.completed_at).toLocaleDateString(dateLocale, {
                        dateStyle: 'medium',
                      })}
                    </p>
                    <p className="text-[11px] text-white/55">
                      {trAttr(txn.order_source)} · {t.common.partnerLabel}:{' '}
                      <span className="font-mono font-semibold text-[#F3D37A]">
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
