import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { describedBy, Field, Notice } from '@/components/common'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { AuthLayout, authLink, PasswordInput, StrengthMeter } from './AuthLayout'

/** Reached from the reset email; the link signs the user in, then they choose a new password. */
export function ResetPassword() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 10) return setError(t('auth.errors.passwordLength'))
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (err) setFormError(err.code === 'weak_password' ? t('auth.errors.weak') : t('auth.errors.generic'))
    else navigate(`/${lng}/app`, { replace: true })
  }

  return (
    <AuthLayout title={t('auth.reset.title')}>
      {!loading && !user ? (
        <Notice tone="warning">
          {t('auth.reset.expired')}{' '}
          <Link className={authLink} to={`/${lng}/forgot-password`}>
            {t('auth.reset.again')}
          </Link>
        </Notice>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {formError && <Notice tone="warning">{formError}</Notice>}
          <Field id="password" label={t('auth.newPassword')} error={error} hint={t('auth.passwordHint')}>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => password && setError(password.length >= 10 ? undefined : t('auth.errors.passwordLength'))}
              aria-invalid={!!error}
              aria-describedby={describedBy('password', error, true)}
            />
            <StrengthMeter password={password} />
          </Field>
          <Button type="submit" className="h-11 w-full" disabled={busy} aria-busy={busy}>
            {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t('auth.reset.submit')}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
