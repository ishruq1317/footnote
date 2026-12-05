import type { Session, User } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation, useParams } from 'react-router'

interface AuthState {
  session: Session | null
  user: User | null
  loading: boolean
}

const AuthContext = createContext<AuthState>({ session: null, user: null, loading: true })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, user: null, loading: true })
  useEffect(() => {
    // The client is loaded on demand so public pages do not pay for it up front.
    let unsubscribe = () => {}
    let live = true
    void import('./supabase')
      .then(async ({ supabase }) => {
        if (!live) return
        const { data } = supabase.auth.onAuthStateChange((_event, session) => setState({ session, user: session?.user ?? null, loading: false }))
        unsubscribe = () => data.subscription.unsubscribe()
        const { data: s } = await supabase.auth.getSession()
        if (live) setState({ session: s.session, user: s.session?.user ?? null, loading: false })
      })
      .catch(() => live && setState({ session: null, user: null, loading: false }))
    return () => {
      live = false
      unsubscribe()
    }
  }, [])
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
