import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Package, Search, Truck, XCircle } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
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
  const { t, dateLocale, trOrderStatus, trOrderItemName, trAttr } = useI18n();
  const [searchParams] = useSearchParams();
  const [codeInput, setCodeInput] = useState(searchParams.get('code') || '');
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
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performSearch(codeInput);
  };

  const currentStepIndex = order ? TIMELINE_STEPS.indexOf(order.status) : -1;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 text-white">
      <div className="text-center max-w-xl mx-auto">
        <p className="text-xs font-medium uppercase tracking-widest text-[#F3D37A]">
          {t.track.eyebrow}
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-white mt-1">
          {t.track.title}
        </h1>
        <p className="mt-2 text-sm text-white/70">
          {t.track.subtitleBefore} <span className="font-mono text-[#F3D37A]">YZ-00123</span>
          {t.track.subtitleAfter}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#F3D37A]/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder={t.track.placeholder}
              className="w-full pl-10 pr-4 py-3 text-sm font-mono uppercase crystal-input rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 rounded-lg crystal-crimson text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? t.track.searching : t.track.consultBtn}
          </button>
        </form>
      </div>

      {searched && !loading && !order && (
        <div className="mt-10 crystal-panel rounded-xl p-8 text-center">
          <Package className="w-10 h-10 text-[#F3D37A]/45 mx-auto mb-3" />
          <h2 className="font-serif text-2xl font-semibold text-white">
            {t.track.notFoundTitle}
          </h2>
          <p className="text-sm text-white/70 mt-1">
            {t.track.notFoundDescBefore}{' '}
            <span className="font-mono text-[#F3D37A]">YZ-00123</span>).
          </p>
        </div>
      )}

      {order && (
        <div className="mt-10 crystal-panel rounded-xl p-6 sm:p-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/15">
            <div>
              <p className="text-xs text-white/60 uppercase tracking-wider">
                {t.track.orderCodeLabel}
              </p>
              <h2 className="font-mono text-2xl font-bold text-white mt-0.5">
                {order.order_code}
              </h2>
              <p className="text-xs text-white/65 mt-1">
                {t.track.customerLabel}{' '}
                <strong className="text-white">{order.customer_name}</strong> ·{' '}
                {new Date(order.created_at).toLocaleDateString(dateLocale, {
                  dateStyle: 'medium',
                })}
              </p>
              <p className="text-xs text-white/65 mt-1">
                {t.track.sourceLabel}{' '}
                <strong className="text-white">
                  {trAttr(order.order_source || 'Web Oficial')}
                </strong>{' '}
                · {t.track.partnerCodeLabel}{' '}
                <span className="font-mono font-semibold text-[#F3D37A]">
                  {order.partner_code || settings.partner_code}
                </span>
              </p>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-xs text-white/60">{t.track.currentStatusLabel}</p>
              <p className="font-serif text-xl font-semibold text-[#F3D37A]">
                {trOrderStatus(order.status)}
              </p>
            </div>
          </div>

          {/* 5-step Timeline */}
          {order.status === 'Cancelado' ? (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-[#7F1D1D]/45 border border-[#DC2626]/60 text-[#FCA5A5] text-sm">
              <XCircle className="w-5 h-5 shrink-0" />
              <span>{t.track.cancelledBanner}</span>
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
                          ? 'crystal-crimson border-[#D4AF37] text-[#F3D37A]'
                          : 'bg-black/40 border-white/20 text-white/35'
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
                            ? 'text-[#F3D37A]'
                            : completed
                            ? 'text-white'
                            : 'text-white/45'
                        }`}
                      >
                        {trOrderStatus(step)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Items Summary */}
          <div className="pt-6 border-t border-white/15 space-y-3">
            <h3 className="font-serif text-lg font-semibold text-white">
              {t.track.itemsTitle}
            </h3>
            <div className="divide-y divide-white/15">
              {order.items.map((item, i) => {
                const img = sanitizeUrl(item.image || '');
                const itemName = trOrderItemName(item);
                return (
                  <div key={i} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {img && (
                        <img
                          src={img}
                          alt={itemName}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-md object-cover bg-black/40 border border-white/15 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{itemName}</p>
                        <p className="text-xs text-white/60">
                          {t.track.qtyShort} {item.quantity}
                          {item.color ? ` · ${trAttr(item.color)}` : ''}
                          {item.size ? ` · ${trAttr(item.size)}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold tabular-nums text-[#F3D37A]">
                      {formatMoney(item.unit_price * item.quantity, settings.currency_symbol)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-white/15 flex justify-between items-center text-base font-semibold">
              <span className="text-white">{t.track.totalOrderLabel}</span>
              <span className="tabular-nums text-[#F3D37A]">
                {formatMoney(order.total, settings.currency_symbol)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
