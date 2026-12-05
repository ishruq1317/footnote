import { lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import { ErrorBoundary } from './components/ErrorBoundary'
import { PageSkeleton } from './components/PageSkeleton'
import { swapLang } from './components/LanguageMenu'
import i18n, { detectLanguage, isLang, LANG_KEY, loadLocale, type Lang } from './i18n'
import { RequireAuth } from './lib/auth'
import { runConsent, setConsentLanguage } from './lib/consent'
import { PublicLayout } from './pages/public/PublicLayout'
import { Landing } from './pages/public/Landing'
import { NotFound } from './pages/public/NotFound'

const page = <T extends string>(load: () => Promise<Record<T, ComponentType>>, name: T) =>
  lazy(() => load().then((m) => ({ default: m[name] })))

const Pricing = page(() => import('./pages/public/Pricing'), 'Pricing')
const Faq = page(() => import('./pages/public/Faq'), 'Faq')
const Legal = lazy(() => import('./pages/public/Legal'))
const CookiePolicy = page(() => import('./pages/public/CookiePolicy'), 'CookiePolicy')
const SharedReport = page(() => import('./pages/public/SharedReport'), 'SharedReport')
const Login = page(() => import('./pages/auth/Login'), 'Login')
const Signup = page(() => import('./pages/auth/Signup'), 'Signup')
const ForgotPassword = page(() => import('./pages/auth/ForgotPassword'), 'ForgotPassword')
const ResetPassword = page(() => import('./pages/auth/ResetPassword'), 'ResetPassword')
const VerifyEmail = page(() => import('./pages/auth/VerifyEmail'), 'VerifyEmail')
const Invite = page(() => import('./pages/auth/Invite'), 'Invite')
const Toaster = lazy(() => import('sonner').then((m) => ({ default: m.Toaster })))
const OrgProvider = lazy(() => import('./lib/org').then((m) => ({ default: m.OrgProvider })))
const AppLayout = page(() => import('./pages/app/AppLayout'), 'AppLayout')
const Dashboard = page(() => import('./pages/app/Dashboard'), 'Dashboard')
const Onboarding = page(() => import('./pages/app/Onboarding'), 'Onboarding')
const Activities = page(() => import('./pages/app/Activities'), 'Activities')
const ActivityForm = page(() => import('./pages/app/ActivityForm'), 'ActivityForm')
const Import = page(() => import('./pages/app/Import'), 'Import')
const Factors = page(() => import('./pages/app/Factors'), 'Factors')
const Recalculate = page(() => import('./pages/app/Recalculate'), 'Recalculate')
const Targets = page(() => import('./pages/app/Targets'), 'Targets')
const Reports = page(() => import('./pages/app/Reports'), 'Reports')
const Settings = page(() => import('./pages/app/Settings'), 'Settings')

let consentStarted = false

/** Validates the locale in the URL, loads its messages and keeps everything in step. */
function LocaleRoute() {
  const { lng } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [ready, setReady] = useState<string | null>(null)

  useEffect(() => {
    if (!isLang(lng)) return
    let live = true
    void loadLocale(lng)
      .then(() => i18n.changeLanguage(lng))
      .then(() => {
        if (!live) return
        document.documentElement.lang = lng
        localStorage.setItem(LANG_KEY, lng)
        if (!consentStarted) {
          consentStarted = true
          // A shared report sets nothing optional, so it does not raise the banner.
          void runConsent(lng, !/^\/[a-z]{2}\/r\//.test(window.location.pathname))
        } else void setConsentLanguage(lng)
        setReady(lng)
      })
    return () => {
      live = false
    }
  }, [lng])

  useEffect(() => {
    const onPick = (e: Event) =>
      navigate(swapLang(window.location.pathname, (e as CustomEvent<Lang>).detail) + window.location.search)
    window.addEventListener('footnote:language', onPick)
    return () => window.removeEventListener('footnote:language', onPick)
  }, [navigate])

  if (!isLang(lng)) {
    const rest = location.pathname === '/' ? '' : location.pathname
    return <Navigate to={`/${detectLanguage()}${rest}${location.search}`} replace />
  }
  if (!ready) return null
  return <Outlet />
}

const lazyPage = (node: ReactNode) => <Suspense fallback={<PageSkeleton />}>{node}</Suspense>

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/" element={<LocaleRoute />} />
        <Route path="/:lng" element={<LocaleRoute />}>
          <Route element={<PublicLayout />}>
            <Route index element={<Landing />} />
            <Route path="pricing" element={lazyPage(<Pricing />)} />
            <Route path="faq" element={lazyPage(<Faq />)} />
            <Route path="privacy" element={lazyPage(<Legal doc="privacy" />)} />
            <Route path="terms" element={lazyPage(<Legal doc="terms" />)} />
            <Route path="imprint" element={lazyPage(<Legal doc="imprint" />)} />
            <Route path="cookies" element={lazyPage(<CookiePolicy />)} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="login" element={lazyPage(<Login />)} />
          <Route path="signup" element={lazyPage(<Signup />)} />
          <Route path="forgot-password" element={lazyPage(<ForgotPassword />)} />
          <Route path="reset-password" element={lazyPage(<ResetPassword />)} />
          <Route path="verify-email" element={lazyPage(<VerifyEmail />)} />
          <Route path="invite/:code" element={lazyPage(<Invite />)} />
          <Route path="r/:token" element={lazyPage(<SharedReport />)} />
          <Route
            path="app"
            element={
              <RequireAuth>
                {lazyPage(<OrgProvider>{lazyPage(<AppLayout />)}</OrgProvider>)}
              </RequireAuth>
            }
          >
            <Route index element={lazyPage(<Dashboard />)} />
            <Route path="onboarding" element={lazyPage(<Onboarding />)} />
            <Route path="data" element={lazyPage(<Activities />)} />
            <Route path="data/new" element={lazyPage(<ActivityForm />)} />
            <Route path="data/:id" element={lazyPage(<ActivityForm />)} />
            <Route path="import" element={lazyPage(<Import />)} />
            <Route path="factors" element={lazyPage(<Factors />)} />
            <Route path="recalculate" element={lazyPage(<Recalculate />)} />
            <Route path="targets" element={lazyPage(<Targets />)} />
            <Route path="reports" element={lazyPage(<Reports />)} />
            <Route path="settings" element={lazyPage(<Settings />)} />
          </Route>
        </Route>
      </Routes>
      <Suspense fallback={null}>
        <Toaster position="bottom-right" closeButton />
      </Suspense>
    </ErrorBoundary>
  )
}
