// Tiny i18n: English is the main language, German can be switched on.
// The browser language is detected on first start, the choice is stored.
import en from '../i18n/en.js';
import de from '../i18n/de.js';

const DICTS = { en, de };
const KEY = 'jb.lang';
let lang = 'en';

export function detectLanguage(storage = globalThis.localStorage, nav = globalThis.navigator) {
  const saved = storage?.getItem(KEY);
  if (saved && DICTS[saved]) return saved;
  const langs = nav?.languages?.length ? nav.languages : [nav?.language ?? 'en'];
  return langs.some((l) => String(l).toLowerCase().startsWith('de')) && !langs[0]?.toLowerCase().startsWith('en') ? 'de' : 'en';
}

export function setLanguage(l, storage = globalThis.localStorage) {
  lang = DICTS[l] ? l : 'en';
  storage?.setItem(KEY, lang);
  if (globalThis.document) document.documentElement.lang = lang;
}

export function getLanguage() {
  return lang;
}

/** t('key', {n: 3}) -> string with {n} replaced. Falls back to English, then to the key. */
export function t(key, vars = {}) {
  let s = DICTS[lang][key] ?? DICTS.en[key] ?? key;
  if (typeof s === 'function') s = s(vars);
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

export function hasKey(l, key) {
  return key in DICTS[l];
}

export const LANGUAGES = Object.keys(DICTS);
