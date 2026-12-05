import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'

export const LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl'] as const
export type Lang = (typeof LANGS)[number]
// Each language by its own name. No flags: flags are countries, not languages.
export const LANG_NAMES: Record<Lang, string> = {
  en: 'English',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
  nl: 'Nederlands',
}
export const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang)
export const LANG_KEY = 'footnote-lang' // necessary storage: the language the visitor chose

const loaders = import.meta.glob<Record<string, unknown>>('./locales/*.json', { import: 'default' })

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  partialBundledLanguages: true,
  interpolation: { escapeValue: false },
  returnNull: false,
})

/** Loads a language's messages once. Adding a language means adding one file to src/locales. */
export async function loadLocale(lng: Lang): Promise<Record<string, unknown>> {
  if (!i18n.hasResourceBundle(lng, 'translation')) {
    i18n.addResourceBundle(lng, 'translation', await loaders[`./locales/${lng}.json`]())
  }
  return i18n.getResourceBundle(lng, 'translation')
}

/** URL first (handled by the router), then the saved choice, then the browser, then English. */
export function detectLanguage(): Lang {
  const saved = localStorage.getItem(LANG_KEY)
  if (isLang(saved)) return saved
  for (const l of navigator.languages ?? [navigator.language]) {
    const short = l.slice(0, 2).toLowerCase()
    if (isLang(short)) return short
  }
  return 'en'
}

export default i18n
