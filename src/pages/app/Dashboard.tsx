import { Check, Circle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { ChartFrame, MonthlyChart, RankedBars } from '@/components/charts'
import { CitedNumber } from '@/components/CitedNumber'
import { EmptyState, PageHeader } from '@/components/common'
import { NativeSelect } from '@/components/NativeSelect'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SCOPES, type Factor, type Method, type Quality } from '@/engine'
import { fmtMonth, fmtPercent, fmtTonnes } from '@/lib/format'
import { completeness, summarise, yearsWithData } from '@/lib/insight'
import { useOrg } from '@/lib/org'
import { getPrefs, setPrefs } from '@/lib/prefs'
import { SCOPE_BG } from '@/lib/scope'
import { buildTrail, type TrailRow } from '@/lib/trail'
import { cn } from '@/lib/utils'

const QUALITY_MARK: Record<Quality, string> = { measured: '●', calculated: '◐', estimated: '○' }

export function Dashboard() {
  const { t, i18n } = useTranslation()
  const { lng } = useParams()
  const { org, rows, sites, activities, factors, target, can } = useOrg()
  const lang = i18n.language
  const years = useMemo(() => yearsWithData(rows), [rows])
  const [year, setYear] = useState(() => getPrefs().year ?? org?.reporting_year ?? new Date().getFullYear())
  const [method, setMethod] = useState<Method>(() => getPrefs().scope2 ?? 'location')
  const factorMap = useMemo(() => new Map<string, Factor>(factors.map((f) => [f.id, f])), [factors])
  const now = useMemo(() => summarise(rows, year, method), [rows, year, method])
  const prev = useMemo(() => summarise(rows, year - 1, method), [rows, year, method])
  const grid = useMemo(() => completeness(activities, sites, year), [activities, sites, year])
  const trail = (rs: TrailRow[]) => buildTrail(rs, factorMap)
  const siteName = new Map(sites.map((s) => [s.id, s.name]))

  if (!org) return null
  if (activities.length === 0)
    return (
      <div>
        <PageHeader title={t('app.dashboard.title')} />
        <div className="mt-8">
          <EmptyState title={t('app.dashboard.emptyTitle')} body={t('app.dashboard.emptyBody')} action={can('editor') ? { label: t('app.addBill'), to: `/${lng}/app/data/new` } : undefined} />
        </div>
      </div>
    )

  const delta = prev.total > 0 ? (now.total - prev.total) / prev.total : null
  const qTotal = now.quality.measured + now.quality.calculated + now.quality.estimated
  const yearOptions = [...new Set([...years, org.reporting_year])].sort((a, b) => b - a)
  const checklist = [
    { done: sites.every((s) => activities.some((a) => a.site_id === s.id && a.category === 'electricity' && a.period_start.startsWith(String(year)))), label: t('app.checklist.electricity'), to: `/${lng}/app/data/new?category=electricity` },
    { done: activities.some((a) => ['natural_gas', 'heating_oil', 'lpg', 'district_heating'].includes(a.category) && a.period_start.startsWith(String(year))), label: t('app.checklist.heating'), to: `/${lng}/app/data/new?category=natural_gas` },
    { done: activities.some((a) => a.category.startsWith('air') || a.category.startsWith('rail') || a.category === 'car_travel' || a.category === 'hotel_nights'), label: t('app.checklist.travel'), to: `/${lng}/app/data/new?category=rail` },
    { done: activities.some((a) => a.category.startsWith('commute')), label: t('app.checklist.commuting'), to: `/${lng}/app/data/new?category=commute_car` },
    { done: grid.share >= 0.95, label: t('app.checklist.complete', { share: fmtPercent(grid.share, lang) }), to: '#completeness' },
    { done: !!target, label: t('app.checklist.target'), to: `/${lng}/app/targets` },
  ]

  return (
    <div className="space-y-12">
      <PageHeader
        title={t('app.dashboard.title')}
        intro={t('app.dashboard.intro', { year })}
        actions={
          <div className="flex flex-wrap gap-3">
            <label className="text-xs text-muted-foreground">
              {t('app.data.year')}
              <NativeSelect className="mt-1 w-28" value={year} onChange={(e) => { setYear(Number(e.target.value)); setPrefs({ year: Number(e.target.value) }) }}>
                {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
              </NativeSelect>
            </label>
            <label className="text-xs text-muted-foreground">
              {t('app.dashboard.scope2')}
              <NativeSelect className="mt-1 w-44" value={method} onChange={(e) => { setMethod(e.target.value as Method); setPrefs({ scope2: e.target.value as Method }) }}>
                <option value="location">{t('methods.location')}</option>
                <option value="market">{t('methods.market')}</option>
              </NativeSelect>
            </label>
          </div>
        }
      />

      {checklist.some((c) => !c.done) && (
        <section aria-labelledby="checklist" className="border-l-2 border-ochre pl-5">
          <h2 id="checklist" className="text-2xl">{t('app.checklist.title')}</h2>
          <ul className="mt-3 grid gap-1 sm:grid-cols-2">
            {checklist.map((c) => (
              <li key={c.label} className="flex min-h-9 items-center gap-2 text-sm">
                {c.done ? <Check className="size-4 text-pine" aria-label={t('common.done')} /> : <Circle className="size-4 text-muted-foreground" aria-label={t('common.todo')} />}
                {c.done ? <span className="text-muted-foreground">{c.label}</span> : <Link to={c.to} className="underline underline-offset-4">{c.label}</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label={t('app.dashboard.totals')} className="grid gap-8 border-b border-rule pb-10 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="text-sm text-muted-foreground">{t('app.dashboard.total', { year })}</p>
          <CitedNumber kg={now.total} trail={trail(now.rows)} marker={1} animate className="font-serif text-7xl leading-none" label={t('app.dashboard.total', { year })} />
          <p className="mt-2 text-sm text-muted-foreground">
            {delta === null ? t('app.dashboard.noPrev') : t(delta <= 0 ? 'app.dashboard.down' : 'app.dashboard.up', { pct: fmtPercent(Math.abs(delta), lang, 1), prev: year - 1 })}
          </p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{t('app.dashboard.lastYear', { year: year - 1 })}</p>
          <CitedNumber kg={prev.total} trail={trail(prev.rows)} marker={2} className="font-serif text-4xl" label={t('app.dashboard.lastYear', { year: year - 1 })} />
        </div>
        <div className="space-y-3">
          {org.employees ? (
            <div>
              <p className="text-sm text-muted-foreground">{t('app.dashboard.perEmployee')}</p>
              <CitedNumber kg={now.total} divisor={{ by: org.employees, label: t('app.dashboard.employees') }} trail={trail(now.rows)} marker={3} className="font-serif text-3xl" label={t('app.dashboard.perEmployee')} />
            </div>
          ) : null}
          {org.revenue ? (
            <div>
              <p className="text-sm text-muted-foreground">{t('app.dashboard.perRevenue', { currency: org.currency })}</p>
              <CitedNumber kg={now.total} divisor={{ by: org.revenue / 1e6, label: t('app.dashboard.millions', { currency: org.currency }) }} trail={trail(now.rows)} marker={4} className="font-serif text-3xl" label={t('app.dashboard.perRevenue', { currency: org.currency })} />
            </div>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="scopes" className="space-y-4">
        <h2 id="scopes" className="text-3xl">{t('app.dashboard.byScope')}</h2>
        <div className="grid gap-6 sm:grid-cols-3">
          {SCOPES.map((s, i) => {
            const kg = now.byScope[s].reduce((sum, r) => sum + r.kg, 0)
            return (
              <div key={s} className="border-t-2 pt-3" style={{ borderColor: `var(--scope-${s})` }}>
                <p className="flex items-start gap-2 text-sm">
                  <span className={cn('mt-[5px] size-2.5 shrink-0 rounded-sm', SCOPE_BG[s])} aria-hidden="true" />
                  <span>
                    {t(`scopes.${s}`)} <span className="text-muted-foreground">· {t(`scopes.desc${s}`)}</span>
                  </span>
                </p>
                <CitedNumber kg={kg} trail={trail(now.byScope[s])} marker={5 + i} className="font-serif text-4xl" label={t(`scopes.${s}`)} />
                <p className="text-xs text-muted-foreground">{now.total ? fmtPercent(kg / now.total, lang) : '—'} {t('app.dashboard.ofTotal')}</p>
              </div>
            )
          })}
        </div>
      </section>

      <div className="grid gap-12 lg:grid-cols-2">
        <ChartFrame
          title={t('app.dashboard.monthly')}
          summary={(() => {
            const peak = [...now.byMonth].sort((a, b) => b.scope[1] + b.scope[2] + b.scope[3] - (a.scope[1] + a.scope[2] + a.scope[3]))[0]
            return t('charts.monthlySummary', { month: fmtMonth(peak.month, lang, 'long'), value: fmtTonnes(peak.scope[1] + peak.scope[2] + peak.scope[3], lang) })
          })()}
          table={{
            columns: [t('charts.month'), ...SCOPES.map((s) => `${t(`scopes.${s}`)} (${t('units.tCO2e')})`)],
            rows: now.byMonth.map((m) => [fmtMonth(m.month, lang, 'long'), ...SCOPES.map((s) => m.scope[s] / 1000)]),
          }}
        >
          <MonthlyChart data={now.byMonth} />
        </ChartFrame>
        <ChartFrame
          title={t('app.dashboard.largest')}
          summary={now.byCategory[0] ? t('charts.largestSummary', { category: t(`categories.${now.byCategory[0].category}`), share: fmtPercent(now.byCategory[0].kg / (now.total || 1), lang) }) : t('cited.noData')}
          table={{ columns: [t('app.entry.category'), t('units.tCO2e')], rows: now.byCategory.map((c) => [t(`categories.${c.category}`), c.kg / 1000]) }}
        >
          <RankedBars data={now.byCategory.slice(0, 8).map((c) => ({ label: t(`categories.${c.category}`), kg: c.kg, scope: c.scope }))} />
        </ChartFrame>
      </div>

      <section aria-labelledby="sites">
        <h2 id="sites" className="text-3xl">{t('app.dashboard.bySite')}</h2>
        <div className="mt-4 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('app.entry.site')}</TableHead>
                {SCOPES.map((s) => <TableHead key={s} className="text-right">{t(`scopes.${s}`)}</TableHead>)}
                <TableHead className="text-right">{t('app.dashboard.siteTotal')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {now.bySite.map((s) => (
                <TableRow key={s.siteId}>
                  <TableCell>{siteName.get(s.siteId)}</TableCell>
                  {SCOPES.map((sc) => <TableCell key={sc} className="text-right tabular-nums">{fmtTonnes(s.scope[sc], lang)}</TableCell>)}
                  <TableCell className="text-right">
                    <CitedNumber kg={s.kg} trail={trail(s.rows)} className="text-base" label={siteName.get(s.siteId)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section id="completeness" aria-labelledby="completeness-title" className="scroll-mt-4">
        <h2 id="completeness-title" className="text-3xl">{t('app.dashboard.completeness')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('app.dashboard.completenessIntro', { share: fmtPercent(grid.share, lang) })}</p>
        <p className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
          {(Object.keys(QUALITY_MARK) as Quality[]).map((q) => <span key={q}><span aria-hidden="true" className="text-pine">{QUALITY_MARK[q]}</span> {t(`quality.${q}`)}</span>)}
          <span><span aria-hidden="true" className="text-destructive">–</span> {t('app.dashboard.missing')}</span>
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-rule text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-3 text-left font-normal">{t('app.entry.site')} · {t('app.entry.category')}</th>
                {Array.from({ length: 12 }, (_, m) => (
                  <th key={m} scope="col" className="w-9 py-2 text-center font-normal">{fmtMonth(`${year}-${String(m + 1).padStart(2, '0')}`, lang)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.lines.map((l) => (
                <tr key={l.siteId + l.category} className="border-b border-rule">
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                    <span className="text-muted-foreground">{siteName.get(l.siteId)} · </span>{t(`categories.${l.category}`)}
                  </th>
                  {l.months.map((q, m) => (
                    <td key={m} className="text-center">
                      {q ? (
                        <span title={t(`quality.${q}`)} className="text-pine"><span aria-hidden="true">{QUALITY_MARK[q]}</span><span className="sr-only">{t(`quality.${q}`)}</span></span>
                      ) : (
                        <span title={t('app.dashboard.missing')} className="text-destructive"><span aria-hidden="true">–</span><span className="sr-only">{t('app.dashboard.missing')}</span></span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="quality">
        <h2 id="quality" className="text-3xl">{t('app.dashboard.quality')}</h2>
        <p className="mt-2 max-w-2xl">
          {qTotal > 0
            ? t('app.dashboard.qualityStatement', {
                measured: fmtPercent(now.quality.measured / qTotal, lang),
                calculated: fmtPercent(now.quality.calculated / qTotal, lang),
                estimated: fmtPercent(now.quality.estimated / qTotal, lang),
              })
            : t('cited.noData')}
        </p>
      </section>
    </div>
  )
}
