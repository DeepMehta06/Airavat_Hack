import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import en from '@/locales/en.json';
import hi from '@/locales/hi.json';
import mr from '@/locales/mr.json';

export type SupportedLanguage = 'en' | 'hi' | 'mr';

type TranslationVars = Record<string, string | number>;
type TranslationMap = Record<string, string>;

type I18nContextValue = {
  language: SupportedLanguage;
  languages: Array<{ code: SupportedLanguage; label: string; nativeLabel: string }>;
  setLanguage: (language: SupportedLanguage) => void;
  t: (key: string, vars?: TranslationVars) => string;
};

const LANGUAGE_STORAGE_KEY = 'app-language';
const DEFAULT_LANGUAGE: SupportedLanguage = 'en';

const resources: Record<SupportedLanguage, TranslationMap> = {
  en,
  hi,
  mr,
};

const availableLanguages: Array<{ code: SupportedLanguage; label: string; nativeLabel: string }> = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिंदी' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी' },
];

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

function isSupportedLanguage(value: string | null): value is SupportedLanguage {
  return value === 'en' || value === 'hi' || value === 'mr';
}

function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) return template;

  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    const value = vars[key];
    return value === undefined || value === null ? '' : String(value);
  });
}

function getInitialLanguage(): SupportedLanguage {
  const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (isSupportedLanguage(stored)) {
    return stored;
  }

  return DEFAULT_LANGUAGE;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>(getInitialLanguage);

  useEffect(() => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((nextLanguage: SupportedLanguage) => {
    setLanguageState(nextLanguage);
  }, []);

  const t = useCallback(
    (key: string, vars?: TranslationVars) => {
      const translated = resources[language][key] ?? resources.en[key] ?? key;
      return interpolate(translated, vars);
    },
    [language]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      languages: availableLanguages,
      setLanguage,
      t,
    }),
    [language, setLanguage, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return context;
}
