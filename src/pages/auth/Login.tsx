import { Loader2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { z } from 'zod'
import { describedBy, Field, Notice } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { safeNext } from '@/lib/auth'
import { startDemo } from '@/lib/demo'
import { backendConfigured, supabase } from '@/lib/supabase'
import { AuthLayout, authLink, emailEnabled, googleEnabled, PasswordInput } from './AuthLayout'

const emailSchema = z.email()

export function Login() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'), `/${lng}/app`)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'password' | 'magic' | 'demo' | 'google' | null>(null)
  const [sent, setSent] = useState(false)
  const demoStarted = useRef(false)

  const checkEmail = () => setErrors((e) => ({ ...e, email: emailSchema.safeParse(email.trim()).success ? undefined : t('auth.errors.email') }))

  const demo = async () => {
    setBusy('demo')
    setFormError(null)
    try {
      await startDemo()
      navigate(`/${lng}/app`)
    } catch {
      setFormError(t('auth.errors.demo'))
      setBusy(null)
    }
  }

  useEffect(() => {
    if (params.get('demo') === '1' && !demoStarted.current) {
      demoStarted.current = true
      void demo()
    }
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs = {
      email: emailSchema.safeParse(email.trim()).success ? undefined : t('auth.errors.email'),
      password: password ? undefined : t('auth.errors.passwordRequired'),
    }
    setErrors(errs)
    if (errs.email || errs.password) return
    setBusy('password')
    setFormError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(null)
    // Same message whether or not the email is registered.
    if (error) setFormError(error.status === 429 ? t('auth.errors.rateLimit') : t('auth.errors.invalid'))
    else navigate(next, { replace: true })
  }

  const magic = async () => {
    if (!emailSchema.safeParse(email.trim()).success) return checkEmail()
    setBusy('magic')
    await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + next } })
    setBusy(null)
    setSent(true) // shown whatever the outcome, so it reveals nothing
  }

  const google = async () => {
    setBusy('google')
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + next } })
  }

  return (
    <AuthLayout title={t('auth.login.title')} intro={t('auth.login.intro')}>
      {!backendConfigured && <Notice tone="warning" className="mb-6">{t('auth.notConfigured')}</Notice>}
      <Button type="button" variant="outline" className="h-11 w-full border-ochre" onClick={demo} disabled={busy !== null} aria-busy={busy === 'demo'}>
        {busy === 'demo' && <Loader2 className="animate-spin" aria-hidden="true" />}
        {t('auth.demo')}
      </Button>
      <p className="mt-2 text-center text-xs text-muted-foreground">{t('auth.demoHint')}</p>
      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
        <span className="h-px flex-1 bg-rule" />
        {t('auth.or')}
        <span className="h-px flex-1 bg-rule" />
      </div>
      {sent ? (
        <Notice>{t('auth.magicSent')}</Notice>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {formError && <Notice tone="warning">{formError}</Notice>}
          <Field id="email" label={t('auth.email')} error={errors.email}>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              className="h-11"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => email && checkEmail()}
              aria-invalid={!!errors.email}
              aria-describedby={describedBy('email', errors.email)}
              required
            />
          </Field>
          <Field id="password" label={t('auth.password')} error={errors.password}>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={!!errors.password}
              aria-describedby={describedBy('password', errors.password)}
              required
            />
          </Field>
          <div className="flex justify-end text-sm">
            <Link className={authLink} to={`/${lng}/forgot-password`}>
              {t('auth.forgot')}
            </Link>
          </div>
          <Button type="submit" className="h-11 w-full" disabled={busy !== null} aria-busy={busy === 'password'}>
            {busy === 'password' && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t('auth.login.submit')}
          </Button>
          {emailEnabled && (
            <Button type="button" variant="ghost" className="h-11 w-full" onClick={magic} disabled={busy !== null}>
              {busy === 'magic' && <Loader2 className="animate-spin" aria-hidden="true" />}
              {t('auth.magic')}
            </Button>
          )}
          {googleEnabled && (
            <Button type="button" variant="outline" className="h-11 w-full" onClick={google} disabled={busy !== null}>
              {t('auth.google')}
            </Button>
          )}
        </form>
      )}
      <p className="mt-8 text-sm text-muted-foreground">
        {t('auth.login.noAccount')}{' '}
        <Link className={authLink} to={`/${lng}/signup${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>
          {t('auth.login.signupLink')}
        </Link>
      </p>
    </AuthLayout>
  )
}
