import { ExchangeRatesSnapshot } from '../types';

const RATES_STORAGE_KEY = 'yunzan_exchange_rates_v1';

interface DolarApiEntry {
  moneda: string;
  fuente: string;
  nombre: string;
  promedio: number;
  fechaActualizacion: string;
}

interface CriptoYaBinanceResponse {
  ask?: number;
  totalAsk?: number;
  bid?: number;
  totalBid?: number;
  time?: number;
}

export function getCaracasDateString(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function readCachedExchangeRates(
  fallbackBcv = 930.0,
  fallbackBinance = 1068.5
): ExchangeRatesSnapshot {
  try {
    const raw = localStorage.getItem(RATES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ExchangeRatesSnapshot;
      if (parsed && parsed.bcv_rate > 0 && parsed.binance_usdt_rate > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    bcv_rate: fallbackBcv,
    binance_usdt_rate: fallbackBinance,
    parallel_rate: fallbackBinance,
    bcv_updated_at: new Date().toISOString(),
    binance_updated_at: new Date().toISOString(),
    fetched_date: '',
    source_bcv: 'Referencia BCV',
    source_binance: 'Referencia Binance P2P',
  };
}

export function shouldAutoRefreshRates(cached: ExchangeRatesSnapshot): boolean {
  const todayCaracas = getCaracasDateString();
  return cached.fetched_date !== todayCaracas || cached.bcv_rate <= 0 || cached.binance_usdt_rate <= 0;
}

/**
 * Consulta la tasa oficial del BCV (ve.dolarapi.com) y la cotización USDT/VES de Binance P2P
 * (criptoya.com/api/binancep2p/USDT/VES/1) directamente desde el navegador con CORS habilitado.
 */
export async function fetchLiveVenezuelaRates(
  fallbackBcv = 930.0,
  fallbackBinance = 1068.5
): Promise<ExchangeRatesSnapshot> {
  const previous = readCachedExchangeRates(fallbackBcv, fallbackBinance);
  let bcvRate = previous.bcv_rate || fallbackBcv;
  let parallelRate = previous.parallel_rate || fallbackBinance;
  let binanceRate = previous.binance_usdt_rate || fallbackBinance;
  let bcvUpdatedAt = previous.bcv_updated_at;
  let binanceUpdatedAt = previous.binance_updated_at;
  let sourceBcv = previous.source_bcv;
  let sourceBinance = previous.source_binance;

  const [bcvResult, binanceResult] = await Promise.allSettled([
    fetch('https://ve.dolarapi.com/v1/dolares', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    }).then((res) => {
      if (!res.ok) throw new Error(`BCV API HTTP ${res.status}`);
      return res.json() as Promise<DolarApiEntry[]>;
    }),
    fetch('https://criptoya.com/api/binancep2p/USDT/VES/1', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    }).then((res) => {
      if (!res.ok) throw new Error(`Binance P2P API HTTP ${res.status}`);
      return res.json() as Promise<CriptoYaBinanceResponse>;
    }),
  ]);

  if (bcvResult.status === 'fulfilled' && Array.isArray(bcvResult.value)) {
    const oficial = bcvResult.value.find((d) => d.fuente === 'oficial');
    const paralelo = bcvResult.value.find((d) => d.fuente === 'paralelo');
    if (oficial && Number(oficial.promedio) > 0) {
      bcvRate = Number(Number(oficial.promedio).toFixed(2));
      bcvUpdatedAt = oficial.fechaActualizacion || new Date().toISOString();
      sourceBcv = 'BCV Oficial (DolarAPI)';
    }
    if (paralelo && Number(paralelo.promedio) > 0) {
      parallelRate = Number(Number(paralelo.promedio).toFixed(2));
    }
  }

  if (binanceResult.status === 'fulfilled' && binanceResult.value) {
    const ask = Number(binanceResult.value.totalAsk || binanceResult.value.ask || 0);
    const bid = Number(binanceResult.value.totalBid || binanceResult.value.bid || 0);
    if (ask > 0 && bid > 0) {
      binanceRate = Number(((ask + bid) / 2).toFixed(2));
      binanceUpdatedAt = new Date().toISOString();
      sourceBinance = 'Binance P2P (USDT/VES)';
    } else if (ask > 0 || bid > 0) {
      binanceRate = Number((ask || bid).toFixed(2));
      binanceUpdatedAt = new Date().toISOString();
      sourceBinance = 'Binance P2P (USDT/VES)';
    }
  } else if (parallelRate > 0 && sourceBinance === 'Referencia Binance P2P') {
    binanceRate = parallelRate;
    binanceUpdatedAt = new Date().toISOString();
    sourceBinance = 'Referencia Mercado VES';
  }

  const snapshot: ExchangeRatesSnapshot = {
    bcv_rate: bcvRate,
    binance_usdt_rate: binanceRate,
    parallel_rate: parallelRate,
    bcv_updated_at: bcvUpdatedAt,
    binance_updated_at: binanceUpdatedAt,
    fetched_date: getCaracasDateString(),
    source_bcv: sourceBcv,
    source_binance: sourceBinance,
  };

  try {
    localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }

  return snapshot;
}
