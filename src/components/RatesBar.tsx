import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export const RatesBar: React.FC = () => {
  const { rates, ratesLoading, refreshExchangeRates } = useStore();

  const updatedLabel = rates.bcv_updated_at
    ? new Date(rates.bcv_updated_at).toLocaleDateString('es-VE', {
        timeZone: 'America/Caracas',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Hoy';

  return (
    <div className="no-print bg-[#18181B] text-[#FAF7F2] border-b border-[#C9A962]/25">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[11px] sm:text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[#C9A962] font-semibold tracking-wide uppercase">
            Tasas del Día ({updatedLabel})
          </span>
          <span className="text-[#FAF7F2]/30" aria-hidden="true">
            |
          </span>
          <span>
            BCV Oficial:{' '}
            <strong className="font-mono tabular-nums text-white">
              Bs. {rates.bcv_rate.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>{' '}
            <span className="text-[#FAF7F2]/60">/ USD</span>
          </span>
          <span className="text-[#FAF7F2]/30" aria-hidden="true">
            ·
          </span>
          <span>
            Binance USDT:{' '}
            <strong className="font-mono tabular-nums text-[#C9A962]">
              Bs.{' '}
              {rates.binance_usdt_rate.toLocaleString('es-VE', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </strong>{' '}
            <span className="text-[#FAF7F2]/60">/ USDT</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => refreshExchangeRates(true)}
          disabled={ratesLoading}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C9A962] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${ratesLoading ? 'animate-spin' : ''}`} />
          <span>{ratesLoading ? 'Actualizando...' : 'Actualizar tasas'}</span>
        </button>
      </div>
    </div>
  );
};
