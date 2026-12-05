import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

/** Shown instead of any raw error. Works even if routing itself failed. */
export function ErrorPage() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="font-serif text-6xl text-ochre-text">{t('errors.oops')}</p>
      <h1 className="mt-4 text-4xl">{t('errors.title')}</h1>
      <p className="mt-3 text-muted-foreground">{t('errors.body')}</p>
      <Button className="mt-8 min-h-11" onClick={() => window.location.reload()}>
        {t('errors.reload')}
      </Button>
    </div>
  )
}
