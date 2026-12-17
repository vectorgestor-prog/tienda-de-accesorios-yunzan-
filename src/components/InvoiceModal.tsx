import React from 'react';
import { Printer, X } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { Invoice } from '../types';
import { formatMoney, formatVes, sanitizeUrl } from '../utils/formatters';

interface InvoiceModalProps {
  invoice: Invoice | null;
  logoUrl?: string;
  currencySymbol?: string;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  invoice,
  logoUrl,
  currencySymbol = '$',
  onClose,
}) => {
  const { t, dateLocale, trOrderItemName, trInvoiceStatus, trAttr } = useI18n();

  if (!invoice) return null;

  const logo = sanitizeUrl(logoUrl || '');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-[#D4AF37]/40 overflow-hidden my-auto max-h-[94vh] overflow-y-auto"
      >
        {/* Top Action Bar (non-printable) */}
        <div className="no-print px-6 py-3.5 bg-[#0B090E]/95 text-white border-b border-[#D4AF37]/30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-medium">
            <span className="text-[#F3D37A] uppercase tracking-widest font-semibold">
              {t.invoice.topTitle}
            </span>
            <span className="text-white/45">·</span>
            <span className="font-mono text-white">N° {invoice.invoice_number}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md crystal-gold text-[#09090b] text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {t.invoice.printBtn}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.invoice.closeAria}
              className="p-1.5 rounded hover:bg-white/15 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable SENIAT-formatted Venezuelan Invoice Body (Crisp white fiscal sheet for printing) */}
        <div id="yunzan-printable-invoice" className="p-6 sm:p-8 space-y-6 text-[#18181B] bg-white">
          {/* Header: Issuer & Control Numbers */}
          <div className="flex flex-col sm:flex-row justify-between gap-6 pb-5 border-b-2 border-[#18181B]">
            <div className="flex items-start gap-3.5">
              {logo && (
                <div className="w-14 h-14 rounded-full overflow-hidden border border-[#D4AF37]/70 bg-[#991B1B] shrink-0">
                  <img
                    src={logo}
                    alt={invoice.issuer_razon_social}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover scale-[1.07]"
                  />
                </div>
              )}
              <div className="space-y-0.5 text-xs">
                <h2 className="font-serif text-xl font-bold text-[#18181B]">
                  {invoice.issuer_razon_social}
                </h2>
                <p className="font-mono font-semibold text-[#18181B]">
                  RIF: {invoice.issuer_rif}
                </p>
                <p className="text-[#18181B]/75 max-w-sm leading-snug">
                  {t.invoice.fiscalAddressPrefix} {invoice.issuer_address}
                </p>
                <p className="text-[#18181B]/75">
                  {t.invoice.telPrefix} {invoice.issuer_phone}
                </p>
              </div>
            </div>

            <div className="sm:text-right space-y-1 text-xs shrink-0">
              <p className="text-base font-serif font-bold tracking-wide uppercase text-[#18181B]">
                {t.invoice.docHeading}
              </p>
              <p className="font-mono text-sm font-bold text-[#9A7B36]">
                {t.invoice.invoiceNoPrefix} {invoice.invoice_number}
              </p>
              <p className="font-mono font-semibold text-[#B91C1C]">
                {t.invoice.controlNoPrefix} {invoice.control_number}
              </p>
              <p className="text-[#18181B]/75">
                {t.invoice.issuedAtPrefix}{' '}
                <strong className="font-mono">
                  {new Date(invoice.issued_at).toLocaleString(dateLocale)}
                </strong>
              </p>
              <p className="text-[#18181B]/75">
                {t.invoice.orderRefPrefix} <strong className="font-mono">{invoice.order_code}</strong> ·{' '}
                {t.invoice.statusPrefix} <strong>{trInvoiceStatus(invoice.status)}</strong>
              </p>
            </div>
          </div>

          {/* Customer Fiscal Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF7F2] border border-[#18181B]/15 rounded-lg p-4 text-xs">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-[#9A7B36] font-semibold">
                {t.invoice.buyerTitle}
              </p>
              <p>
                <strong>{t.invoice.buyerNameLabel}</strong> {invoice.customer_name}
              </p>
              <p>
                <strong>{t.invoice.buyerDocLabel}</strong>{' '}
                <span className="font-mono">
                  {invoice.customer_document || t.invoice.notProvided}
                </span>
              </p>
              <p>
                <strong>{t.invoice.buyerPhoneLabel}</strong> {invoice.customer_phone}
              </p>
              <p>
                <strong>{t.invoice.buyerAddressLabel}</strong> {invoice.customer_address}
              </p>
            </div>

            <div className="space-y-1 sm:text-right">
              <p className="text-[11px] uppercase tracking-wider text-[#9A7B36] font-semibold">
                {t.invoice.paymentConditionsTitle}
              </p>
              <p>
                <strong>{t.invoice.paymentFormLabel}</strong> {invoice.payment_method_label}
              </p>
              {invoice.payment_reference && (
                <p>
                  <strong>{t.invoice.refNoLabel}</strong>{' '}
                  <span className="font-mono">{invoice.payment_reference}</span>
                </p>
              )}
              <p>
                <strong>{t.invoice.bcvRateLabel}</strong>{' '}
                <span className="font-mono">Bs. {invoice.bcv_rate.toFixed(2)} / USD</span>
              </p>
              <p>
                <strong>{t.invoice.binanceRateLabel}</strong>{' '}
                <span className="font-mono">Bs. {invoice.binance_rate.toFixed(2)} / USDT</span>
              </p>
              <p className="text-[#18181B]/70">
                {trAttr(invoice.order_source)} · {t.invoice.partnerCodePrefix}{' '}
                <span className="font-mono font-semibold">{invoice.partner_code}</span>
              </p>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="overflow-x-auto border border-[#18181B]/15 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#18181B] text-[#FAF7F2] uppercase text-[11px]">
                <tr>
                  <th className="px-3 py-2.5">{t.invoice.colDesc}</th>
                  <th className="px-3 py-2.5 text-center">{t.invoice.colQty}</th>
                  <th className="px-3 py-2.5 text-right">{t.invoice.colUnitPrice}</th>
                  <th className="px-3 py-2.5 text-center">{t.invoice.colIva}</th>
                  <th className="px-3 py-2.5 text-right">
                    {t.invoice.colTotal} ({currencySymbol})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18181B]/10">
                {invoice.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-[#18181B]">{trOrderItemName(item)}</p>
                      {(item.color || item.size) && (
                        <p className="text-[11px] text-[#18181B]/60">
                          {[item.color, item.size]
                            .filter(Boolean)
                            .map((attr) => trAttr(attr as string))
                            .join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatMoney(item.unit_price, currencySymbol)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono">
                      {invoice.iva_percent}% (G)
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatMoney(item.unit_price * item.quantity, currencySymbol)}
                    </td>
                  </tr>
                ))}
                {invoice.shipping_cost_usd > 0 && (
                  <tr>
                    <td className="px-3 py-2.5 font-medium">{t.invoice.shippingLine}</td>
                    <td className="px-3 py-2.5 text-center font-mono">1</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatMoney(invoice.shipping_cost_usd, currencySymbol)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono">{invoice.iva_percent}% (G)</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatMoney(invoice.shipping_cost_usd, currencySymbol)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Fiscal Totals Summary (USD + Bs. BCV + Binance USDT/Bs.) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-end pt-2">
            <div className="text-[11px] text-[#18181B]/70 leading-relaxed space-y-1.5 border border-[#18181B]/10 rounded-lg p-3.5 bg-[#FAF7F2]">
              <p className="font-semibold text-[#18181B]">
                {t.invoice.legalNoteTitle}
              </p>
              <p>
                {t.invoice.legalNoteBody}
              </p>
            </div>

            <div className="space-y-1.5 text-xs border border-[#18181B]/15 rounded-lg p-4 bg-white">
              <div className="flex justify-between">
                <span className="text-[#18181B]/70">{t.invoice.exemptLabel}</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(invoice.exempt_amount_usd, currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#18181B]/70">
                  {t.invoice.taxableBaseLabel} (G {invoice.iva_percent}%)
                </span>
                <span className="font-mono tabular-nums">
                  {formatMoney(invoice.taxable_base_usd, currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#18181B]/70">
                  IVA ({invoice.iva_percent}%) · {formatVes(invoice.iva_amount_usd, invoice.bcv_rate)}
                </span>
                <span className="font-mono tabular-nums">
                  {formatMoney(invoice.iva_amount_usd, currencySymbol)}
                </span>
              </div>
              {invoice.igtf_amount_usd > 0 && (
                <div className="flex justify-between text-[#9A7B36] font-medium">
                  <span>
                    IGTF ({invoice.igtf_percent}% {t.invoice.igtfCurrencyNote})
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(invoice.igtf_amount_usd, currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#18181B]/15 text-sm font-bold">
                <span>
                  {t.invoice.grandTotalLabel} ({currencySymbol})
                </span>
                <span className="font-mono tabular-nums">
                  {formatMoney(invoice.total_usd, currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-xs font-semibold text-[#18181B] bg-[#F3EDE2] px-2.5 py-1.5 rounded">
                <span>{t.invoice.bcvLegalEqLabel}</span>
                <span className="font-mono tabular-nums">
                  {formatVes(invoice.total_usd, invoice.bcv_rate)}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-[#18181B]/75 px-2.5">
                <span>
                  {t.invoice.binanceQuoteLabel} ({invoice.total_usd.toFixed(2)} USDT)
                </span>
                <span className="font-mono tabular-nums">
                  {formatVes(invoice.total_usd, invoice.binance_rate)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
