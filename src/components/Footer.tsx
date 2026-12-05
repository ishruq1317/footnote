import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { showConsentSettings } from '@/lib/consent'
import { cn } from '@/lib/utils'
import { LanguageMenu } from './LanguageMenu'
import { LogoMark } from './Logo'

/** One small row: mark and copyright on the left, legal links and language on the right. */
export function Footer({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { lng } = useParams()
  const link = 'inline-flex min-h-11 items-center hover:text-foreground sm:min-h-0'
  return (
    <footer className={cn('no-print border-t border-rule text-[13px] text-muted-foreground', className)}>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-2 sm:min-h-14">
        <div className="flex items-center gap-2">
          <LogoMark className="size-5" />
          <span>© {new Date().getFullYear()} Footnote</span>
        </div>
        <nav aria-label={t('footer.label')} className="flex flex-wrap items-center gap-x-4">
          <Link className={link} to={`/${lng}/privacy`}>{t('footer.privacy')}</Link>
          <Link className={link} to={`/${lng}/terms`}>{t('footer.terms')}</Link>
          <Link className={link} to={`/${lng}/imprint`}>{t('footer.imprint')}</Link>
          <button type="button" className={cn(link, 'cursor-pointer')} onClick={showConsentSettings}>
            {t('footer.cookieSettings')}
          </button>
          <LanguageMenu />
        </nav>
      </div>
    </footer>
  )
}
