import en from './locales/en';
import hi from './locales/hi';
import gu from './locales/gu';

export const LOCALES = { en, hi, gu };
export const DEFAULT_LANGUAGE = 'en';
export const SUPPORTED_LANGUAGES = ['en', 'hi', 'gu'];
export const LANGUAGE_NAMES = {
  en: { label: 'English', sub: 'English' },
  hi: { label: 'हिन्दी', sub: 'Hindi' },
  gu: { label: 'ગુજરાતી', sub: 'Gujarati' },
};

// Resolve a dotted key like 'home.reportCta' against a locale object.
function resolve(localeObj, key) {
  return key.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), localeObj);
}

// Translate a key. Falls back to English, then to the raw key, so a missing
// translation never renders an empty string.
export function translate(language, key, params) {
  const target = LOCALES[language] || LOCALES[DEFAULT_LANGUAGE];
  let str = resolve(target, key);
  if (str === undefined) str = resolve(LOCALES[DEFAULT_LANGUAGE], key);
  if (str === undefined) return key;
  if (params) {
    str = String(str).replace(/\{(\w+)\}/g, (match, name) =>
      name in params ? String(params[name]) : match
    );
  }
  return str;
}

export function getT(language) {
  const t = (key, params) => translate(language, key, params);
  t.language = language;
  return t;
}

// Category label helper (13 taxonomies from /shared, localized display names).
export function categoryLabel(t, categoryId) {
  if (!categoryId) return t('category.roads_infra');
  const translated = t(`category.${categoryId}`);
  return translated.startsWith('category.') ? categoryId : translated;
}
