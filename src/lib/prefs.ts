import * as CookieConsent from 'vanilla-cookieconsent'

// Preferences storage. Written only after the visitor accepts the Preferences category.
export const PREFS_KEY = 'footnote-prefs'

export interface Prefs {
  theme?: 'light' | 'dark' | 'system'
  orgId?: string
  year?: number
  siteId?: string
  scope2?: 'location' | 'market'
}

let memory: Prefs = {}

export const prefsAllowed = () => {
  try {
    return CookieConsent.acceptedCategory('preferences')
  } catch {
    return false
  }
}

export function getPrefs(): Prefs {
  if (!prefsAllowed()) return memory
  try {
    return { ...memory, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') }
  } catch {
    return memory
  }
}

export function setPrefs(patch: Prefs) {
  memory = { ...getPrefs(), ...patch }
  if (prefsAllowed()) localStorage.setItem(PREFS_KEY, JSON.stringify(memory))
}

export const clearStoredPrefs = () => localStorage.removeItem(PREFS_KEY)
