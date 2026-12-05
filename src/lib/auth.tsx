import type { Session, User } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation, useParams } from 'react-router'

interface AuthState {
  session: Session | null
  user: User | null
  loading: boolean
}

const AuthContext = createContext<AuthState>({ session: null, user: null, loading: true })

// Routes that need to know who is signed in before they render.
const AUTH_ROUTE = /^\/[a-z]{2}\/(app|login|signup|invite|reset-password|verify-email|forgot-password)(\/|$)/
const hasStoredSession = () => {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
  } catch {
    return false
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation()
  const needed = AUTH_ROUTE.test(pathname) || /[?&]code=|access_token=/.test(search + hash) || hasStoredSession()
  const [idle, setIdle] = useState(false)
  const [auth, setAuth] = useState<{ session: Session | null; ready: boolean }>({ session: null, ready: false })
  const start = needed || idle

  // A signed-out visitor on a public page has no session to restore: load the client when the
  // browser is idle, so it does not compete with the first render.
  useEffect(() => {
    if (start) return
    const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 2000))
    const cancel = window.cancelIdleCallback ?? window.clearTimeout
    const id = ric(() => setIdle(true), { timeout: 5000 })
    return () => cancel(id)
  }, [start])

  useEffect(() => {
    if (!start) return
    let unsubscribe = () => {}
    let live = true
    void import('./supabase')
      .then(async ({ supabase }) => {
        if (!live) return
        const { data } = supabase.auth.onAuthStateChange((_event, session) => setAuth({ session, ready: true }))
        unsubscribe = () => data.subscription.unsubscribe()
        const { data: s } = await supabase.auth.getSession()
        if (live) setAuth({ session: s.session, ready: true })
      })
      .catch(() => live && setAuth({ session: null, ready: true }))
    return () => {
      live = false
      unsubscribe()
    }
  }, [start])

  // Until the client has answered, a route that needs the session waits; a public page does not.
  const state: AuthState = { session: auth.session, user: auth.session?.user ?? null, loading: !auth.ready && needed }
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

/** Sends signed-out visitors to /login?next=... and brings them back afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  const { lng } = useParams()
  if (loading) return null
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/${lng}/login?next=${next}`} replace />
  }
  return children
}

/** Only allows same-site paths as a redirect target. */
export const safeNext = (next: string | null, fallback: string) =>
  next && next.startsWith('/') && !next.startsWith('//') ? next : fallback
