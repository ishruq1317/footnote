// Renders a frozen report snapshot in the report's own language, independent of the UI language.
import { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import { Logo } from '@/components/Logo'
import { SCOPES, type Scope } from '@/engine'
import i18n, { loadLocale } from '@/i18n'
import { fmtDate, fmtKg, fmtMonth, fmtNumber, fmtPercent, fmtTonnes } from '@/lib/format'
import { SCOPE_VAR } from '@/lib/scope'
import type { Figure, ReportSnapshot } from './build'

/** "1–3, 5" from [1, 2, 3, 5]. */
export function ranges(ns: number[]) {
  const out: string[] = []
  for (let i = 0; i < ns.length; i++) {
    let j = i
    while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++
    out.push(j > i ? `${ns[i]}–${ns[j]}` : String(ns[i]))
    i = j
  }
  return out.join(', ')
}

function useFixedT(lang: string) {
  const [t, setT] = useState<TFunction | null>(() => (i18n.hasResourceBundle(lang, 'translation') ? i18n.getFixedT(lang) : null))
  useEffect(() => {
    let live = true
    void loadLocale(lang as 'en').then(() => live && setT(() => i18n.getFixedT(lang)))
    return () => {
      live = false
    }
  }, [lang])
  return t
}

function Marks({ f, t }: { f: Figure; t: TFunction }) {
  if (!f.notes.length) return null
  const text = ranges(f.notes)
  return (
    <sup className="ml-0.5 font-sans text-[min(0.6em,1rem)] font-semibold">
      <a href={`#fn-${f.notes[0]}`} className="text-ochre-text no-underline hover:underline" aria-label={t('report.seeNotes', { notes: text })}>
        {text}
      </a>
    </sup>
  )
}

function MonthlyBars({ data, lang, t }: { data: ReportSnapshot['byMonth']; lang: string; t: TFunction }) {
  const totals = data.map((d) => d.scope[1] + d.scope[2] + d.scope[3])
  const max = Math.max(...totals, 1)
  const w = 640, h = 180, pad = 24, bw = (w - pad) / 12
  return (
    <figure className="avoid-break">
      <svg viewBox={`0 0 ${w} ${h + 20}`} className="w-full" role="img" aria-label={t('report.trendSummary', { max: fmtTonnes(max, lang), month: fmtMonth(data[totals.indexOf(max)].month, lang, 'long') })}>
        <line x1={pad} x2={w} y1={h} y2={h} stroke="var(--rule)" />
        {data.map((d, i) => {
          let y = h
          return (
            <g key={d.month}>
              {SCOPES.map((s) => {
                const bh = (d.scope[s] / max) * (h - 10)
                y -= bh
                return bh > 0 ? <rect key={s} x={pad + i * bw + 4} y={y} width={bw - 8} height={Math.max(bh - 2, 0.5)} fill={SCOPE_VAR[s]} /> : null
              })}
              <text x={pad + i * bw + bw / 2} y={h + 14} textAnchor="middle" fontSize="10" fill="var(--stone)">{fmtMonth(d.month, lang)}</text>
            </g>
          )
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-4 text-xs text-stone">
        {SCOPES.map((s) => (
          <span key={s} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SCOPE_VAR[s] }} />{t(`scopes.${s}`)}</span>
        ))}
        <span>{t('units.tCO2e')}</span>
      </figcaption>
      <table className="sr-only">
        <caption>{t('report.trend')}</caption>
        <thead><tr><th>{t('report.month')}</th>{SCOPES.map((s) => <th key={s}>{t(`scopes.${s}`)}</th>)}</tr></thead>
        <tbody>{data.map((d) => <tr key={d.month}><td>{fmtMonth(d.month, lang, 'long')}</td>{SCOPES.map((s) => <td key={s}>{fmtTonnes(d.scope[s], lang)}</td>)}</tr>)}</tbody>
      </table>
    </figure>
  )
}

const th = 'border-b border-ink/30 py-1.5 text-left font-medium'
const td = 'border-b border-rule py-1.5 align-top'

export function ReportView({ snapshot: s }: { snapshot: ReportSnapshot }) {
  const t = useFixedT(s.language)
  if (!t) return <p className="p-8 text-sm text-muted-foreground">…</p>
  const lang = s.language
  const has = (k: ReportSnapshot['sections'][number]) => s.sections.includes(k)
  const tonnes = (kg: number) => `${fmtTonnes(kg, lang)} ${t('units.tCO2e')}`
  const change = s.previous && s.previous.location > 0 ? s.total.location.kg / s.previous.location - 1 : null
  const scopeRow = (label: string, f: Figure) => (
    <tr><td className={td}>{label}</td><td className={`${td} text-right tabular-nums`}>{fmtTonnes(f.kg, lang)}<Marks f={f} t={t} /></td><td className={`${td} text-right tabular-nums`}>{s.total.location.kg ? fmtPercent(f.kg / s.total.location.kg, lang, 1) : '—'}</td></tr>
  )

  return (
    <article lang={lang} className="report mx-auto max-w-[210mm] bg-paper px-[14mm] py-[16mm] text-ink shadow-sm print:max-w-none print:p-0 print:shadow-none">
      <header className="flex items-start justify-between gap-6 border-b border-ink/30 pb-6">
        <div>
          <p className="text-sm text-stone">{s.org.name}</p>
          <h1 className="mt-1 font-serif text-5xl leading-tight">{t('report.title', { year: s.year })}</h1>
          <p className="mt-2 text-sm text-stone">{t('report.generated', { date: fmtDate(s.generatedAt, lang) })}</p>
        </div>
        <Logo className="text-xl" />
      </header>
      {s.org.isDemo && <p className="mt-4 border-l-2 border-ochre bg-ochre/10 px-3 py-2 text-sm">{t('report.demo')}</p>}
      {s.sample && <p className="mt-4 border-l-2 border-ochre bg-ochre/10 px-3 py-2 text-sm">{t('report.sample')}</p>}

      {has('summary') && (
        <section className="avoid-break mt-8" aria-labelledby="r-summary">
          <h2 id="r-summary" className="font-serif text-3xl">{t('report.summary')}</h2>
          <p className="mt-4 font-serif text-6xl leading-none tabular-nums">
            {fmtTonnes(s.total.location.kg, lang)}<Marks f={s.total.location} t={t} />
            <span className="ml-2 font-sans text-base text-stone">{t('units.tCO2e')}</span>
          </p>
          <p className="mt-3 max-w-prose">
            {t('report.summaryText', { year: s.year, location: tonnes(s.total.location.kg), market: tonnes(s.total.market.kg) })}
            {change !== null && ' ' + t(change <= 0 ? 'report.down' : 'report.up', { pct: fmtPercent(Math.abs(change), lang, 1), year: s.previous!.year })}
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            {s.org.employees ? <div><dt className="text-stone">{t('report.perEmployee')}</dt><dd className="text-lg tabular-nums">{tonnes(s.total.location.kg / s.org.employees)}</dd></div> : null}
            {s.org.revenue ? <div><dt className="text-stone">{t('report.perRevenue', { currency: s.org.currency })}</dt><dd className="text-lg tabular-nums">{tonnes(s.total.location.kg / (s.org.revenue / 1e6))}</dd></div> : null}
            <div><dt className="text-stone">{t('report.completeness')}</dt><dd className="text-lg tabular-nums">{fmtPercent(s.completeness, lang)}</dd></div>
          </dl>
        </section>
      )}

      {has('scopes') && (
        <section className="mt-10" aria-labelledby="r-scopes">
          <h2 id="r-scopes" className="font-serif text-3xl">{t('report.scopes')}</h2>
          <table className="mt-4 w-full text-sm">
            <thead><tr><th className={th}>{t('report.scope')}</th><th className={`${th} text-right`}>{t('units.tCO2e')}</th><th className={`${th} text-right`}>{t('report.share')}</th></tr></thead>
            <tbody>
              {scopeRow(t('scopes.1'), s.byScope[1])}
              {scopeRow(`${t('scopes.2')} · ${t('methods.location')}`, s.byScope[2])}
              <tr><td className={`${td} text-stone`}>{`${t('scopes.2')} · ${t('methods.market')}`}</td><td className={`${td} text-right tabular-nums text-stone`}>{fmtTonnes(s.scope2Market.kg, lang)}<Marks f={s.scope2Market} t={t} /></td><td className={td} /></tr>
              {scopeRow(t('scopes.3'), s.byScope[3])}
            </tbody>
          </table>
          <h3 className="mt-8 font-serif text-xl">{t('report.byCategory')}</h3>
          <table className="mt-2 w-full text-sm">
            <thead><tr><th className={th}>{t('report.category')}</th><th className={th}>{t('report.scope')}</th><th className={`${th} text-right`}>{t('units.tCO2e')}</th><th className={`${th} text-right`}>{t('report.share')}</th></tr></thead>
            <tbody>
              {s.byCategory.map((c) => (
                <tr key={c.category}>
                  <td className={td}><span className="mr-2 inline-block size-2 rounded-sm" style={{ background: SCOPE_VAR[c.scope as Scope] }} />{t(`categories.${c.category}`)}</td>
                  <td className={td}>{c.scope}</td>
                  <td className={`${td} text-right tabular-nums`}>{fmtTonnes(c.kg, lang)}<Marks f={c} t={t} /></td>
                  <td className={`${td} text-right tabular-nums`}>{s.total.location.kg ? fmtPercent(c.kg / s.total.location.kg, lang, 1) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {has('sites') && s.bySite.length > 0 && (
        <section className="avoid-break mt-10" aria-labelledby="r-sites">
          <h2 id="r-sites" className="font-serif text-3xl">{t('report.sites')}</h2>
          <table className="mt-4 w-full text-sm">
            <thead><tr><th className={th}>{t('report.site')}</th><th className={th}>{t('report.country')}</th><th className={`${th} text-right`}>{t('units.tCO2e')}</th></tr></thead>
            <tbody>{s.bySite.map((x) => <tr key={x.name}><td className={td}>{x.name}</td><td className={td}>{x.country}</td><td className={`${td} text-right tabular-nums`}>{fmtTonnes(x.kg, lang)}<Marks f={x} t={t} /></td></tr>)}</tbody>
          </table>
        </section>
      )}

      {has('trend') && (
        <section className="mt-10" aria-labelledby="r-trend">
          <h2 id="r-trend" className="mb-4 font-serif text-3xl">{t('report.trend')}</h2>
          <MonthlyBars data={s.byMonth} lang={lang} t={t} />
        </section>
      )}

      {has('target') && s.target && (
        <section className="avoid-break mt-10" aria-labelledby="r-target">
          <h2 id="r-target" className="font-serif text-3xl">{t('report.target')}</h2>
          <p className="mt-3 max-w-prose">
            {t('report.targetText', { pct: fmtPercent(s.target.pct / 100, lang), base: s.target.baseYear, year: s.target.targetYear, baseKg: tonnes(s.target.baseKg), targetKg: tonnes(s.target.targetKg), scopes: s.target.scopes })}
            {s.target.latest && ' ' + t(s.target.onTrack ? 'report.onTrack' : 'report.offTrack', { year: s.target.latest.year, kg: tonnes(s.target.latest.kg), path: tonnes(s.target.latest.pathKg) })}
          </p>
          <p className="mt-2 text-xs text-stone">{t('report.targetNote')}</p>
        </section>
      )}

      {has('plan') && s.actions.length > 0 && (
        <section className="avoid-break mt-10" aria-labelledby="r-plan">
          <h2 id="r-plan" className="font-serif text-3xl">{t('report.plan')}</h2>
          <table className="mt-4 w-full text-sm">
            <thead><tr><th className={th}>{t('report.action')}</th><th className={`${th} text-right`}>{t('report.saving')}</th><th className={th}>{t('report.status')}</th></tr></thead>
            <tbody>{s.actions.map((a) => <tr key={a.title}><td className={td}>{a.title}</td><td className={`${td} text-right tabular-nums`}>{tonnes(a.savingKg)}</td><td className={td}>{t(`app.plan.statuses.${a.status}`)}</td></tr>)}</tbody>
          </table>
        </section>
      )}

      {has('methodology') && (
        <section className="print-break mt-10" aria-labelledby="r-method">
          <h2 id="r-method" className="font-serif text-3xl">{t('report.methodology')}</h2>
          <div className="mt-3 max-w-prose space-y-3 text-sm">
            <p>{t('report.method.boundary')}</p>
            <p>{t('report.method.scope2')}</p>
            <p>{t('report.method.allocation')}</p>
            <p>{t('report.method.quality', { measured: fmtPercent(s.total.location.kg ? s.quality.measured / s.total.location.kg : 0, lang), calculated: fmtPercent(s.total.location.kg ? s.quality.calculated / s.total.location.kg : 0, lang), estimated: fmtPercent(s.total.location.kg ? s.quality.estimated / s.total.location.kg : 0, lang) })}</p>
            <p>{t('report.method.factors')}</p>
          </div>
        </section>
      )}

      <section className="mt-10" aria-labelledby="r-notes" id="footnotes">
        <h2 id="r-notes" className="font-serif text-3xl">{t('report.footnotes')}</h2>
        <ol className="mt-3 space-y-2 text-xs">
          {s.footnotes.map((f) => (
            <li key={f.n} id={`fn-${f.n}`} className="avoid-break grid grid-cols-[2rem_1fr] gap-1">
              <span className="font-semibold text-ochre-text">{f.n}</span>
              <span>
                <span className="font-medium">{t(`categories.${f.category}`, { defaultValue: f.category })} · {f.region} · {f.year}</span>
                {': '}
                <span className="tabular-nums">{fmtNumber(f.quantity, lang, 2)} {t(`units.${f.unit}`)} × {fmtNumber(f.value, lang, 6)} {t('units.kgPer', { unit: t(`units.${f.unit}`) })} = {fmtKg(f.kg, lang)} kg CO₂e</span>
                {'. '}
                {t('report.sourceLine', { source: f.source, version: f.version })}
                {f.licence ? ` ${t('report.licence', { licence: f.licence })}` : ''}
                {f.note ? ` ${t(`notes.${f.note}`)}` : ''}
                {f.isSample ? ` ${t('report.sampleFactor')}` : ''}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="avoid-break mt-8" aria-labelledby="r-sources">
        <h2 id="r-sources" className="font-serif text-2xl">{t('report.sources')}</h2>
        <ul className="mt-2 space-y-1 text-xs">
          {s.sources.map((x) => (
            <li key={x.name + x.url}>
              {x.name}
              {x.url && <> · <a href={x.url} className="break-all underline" rel="noreferrer noopener" target="_blank">{x.url}</a></>}
              {x.licence && <> · {x.licence}</>}
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-10 border-t border-rule pt-3 text-xs text-stone">{t('report.footer', { date: fmtDate(s.generatedAt, lang) })}</footer>
    </article>
  )
}
