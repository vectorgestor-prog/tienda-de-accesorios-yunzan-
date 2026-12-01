import { OrderItem } from '../types';

export function formatMoney(amount: number, currency = '$'): string {
  return `${currency}${amount.toFixed(2)}`;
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
  partnerCode: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  customerNotes?: string;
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

  const message = [
    `✨ *Nuevo Pedido — ${params.storeName}*`,
    `🔖 *Código de Pedido:* ${params.orderCode}`,
    `🤝 *Código de Socio:* ${params.partnerCode}`,
    `🌐 *Referencia:* Orden generada desde la web oficial`,
    ``,
    `👤 *Cliente:* ${params.customerName}`,
    `📱 *Teléfono:* ${params.customerPhone}`,
    `📍 *Dirección:* ${params.customerAddress}`,
    params.customerNotes ? `📝 *Notas:* ${params.customerNotes}` : '',
    ``,
    `🛍️ *Detalle del pedido:*`,
    ...lines,
    ``,
    `Subtotal: ${formatMoney(params.subtotal, params.currency)}`,
    `Envío: ${params.shippingCost === 0 ? 'GRATIS' : formatMoney(params.shippingCost, params.currency)}`,
    `💰 *Total a pagar:* ${formatMoney(params.total, params.currency)}`,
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
