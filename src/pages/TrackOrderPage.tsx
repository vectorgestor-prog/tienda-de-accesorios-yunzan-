import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Package, Search, Truck, XCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Order, OrderStatus } from '../types';
import { formatMoney, sanitizeUrl } from '../utils/formatters';

const TIMELINE_STEPS: OrderStatus[] = [
  'Recibido',
  'Confirmado',
  'Preparando',
  'Enviado',
  'Entregado',
];

export const TrackOrderPage: React.FC = () => {
  const { trackOrder, settings } = useStore();
  const [searchParams] = useSearchParams();
  const [codeInput, setCodeInput] = useState(searchParams.get('code') || 'YZ-00123');
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [searched, setSearched] = useState(false);

  const performSearch = async (code: string) => {
    if (!code.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const found = await trackOrder(code);
      setOrder(found);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initial = searchParams.get('code');
    if (initial) {
      setCodeInput(initial);
      performSearch(initial);
    } else {
      performSearch('YZ-00123');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performSearch(codeInput);
  };

  const currentStepIndex = order ? TIMELINE_STEPS.indexOf(order.status) : -1;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      <div className="text-center max-w-xl mx-auto">
        <p className="text-xs font-medium uppercase tracking-widest text-[#9A7B36]">
          Seguimiento en Tiempo Real
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#18181B] mt-1">
          Seguir mi Pedido
        </h1>
        <p className="mt-2 text-sm text-[#18181B]/70">
          Ingresa tu código único de pedido (ej. <span className="font-mono">YZ-00123</span>) para
          consultar el estado exacto de preparación y envío.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#18181B]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Ej. YZ-00123"
              className="w-full pl-10 pr-4 py-3 text-sm font-mono uppercase bg-white border border-[#18181B]/20 rounded-md focus:outline-none focus:border-[#9A7B36]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 rounded-md bg-[#18181B] text-[#FAF7F2] text-sm font-semibold hover:bg-[#9A7B36] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Buscando...' : 'Consultar'}
          </button>
        </form>
      </div>

      {searched && !loading && !order && (
        <div className="mt-10 bg-white border border-[#18181B]/10 rounded-xl p-8 text-center">
          <Package className="w-10 h-10 text-[#18181B]/30 mx-auto mb-3" />
          <h2 className="font-serif text-2xl font-semibold text-[#18181B]">
            No encontramos ese código
          </h2>
          <p className="text-sm text-[#18181B]/65 mt-1">
            Verifica que esté escrito correctamente (por ejemplo <span className="font-mono">YZ-00123</span>).
          </p>
        </div>
      )}

      {order && (
        <div className="mt-10 bg-white border border-[#18181B]/10 rounded-xl p-6 sm:p-8 space-y-8 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#18181B]/10">
            <div>
              <p className="text-xs text-[#18181B]/60 uppercase tracking-wider">Código de Pedido</p>
              <h2 className="font-mono text-2xl font-bold text-[#18181B] mt-0.5">
                {order.order_code}
              </h2>
              <p className="text-xs text-[#18181B]/60 mt-1">
                Cliente: <strong className="text-[#18181B]">{order.customer_name}</strong> ·{' '}
                {new Date(order.created_at).toLocaleDateString('es-VE', {
                  dateStyle: 'medium',
                })}
              </p>
              <p className="text-xs text-[#18181B]/65 mt-1">
                Origen: <strong className="text-[#18181B]">{order.order_source || 'Web Oficial'}</strong> ·
                Código de Socio:{' '}
                <span className="font-mono font-semibold text-[#9A7B36]">
                  {order.partner_code || settings.partner_code}
                </span>
              </p>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-xs text-[#18181B]/60">Estado actual</p>
              <p className="font-serif text-xl font-semibold text-[#9A7B36]">{order.status}</p>
            </div>
          </div>

          {/* 5-step Timeline */}
          {order.status === 'Cancelado' ? (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm">
              <XCircle className="w-5 h-5 shrink-0" />
              <span>Este pedido fue marcado como cancelado. Contáctanos por WhatsApp para más detalles.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
              {TIMELINE_STEPS.map((step, idx) => {
                const completed = idx <= currentStepIndex;
                const isCurrent = idx === currentStepIndex;
                return (
                  <div key={step} className="flex sm:flex-col items-center gap-3 sm:gap-2 text-left sm:text-center">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center border-2 shrink-0 transition-colors ${
                        completed
                          ? 'bg-[#18181B] border-[#C9A962] text-[#C9A962]'
                          : 'bg-[#FAF7F2] border-[#18181B]/15 text-[#18181B]/35'
                      }`}
                    >
                      {completed ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Truck className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <p
                        className={`text-xs font-semibold ${
                          isCurrent
                            ? 'text-[#9A7B36]'
                            : completed
                            ? 'text-[#18181B]'
                            : 'text-[#18181B]/45'
                        }`}
                      >
                        {step}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Items Summary */}
          <div className="pt-6 border-t border-[#18181B]/10 space-y-3">
            <h3 className="font-serif text-lg font-semibold text-[#18181B]">Detalle de Artículos</h3>
            <div className="divide-y divide-[#18181B]/10">
              {order.items.map((item, i) => {
                const img = sanitizeUrl(item.image || '');
                return (
                  <div key={i} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {img && (
                        <img
                          src={img}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded object-cover bg-[#F3EDE2] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#18181B] truncate">{item.name}</p>
                        <p className="text-xs text-[#18181B]/60">
                          Cant: {item.quantity}
                          {item.color ? ` · ${item.color}` : ''}
                          {item.size ? ` · ${item.size}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold tabular-nums text-[#18181B]">
                      {formatMoney(item.unit_price * item.quantity, settings.currency_symbol)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#18181B]/10 flex justify-between items-center text-base font-semibold">
              <span>Total del Pedido</span>
              <span className="tabular-nums text-[#18181B]">
                {formatMoney(order.total, settings.currency_symbol)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
