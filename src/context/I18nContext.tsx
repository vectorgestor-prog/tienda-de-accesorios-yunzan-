import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  translateAttributeText,
  translateBanner,
  translateCategoryName,
  translateCertCategory,
  translateCertStatus,
  translateInvoiceStatus,
  translateKycStatusLabel,
  translateLegalCertificate,
  translateOrderItemName,
  translateOrderStatus,
  translatePaymentModeLabel,
  translateProductDescription,
  translateProductName,
  translateReview,
  translateSegment,
  translateSocialActionText,
  translateSocialPlatformLabel,
} from '../i18n/catalogTranslations';
import { TRANSLATIONS, TranslationDict } from '../i18n/translations';
import { AppLocale, LOCALE_OPTIONS, LOCALE_STORAGE_KEY } from '../i18n/types';
import {
  Banner,
  Category,
  CustomerSegment,
  InvoiceStatus,
  KYCStatus,
  LegalCertificateCategory,
  LegalCertificateConfig,
  LegalCertificateStatus,
  OrderStatus,
  PaymentCurrencyMode,
  Product,
  Review,
  SocialPlatform,
} from '../types';

export function isValidLocale(val: unknown): val is AppLocale {
  return val === 'es' || val === 'zh' || val === 'en';
}

export function getStoredLocale(): AppLocale {
  try {
    if (typeof window === 'undefined') return 'es';
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return isValidLocale(raw) ? raw : 'es';
  } catch {
    return 'es';
  }
}

const DOCUMENT_TITLES: Record<AppLocale, string> = {
  es: 'Adornos Elegantes Yunzan | Pelucas, Extensiones y Accesorios',
  zh: 'Adornos Elegantes Yunzan | 高端假发、接发与发饰批发及零售',
  en: 'Adornos Elegantes Yunzan | Luxury Wigs, Extensions & Hair Accessories',
};

interface I18nContextValue {
  locale: AppLocale;
  setLocale: (locale: AppLocale) => void;
  t: TranslationDict;
  dateLocale: string;
  trCategory: (categoryOrSlug: Pick<Category, 'slug' | 'name'> | string) => string;
  trProductName: (product: Pick<Product, 'id' | 'slug' | 'name'>) => string;
  trProductDesc: (product: Pick<Product, 'id' | 'description'>) => string;
  trOrderItemName: (item: { product_id?: string; name: string }) => string;
  trBanner: (banner: Banner) => Banner;
  trReview: (review: Review) => Review;
  trCert: (cert: LegalCertificateConfig) => LegalCertificateConfig;
  trAttr: (value: string) => string;
  trOrderStatus: (status: OrderStatus) => string;
  trInvoiceStatus: (status: InvoiceStatus) => string;
  trKycStatus: (status: KYCStatus) => string;
  trSegment: (segment: CustomerSegment) => string;
  trCertCategory: (category: LegalCertificateCategory) => string;
  trCertStatus: (status: LegalCertificateStatus) => string;
  trPaymentMode: (mode: PaymentCurrencyMode) => string;
  trSocialLabel: (platform: SocialPlatform, esFallback: string) => string;
  trSocialAction: (platform: SocialPlatform, esFallback: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<AppLocale>(() => getStoredLocale());

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, []);

  useEffect(() => {
    const opt = LOCALE_OPTIONS.find((item) => item.id === locale) || LOCALE_OPTIONS[0];
    document.documentElement.lang = opt.htmlLang;
    document.title = DOCUMENT_TITLES[locale];
  }, [locale]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCALE_STORAGE_KEY && isValidLocale(e.newValue)) {
        setLocaleState(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const value = useMemo<I18nContextValue>(() => {
    const opt = LOCALE_OPTIONS.find((item) => item.id === locale) || LOCALE_OPTIONS[0];
    return {
      locale,
      setLocale,
      t: TRANSLATIONS[locale],
      dateLocale: opt.dateLocale,
      trCategory: (c) => translateCategoryName(c, locale),
      trProductName: (p) => translateProductName(p, locale),
      trProductDesc: (p) => translateProductDescription(p, locale),
      trOrderItemName: (item) => translateOrderItemName(item, locale),
      trBanner: (b) => translateBanner(b, locale),
      trReview: (r) => translateReview(r, locale),
      trCert: (cert) => translateLegalCertificate(cert, locale),
      trAttr: (val) => translateAttributeText(val, locale),
      trOrderStatus: (st) => translateOrderStatus(st, locale),
      trInvoiceStatus: (st) => translateInvoiceStatus(st, locale),
      trKycStatus: (st) => translateKycStatusLabel(st, locale),
      trSegment: (seg) => translateSegment(seg, locale),
      trCertCategory: (cat) => translateCertCategory(cat, locale),
      trCertStatus: (st) => translateCertStatus(st, locale),
      trPaymentMode: (mode) => translatePaymentModeLabel(mode, locale),
      trSocialLabel: (platform, fallback) =>
        translateSocialPlatformLabel(platform, locale, fallback),
      trSocialAction: (platform, fallback) =>
        translateSocialActionText(platform, locale, fallback),
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
