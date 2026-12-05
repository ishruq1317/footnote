import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { useTitle } from '@/components/common'
import { HeroFigure } from '@/components/HeroFigure'
import { Button } from '@/components/ui/button'
import { FaqSection } from './Faq'
import { PricingSection } from './Pricing'

const FEATURES = ['cited', 'entry', 'import', 'dashboard', 'targets', 'report'] as const
const REPORT_PAGES = [1, 2, 3, 4]

function SampleReport() {
  const { t } = useTranslation()
  const [page, setPage] = useState(0)
  return (
    <div className="mx-auto max-w-xl">
      <figure className="border border-rule bg-white shadow-sm">
        <img
          src={`/screenshots/report-${REPORT_PAGES[page]}.png`}
          alt={t('landing.sample.pageAlt', { n: page + 1, total: REPORT_PAGES.length })}
          width={794}
          height={1123}
          loading="lazy"
          className="h-auto w-full"
        />
      </figure>
      <div className="mt-3 flex items-center justify-between text-sm">
        <Button variant="ghost" className="min-h-11" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>
          <ChevronLeft aria-hidden="true" /> {t('landing.sample.prev')}
        </Button>
        <span aria-live="polite" className="tabular-nums text-muted-foreground">
          {t('landing.sample.page', { n: page + 1, total: REPORT_PAGES.length })}
        </span>
        <Button variant="ghost" className="min-h-11" onClick={() => setPage((p) => Math.min(REPORT_PAGES.length - 1, p + 1))} disabled={page === REPORT_PAGES.length - 1}>
          {t('landing.sample.next')} <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}

export function Landing() {
  const { t } = useTranslation()
  const { lng } = useParams()
  useTitle(t('landing.metaTitle'))
  return (
    <>
      <section className="mx-auto grid max-w-6xl gap-12 px-5 pt-16 pb-20 md:grid-cols-[1.2fr_1fr] md:items-end md:pt-24">
        <div>
          <p className="text-sm font-medium tracking-wide text-ochre-text uppercase">{t('landing.eyebrow')}</p>
          <h1 className="mt-4 text-5xl leading-[1.05] sm:text-6xl">{t('landing.title')}</h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">{t('landing.lead')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="min-h-11">
              <Link to={`/${lng}/login?demo=1`}>{t('landing.ctaDemo')}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="min-h-11">
              <Link to={`/${lng}/signup`}>{t('landing.ctaSignup')}</Link>
            </Button>
          </div>
        </div>
        <HeroFigure className="md:justify-self-end" />
      </section>

      <section aria-labelledby="why" className="border-t border-rule">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 id="why" className="text-4xl">{t('landing.why.title')}</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {(['copied', 'trail', 'reproduce'] as const).map((k, i) => (
              <div key={k} className="border-t border-rule pt-4">
                <p className="font-serif text-xl">
                  <span className="fn-marker mr-1">{i + 1}</span>
                  {t(`landing.why.${k}.title`)}
                </p>
                <p className="mt-2 text-muted-foreground">{t(`landing.why.${k}.body`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" aria-labelledby="how-title" className="scroll-mt-4 border-t border-rule bg-secondary/40">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 id="how-title" className="text-4xl">{t('landing.how.title')}</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {(['add', 'see', 'send'] as const).map((k, i) => (
              <li key={k}>
                <span className="font-serif text-5xl text-ochre-text">{i + 1}</span>
                <p className="mt-2 font-serif text-2xl">{t(`landing.how.${k}.title`)}</p>
                <p className="mt-2 text-muted-foreground">{t(`landing.how.${k}.body`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="features" className="border-t border-rule">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 id="features" className="text-4xl">{t('landing.features.title')}</h2>
          <div className="mt-8 grid gap-10 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((k) => (
              <figure key={k} className="space-y-3">
                <img
                  src={`/screenshots/feature-${k}.png`}
                  alt={t(`landing.features.${k}.alt`)}
                  width={640}
                  height={400}
                  loading="lazy"
                  className="aspect-[16/10] w-full border border-rule object-cover object-top"
                />
                <figcaption>
                  <p className="font-serif text-xl">{t(`landing.features.${k}.title`)}</p>
                  <p className="text-sm text-muted-foreground">{t(`landing.features.${k}.body`)}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="sample" className="border-t border-rule bg-secondary/40">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 id="sample" className="text-4xl">{t('landing.sample.title')}</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">{t('landing.sample.body')}</p>
          <div className="mt-8">
            <SampleReport />
          </div>
        </div>
      </section>

      <PricingSection />
      <FaqSection />

      <section className="border-t border-rule">
        <div className="mx-auto max-w-6xl px-5 py-20 text-center">
          <h2 className="text-5xl">{t('landing.final.title')}</h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">{t('landing.final.body')}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="min-h-11">
              <Link to={`/${lng}/login?demo=1`}>{t('landing.ctaDemo')}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="min-h-11">
              <Link to={`/${lng}/signup`}>{t('landing.ctaSignup')}</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  )
}
