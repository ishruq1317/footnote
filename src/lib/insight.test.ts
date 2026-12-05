import { describe, expect, it } from 'vitest'
import type { Row } from '@/engine'
import { completeness, summarise, targetView } from './insight'
import type { Activity, Site, Target } from './types'

const row = (id: string, scope: 1 | 2 | 3, kg: number, start: string, end: string, method: 'location' | 'market' | null = null): Row => ({
  activity_id: id,
  site_id: 's1',
  category: scope === 1 ? 'natural_gas' : scope === 2 ? 'electricity' : 'rail',
  quality: 'measured',
  period_start: start,
  period_end: end,
  result: { factor_id: 'f@1', factor_key: 'f', factor_version: 1, factor_value: 1, scope, method, quantity: kg, unit: 'kWh', kg_co2e: kg, note: null },
})

describe('summarise', () => {
  const rows = [
    row('a', 1, 100, '2026-01-01', '2026-01-31'),
    row('b', 2, 50, '2026-02-01', '2026-02-28', 'location'),
    row('b', 2, 10, '2026-02-01', '2026-02-28', 'market'),
    row('c', 3, 31, '2025-12-01', '2026-01-31'), // 31 of 62 days fall in 2026
  ]
  it('totals by scope with the chosen Scope 2 method, summing unrounded values', () => {
    const loc = summarise(rows, 2026, 'location')
    expect(loc.total).toBeCloseTo(100 + 50 + 15.5, 9)
    expect(summarise(rows, 2026, 'market').total).toBeCloseTo(100 + 10 + 15.5, 9)
    expect(loc.byMonth[0].scope[1]).toBe(100)
    expect(loc.byCategory[0].category).toBe('natural_gas')
  })
})

describe('completeness', () => {
  it('marks months with data and shows the gaps', () => {
    const sites: Site[] = [{ id: 's1', organisation_id: 'o', name: 'A', country: 'DE' }]
    const acts = [{ id: 'x', site_id: 's1', category: 'electricity', period_start: '2026-01-01', period_end: '2026-03-31', quality: 'estimated' }] as Activity[]
    const c = completeness(acts, sites, 2026)
    expect(c.lines[0].months.slice(0, 4)).toEqual(['estimated', 'estimated', 'estimated', null])
    expect(c.share).toBeCloseTo(3 / 12, 9)
  })
})

describe('targetView', () => {
  it('draws a straight line and judges the latest year against it', () => {
    const rows = [row('a', 1, 1000, '2025-01-01', '2025-12-31'), row('b', 1, 850, '2026-01-01', '2026-12-31')]
    const target: Target = { id: 't', organisation_id: 'o', base_year: 2025, target_year: 2030, reduction_pct: 50, scopes: '1+2' }
    const v = targetView(rows, target, [], 'location', 2026)
    expect(v.targetKg).toBeCloseTo(500, 9)
    expect(v.pathAt(2026)).toBeCloseTo(900, 9) // 1000 - 500/5
    expect(v.onTrack).toBe(true)
  })
})
