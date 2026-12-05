import { useTranslation } from 'react-i18next'
import { useTitle } from '@/components/common'

const ITEMS = ['what', 'factors', 'claims', 'methods', 'check', 'data', 'export', 'demo'] as const

export function FaqSection({ standalone = false }: { standalone?: boolean }) {
  const { t } = useTranslation()
  const Heading = standalone ? 'h1' : 'h2'
  return (
    <section aria-labelledby="faq" className="border-t border-rule">
      <div className="mx-auto max-w-3xl px-5 py-16">
        <Heading id="faq" className="text-4xl">
          {t('faq.title')}
        </Heading>
        <div className="mt-6">
          {ITEMS.map((k) => (
            <details key={k} className="group border-b border-rule py-1">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-serif text-xl">
                {t(`faq.items.${k}.q`)}
                <span aria-hidden="true" className="text-ochre-text transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="pb-4 text-muted-foreground">{t(`faq.items.${k}.a`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Faq() {
  const { t } = useTranslation()
  useTitle(t('faq.title'))
  return <FaqSection standalone />
}
