// Cookie consent with vanilla-cookieconsent. The banner, the preferences modal and the
// Cookie Policy page are all generated from STORAGE_ITEMS below, so they cannot drift apart.
import type { TFunction } from 'i18next'
import * as CookieConsent from 'vanilla-cookieconsent'
import 'vanilla-cookieconsent/dist/cookieconsent.css'
import i18n, { LANG_NAMES, LANGS, loadLocale, type Lang } from '@/i18n'
import { clearStoredPrefs, PREFS_KEY } from './prefs'

// Bump whenever STORAGE_ITEMS changes: everyone is asked again.
export const CONSENT_REVISION = 1
export const CONSENT_COOKIE = 'fn_consent'
export const analyticsDomain = (import.meta.env.VITE_ANALYTICS_DOMAIN as string | undefined) || ''
const ANALYTICS_SRC = 'https://plausible.io/js/script.js' // Plausible: EU-hosted, cookieless

export type ConsentCategory = 'necessary' | 'preferences' | 'analytics'

export interface StorageItem {
  name: string
  kind: 'cookie' | 'localStorage' | 'sessionStorage'
  category: ConsentCategory
  provider: string
  lifetime: 'months6' | 'untilSignOut' | 'untilChanged' | 'session'
  purpose: string // message key under consent.purposes
}

const supabaseRef = new URL((import.meta.env.VITE_SUPABASE_URL as string) || 'http://project.supabase.co').hostname.split('.')[0]

export const STORAGE_ITEMS: StorageItem[] = [
  { name: CONSENT_COOKIE, kind: 'cookie', category: 'necessary', provider: 'Footnote', lifetime: 'months6', purpose: 'consent' },
  { name: `sb-${supabaseRef}-auth-token`, kind: 'localStorage', category: 'necessary', provider: 'Footnote (Supabase Auth)', lifetime: 'untilSignOut', purpose: 'session' },
  { name: `sb-${supabaseRef}-auth-token-code-verifier`, kind: 'localStorage', category: 'necessary', provider: 'Footnote (Supabase Auth)', lifetime: 'session', purpose: 'security' },
  { name: 'footnote-lang', kind: 'localStorage', category: 'necessary', provider: 'Footnote', lifetime: 'untilChanged', purpose: 'language' },
  { name: PREFS_KEY, kind: 'localStorage', category: 'preferences', provider: 'Footnote', lifetime: 'untilChanged', purpose: 'preferences' },
  ...(analyticsDomain
    ? [{ name: 'plausible (no cookie)', kind: 'cookie', category: 'analytics', provider: 'Plausible Analytics (EU)', lifetime: 'session', purpose: 'analytics' } as StorageItem]
    : []),
]

// Only categories that are really used. With no analytics key, there is no analytics category.
export const CATEGORIES: ConsentCategory[] = analyticsDomain ? ['necessary', 'preferences', 'analytics'] : ['necessary', 'preferences']

function languageSelect(current: Lang, label: string) {
  const options = LANGS.map((l) => `<option value="${l}" lang="${l}"${l === current ? ' selected' : ''}>${LANG_NAMES[l]}</option>`).join('')
  return `<span class="fn-cc-lang"><label for="cc-lang">${label}</label> <select id="cc-lang">${options}</select></span>`
}

function translation(t: TFunction, lng: Lang): CookieConsent.Translation {
  const table = (category: ConsentCategory) => ({
    headers: { name: t('consent.table.name'), purpose: t('consent.table.purpose'), provider: t('consent.table.provider'), lifetime: t('consent.table.lifetime') },
    body: STORAGE_ITEMS.filter((s) => s.category === category).map((s) => ({
      name: s.name,
      purpose: t(`consent.purposes.${s.purpose}`),
      provider: s.provider,
      lifetime: t(`consent.lifetimes.${s.lifetime}`),
    })),
  })
  return {
    consentModal: {
      label: t('consent.title'),
      title: t('consent.title'),
      description: `${languageSelect(lng, t('consent.language'))}<p>${t('consent.description')}</p>`,
      acceptAllBtn: t('consent.acceptAll'),
      acceptNecessaryBtn: t('consent.rejectAll'),
      showPreferencesBtn: t('consent.customise'),
      closeIconLabel: t('consent.closeReject'),
      footer: `<a href="/${lng}/cookies">${t('footer.cookiePolicy')}</a><a href="/${lng}/privacy">${t('footer.privacy')}</a>`,
    },
    preferencesModal: {
      title: t('consent.prefsTitle'),
      acceptAllBtn: t('consent.acceptAll'),
      acceptNecessaryBtn: t('consent.rejectAll'),
      savePreferencesBtn: t('consent.save'),
      closeIconLabel: t('consent.close'),
      sections: [
        { description: t('consent.prefsIntro') },
        ...CATEGORIES.map((c) => ({
          title: t(`consent.categories.${c}.title`),
          description: t(`consent.categories.${c}.description`),
          linkedCategory: c,
          cookieTable: table(c),
        })),
      ],
    },
  }
}

function applyChoices() {
  if (!CookieConsent.acceptedCategory('preferences')) clearStoredPrefs()
  if (analyticsDomain && CookieConsent.acceptedCategory('analytics')) {
    void CookieConsent.loadScript(ANALYTICS_SRC, { 'data-domain': analyticsDomain, defer: '' })
  }
  CookieConsent.setCookieData({ value: { language: i18n.language }, mode: 'update' })
}

export function runConsent(lng: Lang, autoShow: boolean) {
  const translations = Object.fromEntries(
    LANGS.map((l) => [l, async () => translation(i18n.getFixedT(l, null, undefined) as TFunction, (await loadLocale(l), l))]),
  )
  return CookieConsent.run({
    autoShow,
    mode: 'opt-in',
    revision: CONSENT_REVISION,
    hideFromBots: false,
    disablePageInteraction: false, // no cookie wall
    cookie: { name: CONSENT_COOKIE, expiresAfterDays: 182, sameSite: 'Lax' },
    guiOptions: {
      consentModal: { layout: 'box wide', position: 'bottom left', equalWeightButtons: true, flipButtons: false },
      preferencesModal: { layout: 'box', equalWeightButtons: true, flipButtons: false },
    },
    categories: {
      necessary: { enabled: true, readOnly: true },
      preferences: {},
      ...(analyticsDomain ? { analytics: {} } : {}),
    },
    onConsent: applyChoices,
    onChange: applyChoices,
    language: { default: lng, translations },
  })
}

// The banner's own language menu switches the whole site.
document.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement
  if (el.id === 'cc-lang') window.dispatchEvent(new CustomEvent('footnote:language', { detail: el.value }))
})

export const setConsentLanguage = (lng: Lang) => CookieConsent.setLanguage(lng, true)
export const showConsentSettings = () => CookieConsent.showPreferences()
