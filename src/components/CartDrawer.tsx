import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileText,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { CRMCustomer, Invoice, Order, PaymentMethodId } from '../types';
import {
  computeFiscalBreakdown,
  formatMoney,
  formatUsdt,
  formatVes,
  sanitizeUrl,
} from '../utils/formatters';
import { sanitizeWorkerVerifyUrl, verifyTurnstileToken } from '../utils/turnstile';
import { TurnstileWidget } from './TurnstileWidget';

function parseDocumentField(raw: string): {
  document_type: CRMCustomer['document_type'];
  document_number: string;
} {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  const match = cleaned.match(/^([VEJP])[-:]?(.+)$/);
  if (match) {
    const prefix = match[1];
    const num = match[2];
    const document_type: CRMCustomer['document_type'] =
      prefix === 'E' ? 'E' : prefix === 'J' ? 'J' : prefix === 'P' ? 'Pasaporte' : 'V';
    return { document_type, document_number: num.slice(0, 40) };
  }
  return { document_type: 'V', document_number: cleaned.slice(0, 40) };
}

export const CartDrawer: React.FC = () => {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateCartQty,
    removeFromCart,
    settings,
    rates,
    placeOrder,
    setSelectedInvoice,
    authSession,
    crmCustomers,
    upsertMyCRMProfile,
  } = useStore();

  const activePaymentMethods = settings.payment_methods.filter((m) => m.active);
  const [customerName, setCustomerName] = useState('');
  const [customerDocument, setCustomerDocument] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(
    activePaymentMethods[0]?.id || ''
  );
  const [paymentReference, setPaymentReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileStatus, setTurnstileStatus] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [saveProfileOnCheckout, setSaveProfileOnCheckout] = useState(true);
  const [acceptedLegalTerms, setAcceptedLegalTerms] = useState(false);
  const prefilledKeyRef = useRef('');
  const [confirmed, setConfirmed] = useState<{
    order: Order;
    invoice: Invoice;
    whatsappUrl: string;
  } | null>(null);

  useEffect(() => {
    if (activePaymentMethods.length === 0) {
      if (paymentMethod !== '') setPaymentMethod('');
      return;
    }
    if (!activePaymentMethods.some((m) => m.id === paymentMethod)) {
      setPaymentMethod(activePaymentMethods[0].id);
    }
  }, [activePaymentMethods, paymentMethod]);

  const myCrm = authSession
    ? crmCustomers.find((c) => c.user_id === authSession.userId) || null
    : null;

  useEffect(() => {
    if (!authSession) {
      prefilledKeyRef.current = '';
      return;
    }
    const nextKey = `${authSession.userId}::${myCrm?.updated_at || 'none'}`;
    if (prefilledKeyRef.current === nextKey) return;
    prefilledKeyRef.current = nextKey;

    if (myCrm) {
      setCustomerName((prev) => prev || myCrm.full_name || authSession.fullName);
      if (myCrm.document_number) {
        setCustomerDocument((prev) => prev || `${myCrm.document_type}-${myCrm.document_number}`);
      }
      setCustomerPhone((prev) => prev || myCrm.phone || '');
      const fullAddr = [myCrm.address, myCrm.city].filter(Boolean).join(', ');
      setCustomerAddress((prev) => prev || fullAddr);
    } else {
      setCustomerName((prev) => prev || authSession.fullName);
    }
  }, [authSession, myCrm]);

  if (!cartOpen) return null;

  const crmDiscountPct =
    myCrm && myCrm.kyc_status === 'verified'
      ? Math.min(60, Math.max(0, Number(myCrm.discount_percent) || 0))
      : 0;

  const grossSubtotal = cart.reduce(
    (sum, item) => sum + (item.product.sale_price ?? item.product.price) * item.quantity,
    0
  );
  const subtotal = cart.reduce((sum, item) => {
    const basePrice = item.product.sale_price ?? item.product.price;
    const unitPrice =
      crmDiscountPct > 0
        ? Number((basePrice * (1 - crmDiscountPct / 100)).toFixed(2))
        : basePrice;
    return sum + unitPrice * item.quantity;
  }, 0);
  const crmDiscountSavedUsd = Math.max(0, Number((grossSubtotal - subtotal).toFixed(2)));
  const baseShipping = Math.max(0, Number(settings.shipping_cost) || 0);
  const freeShippingEnabled = Boolean(settings.free_shipping_enabled);
  const threshold = Math.max(0, Number(settings.free_shipping_threshold) || 0);
  const qualifiesForFreeShipping =
    freeShippingEnabled && (threshold === 0 || subtotal >= threshold);
  const remainingForFree =
    freeShippingEnabled && threshold > 0 ? Math.max(0, threshold - subtotal) : 0;
  const progressPct =
    freeShippingEnabled && threshold > 0
      ? Math.min(100, Math.round((subtotal / threshold) * 100))
      : freeShippingEnabled
      ? 100
      : 0;
  const shippingCost =
    cart.length === 0 ? 0 : qualifiesForFreeShipping ? 0 : baseShipping;

  const selectedMethod =
    activePaymentMethods.find((m) => m.id === paymentMethod) || activePaymentMethods[0];
  const applyIgtf = Boolean(settings.enable_igtf && selectedMethod?.apply_igtf);
  const activeBcvRate = rates.bcv_rate || settings.bcv_rate;
  const activeBinanceRate = rates.binance_usdt_rate || settings.binance_usdt_rate;

  const fiscal = computeFiscalBreakdown({
    subtotalPlusShippingUsd: subtotal + shippingCost,
    ivaPercent: settings.iva_percent || 16,
    applyIgtf,
    igtfPercent: settings.igtf_percent || 3,
    bcvRate: activeBcvRate,
    binanceRate: activeBinanceRate,
  });

  const effectiveSiteKey = (
    settings.turnstile_site_key ||
    import.meta.env.VITE_TURNSTILE_SITE_KEY ||
    ''
  ).trim();
  const effectiveVerifyUrl = sanitizeWorkerVerifyUrl(
    settings.turnstile_verify_url || import.meta.env.VITE_TURNSTILE_VERIFY_URL || ''
  );
  const turnstileActive = Boolean(
    settings.turnstile_enabled && effectiveSiteKey && effectiveVerifyUrl
  );

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setTurnstileStatus('');
    if (
      !customerName.trim() ||
      !customerDocument.trim() ||
      !customerPhone.trim() ||
      !customerAddress.trim()
    ) {
      setErrorMsg('Completa tu nombre, Cédula/RIF, teléfono y dirección de entrega.');
      return;
    }

    if (!selectedMethod) {
      setErrorMsg(
        'Aún no hay métodos de pago disponibles. El administrador debe agregarlos desde el Panel Admin.'
      );
      return;
    }

    if (!acceptedLegalTerms) {
      setErrorMsg(
        'Debes aceptar los Términos y Condiciones, Política de Garantía e Higiene y Privacidad antes de emitir tu pedido.'
      );
      return;
    }

    if (turnstileActive && !turnstileToken) {
      const msg = 'Por favor, completa la verificación de seguridad.';
      setTurnstileStatus(msg);
      setErrorMsg(msg);
      return;
    }

    setSubmitting(true);
    try {
      if (turnstileActive) {
        setTurnstileStatus('Verificando seguridad...');
        const verifyResult = await verifyTurnstileToken({
          verifyUrl: effectiveVerifyUrl,
          token: turnstileToken,
          name: customerName.trim(),
        });
        if (!verifyResult.success) {
          const failMsg =
            verifyResult.error ||
            (verifyResult.connectionError
              ? 'Error de conexión al verificar.'
              : 'Verificación fallida. Intenta nuevamente.');
          setTurnstileStatus(failMsg);
          setErrorMsg(failMsg);
          setTurnstileToken('');
          setTurnstileResetKey((prev) => prev + 1);
          return;
        }
        setTurnstileStatus('Verificación exitosa. Procesando solicitud...');
      }

      const legalStamp = `[T&C/Garantía aceptados ${new Date().toISOString().slice(0, 16)}Z]`;
      const trimmedUserNotes = customerNotes.trim();
      const combinedNotes = trimmedUserNotes
        ? `${trimmedUserNotes.slice(0, Math.max(0, 495 - legalStamp.length))} · ${legalStamp}`.slice(0, 500)
        : legalStamp;

      const result = await placeOrder({
        customerName: customerName.trim(),
        customerDocument: customerDocument.trim().toUpperCase(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        customerNotes: combinedNotes,
        paymentMethod: selectedMethod.id,
        paymentReference: paymentReference.trim(),
      });

      if (authSession && saveProfileOnCheckout) {
        const parsedDoc = parseDocumentField(customerDocument);
        try {
          await upsertMyCRMProfile({
            full_name: customerName.trim(),
            phone: customerPhone.trim(),
            address: customerAddress.trim(),
            ...(myCrm?.kyc_status !== 'verified'
              ? {
                  document_type: parsedDoc.document_type,
                  document_number: parsedDoc.document_number,
                }
              : {}),
          });
        } catch {
          // Do not block a confirmed order if optional CRM sync encounters a transient issue
        }
      }

      setConfirmed(result);
      setPaymentReference('');
      setTurnstileToken('');
      setTurnstileStatus('');
      setTurnstileResetKey((prev) => prev + 1);
      const anchor = document.createElement('a');
      anchor.href = result.whatsappUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar el pedido.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setConfirmed(null);
    setErrorMsg('');
    setTurnstileToken('');
    setTurnstileStatus('');
    setCartOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      onClick={resetAndClose}
    >
      <aside
        aria-label="Carrito de compras"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#0B090E]/90 backdrop-blur-2xl text-white h-[100dvh] flex flex-col shadow-2xl border-l border-[#D4AF37]/30 pb-[env(safe-area-inset-bottom)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between bg-black/45">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#F3D37A]" />
            <h2 className="font-serif text-xl font-semibold text-white">Tu Carrito</h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Cerrar carrito"
            className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Shipping Progress Bar */}
        {!confirmed && freeShippingEnabled && (
          <div className="px-5 py-3 bg-[#7F1D1D]/25 border-b border-white/12">
            <div className="flex items-center gap-2 text-xs text-white">
              <Truck className="w-4 h-4 text-[#F3D37A] shrink-0" />
              {threshold === 0 ? (
                <span className="font-medium">
                  Promoción activa: <strong className="text-[#F3D37A]">envío gratis</strong> en todos tus pedidos.
                </span>
              ) : remainingForFree === 0 && cart.length > 0 ? (
                <span className="font-medium">
                  ¡Felicidades! Has desbloqueado <strong className="text-[#F3D37A]">envío gratis</strong>.
                </span>
              ) : (
                <span>
                  Te faltan{' '}
                  <strong className="tabular-nums text-[#F3D37A]">
                    {formatMoney(remainingForFree, settings.currency_symbol)}
                  </strong>{' '}
                  para envío gratis.
                </span>
              )}
            </div>
            {threshold > 0 && (
              <div className="mt-2 h-1.5 w-full bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#D4AF37] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {confirmed ? (
            <div className="crystal-card rounded-2xl p-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <div>
                <p className="text-xs uppercase tracking-widest text-[#F3D37A] font-semibold">
                  Pedido y Factura Digital Emitida
                </p>
                <h3 className="font-serif text-2xl font-semibold text-white mt-1">
                  Código {confirmed.order.order_code}
                </h3>
                <p className="text-sm text-white/75 mt-2">
                  Tu pedido y factura digital SENIAT han sido registrados en la plataforma.
                </p>
              </div>

              <div className="bg-black/45 rounded-xl p-4 text-left text-xs space-y-1.5 border border-white/15">
                <div className="flex justify-between">
                  <span className="text-white/60">Factura Digital N°</span>
                  <span className="font-mono font-bold text-white">
                    {confirmed.invoice.invoice_number}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Cliente / RIF</span>
                  <span className="font-medium text-white">
                    {confirmed.order.customer_name} ({confirmed.invoice.customer_document})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Método de Pago</span>
                  <span className="font-medium text-white">
                    {confirmed.invoice.payment_method_label}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Código de Socio</span>
                  <span className="font-mono font-semibold text-[#F3D37A]">
                    {confirmed.order.partner_code || settings.partner_code}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-white/12">
                  <span className="text-white/65">Total ({settings.currency_symbol})</span>
                  <span className="font-mono font-bold tabular-nums text-white">
                    {formatMoney(confirmed.invoice.total_usd, settings.currency_symbol)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/65">Equivalente BCV</span>
                  <span className="font-mono font-semibold tabular-nums text-white">
                    {formatVes(confirmed.invoice.total_usd, confirmed.invoice.bcv_rate)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/65">Binance USDT (Bs.)</span>
                  <span className="font-mono tabular-nums text-[#F3D37A]">
                    {formatVes(confirmed.invoice.total_usd, confirmed.invoice.binance_rate)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedInvoice(confirmed.invoice)}
                  className="crystal-gold w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold transition-all cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Ver / Imprimir Factura Digital</span>
                </button>

                <a
                  href={confirmed.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-emerald-700/90 border border-emerald-400/35 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
                >
                  <span>Enviar Pedido por WhatsApp</span>
                  <ExternalLink className="w-4 h-4" />
                </a>

                <Link
                  to={`/seguir?code=${encodeURIComponent(confirmed.order.order_code)}`}
                  onClick={resetAndClose}
                  className="w-full inline-flex items-center justify-center px-4 py-2.5 rounded-lg border border-white/20 bg-white/[0.08] text-xs font-medium text-white hover:border-[#D4AF37] transition-colors"
                >
                  Seguir mi pedido ({confirmed.order.order_code})
                </Link>
              </div>
            </div>
          ) : cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 text-[#F3D37A]/50 mx-auto" />
              <p className="font-serif text-xl text-white">Tu carrito está vacío</p>
              <p className="text-sm text-white/65">
                Explora nuestra colección de pelucas lace front, extensiones y accesorios para el cabello.
              </p>
            </div>
          ) : (
            <>
              {/* Cart Items */}
              <div className="space-y-3">
                {cart.map((item) => {
                  const unitPrice = item.product.sale_price ?? item.product.price;
                  const img = sanitizeUrl(item.product.images[0] || '');
                  return (
                    <div
                      key={`${item.product.id}-${item.selectedColor}-${item.selectedSize}`}
                      className="crystal-card flex gap-3 p-3 rounded-xl"
                    >
                      {img && (
                        <img
                          src={img}
                          alt={item.product.name}
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 rounded-lg object-cover shrink-0 bg-black/40"
                        />
                      )}
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white truncate">
                              {item.product.name}
                            </p>
                            {(item.selectedColor || item.selectedSize) && (
                              <p className="text-xs text-white/60 mt-0.5">
                                {[item.selectedColor, item.selectedSize].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              removeFromCart(
                                item.product.id,
                                item.selectedColor,
                                item.selectedSize
                              )
                            }
                            aria-label="Eliminar producto"
                            className="p-1 text-white/50 hover:text-[#FCA5A5] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between mt-2">
                          <div className="inline-flex items-center border border-white/20 bg-black/45 rounded-lg">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQty(
                                  item.product.id,
                                  item.selectedColor,
                                  item.selectedSize,
                                  -1
                                )
                              }
                              aria-label="Restar unidad"
                              className="p-1.5 text-white hover:bg-white/10 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2.5 text-xs font-mono tabular-nums text-white">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQty(
                                  item.product.id,
                                  item.selectedColor,
                                  item.selectedSize,
                                  1
                                )
                              }
                              aria-label="Sumar unidad"
                              className="p-1.5 text-white hover:bg-white/10 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <span className="text-sm font-semibold tabular-nums text-[#F3D37A]">
                            {formatMoney(unitPrice * item.quantity, settings.currency_symbol)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Simple Checkout Form + Payment Methods */}
              <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-3 pt-2">
                <h3 className="font-serif text-lg font-semibold text-white">
                  Datos para Factura Digital y Entrega
                </h3>

                {errorMsg && (
                  <p className="text-xs text-[#FCA5A5] bg-[#7F1D1D]/45 border border-[#DC2626]/60 rounded-lg p-2.5">
                    {errorMsg}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-white/75 mb-1">
                      Nombre / Razón Social *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ej. María Fernández"
                      className="crystal-input w-full px-3 py-2 text-sm rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-white/75 mb-1">
                      Cédula / RIF *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerDocument}
                      onChange={(e) => setCustomerDocument(e.target.value)}
                      placeholder="Ej. V-19482310"
                      className="crystal-input w-full px-3 py-2 text-sm font-mono rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/75 mb-1">
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Ej. 0424-5088648"
                    className="crystal-input w-full px-3 py-2 text-sm rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/75 mb-1">
                    Dirección fiscal / entrega *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Ciudad, urbanización, calle y referencia"
                    className="crystal-input w-full px-3 py-2 text-sm rounded-lg"
                  />
                </div>

                {/* Admin-Configured Payment Methods Selector */}
                <div className="pt-2 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <CreditCard className="w-4 h-4 text-[#F3D37A]" />
                    <span>Método de Pago *</span>
                  </div>
                  {activePaymentMethods.length === 0 ? (
                    <div className="p-3 rounded-xl border border-[#D4AF37]/40 bg-[#7F1D1D]/25 text-xs text-white/90 space-y-1">
                      <p className="font-semibold text-[#F3D37A]">
                        No hay métodos de pago activos en este momento.
                      </p>
                      <p>
                        El administrador debe agregar al menos un método de pago desde el{' '}
                        <Link
                          to="/admin"
                          onClick={resetAndClose}
                          className="underline font-semibold text-[#F3D37A]"
                        >
                          Panel Admin
                        </Link>{' '}
                        para habilitar el pago.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {activePaymentMethods.map((method) => {
                        const active = method.id === paymentMethod;
                        const modeLabel =
                          method.currency_mode === 'USDT_BINANCE'
                            ? 'Binance USDT'
                            : method.currency_mode === 'USD'
                            ? 'Divisas USD'
                            : 'Bs. BCV';
                        return (
                          <label
                            key={method.id}
                            className={`block p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                              active
                                ? 'border-[#D4AF37] bg-[#7F1D1D]/30 shadow-xs'
                                : 'border-white/15 bg-white/[0.06] hover:bg-white/[0.1]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name="paymentMethod"
                                  checked={active}
                                  onChange={() => setPaymentMethod(method.id)}
                                  className="accent-[#D4AF37]"
                                />
                                <span className="font-semibold text-white">{method.name}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-mono text-white/60">
                                  {modeLabel}
                                </span>
                                {method.apply_igtf && settings.enable_igtf && (
                                  <span className="text-[10px] font-mono text-[#F3D37A]">
                                    +{settings.igtf_percent}% IGTF
                                  </span>
                                )}
                              </div>
                            </div>
                            {active && method.details && (
                              <p className="mt-1.5 pl-5 text-[11px] text-white/75 leading-snug">
                                {method.details}
                              </p>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/75 mb-1">
                    N° de Referencia / Comprobante (opcional si pagas al recibir)
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="Ej. últimos 6 dígitos o ID Binance"
                    className="crystal-input w-full px-3 py-2 text-sm font-mono rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/75 mb-1">
                    Notas del pedido (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="Horario preferido, empaque de regalo, etc."
                    className="crystal-input w-full px-3 py-2 text-sm rounded-lg"
                  />
                </div>

                {authSession && (
                  <label className="flex items-start gap-2 text-xs text-white/80 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={saveProfileOnCheckout}
                      onChange={(e) => setSaveProfileOnCheckout(e.target.checked)}
                      className="mt-0.5 accent-[#D4AF37]"
                    />
                    <span>Guardar estos datos de contacto y entrega en Mi Cuenta Yunzan</span>
                  </label>
                )}

                <label className="flex items-start gap-2 text-xs text-white/85 cursor-pointer p-3 rounded-xl border border-[#D4AF37]/30 bg-black/35">
                  <input
                    type="checkbox"
                    checked={acceptedLegalTerms}
                    onChange={(e) => {
                      setAcceptedLegalTerms(e.target.checked);
                      if (e.target.checked) setErrorMsg('');
                    }}
                    className="mt-0.5 accent-[#DC2626] shrink-0"
                  />
                  <span className="leading-relaxed">
                    Acepto los{' '}
                    <Link
                      to="/legal#terminos"
                      onClick={resetAndClose}
                      className="text-[#F3D37A] underline font-semibold"
                    >
                      Términos y Condiciones
                    </Link>
                    , la{' '}
                    <Link
                      to="/legal#garantia"
                      onClick={resetAndClose}
                      className="text-[#F3D37A] underline font-semibold"
                    >
                      Política de Garantía e Higiene Capilar
                    </Link>{' '}
                    y la{' '}
                    <Link
                      to="/legal#privacidad"
                      onClick={resetAndClose}
                      className="text-[#F3D37A] underline font-semibold"
                    >
                      Política de Privacidad
                    </Link>
                    .
                  </span>
                </label>

                {turnstileActive && (
                  <div className="p-3 rounded-xl border border-white/15 bg-black/45 space-y-2">
                    <p className="text-xs font-semibold text-white">
                      Verificación de seguridad (Cloudflare Turnstile)
                    </p>
                    <TurnstileWidget
                      siteKey={effectiveSiteKey}
                      theme={settings.turnstile_theme || 'dark'}
                      resetTrigger={turnstileResetKey}
                      onVerify={(token) => {
                        setTurnstileToken(token);
                        setTurnstileStatus('');
                        setErrorMsg('');
                      }}
                      onExpire={() => {
                        setTurnstileToken('');
                        setTurnstileStatus('La verificación expiró. Por favor, confirma nuevamente.');
                      }}
                      onError={() => {
                        setTurnstileToken('');
                        setTurnstileStatus('No se pudo validar Turnstile. Intenta nuevamente.');
                      }}
                    />
                    {turnstileStatus && (
                      <p
                        id="turnstile-status-msg"
                        role="status"
                        aria-live="polite"
                        className="text-xs text-white/85 font-medium"
                      >
                        {turnstileStatus}
                      </p>
                    )}
                  </div>
                )}
              </form>
            </>
          )}
        </div>

        {/* Footer Totals */}
        {!confirmed && cart.length > 0 && (
          <div className="p-5 border-t border-white/15 bg-black/50 space-y-3">
            <div className="space-y-1 text-xs">
              {crmDiscountSavedUsd > 0 && (
                <div className="flex justify-between text-emerald-300 font-medium">
                  <span>Beneficio CRM Verificado (-{crmDiscountPct}%)</span>
                  <span className="font-mono tabular-nums">
                    -{formatMoney(crmDiscountSavedUsd, settings.currency_symbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-white/70">
                <span>Base Imponible + IVA ({settings.iva_percent}%)</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(subtotal, settings.currency_symbol)}
                </span>
              </div>
              <div className="flex justify-between text-white/70">
                <span>Envío</span>
                <span className="font-mono tabular-nums">
                  {shippingCost === 0
                    ? 'Gratis'
                    : formatMoney(shippingCost, settings.currency_symbol)}
                </span>
              </div>
              {fiscal.igtfAmountUsd > 0 && (
                <div className="flex justify-between text-[#F3D37A] font-medium">
                  <span>IGTF ({settings.igtf_percent}% divisas)</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(fiscal.igtfAmountUsd, settings.currency_symbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-base text-white pt-1.5 border-t border-white/12">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(fiscal.totalUsd, settings.currency_symbol)}
                </span>
              </div>
              <div className="flex justify-between text-white/85">
                <span>Equivalente BCV ({activeBcvRate.toFixed(2)} Bs/$)</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatVes(fiscal.totalUsd, activeBcvRate)}
                </span>
              </div>
              <div className="flex justify-between text-[#F3D37A]">
                <span>Binance ({formatUsdt(fiscal.totalUsd)})</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatVes(fiscal.totalUsd, activeBinanceRate)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || activePaymentMethods.length === 0}
              className="crystal-crimson w-full py-3 px-4 rounded-lg text-white text-sm font-semibold disabled:opacity-50 transition-all cursor-pointer"
            >
              {submitting
                ? turnstileActive
                  ? 'Verificando y Emitiendo Pedido...'
                  : 'Emitiendo Factura y Pedido...'
                : turnstileActive
                ? 'Verificar, Facturar y Enviar por WhatsApp'
                : 'Confirmar, Facturar y Enviar por WhatsApp'}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
