import { useTranslation } from 'react-i18next'
import { Notice, useTitle } from '@/components/common'

interface LegalDoc {
  title: string
  updated: string
  sections: { h: string; p: string[] }[]
}

/** Privacy Policy, Terms and Imprint: templates with [PLACEHOLDERS], awaiting legal review. */
export default function Legal({ doc }: { doc: 'privacy' | 'terms' | 'imprint' }) {
  const { t } = useTranslation()
  const d = t(`legal.${doc}`, { returnObjects: true }) as LegalDoc
  useTitle(d.title)
  return (
    <article className="mx-auto max-w-3xl px-5 py-14">
      <h1 className="text-5xl">{d.title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{d.updated}</p>
      <Notice tone="warning" className="mt-6">
        {t('legal.templateNotice')}
      </Notice>
      {d.sections.map((s) => (
        <section key={s.h} className="mt-8">
          <h2 className="text-2xl">{s.h}</h2>
          {s.p.map((p) => (
            <p key={p} className="mt-3 leading-relaxed">
              {p}
            </p>
          ))}
        </section>
      ))}
    </article>
  )
}
