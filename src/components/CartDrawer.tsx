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

      const result = await placeOrder({
        customerName: customerName.trim(),
        customerDocument: customerDocument.trim().toUpperCase(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        customerNotes: customerNotes.trim(),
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
      // Abrir WhatsApp mediante enlace seguro sin window.open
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
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      onClick={resetAndClose}
    >
      <aside
        aria-label="Carrito de compras"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#FAF7F2] h-[100dvh] flex flex-col shadow-2xl border-l border-[#18181B]/10 pb-[env(safe-area-inset-bottom)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#18181B]/10 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#9A7B36]" />
            <h2 className="font-serif text-xl font-semibold text-[#18181B]">Tu Carrito</h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Cerrar carrito"
            className="p-2 rounded-md text-[#18181B]/60 hover:text-[#18181B] hover:bg-[#F3EDE2] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Shipping Progress Bar (solo si está activado desde el Panel Admin) */}
        {!confirmed && freeShippingEnabled && (
          <div className="px-5 py-3 bg-[#F3EDE2] border-b border-[#18181B]/10">
            <div className="flex items-center gap-2 text-xs text-[#18181B]">
              <Truck className="w-4 h-4 text-[#9A7B36] shrink-0" />
              {threshold === 0 ? (
                <span className="font-medium">
                  Promoción activa: <strong>envío gratis</strong> en todos tus pedidos.
                </span>
              ) : remainingForFree === 0 && cart.length > 0 ? (
                <span className="font-medium">
                  ¡Felicidades! Has desbloqueado <strong>envío gratis</strong>.
                </span>
              ) : (
                <span>
                  Te faltan{' '}
                  <strong className="tabular-nums">
                    {formatMoney(remainingForFree, settings.currency_symbol)}
                  </strong>{' '}
                  para envío gratis.
                </span>
              )}
            </div>
            {threshold > 0 && (
              <div className="mt-2 h-1.5 w-full bg-[#18181B]/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#9A7B36] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {confirmed ? (
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
              <div>
                <p className="text-xs uppercase tracking-widest text-[#9A7B36] font-semibold">
                  Pedido y Factura Digital Emitida
                </p>
                <h3 className="font-serif text-2xl font-semibold text-[#18181B] mt-1">
                  Código {confirmed.order.order_code}
                </h3>
                <p className="text-sm text-[#18181B]/70 mt-2">
                  Tu pedido y factura digital SENIAT han sido registrados en la plataforma.
                </p>
              </div>

              <div className="bg-[#FAF7F2] rounded-md p-4 text-left text-xs space-y-1.5 border border-[#18181B]/10">
                <div className="flex justify-between">
                  <span className="text-[#18181B]/60">Factura Digital N°</span>
                  <span className="font-mono font-bold text-[#18181B]">
                    {confirmed.invoice.invoice_number}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#18181B]/60">Cliente / RIF</span>
                  <span className="font-medium text-[#18181B]">
                    {confirmed.order.customer_name} ({confirmed.invoice.customer_document})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#18181B]/60">Método de Pago</span>
                  <span className="font-medium text-[#18181B]">
                    {confirmed.invoice.payment_method_label}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#18181B]/60">Código de Socio</span>
                  <span className="font-mono font-semibold text-[#9A7B36]">
                    {confirmed.order.partner_code || settings.partner_code}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-[#18181B]/10">
                  <span className="text-[#18181B]/60">Total ({settings.currency_symbol})</span>
                  <span className="font-mono font-bold tabular-nums text-[#18181B]">
                    {formatMoney(confirmed.invoice.total_usd, settings.currency_symbol)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#18181B]/60">Equivalente BCV</span>
                  <span className="font-mono font-semibold tabular-nums text-[#18181B]">
                    {formatVes(confirmed.invoice.total_usd, confirmed.invoice.bcv_rate)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#18181B]/60">Binance USDT (Bs.)</span>
                  <span className="font-mono tabular-nums text-[#9A7B36]">
                    {formatVes(confirmed.invoice.total_usd, confirmed.invoice.binance_rate)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedInvoice(confirmed.invoice)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md bg-[#18181B] text-[#FAF7F2] text-sm font-semibold hover:bg-[#9A7B36] transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#C9A962]" />
                  <span>Ver / Imprimir Factura Digital</span>
                </button>

                <a
                  href={confirmed.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors"
                >
                  <span>Enviar Pedido por WhatsApp</span>
                  <ExternalLink className="w-4 h-4" />
                </a>

                <Link
                  to={`/seguir?code=${encodeURIComponent(confirmed.order.order_code)}`}
                  onClick={resetAndClose}
                  className="w-full inline-flex items-center justify-center px-4 py-2.5 rounded-md border border-[#18181B]/20 text-xs font-medium text-[#18181B] hover:bg-[#F3EDE2] transition-colors"
                >
                  Seguir mi pedido ({confirmed.order.order_code})
                </Link>
              </div>
            </div>
          ) : cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 text-[#18181B]/25 mx-auto" />
              <p className="font-serif text-xl text-[#18181B]">Tu carrito está vacío</p>
              <p className="text-sm text-[#18181B]/60">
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
                      className="flex gap-3 p-3 bg-white border border-[#18181B]/10 rounded-lg"
                    >
                      {img && (
                        <img
                          src={img}
                          alt={item.product.name}
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 rounded object-cover shrink-0 bg-[#F3EDE2]"
                        />
                      )}
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#18181B] truncate">
                              {item.product.name}
                            </p>
                            {(item.selectedColor || item.selectedSize) && (
                              <p className="text-xs text-[#18181B]/55 mt-0.5">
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
                            className="p-1 text-[#18181B]/40 hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between mt-2">
                          <div className="inline-flex items-center border border-[#18181B]/15 rounded">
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
                              className="p-1.5 hover:bg-[#F3EDE2] cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2.5 text-xs font-mono tabular-nums">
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
                              className="p-1.5 hover:bg-[#F3EDE2] cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <span className="text-sm font-semibold tabular-nums text-[#18181B]">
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
                <h3 className="font-serif text-lg font-semibold text-[#18181B]">
                  Datos para Factura Digital y Entrega
                </h3>

                {errorMsg && (
                  <p className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded p-2.5">
                    {errorMsg}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                      Nombre / Razón Social *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ej. María Fernández"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#18181B]/20 rounded-md focus:outline-none focus:border-[#9A7B36]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                      Cédula / RIF *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerDocument}
                      onChange={(e) => setCustomerDocument(e.target.value)}
                      placeholder="Ej. V-19482310"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#18181B]/20 rounded-md focus:outline-none focus:border-[#9A7B36]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Ej. 0424-5088648"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#18181B]/20 rounded-md focus:outline-none focus:border-[#9A7B36]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                    Dirección fiscal / entrega *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Ciudad, urbanización, calle y referencia"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#18181B]/20 rounded-md focus:outline-none focus:border-[#9A7B36]"
                  />
                </div>

                {/* Admin-Configured Payment Methods Selector */}
                <div className="pt-2 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#18181B]">
                    <CreditCard className="w-4 h-4 text-[#9A7B36]" />
                    <span>Método de Pago *</span>
                  </div>
                  {activePaymentMethods.length === 0 ? (
                    <div className="p-3 rounded-md border border-amber-300 bg-amber-50 text-xs text-amber-900 space-y-1">
                      <p className="font-semibold">
                        No hay métodos de pago activos en este momento.
                      </p>
                      <p>
                        El administrador debe agregar al menos un método de pago desde el{' '}
                        <Link
                          to="/admin"
                          onClick={resetAndClose}
                          className="underline font-semibold"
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
                            className={`block p-2.5 rounded-md border text-xs cursor-pointer transition-colors ${
                              active
                                ? 'border-[#18181B] bg-white shadow-xs'
                                : 'border-[#18181B]/15 bg-white/60 hover:bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name="paymentMethod"
                                  checked={active}
                                  onChange={() => setPaymentMethod(method.id)}
                                  className="accent-[#18181B]"
                                />
                                <span className="font-semibold text-[#18181B]">{method.name}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-mono text-[#18181B]/55">
                                  {modeLabel}
                                </span>
                                {method.apply_igtf && settings.enable_igtf && (
                                  <span className="text-[10px] font-mono text-[#9A7B36]">
                                    +{settings.igtf_percent}% IGTF
                                  </span>
                                )}
                              </div>
                            </div>
                            {active && method.details && (
                              <p className="mt-1.5 pl-5 text-[11px] text-[#18181B]/70 leading-snug">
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
                  <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                    N° de Referencia / Comprobante (opcional si pagas al recibir)
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="Ej. últimos 6 dígitos o ID Binance"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#18181B]/20 rounded-md focus:outline-none focus:border-[#9A7B36]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                    Notas del pedido (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="Horario preferido, empaque de regalo, etc."
                    className="w-full px-3 py-2 text-sm bg-white border border-[#18181B]/20 rounded-md focus:outline-none focus:border-[#9A7B36]"
                  />
                </div>

                {authSession && (
                  <label className="flex items-start gap-2 text-xs text-[#18181B]/80 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={saveProfileOnCheckout}
                      onChange={(e) => setSaveProfileOnCheckout(e.target.checked)}
                      className="mt-0.5 accent-[#18181B]"
                    />
                    <span>Guardar estos datos de contacto y entrega en Mi Cuenta Yunzan</span>
                  </label>
                )}

                {turnstileActive && (
                  <div className="p-3 rounded-md border border-[#18181B]/15 bg-white space-y-2">
                    <p className="text-xs font-semibold text-[#18181B]">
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
                        className="text-xs text-[#18181B]/80 font-medium"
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
          <div className="p-5 border-t border-[#18181B]/10 bg-white space-y-3">
            <div className="space-y-1 text-xs">
              {crmDiscountSavedUsd > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Beneficio CRM Verificado (-{crmDiscountPct}%)</span>
                  <span className="font-mono tabular-nums">
                    -{formatMoney(crmDiscountSavedUsd, settings.currency_symbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#18181B]/70">
                <span>Base Imponible + IVA ({settings.iva_percent}%)</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(subtotal, settings.currency_symbol)}
                </span>
              </div>
              <div className="flex justify-between text-[#18181B]/70">
                <span>Envío</span>
                <span className="font-mono tabular-nums">
                  {shippingCost === 0
                    ? 'Gratis'
                    : formatMoney(shippingCost, settings.currency_symbol)}
                </span>
              </div>
              {fiscal.igtfAmountUsd > 0 && (
                <div className="flex justify-between text-[#9A7B36] font-medium">
                  <span>IGTF ({settings.igtf_percent}% divisas)</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(fiscal.igtfAmountUsd, settings.currency_symbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-base text-[#18181B] pt-1.5 border-t border-[#18181B]/10">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(fiscal.totalUsd, settings.currency_symbol)}
                </span>
              </div>
              <div className="flex justify-between text-[#18181B]/80">
                <span>Equivalente BCV ({activeBcvRate.toFixed(2)} Bs/$)</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatVes(fiscal.totalUsd, activeBcvRate)}
                </span>
              </div>
              <div className="flex justify-between text-[#9A7B36]">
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
              className="w-full py-3 px-4 rounded-md bg-[#18181B] text-[#FAF7F2] text-sm font-semibold hover:bg-[#9A7B36] disabled:opacity-50 transition-colors cursor-pointer"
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
