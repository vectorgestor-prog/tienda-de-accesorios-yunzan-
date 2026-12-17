import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useStore } from '../context/StoreContext';
import { normalizeWhatsappNumber } from '../utils/formatters';

export const WhatsAppFab: React.FC = () => {
  const { settings } = useStore();
  const { t } = useI18n();
  const waNumber = normalizeWhatsappNumber(settings.whatsapp_number);
  const href = `https://wa.me/${waNumber}?text=${encodeURIComponent(
    `${t.whatsapp.greetingPrefix} ${settings.store_name}, ${t.whatsapp.greetingSuffix}`
  )}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-analytics-action="social"
      aria-label={t.whatsapp.ariaLabel}
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-emerald-700/90 backdrop-blur-xl border border-[#D4AF37]/65 text-white shadow-[0_12px_30px_rgba(0,0,0,0.6)] hover:bg-emerald-600/95 transition-all hover:-translate-y-0.5 text-xs font-semibold"
    >
      <MessageCircle className="w-4 h-4" />
      <span className="hidden sm:inline">WhatsApp</span>
    </a>
  );
};
