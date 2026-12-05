import { useSyncExternalStore } from 'react'
import { getPrefs, setPrefs, type Prefs } from './prefs'

type Theme = NonNullable<Prefs['theme']>
const listeners = new Set<() => void>()
const media = window.matchMedia('(prefers-color-scheme: dark)')

export function applyTheme() {
  const t = getPrefs().theme ?? 'system'
  document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && media.matches))
  listeners.forEach((l) => l())
}
media.addEventListener('change', applyTheme)

export function setTheme(theme: Theme) {
  setPrefs({ theme })
  applyTheme()
}

export const useIsDark = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => document.documentElement.classList.contains('dark'),
  )
