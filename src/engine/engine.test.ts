// Worked examples. Every expected value below was multiplied out by hand from the factor
// value quoted beside it (UK Government GHG Conversion Factors, Ember), not taken from the engine.
import { describe, expect, it } from 'vitest'
import library from '../../data/factors.json'
import { allocate, calculate, latestVersions, NoFactorError, splitByMonth, type Conversion, type Factor } from './index'

const factors: Factor[] = (library as Omit<Factor, 'id' | 'version' | 'organisation_id'>[]).map((f) => ({
  ...f,
  id: `${f.factor_key}@1`,
  version: 1,
  organisation_id: null,
}))

// Same rows as the unit_conversions table (definitions, not emission factors).
const conversions: Conversion[] = [
  { from_unit: 'MWh', to_unit: 'kWh', multiplier: 1000 },
  { from_unit: 'GJ', to_unit: 'kWh', multiplier: 277.77777777777777 },
  { from_unit: 'kg', to_unit: 'tonnes', multiplier: 0.001 },
  { from_unit: 'miles', to_unit: 'km', multiplier: 1.609344 },
  { from_unit: 'pmiles', to_unit: 'pkm', multiplier: 1.609344 },
  { from_unit: 'm3', to_unit: 'litres', multiplier: 1000 },
]

const run = (category: Parameters<typeof calculate>[0]['category'], quantity: number, unit: string, region = 'GB', date = '2026-03-01', extra: Factor[] = []) =>
  calculate({ category, quantity, unit, period_start: date, region }, [...factors, ...extra], conversions)

const one = (...args: Parameters<typeof run>) => {
  const r = run(...args)
  expect(r).toHaveLength(1)
  return r[0]
}

describe('worked examples, one per category (2026 factors)', () => {
  it.each([
    // category, quantity, unit, region, hand-calculated kg CO2e, factor used
    ['natural_gas', 12000, 'kWh', 'GB', 2187.72, 0.18231], // 12,000 x 0.18231
    ['natural_gas', 1000, 'm3', 'GB', 2026.33, 2.02633], // 1,000 x 2.02633
    ['natural_gas', 12, 'MWh', 'GB', 2187.72, 0.18231], // 12 MWh = 12,000 kWh
    ['heating_oil', 2000, 'litres', 'GB', 5510.82, 2.75541], // 2,000 x 2.75541
    ['lpg', 500, 'litres', 'GB', 778.565, 1.55713], // 500 x 1.55713
    ['lpg', 800, 'kg', 'GB', 2351.48876, 2939.36095], // 0.8 t x 2,939.36095
    ['fleet_diesel', 1500, 'litres', 'GB', 3875.31, 2.58354], // 1,500 x 2.58354
    ['fleet_petrol', 1000, 'litres', 'GB', 2075, 2.075], // 1,000 x 2.075
    ['district_heating', 20000, 'kWh', 'GB', 3505.8, 0.17529], // 20,000 x 0.17529
    ['air_domestic', 500, 'pkm', 'GB', 114.64, 0.22928], // 500 x 0.22928
    ['air_short_haul', 1800, 'pkm', 'GB', 230.148, 0.12786], // 1,800 x 0.12786
    ['air_long_haul', 12000, 'pkm', 'GB', 1833.84, 0.15282], // 12,000 x 0.15282
    ['rail', 600, 'pkm', 'GB', 18.552, 0.03092], // 600 x 0.03092
    ['rail_international', 1000, 'pkm', 'GB', 11.35, 0.01135], // 1,000 x 0.01135
    ['car_travel', 1000, 'km', 'GB', 165.91, 0.16591], // 1,000 x 0.16591
    ['car_travel', 100, 'miles', 'GB', 26.7006263, 0.16591], // 160.9344 km x 0.16591
    ['hotel_nights', 4, 'room-nights', 'DE', 52.8, 13.2], // 4 x 13.2 (Germany)
    ['hotel_nights', 3, 'room-nights', 'ES', 21, 7], // 3 x 7 (Spain)
    ['commute_car', 5000, 'km', 'GB', 829.55, 0.16591], // 5,000 x 0.16591
    ['commute_bus', 2000, 'pkm', 'GB', 203.02, 0.10151], // 2,000 x 0.10151
    ['commute_rail', 3000, 'pkm', 'GB', 92.76, 0.03092], // 3,000 x 0.03092
  ] as const)('%s: %d %s (%s) = %d kg', (category, quantity, unit, region, kg, factor) => {
    const r = one(category, quantity, unit, region)
    expect(r.factor_value).toBe(factor)
    expect(r.kg_co2e).toBeCloseTo(kg, 6)
    expect(r.method).toBeNull()
  })

  it('uses the factor year that matches the activity', () => {
    // 2025 set: natural gas 0.18296 kg/kWh; 12,000 x 0.18296 = 2,195.52
    expect(one('natural_gas', 12000, 'kWh', 'GB', '2025-06-01').kg_co2e).toBeCloseTo(2195.52, 6)
  })

  it('flags a fallback to the UK factor when the country has none', () => {
    const r = one('natural_gas', 1000, 'kWh', 'DE')
    expect(r.note).toBe('region_fallback')
    expect(r.kg_co2e).toBeCloseTo(182.31, 6) // 1,000 x 0.18231
  })
})

describe('electricity, both methods', () => {
  it('UK: location and market (no supplier factor, so grid average, flagged)', () => {
    const [loc, market] = run('electricity', 10000, 'kWh', 'GB')
    expect(loc.method).toBe('location')
    expect(loc.kg_co2e).toBeCloseTo(1309.6, 6) // 10,000 x 0.13096
    expect(market.method).toBe('market')
    expect(market.note).toBe('market_fallback')
    expect(market.kg_co2e).toBeCloseTo(1309.6, 6)
  })

  it('Germany 2025 grid (Ember 334.117 g/kWh)', () => {
    const [loc] = run('electricity', 10000, 'kWh', 'DE', '2025-05-01')
    expect(loc.kg_co2e).toBeCloseTo(3341.17, 6) // 10,000 x 0.334117
    expect(loc.note).toBeNull()
  })

  it('a 2026 activity uses the newest earlier grid year', () => {
    const [loc] = run('electricity', 2, 'MWh', 'FR', '2026-01-10')
    expect(loc.kg_co2e).toBeCloseTo(82.448, 6) // 2,000 kWh x 0.041224 (France 2025)
  })

  it('market-based uses the company supplier factor', () => {
    const supplier: Factor = {
      id: 'org-1/electricity/DE/kWh/market@1', factor_key: 'org-1/electricity/DE/kWh/market', version: 1,
      organisation_id: 'org-1', category: 'electricity', region: 'DE', year: 2026, unit: 'kWh', method: 'market',
      kg_co2e_per_unit: 0.05, source_name: 'Supplier disclosure',
    }
    const [loc, market] = run('electricity', 10000, 'kWh', 'DE', '2026-02-01', [supplier])
    expect(loc.kg_co2e).toBeCloseTo(3341.17, 6) // still the grid
    expect(market.kg_co2e).toBeCloseTo(500, 6) // 10,000 x 0.05
    expect(market.factor_id).toBe(supplier.id)
  })
})

describe('factor selection', () => {
  it('a company override beats the library', () => {
    const own: Factor = { ...factors.find((f) => f.factor_key === 'desnz-2026/fleet_diesel/litres')!, id: 'o@1', factor_key: 'o', organisation_id: 'org-1', kg_co2e_per_unit: 2.5 }
    expect(run('fleet_diesel', 100, 'litres', 'GB', '2026-01-01', [own])[0].kg_co2e).toBeCloseTo(250, 6)
  })

  it('only the newest version of a factor is used', () => {
    const v1 = factors.find((f) => f.factor_key === 'desnz-2026/rail/pkm')!
    const v2 = { ...v1, id: v1.factor_key + '@2', version: 2, kg_co2e_per_unit: 0.04 }
    expect(latestVersions([v1, v2])).toEqual([v2])
    const r = run('rail', 100, 'pkm', 'GB', '2026-01-01', [v2])[0]
    expect(r.factor_version).toBe(2)
    expect(r.kg_co2e).toBeCloseTo(4, 6)
  })

  it('throws when no factor fits the unit', () => {
    expect(() => run('fleet_diesel', 1, 'kWh')).toThrow(NoFactorError)
  })
})

describe('periods', () => {
  it('splits a bill across months by days', () => {
    // 15 Jan to 14 Feb: 17 days in January, 14 in February, 31 in all
    expect(splitByMonth('2026-01-15', '2026-02-14')).toEqual([
      { month: '2026-01', share: 17 / 31 },
      { month: '2026-02', share: 14 / 31 },
    ])
  })

  it('counts only the part of a bill that falls in the year', () => {
    const r = one('natural_gas', 6200, 'kWh', 'GB', '2025-12-01') // 1,134.352 kg (6,200 x 0.18296)
    const rows = allocate([{ activity_id: 'a', site_id: 's', category: 'natural_gas', quality: 'measured', period_start: '2025-12-01', period_end: '2026-01-31', result: r }], 2026)
    expect(rows).toHaveLength(1)
    expect(rows[0].kg).toBeCloseTo((6200 * 0.18296 * 31) / 62, 6) // January is 31 of 62 days
  })
})
