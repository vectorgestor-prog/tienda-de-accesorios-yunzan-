import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Order } from '../types';
import { formatMoney, sanitizeUrl } from '../utils/formatters';

export const CartDrawer: React.FC = () => {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateCartQty,
    removeFromCart,
    settings,
    placeOrder,
    authSession,
    crmCustomers,
  } = useStore();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmed, setConfirmed] = useState<{ order: Order; whatsappUrl: string } | null>(null);

  useEffect(() => {
    if (!authSession) return;
    const crm = crmCustomers.find((c) => c.user_id === authSession.userId);
    if (crm) {
      if (!customerName) setCustomerName(crm.full_name);
      if (!customerPhone) setCustomerPhone(crm.phone);
      if (!customerAddress) {
        setCustomerAddress([crm.address, crm.city].filter(Boolean).join(', '));
      }
    }
  }, [authSession, crmCustomers, customerName, customerPhone, customerAddress]);

  if (!cartOpen) return null;

  const subtotal = cart.reduce(
    (sum, item) => sum + (item.product.sale_price ?? item.product.price) * item.quantity,
    0
  );
  const threshold = settings.free_shipping_threshold || 60;
  const remainingForFree = Math.max(0, threshold - subtotal);
  const progressPct = Math.min(100, Math.round((subtotal / threshold) * 100));
  const shippingCost = cart.length === 0 ? 0 : subtotal >= threshold ? 0 : settings.shipping_cost;
  const total = subtotal + shippingCost;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!customerName.trim() || !customerPhone.trim() || !customerAddress.trim()) {
      setErrorMsg('Completa tu nombre, teléfono y dirección de entrega.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await placeOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        customerNotes: customerNotes.trim(),
      });
      setConfirmed(result);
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
        className="w-full max-w-md bg-[#FAF7F2] h-full flex flex-col shadow-2xl border-l border-[#18181B]/10"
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

        {/* Free Shipping Progress Bar */}
        {!confirmed && (
          <div className="px-5 py-3 bg-[#F3EDE2] border-b border-[#18181B]/10">
            <div className="flex items-center gap-2 text-xs text-[#18181B]">
              <Truck className="w-4 h-4 text-[#9A7B36] shrink-0" />
              {remainingForFree === 0 && cart.length > 0 ? (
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
            <div className="mt-2 h-1.5 w-full bg-[#18181B]/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#9A7B36] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {confirmed ? (
            <div className="bg-white border border-[#18181B]/10 rounded-lg p-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
              <div>
                <p className="text-xs uppercase tracking-widest text-[#9A7B36] font-semibold">
                  Pedido Registrado
                </p>
                <h3 className="font-serif text-2xl font-semibold text-[#18181B] mt-1">
                  Código {confirmed.order.order_code}
                </h3>
                <p className="text-sm text-[#18181B]/70 mt-2">
                  Tu pedido ha sido guardado con éxito. Si WhatsApp no se abrió automáticamente,
                  pulsa el botón inferior para enviar el detalle a nuestro equipo.
                </p>
              </div>

              <div className="bg-[#FAF7F2] rounded-md p-4 text-left text-xs space-y-1.5 border border-[#18181B]/10">
                <div className="flex justify-between">
                  <span className="text-[#18181B]/60">Cliente</span>
                  <span className="font-medium text-[#18181B]">{confirmed.order.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#18181B]/60">Origen</span>
                  <span className="font-medium text-[#18181B]">
                    {confirmed.order.order_source || 'Web Oficial'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#18181B]/60">Código de Socio</span>
                  <span className="font-mono font-semibold text-[#9A7B36]">
                    {confirmed.order.partner_code || settings.partner_code}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#18181B]/60">Total</span>
                  <span className="font-semibold tabular-nums text-[#18181B]">
                    {formatMoney(confirmed.order.total, settings.currency_symbol)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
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

              {/* Simple Checkout Form */}
              <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-3 pt-2">
                <h3 className="font-serif text-lg font-semibold text-[#18181B]">
                  Datos para Confirmar Pedido
                </h3>

                {errorMsg && (
                  <p className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded p-2.5">
                    {errorMsg}
                  </p>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                    Nombre completo *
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
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Ej. 0422-0273766"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#18181B]/20 rounded-md focus:outline-none focus:border-[#9A7B36]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B]/75 mb-1">
                    Dirección de entrega *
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
              </form>
            </>
          )}
        </div>

        {/* Footer Totals */}
        {!confirmed && cart.length > 0 && (
          <div className="p-5 border-t border-[#18181B]/10 bg-white space-y-3">
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-[#18181B]/70">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatMoney(subtotal, settings.currency_symbol)}
                </span>
              </div>
              <div className="flex justify-between text-[#18181B]/70">
                <span>Envío</span>
                <span className="tabular-nums">
                  {shippingCost === 0
                    ? 'Gratis'
                    : formatMoney(shippingCost, settings.currency_symbol)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-base text-[#18181B] pt-1 border-t border-[#18181B]/10">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatMoney(total, settings.currency_symbol)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-md bg-[#18181B] text-[#FAF7F2] text-sm font-semibold hover:bg-[#9A7B36] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? 'Confirmando pedido...' : 'Confirmar y Enviar por WhatsApp'}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
