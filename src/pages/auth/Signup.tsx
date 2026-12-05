import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { z } from 'zod'
import { describedBy, Field, Notice } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { safeNext } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { AuthLayout, authLink, PasswordInput, StrengthMeter } from './AuthLayout'

const emailSchema = z.email()

export function Signup() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'), `/${lng}/app/onboarding`)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string; terms?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const validate = (field?: 'email' | 'password') => {
    const all = {
      email: emailSchema.safeParse(email.trim()).success ? undefined : t('auth.errors.email'),
      password: password.length >= 10 ? undefined : t('auth.errors.passwordLength'),
      terms: accepted ? undefined : t('auth.errors.terms'),
    }
    setErrors((e) => (field ? { ...e, [field]: all[field] } : all))
    return all
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs = validate()
    if (errs.email || errs.password || errs.terms) return
    setBusy(true)
    setFormError(null)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: window.location.origin + next, data: { accepted_terms_at: new Date().toISOString() } },
    })
    setBusy(false)
    if (error) {
      setFormError(error.status === 429 ? t('auth.errors.rateLimit') : error.code === 'weak_password' ? t('auth.errors.weak') : t('auth.errors.signup'))
      return
    }
    // With email confirmation on there is no session yet; without it the account is ready.
    navigate(data.session ? next : `/${lng}/verify-email`, { replace: true })
  }

  return (
    <AuthLayout title={t('auth.signup.title')} intro={t('auth.signup.intro')}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Notice tone="warning">{formError}</Notice>}
        <Field id="email" label={t('auth.email')} error={errors.email}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            className="h-11"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => email && validate('email')}
            aria-invalid={!!errors.email}
            aria-describedby={describedBy('email', errors.email)}
            required
          />
        </Field>
        <Field id="password" label={t('auth.password')} error={errors.password} hint={t('auth.passwordHint')}>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            minLength={10}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => password && validate('password')}
            aria-invalid={!!errors.password}
            aria-describedby={describedBy('password', errors.password, true)}
            required
          />
          <StrengthMeter password={password} />
        </Field>
        <div>
          <div className="flex items-start gap-3">
            <Checkbox
              id="terms"
              checked={accepted}
              onCheckedChange={(v) => setAccepted(v === true)}
              className="mt-0.5 size-5"
              aria-invalid={!!errors.terms}
              aria-describedby={errors.terms ? 'terms-error' : undefined}
            />
            <label htmlFor="terms" className="text-sm leading-snug">
              {t('auth.terms.before')}{' '}
              <Link className={authLink} to={`/${lng}/terms`} target="_blank">
                {t('footer.terms')}
              </Link>{' '}
              {t('auth.terms.and')}{' '}
              <Link className={authLink} to={`/${lng}/privacy`} target="_blank">
                {t('footer.privacy')}
              </Link>
            </label>
          </div>
          {errors.terms && (
            <p id="terms-error" role="alert" className="mt-1 text-xs text-destructive">
              {errors.terms}
            </p>
          )}
        </div>
        <Button type="submit" className="h-11 w-full" disabled={busy} aria-busy={busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
          {t('auth.signup.submit')}
        </Button>
      </form>
      <p className="mt-8 text-sm text-muted-foreground">
        {t('auth.signup.haveAccount')}{' '}
        <Link className={authLink} to={`/${lng}/login`}>
          {t('auth.signup.loginLink')}
        </Link>
      </p>
    </AuthLayout>
  )
}
