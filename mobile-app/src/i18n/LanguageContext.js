import React, { createContext, useContext, useMemo, useCallback } from 'react';
import { getT, DEFAULT_LANGUAGE } from './index';

const I18nContext = createContext(null);

// Provides `t(key, params)`, the current `language`, and a `setLanguage` that
// persists the choice (App owns the actual state + persistence).
export function LanguageProvider({ language, onChangeLanguage, children }) {
  const t = useMemo(() => getT(language || DEFAULT_LANGUAGE), [language]);
  const setLanguage = useCallback(
    (next) => onChangeLanguage && onChangeLanguage(next),
    [onChangeLanguage]
  );
  const value = useMemo(() => ({ language, t, setLanguage }), [language, t, setLanguage]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) return { language: DEFAULT_LANGUAGE, t: getT(DEFAULT_LANGUAGE), setLanguage: () => {} };
  return ctx;
}
