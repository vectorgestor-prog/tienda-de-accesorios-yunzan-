import { OrderItem } from '../types';

export function formatMoney(amount: number, currency = '$'): string {
  return `${currency}${amount.toFixed(2)}`;
}

export function formatVes(amountUsd: number, rateVes: number): string {
  const ves = amountUsd * rateVes;
  return `Bs. ${ves.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatUsdt(amountUsd: number): string {
  return `${amountUsd.toFixed(2)} USDT`;
}

export function computeFiscalBreakdown(params: {
  subtotalPlusShippingUsd: number;
  ivaPercent: number;
  applyIgtf: boolean;
  igtfPercent: number;
  bcvRate: number;
  binanceRate: number;
}) {
  const {
    subtotalPlusShippingUsd,
    ivaPercent,
    applyIgtf,
    igtfPercent,
    bcvRate,
    binanceRate,
  } = params;

  // Desglose fiscal SENIAT sobre precios finales al detal (Base Imponible + IVA)
  const divisor = 1 + (ivaPercent || 0) / 100;
  const taxableBaseUsd = Number((subtotalPlusShippingUsd / divisor).toFixed(2));
  const ivaAmountUsd = Number((subtotalPlusShippingUsd - taxableBaseUsd).toFixed(2));
  const igtfAmountUsd = applyIgtf
    ? Number((subtotalPlusShippingUsd * ((igtfPercent || 0) / 100)).toFixed(2))
    : 0;
  const totalUsd = Number((subtotalPlusShippingUsd + igtfAmountUsd).toFixed(2));

  const ivaAmountVes = Number((ivaAmountUsd * bcvRate).toFixed(2));
  const totalVesBcv = Number((totalUsd * bcvRate).toFixed(2));
  const totalVesBinance = Number((totalUsd * binanceRate).toFixed(2));

  return {
    taxableBaseUsd,
    ivaAmountUsd,
    igtfAmountUsd,
    totalUsd,
    ivaAmountVes,
    totalVesBcv,
    totalVesBinance,
  };
}

export function getDiscountPercent(price: number, salePrice: number | null): number {
  if (!salePrice || salePrice >= price || price <= 0) return 0;
  return Math.round(((price - salePrice) / price) * 100);
}

export function normalizeWhatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    return `58${digits.slice(1)}`;
  }
  return digits || '584245088648';
}

export function buildOrderWhatsAppUrl(params: {
  storePhone: string;
  storeName: string;
  orderCode: string;
  invoiceNumber?: string;
  partnerCode: string;
  customerName: string;
  customerDocument?: string;
  customerPhone: string;
  customerAddress: string;
  customerNotes?: string;
  paymentMethodLabel?: string;
  paymentReference?: string;
  bcvRate?: number;
  binanceRate?: number;
  igtfAmount?: number;
  items: OrderItem[];
  subtotal: number;
  shippingCost: number;
  total: number;
  currency: string;
}): string {
  const phone = normalizeWhatsappNumber(params.storePhone);
  const lines = params.items.map((item) => {
    const variant = [item.color, item.size].filter(Boolean).join(' / ');
    return `• ${item.quantity}x ${item.name}${variant ? ` (${variant})` : ''} — ${formatMoney(
      item.unit_price * item.quantity,
      params.currency
    )}`;
  });

  const bcvLine =
    params.bcvRate && params.bcvRate > 0
      ? `🏦 *Equivalente BCV (${params.bcvRate.toFixed(2)} Bs/$):* ${formatVes(
          params.total,
          params.bcvRate
        )}`
      : '';
  const binanceLine =
    params.binanceRate && params.binanceRate > 0
      ? `🪙 *Cotización Binance USDT (${params.binanceRate.toFixed(2)} Bs/USDT):* ${formatVes(
          params.total,
          params.binanceRate
        )}`
      : '';

  const message = [
    `✨ *Nuevo Pedido — ${params.storeName}*`,
    `🔖 *Código de Pedido:* ${params.orderCode}`,
    params.invoiceNumber ? `🧾 *Factura Digital N°:* ${params.invoiceNumber}` : '',
    `🤝 *Código de Socio:* ${params.partnerCode}`,
    `🌐 *Referencia:* Orden generada desde la web oficial`,
    ``,
    `👤 *Cliente:* ${params.customerName}`,
    params.customerDocument ? `🪪 *CI / RIF:* ${params.customerDocument}` : '',
    `📱 *Teléfono:* ${params.customerPhone}`,
    `📍 *Dirección:* ${params.customerAddress}`,
    params.paymentMethodLabel ? `💳 *Método de Pago:* ${params.paymentMethodLabel}` : '',
    params.paymentReference ? `🔢 *Ref. de Pago:* ${params.paymentReference}` : '',
    params.customerNotes ? `📝 *Notas:* ${params.customerNotes}` : '',
    ``,
    `🛍️ *Detalle del pedido:*`,
    ...lines,
    ``,
    `Subtotal: ${formatMoney(params.subtotal, params.currency)}`,
    `Envío: ${params.shippingCost === 0 ? 'GRATIS' : formatMoney(params.shippingCost, params.currency)}`,
    params.igtfAmount && params.igtfAmount > 0
      ? `IGTF (3% divisas): ${formatMoney(params.igtfAmount, params.currency)}`
      : '',
    `💰 *Total a pagar:* ${formatMoney(params.total, params.currency)}`,
    bcvLine,
    binanceLine,
    ``,
    `Gracias por elegir ${params.storeName}.`,
  ]
    .filter(Boolean)
    .join('\n');

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function buildCustomerWhatsAppUrl(customerPhone: string, message: string): string {
  const phone = normalizeWhatsappNumber(customerPhone);
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(?:webp|png|jpe?g|gif);base64,[a-z0-9+/=]+$/i;

export function sanitizeUrl(url: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('/') ||
    SAFE_IMAGE_DATA_URL_RE.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

export function sanitizeCsvCell(val: string | number | null | undefined): string {
  const raw = String(val ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function normalizeSearchText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

