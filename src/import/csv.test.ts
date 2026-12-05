import { describe, expect, it } from 'vitest'
import library from '../../data/factors.json'
import type { Factor } from '@/engine'
import { guessMapping, importKey, parseCsv, parseDate, validateRows } from './csv'

const factors: Factor[] = (library as Omit<Factor, 'id' | 'version' | 'organisation_id'>[]).map((f) => ({ ...f, id: f.factor_key + '@1', version: 1, organisation_id: null }))
const sites = [{ id: '11111111-1111-4111-8111-111111111111', name: 'Leipzig', country: 'DE' }]

const csv = `Standort;Kategorie;Menge;Einheit;Von;Bis;Qualität
Leipzig;electricity;1.234,5;kWh;01.01.2026;31.01.2026;measured
Leipzig;electricity;abc;kWh;2026-02-01;2026-02-28;measured
Nowhere;natural_gas;100;kWh;2026-01-01;2026-01-31;measured
Leipzig;electricity;1.234,5;kWh;01.01.2026;31.01.2026;measured
Leipzig;natural_gas;5000;kWh;2026-03-01;2026-02-01;estimated
Leipzig;fleet_diesel;300;litres;2026-03-01;2026-03-31;measured
Leipzig;fleet_diesel;300;kWh;2026-04-01;2026-04-30;measured
`

const run = (existingKeys = new Set<string>()) => {
  const { headers, rows } = parseCsv(csv)
  return validateRows(rows, guessMapping(headers), { sites, lng: 'de', decimal: 'auto', factors, conversions: [], existingKeys })
}

describe('CSV import', () => {
  it('maps German headers and semicolons automatically', () => {
    const { headers } = parseCsv(csv)
    expect(guessMapping(headers)).toMatchObject({ site: 'Standort', category: 'Kategorie', quantity: 'Menge', period_start: 'Von' })
  })

  it('imports good rows and reports bad ones by line number', () => {
    const v = run()
    expect(v.valid.map((r) => r.line)).toEqual([2, 7])
    expect(v.valid[0].draft.quantity).toBe(1234.5) // decimal comma
    expect(v.valid[0].results[0].kg_co2e).toBeGreaterThan(0)
    expect(v.errors).toEqual([
      { line: 3, fields: ['quantity'] },
      { line: 4, fields: ['site'] },
      { line: 6, fields: ['period_end'] },
      { line: 8, fields: ['unit'] },
    ])
  })

  it('does not import a duplicate twice: within the file, or on a second import', () => {
    const first = run()
    expect(first.duplicates).toEqual([{ line: 5, reason: 'file' }])
    const second = run(new Set(first.valid.map((r) => r.key)))
    expect(second.valid).toHaveLength(0)
    expect(second.duplicates.map((d) => d.reason)).toEqual(['existing', 'existing', 'existing'])
    expect(importKey(first.valid[0].draft)).toBe(first.valid[0].key)
  })

  it('reads day-first dates and rejects impossible ones', () => {
    expect(parseDate('31.12.2026')).toBe('2026-12-31')
    expect(parseDate('1/2/2026')).toBe('2026-02-01')
    expect(parseDate('31.02.2026')).toBeNull()
  })
})
