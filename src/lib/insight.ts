// Figures for the dashboard and the report, computed from stored results. Pure functions.
import { allocate, CATEGORIES, forMethod, total, type Allocated, type Category, type Method, type Quality, type Row, type Scope } from '@/engine'
import type { Action, Activity, Site, Target } from './types'

export interface YearSummary {
  year: number
  rows: Allocated[] // the year's allocated rows for the chosen method: the trail of every figure below
  total: number
  byScope: Record<Scope, Allocated[]>
  byCategory: { category: Category; scope: Scope; kg: number; rows: Allocated[] }[]
  bySite: { siteId: string; kg: number; scope: Record<Scope, number>; rows: Allocated[] }[]
  byMonth: { month: string; scope: Record<Scope, number> }[]
  quality: Record<Quality, number>
}

const group = <K extends string | number>(rows: Allocated[], key: (r: Allocated) => K) => {
  const m = new Map<K, Allocated[]>()
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r])
  return m
}

export function summarise(all: Row[], year: number, method: Method): YearSummary {
  const rows = forMethod(allocate(all, year), method)
  const scopeOf = (r: Allocated) => r.result.scope as Scope
  const byScope = { 1: [], 2: [], 3: [] } as Record<Scope, Allocated[]>
  for (const r of rows) byScope[scopeOf(r)].push(r)
  const byCategory = [...group(rows, (r) => r.category)]
    .map(([category, rs]) => ({ category, scope: CATEGORIES[category].scope as Scope, kg: total(rs), rows: rs }))
    .sort((a, b) => b.kg - a.kg)
  const bySite = [...group(rows, (r) => r.site_id)]
    .map(([siteId, rs]) => ({
      siteId,
      kg: total(rs),
      scope: { 1: total(rs.filter((r) => scopeOf(r) === 1)), 2: total(rs.filter((r) => scopeOf(r) === 2)), 3: total(rs.filter((r) => scopeOf(r) === 3)) },
      rows: rs,
    }))
    .sort((a, b) => b.kg - a.kg)
  const byMonth = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`
    const rs = rows.filter((r) => r.month === month)
    return { month, scope: { 1: total(rs.filter((r) => scopeOf(r) === 1)), 2: total(rs.filter((r) => scopeOf(r) === 2)), 3: total(rs.filter((r) => scopeOf(r) === 3)) } }
  })
  const quality = { measured: 0, calculated: 0, estimated: 0 }
  for (const r of rows) quality[r.quality] += r.kg
  return { year, rows, total: total(rows), byScope, byCategory, bySite, byMonth, quality }
}

export const yearsWithData = (rows: Row[]) =>
  [...new Set(rows.flatMap((r) => [Number(r.period_start.slice(0, 4)), Number(r.period_end.slice(0, 4))]))].sort((a, b) => b - a)

/** Site x category x month: which months have data, and how good it is. */
export function completeness(activities: Activity[], sites: Site[], year: number) {
  const rank: Record<Quality, number> = { measured: 3, calculated: 2, estimated: 1 }
  const lines: { siteId: string; category: Category; months: (Quality | null)[] }[] = []
  for (const s of sites) {
    const mine = activities.filter((a) => a.site_id === s.id)
    // Categories this site reports, this year or last; electricity is always expected.
    const cats = new Set<Category>(['electricity'])
    for (const a of mine) {
      const y = Number(a.period_start.slice(0, 4))
      if (y === year || y === year - 1) cats.add(a.category)
    }
    for (const category of [...cats].sort((a, b) => CATEGORIES[a].scope - CATEGORIES[b].scope || a.localeCompare(b))) {
      const months: (Quality | null)[] = Array(12).fill(null)
      for (const a of mine.filter((x) => x.category === category)) {
        for (let m = 0; m < 12; m++) {
          const first = `${year}-${String(m + 1).padStart(2, '0')}-01`
          const last = new Date(Date.UTC(year, m + 1, 0)).toISOString().slice(0, 10)
          if (a.period_start <= last && a.period_end >= first) {
            const cur = months[m]
            if (!cur || rank[a.quality] > rank[cur]) months[m] = a.quality
          }
        }
      }
      lines.push({ siteId: s.id, category, months })
    }
  }
  const cells = lines.flatMap((l) => l.months)
  return { lines, share: cells.length ? cells.filter(Boolean).length / cells.length : 0 }
}

export interface TargetView {
  baseKg: number
  targetKg: number
  pathAt: (year: number) => number
  actual: { year: number; kg: number }[]
  latest: { year: number; kg: number } | null
  onTrack: boolean | null
  plannedSaving: number
  projectedKg: number | null
}

/** Straight-line path from the base year to the target. No claim of outside validation. */
export function targetView(rows: Row[], target: Target, actions: Action[], method: Method, currentYear: number): TargetView {
  const inScope = rows.filter((r) => target.scopes === '1+2+3' || r.result.scope !== 3)
  const kgFor = (y: number) => summarise(inScope, y, method).total
  const baseKg = kgFor(target.base_year)
  const targetKg = baseKg * (1 - target.reduction_pct / 100)
  const pathAt = (y: number) => baseKg + ((targetKg - baseKg) * (y - target.base_year)) / (target.target_year - target.base_year)
  const years = yearsWithData(inScope).filter((y) => y >= target.base_year && y <= Math.min(target.target_year, currentYear)).sort()
  const actual = years.map((year) => ({ year, kg: kgFor(year) }))
  const latest = actual.filter((a) => a.year > target.base_year).at(-1) ?? null
  const plannedSaving = actions.filter((a) => a.status !== 'done').reduce((s, a) => s + a.expected_saving_kg, 0)
  return {
    baseKg,
    targetKg,
    pathAt,
    actual,
    latest,
    onTrack: latest && baseKg > 0 ? latest.kg <= pathAt(latest.year) : null,
    plannedSaving,
    projectedKg: latest ? Math.max(0, latest.kg - plannedSaving) : null,
  }
}
