// The calculation engine: activity x factor = kg CO2e. Pure functions, no network or database.
// Full precision throughout; round only for display.
import { categoryDef, type Category, type Quality, type Scope } from './categories'

export * from './categories'

export type Method = 'location' | 'market'

export interface Factor {
  id: string
  factor_key: string
  version: number
  organisation_id: string | null
  category: string
  region: string
  year: number
  unit: string
  method: Method | null
  kg_co2e_per_unit: number
  source_name: string
  source_url?: string | null
  licence?: string | null
  publication_year?: number | null
  is_sample?: boolean
}

export interface Conversion {
  from_unit: string
  to_unit: string
  multiplier: number
}

export interface ActivityInput {
  category: Category
  quantity: number
  unit: string
  period_start: string // YYYY-MM-DD
  region: string // where it happened: the record's region, else the site's country
}

// Why a result used something other than the obvious factor. Translated in the UI.
export type ResultNote = 'region_fallback' | 'market_fallback' | null

export interface Result {
  factor_id: string
  factor_key: string
  factor_version: number
  factor_value: number
  scope: Scope
  method: Method | null // null: counts in both the location and market totals
  quantity: number // in the factor's unit
  unit: string
  kg_co2e: number
  note: ResultNote
}

export class NoFactorError extends Error {
  category: string
  unit: string
  region: string
  constructor(category: string, unit: string, region: string) {
    super(`No emission factor for ${category} in ${unit} (${region})`)
    this.category = category
    this.unit = unit
    this.region = region
  }
}

export const FALLBACK_REGION = 'GB' // the DESNZ library; its use is flagged on the result

/** Multiplier that turns a quantity in `from` into `to`, or null if there is no path. */
export function unitMultiplier(from: string, to: string, conversions: Conversion[]): number | null {
  if (from === to) return 1
  const direct = conversions.find((c) => c.from_unit === from && c.to_unit === to)
  if (direct) return Number(direct.multiplier)
  const inverse = conversions.find((c) => c.from_unit === to && c.to_unit === from)
  return inverse ? 1 / Number(inverse.multiplier) : null
}

/** Keeps only the newest version of each factor. */
export function latestVersions(factors: Factor[]): Factor[] {
  const best = new Map<string, Factor>()
  for (const f of factors) {
    const cur = best.get(f.factor_key)
    if (!cur || f.version > cur.version) best.set(f.factor_key, f)
  }
  return [...best.values()]
}

/** Same year if there is one, else the nearest earlier year, else the nearest later one. Overrides win ties. */
function byYear(candidates: Factor[], year: number): Factor | undefined {
  const score = (f: Factor) => (f.year <= year ? year - f.year : 1000 + f.year - year)
  return [...candidates].sort((a, b) => score(a) - score(b) || Number(!!b.organisation_id) - Number(!!a.organisation_id))[0]
}

function choose(pool: Factor[], region: string, year: number): { factor: Factor; fallback: boolean } | null {
  for (const own of [pool.filter((f) => f.organisation_id), pool.filter((f) => !f.organisation_id)]) {
    const exact = byYear(own.filter((f) => f.region === region), year)
    if (exact) return { factor: exact, fallback: false }
  }
  const fb = byYear(pool.filter((f) => f.region === FALLBACK_REGION && !f.organisation_id), year)
  return fb ? { factor: fb, fallback: true } : null
}

function toResult(a: ActivityInput, f: Factor, conversions: Conversion[], method: Method | null, note: ResultNote): Result {
  const quantity = a.quantity * unitMultiplier(a.unit, f.unit, conversions)!
  const value = Number(f.kg_co2e_per_unit)
  return {
    factor_id: f.id,
    factor_key: f.factor_key,
    factor_version: f.version,
    factor_value: value,
    scope: categoryDef(a.category).scope,
    method,
    quantity,
    unit: f.unit,
    kg_co2e: quantity * value,
    note,
  }
}

/**
 * Results for one activity. Electricity gives two: location-based (grid average) and
 * market-based (the company's supplier factor, or the grid average when it has none).
 */
export function calculate(a: ActivityInput, factors: Factor[], conversions: Conversion[]): Result[] {
  const year = Number(a.period_start.slice(0, 4))
  const usable = latestVersions(factors).filter(
    (f) => f.category === a.category && unitMultiplier(a.unit, f.unit, conversions) !== null,
  )
  // Prefer a factor in the unit the data was entered in, so no conversion is needed.
  const sameUnit = usable.filter((f) => f.unit === a.unit)
  const pool = (m: (f: Factor) => boolean) => {
    const exact = sameUnit.filter(m)
    return exact.length ? exact : usable.filter(m)
  }

  const loc = choose(pool((f) => f.method !== 'market'), a.region, year)
  if (!loc) throw new NoFactorError(a.category, a.unit, a.region)
  const locNote: ResultNote = loc.fallback ? 'region_fallback' : null

  if (!categoryDef(a.category).dual) return [toResult(a, loc.factor, conversions, null, locNote)]

  const market = usable.filter((f) => f.method === 'market' && f.organisation_id)
  const supplier = byYear(market.filter((f) => f.region === a.region), year) ?? byYear(market, year)
  return [
    toResult(a, loc.factor, conversions, 'location', locNote),
    supplier
      ? toResult(a, supplier, conversions, 'market', null)
      : toResult(a, loc.factor, conversions, 'market', 'market_fallback'),
  ]
}

// ---------------------------------------------------------------- periods and totals

const DAY = 86_400_000
const toDay = (iso: string) => Math.floor(Date.parse(iso + 'T00:00:00Z') / DAY)

/** Splits an inclusive date range into calendar months, with each month's share of the days. */
export function splitByMonth(start: string, end: string): { month: string; share: number }[] {
  const s = toDay(start)
  const e = toDay(end)
  const total = e - s + 1
  const out: { month: string; share: number }[] = []
  let d = s
  while (d <= e) {
    const date = new Date(d * DAY)
    const nextMonth = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / DAY
    const last = Math.min(e, nextMonth - 1)
    out.push({ month: date.toISOString().slice(0, 7), share: (last - d + 1) / total })
    d = last + 1
  }
  return out
}

export interface Row {
  activity_id: string
  site_id: string
  category: Category
  quality: Quality
  period_start: string
  period_end: string
  result: Result
}

export interface Allocated extends Row {
  month: string
  kg: number // this month's share of result.kg_co2e
}

/** Spreads results over months, pro rata by days, keeping only months in `year`. */
export function allocate(rows: Row[], year: number): Allocated[] {
  const out: Allocated[] = []
  for (const r of rows) {
    for (const { month, share } of splitByMonth(r.period_start, r.period_end)) {
      if (Number(month.slice(0, 4)) === year) out.push({ ...r, month, kg: r.result.kg_co2e * share })
    }
  }
  return out
}

/** Rows that count for the chosen Scope 2 method (other scopes count in both). */
export const forMethod = <T extends { result: Result }>(rows: T[], method: Method) =>
  rows.filter((r) => r.result.method === null || r.result.method === method)

export function sumBy<T extends { kg: number }>(rows: T[], key: (r: T) => string | number): Map<string, number> {
  const m = new Map<string, number>()
  for (const r of rows) m.set(String(key(r)), (m.get(String(key(r))) ?? 0) + r.kg)
  return m
}

export const total = (rows: { kg: number }[]) => rows.reduce((s, r) => s + r.kg, 0)
