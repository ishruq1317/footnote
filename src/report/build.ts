// A report is a frozen snapshot: every figure it prints and every footnote behind it, copied out of
// the live data. Later factor versions or edits never change a report that was already made.
import { CATEGORIES, type Category, type Factor, type Row, type Scope } from '@/engine'
import type { Lang } from '@/i18n'
import { completeness, summarise, targetView, yearsWithData } from '@/lib/insight'
import { buildTrail, type TrailRow } from '@/lib/trail'
import type { Action, Activity, Organisation, Site, Target } from '@/lib/types'

export const SECTIONS = ['summary', 'scopes', 'sites', 'trend', 'target', 'plan', 'methodology'] as const
export type Section = (typeof SECTIONS)[number]

export interface Footnote {
  n: number
  factorId: string
  version: number
  category: string
  region: string
  value: number // kg CO2e per unit
  unit: string
  quantity: number
  kg: number
  year: number
  source: string
  sourceUrl: string | null
  licence: string | null
  isSample: boolean
  note: string | null
}

export interface Figure {
  kg: number
  notes: number[] // footnote numbers
}

export interface ReportSnapshot {
  version: 1
  generatedAt: string
  language: Lang
  year: number
  sections: Section[]
  org: { name: string; country: string; employees: number | null; revenue: number | null; currency: string; baseYear: number | null; isDemo: boolean }
  total: { location: Figure; market: Figure }
  previous: { year: number; location: number } | null
  byScope: Record<Scope, Figure> // location-based; Scope 2 market-based is in total.market
  scope2Market: Figure
  byCategory: (Figure & { category: Category; scope: Scope })[]
  bySite: (Figure & { name: string; country: string })[]
  byMonth: { month: string; scope: Record<Scope, number> }[]
  quality: { measured: number; calculated: number; estimated: number }
  completeness: number
  target: { baseYear: number; targetYear: number; pct: number; scopes: string; baseKg: number; targetKg: number; latest: { year: number; kg: number; pathKg: number } | null; onTrack: boolean | null } | null
  actions: { title: string; savingKg: number; cost: number | null; status: Action['status']; due: string | null }[]
  footnotes: Footnote[]
  sources: { name: string; url: string | null; licence: string | null }[]
  sample: boolean
}

export interface ReportInput {
  org: Organisation
  sites: Site[]
  activities: Activity[]
  rows: Row[]
  factors: Factor[]
  target: Target | null
  actions: Action[]
  year: number
  language: Lang
  sections: Section[]
  now?: Date
}

export function buildReport(input: ReportInput): ReportSnapshot {
  const { org, sites, rows, year } = input
  const factorMap = new Map(input.factors.map((f) => [f.id, f]))
  const loc = summarise(rows, year, 'location')
  const mkt = summarise(rows, year, 'market')

  // One footnote per factor version (and fallback note) used anywhere in the report.
  const notes = new Map<string, Footnote>()
  const cite = (rs: TrailRow[]): Figure => {
    const trail = buildTrail(rs, factorMap)
    const ns = trail.parts.map((p) => {
      const key = p.factorId + (p.note ?? '')
      let fn = notes.get(key)
      if (!fn) {
        const f = factorMap.get(p.factorId)
        fn = {
          n: notes.size + 1, factorId: p.factorId, version: p.version, category: f?.category ?? '', region: f?.region ?? '',
          value: p.value, unit: p.unit, quantity: 0, kg: 0, year: p.year, source: p.source, sourceUrl: p.sourceUrl,
          licence: p.licence, isSample: p.isSample, note: p.note,
        }
        notes.set(key, fn)
      }
      return fn.n
    })
    return { kg: rs.reduce((s, r) => s + (r.kg ?? r.result.kg_co2e), 0), notes: [...new Set(ns)].sort((a, b) => a - b) }
  }

  // Quantities in footnotes count each record once: from the location-based rows plus the
  // market-based Scope 2 rows (electricity has one result per method).
  const once = [...loc.rows, ...mkt.rows.filter((r) => r.result.method === 'market')]
  for (const r of once) {
    cite([r])
    const fn = notes.get(r.result.factor_id + (r.result.note ?? ''))!
    const share = r.result.kg_co2e ? r.kg / r.result.kg_co2e : 1
    fn.quantity += r.result.quantity * share
    fn.kg += r.kg
  }

  const byScope = { 1: cite(loc.byScope[1]), 2: cite(loc.byScope[2]), 3: cite(loc.byScope[3]) }
  const prevYear = yearsWithData(rows).find((y) => y < year)
  const view = input.target ? targetView(rows, input.target, input.actions, 'location', year) : null
  const siteOf = new Map(sites.map((s) => [s.id, s]))
  const footnotes = [...notes.values()].sort((a, b) => a.n - b.n)
  const sources = [...new Map(footnotes.map((f) => [f.source + (f.sourceUrl ?? ''), { name: f.source, url: f.sourceUrl, licence: f.licence }])).values()]

  const snapshot: ReportSnapshot = {
    version: 1,
    generatedAt: (input.now ?? new Date()).toISOString(),
    language: input.language,
    year,
    sections: SECTIONS.filter((s) => input.sections.includes(s)),
    org: { name: org.name, country: org.country, employees: org.employees, revenue: org.revenue, currency: org.currency, baseYear: org.base_year, isDemo: org.is_demo },
    total: { location: cite(loc.rows), market: cite(mkt.rows) },
    previous: prevYear ? { year: prevYear, location: summarise(rows, prevYear, 'location').total } : null,
    byScope,
    scope2Market: cite(mkt.byScope[2]),
    byCategory: loc.byCategory.map((c) => ({ category: c.category, scope: CATEGORIES[c.category].scope as Scope, ...cite(c.rows) })),
    bySite: loc.bySite.map((s) => ({ name: siteOf.get(s.siteId)?.name ?? '—', country: siteOf.get(s.siteId)?.country ?? '', ...cite(s.rows) })),
    byMonth: loc.byMonth,
    quality: loc.quality,
    completeness: completeness(input.activities, sites, year).share,
    target: input.target && view
      ? {
          baseYear: input.target.base_year, targetYear: input.target.target_year, pct: input.target.reduction_pct, scopes: input.target.scopes,
          baseKg: view.baseKg, targetKg: view.targetKg, onTrack: view.onTrack,
          latest: view.latest ? { ...view.latest, pathKg: view.pathAt(view.latest.year) } : null,
        }
      : null,
    actions: input.actions.map((a) => ({ title: a.title, savingKg: a.expected_saving_kg, cost: a.cost, status: a.status, due: a.due_date })),
    footnotes,
    sources,
    sample: footnotes.some((f) => f.isSample),
  }
  // Deep copy: nothing in the snapshot may point back into live objects.
  return JSON.parse(JSON.stringify(snapshot)) as ReportSnapshot
}

