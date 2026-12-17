import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';

export const RatesBar: React.FC = () => {
  const { rates, ratesLoading, refreshExchangeRates } = useStore();
  const { t, dateLocale } = useI18n();

  const updatedLabel = rates.bcv_updated_at
    ? new Date(rates.bcv_updated_at).toLocaleDateString(dateLocale, {
        timeZone: 'America/Caracas',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : t.rates.today;

  return (
    <div className="no-print bg-gradient-to-r from-[#18090C]/80 via-[#0A0A0E]/80 to-[#140F06]/80 backdrop-blur-xl text-white border-b border-[#D4AF37]/25">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[11px] sm:text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[#F3D37A] font-semibold tracking-wide uppercase">
            {t.rates.ratesOfDay} ({updatedLabel})
          </span>
          <span className="text-white/25" aria-hidden="true">
            |
          </span>
          <span className="text-white/85">
            {t.rates.bcvOfficial}{' '}
            <strong className="font-mono tabular-nums text-white">
              Bs. {rates.bcv_rate.toLocaleString(dateLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>{' '}
            <span className="text-white/55">/ USD</span>
          </span>
          <span className="text-white/25" aria-hidden="true">
            ·
          </span>
          <span className="text-white/85">
            {t.rates.binanceUsdt}{' '}
            <strong className="font-mono tabular-nums text-[#F3D37A]">
              Bs.{' '}
              {rates.binance_usdt_rate.toLocaleString(dateLocale, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </strong>{' '}
            <span className="text-white/55">/ USDT</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => refreshExchangeRates(true)}
          disabled={ratesLoading}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#F3D37A] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${ratesLoading ? 'animate-spin' : ''}`} />
          <span>{ratesLoading ? t.rates.updating : t.rates.refreshRates}</span>
        </button>
      </div>
    </div>
  );
};
