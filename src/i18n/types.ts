export type AppLocale = 'es' | 'zh' | 'en';

export interface LocaleOption {
  id: AppLocale;
  shortLabel: string;
  nativeLabel: string;
  htmlLang: string;
  dateLocale: string;
}

export const LOCALE_OPTIONS: LocaleOption[] = [
  {
    id: 'es',
    shortLabel: 'ES',
    nativeLabel: 'Español',
    htmlLang: 'es',
    dateLocale: 'es-VE',
  },
  {
    id: 'zh',
    shortLabel: '中文',
    nativeLabel: '简体中文',
    htmlLang: 'zh-CN',
    dateLocale: 'zh-CN',
  },
  {
    id: 'en',
    shortLabel: 'EN',
    nativeLabel: 'English',
    htmlLang: 'en',
    dateLocale: 'en-US',
  },
];

export const LOCALE_STORAGE_KEY = 'yunzan_locale_v1';
