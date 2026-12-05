import { useTranslation } from 'react-i18next'
import { Notice, useTitle } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CATEGORIES, CONSENT_REVISION, showConsentSettings, STORAGE_ITEMS } from '@/lib/consent'

/** Generated from the same config as the banner: every cookie and storage key in use. */
export function CookiePolicy() {
  const { t } = useTranslation()
  useTitle(t('cookiePolicy.title'))
  return (
    <article className="mx-auto max-w-4xl px-5 py-14">
      <h1 className="text-5xl">{t('cookiePolicy.title')}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t('cookiePolicy.version', { v: CONSENT_REVISION })}</p>
      <Notice tone="warning" className="mt-6">
        {t('legal.templateNotice')}
      </Notice>
      <p className="mt-6 leading-relaxed">{t('cookiePolicy.intro')}</p>
      <Button variant="outline" className="mt-4 min-h-11" onClick={showConsentSettings}>
        {t('footer.cookieSettings')}
      </Button>
      {CATEGORIES.map((c) => (
        <section key={c} className="mt-10">
          <h2 className="text-2xl">{t(`consent.categories.${c}.title`)}</h2>
          <p className="mt-2 text-muted-foreground">{t(`consent.categories.${c}.description`)}</p>
          <div className="mt-4 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('consent.table.name')}</TableHead>
                  <TableHead>{t('cookiePolicy.kind')}</TableHead>
                  <TableHead>{t('consent.table.purpose')}</TableHead>
                  <TableHead>{t('consent.table.provider')}</TableHead>
                  <TableHead>{t('consent.table.lifetime')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {STORAGE_ITEMS.filter((s) => s.category === c).map((s) => (
                  <TableRow key={s.name}>
                    <TableCell className="font-mono text-xs">{s.name}</TableCell>
                    <TableCell>{t(`cookiePolicy.kinds.${s.kind}`)}</TableCell>
                    <TableCell className="whitespace-normal">{t(`consent.purposes.${s.purpose}`)}</TableCell>
                    <TableCell>{s.provider}</TableCell>
                    <TableCell>{t(`consent.lifetimes.${s.lifetime}`)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      ))}
    </article>
  )
}
