import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { AuthLayout, authLink } from './AuthLayout'

export function VerifyEmail() {
  const { t } = useTranslation()
  const { lng } = useParams()
  return (
    <AuthLayout title={t('auth.verify.title')} intro={t('auth.verify.intro')}>
      <p className="text-sm text-muted-foreground">{t('auth.verify.body')}</p>
      <p className="mt-8 text-sm">
        <Link className={authLink} to={`/${lng}/login`}>
          {t('auth.backToLogin')}
        </Link>
      </p>
    </AuthLayout>
  )
}
