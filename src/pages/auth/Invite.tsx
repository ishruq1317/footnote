import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { Notice } from '@/components/common'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { AuthLayout, authLink } from './AuthLayout'

/** Invites work through copyable links, so they do not depend on email being set up. */
export function Invite() {
  const { t } = useTranslation()
  const { lng, code } = useParams()
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const here = encodeURIComponent(`/${lng}/invite/${code}`)

  const accept = async () => {
    setBusy(true)
    const { error: err } = await supabase.rpc('accept_invite', { p_code: code })
    setBusy(false)
    if (err) setError(true)
    else navigate(`/${lng}/app`, { replace: true })
  }

  return (
    <AuthLayout title={t('auth.invite.title')} intro={t('auth.invite.intro')}>
      {error && <Notice tone="warning" className="mb-4">{t('auth.invite.invalid')}</Notice>}
      {loading ? null : user && !user.is_anonymous ? (
        <Button className="h-11 w-full" onClick={accept} disabled={busy} aria-busy={busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
          {t('auth.invite.accept')}
        </Button>
      ) : (
        <div className="space-y-3">
          <Button asChild className="h-11 w-full">
            <Link to={`/${lng}/signup?next=${here}`}>{t('auth.invite.signup')}</Link>
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {t('auth.signup.haveAccount')}{' '}
            <Link className={authLink} to={`/${lng}/login?next=${here}`}>
              {t('auth.signup.loginLink')}
            </Link>
          </p>
        </div>
      )}
    </AuthLayout>
  )
}
