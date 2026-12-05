import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { useTitle } from '@/components/common'
import { Button } from '@/components/ui/button'

export function NotFound() {
  const { t } = useTranslation()
  const { lng } = useParams()
  useTitle(t('errors.notFoundTitle'))
  return (
    <div className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="font-serif text-8xl text-ochre-text">404</p>
      <h1 className="mt-4 text-4xl">{t('errors.notFoundTitle')}</h1>
      <p className="mt-3 text-muted-foreground">{t('errors.notFoundBody')}</p>
      <Button asChild className="mt-8 min-h-11">
        <Link to={`/${lng ?? 'en'}`}>{t('errors.home')}</Link>
      </Button>
    </div>
  )
}
