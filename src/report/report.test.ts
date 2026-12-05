import { describe, expect, it } from 'vitest'
import { calculate, type Factor, type Row } from '@/engine'
import type { Activity, Organisation, Site } from '@/lib/types'
import { buildReport, SECTIONS, type ReportInput, type ReportSnapshot } from './build'

const factor = (id: string, category: string, value: number, method: 'location' | 'market' | null = null): Factor => ({
  id, factor_key: id.split('@')[0], version: Number(id.split('@')[1]), organisation_id: null, category, region: 'GB', year: 2026, unit: 'kWh',
  method, kg_co2e_per_unit: value, source_name: `Test source for ${category}`, source_url: 'https://example.org/factors', licence: 'Test licence', is_sample: false,
})

const factors = [factor('gas@1', 'natural_gas', 0.2), factor('elec@1', 'electricity', 0.1, 'location')]
const org = { id: 'o', name: 'Test Ltd', country: 'GB', employees: 10, revenue: null, currency: 'GBP', reporting_year: 2026, base_year: 2025, is_demo: false, created_at: '' } as Organisation
const sites: Site[] = [{ id: 's1', organisation_id: 'o', name: 'Head office', country: 'GB' }]

function record(id: string, category: 'natural_gas' | 'electricity', quantity: number, fs: Factor[]): Row[] {
  const results = calculate({ category, quantity, unit: 'kWh', period_start: '2026-01-01', region: 'GB' }, fs, [])
  return results.map((result) => ({ activity_id: id, site_id: 's1', category, quality: 'measured', period_start: '2026-01-01', period_end: '2026-12-31', result }))
}

const input = (fs: Factor[]): ReportInput => ({
  org, sites, factors: fs, target: null, actions: [], year: 2026, language: 'de', sections: [...SECTIONS],
  activities: [{ id: 'a', site_id: 's1', category: 'natural_gas', period_start: '2026-01-01', period_end: '2026-12-31', quality: 'measured' }] as Activity[],
  rows: [...record('a', 'natural_gas', 1000, fs), ...record('b', 'electricity', 500, fs)],
  now: new Date('2026-12-01T00:00:00Z'),
})

/** Every printed figure, with its label, so the walk can say which one is missing a footnote. */
function figures(s: ReportSnapshot) {
  return [
    ['total.location', s.total.location], ['total.market', s.total.market], ['scope2Market', s.scope2Market],
    ...([1, 2, 3] as const).filter((n) => s.byScope[n].kg > 0).map((n) => [`scope ${n}`, s.byScope[n]] as const),
    ...s.byCategory.map((c) => [c.category, c] as const),
    ...s.bySite.map((c) => [c.name, c] as const),
  ] as const
}

describe('report snapshot', () => {
  const snap = buildReport(input(factors))

  it('gives every figure a footnote, and every footnote a factor with a source', () => {
    for (const [label, f] of figures(snap)) {
      expect(f.notes.length, `${label} has no footnote`).toBeGreaterThan(0)
      for (const n of f.notes) {
        const fn = snap.footnotes.find((x) => x.n === n)
        expect(fn, `${label} cites missing footnote ${n}`).toBeDefined()
        const source = factors.find((x) => x.id === fn!.factorId)
        expect(source, `footnote ${n} has no factor`).toBeDefined()
        expect(fn!.source).toBe(source!.source_name)
        expect(fn!.sourceUrl).toBeTruthy()
      }
    }
    expect(snap.sources).toHaveLength(2)
  })

  it('keeps the working in the footnotes: quantity × factor = result', () => {
    const gas = snap.footnotes.find((f) => f.factorId === 'gas@1')!
    expect(gas.quantity).toBeCloseTo(1000, 9)
    expect(gas.kg).toBeCloseTo(1000 * 0.2, 9)
    expect(snap.total.location.kg).toBeCloseTo(200 + 50, 9)
  })

  it('stays the same after a new factor version and recalculation', () => {
    const frozen = JSON.stringify(snap)
    const newer = [...factors, { ...factors[0], id: 'gas@2', version: 2, kg_co2e_per_unit: 0.3 }]
    factors[0].source_name = 'mutated' // a live object changing must not leak into the snapshot
    const fresh = buildReport(input(newer))
    expect(JSON.stringify(snap)).toBe(frozen)
    expect(fresh.footnotes.find((f) => f.category === 'natural_gas')!.factorId).toBe('gas@2')
    expect(fresh.total.location.kg).toBeCloseTo(300 + 50, 9)
    factors[0].source_name = 'Test source for natural_gas'
  })
})
