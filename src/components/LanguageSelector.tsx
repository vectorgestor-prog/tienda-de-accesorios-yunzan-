import React from 'react';
import { Globe } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { LOCALE_OPTIONS } from '../i18n/types';

interface LanguageSelectorProps {
  variant?: 'compact' | 'full';
  onChange?: () => void;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  variant = 'compact',
  onChange,
}) => {
  const { locale, setLocale, t } = useI18n();

  if (variant === 'full') {
    return (
      <div className="space-y-1.5">
        <div
          role="group"
          aria-label={t.common.languageLabel}
          className="grid grid-cols-3 gap-1.5"
        >
          {LOCALE_OPTIONS.map((opt) => {
            const active = locale === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setLocale(opt.id);
                  onChange?.();
                }}
                className={`px-2 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'crystal-crimson text-white border-[#D4AF37]'
                    : 'bg-white/10 text-white/80 border-white/15 hover:border-[#D4AF37]/50'
                }`}
              >
                {opt.nativeLabel}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-white/60 leading-snug">
          {t.common.languagePerUserHint}
        </p>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={t.common.languageLabel}
      className="inline-flex items-center gap-0.5 rounded-lg border border-white/20 bg-white/10 backdrop-blur-md p-0.5 shrink-0"
    >
      <Globe className="w-3.5 h-3.5 text-[#F3D37A] mx-1.5 shrink-0" aria-hidden="true" />
      {LOCALE_OPTIONS.map((opt) => {
        const active = locale === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            title={opt.nativeLabel}
            onClick={() => {
              setLocale(opt.id);
              onChange?.();
            }}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              active
                ? 'crystal-crimson text-white border border-[#D4AF37]/80'
                : 'text-white/75 hover:text-white border border-transparent'
            }`}
          >
            {opt.shortLabel}
          </button>
        );
      })}
    </div>
  );
};
