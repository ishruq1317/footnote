import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { z } from 'zod'
import { describedBy, Field, Notice } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { AuthLayout, authLink, emailEnabled } from './AuthLayout'

export function ForgotPassword() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!z.email().safeParse(email.trim()).success) return setError(t('auth.errors.email'))
    setBusy(true)
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/${lng}/reset-password` })
    setBusy(false)
    setSent(true) // the same answer whether or not the address is registered
  }

  return (
    <AuthLayout title={t('auth.forgotPage.title')} intro={t('auth.forgotPage.intro')}>
      {!emailEnabled && <Notice tone="warning" className="mb-6">{t('auth.forgotPage.noSmtp')}</Notice>}
      {sent ? (
        <Notice>{t('auth.forgotPage.sent')}</Notice>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field id="email" label={t('auth.email')} error={error}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              className="h-11"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => email && setError(z.email().safeParse(email.trim()).success ? undefined : t('auth.errors.email'))}
              aria-invalid={!!error}
              aria-describedby={describedBy('email', error)}
            />
          </Field>
          <Button type="submit" className="h-11 w-full" disabled={busy} aria-busy={busy}>
            {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t('auth.forgotPage.submit')}
          </Button>
        </form>
      )}
      <p className="mt-8 text-sm">
        <Link className={authLink} to={`/${lng}/login`}>
          {t('auth.backToLogin')}
        </Link>
      </p>
    </AuthLayout>
  )
}
