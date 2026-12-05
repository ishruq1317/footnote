import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { useTitle } from '@/components/common'
import { Button } from '@/components/ui/button'
import { fmtMoney } from '@/lib/format'

// Example pricing, clearly marked as such: not an offer.
const PLANS = [
  { key: 'single', price: 290, sites: 1 },
  { key: 'growing', price: 690, sites: 5 },
  { key: 'multi', price: 1490, sites: 20 },
] as const

export function PricingSection({ standalone = false }: { standalone?: boolean }) {
  const { t, i18n } = useTranslation()
  const { lng } = useParams()
  const Heading = standalone ? 'h1' : 'h2'
  return (
    <section aria-labelledby="pricing" className="border-t border-rule">
      <div className="mx-auto max-w-6xl px-5 py-16">
        <Heading id="pricing" className="text-4xl">
          {t('pricing.title')}
        </Heading>
        <p className="mt-2 inline-block border-l-2 border-ochre pl-3 text-sm text-muted-foreground">{t('pricing.example')}</p>
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.key} className="flex flex-col border-t-2 border-foreground pt-5">
              <p className="font-serif text-2xl">{t(`pricing.plans.${p.key}.name`)}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t('pricing.sites', { count: p.sites })}</p>
              <p className="mt-4 font-serif text-5xl tabular-nums">
                {fmtMoney(p.price, 'EUR', i18n.language)}
                <span className="ml-1 font-sans text-sm text-muted-foreground">{t('pricing.perYear')}</span>
              </p>
              <ul className="mt-4 flex-1 space-y-1 text-sm">
                {(t(`pricing.plans.${p.key}.features`, { returnObjects: true }) as string[]).map((f) => (
                  <li key={f} className="border-b border-rule py-1.5">
                    {f}
                  </li>
                ))}
              </ul>
              <Button asChild variant={p.key === 'growing' ? 'default' : 'outline'} className="mt-6 min-h-11">
                <Link to={`/${lng}/signup`}>{t('pricing.cta')}</Link>
              </Button>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Pricing() {
  const { t } = useTranslation()
  useTitle(t('pricing.title'))
  return <PricingSection standalone />
}
