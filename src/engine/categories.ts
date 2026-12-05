// Activity categories. Keep in step with the check constraint on activity_records.category.
export type Scope = 1 | 2 | 3
export type Group = 'fuels' | 'energy' | 'travel' | 'commuting'

interface CategoryDef {
  scope: Scope
  group: Group
  units: readonly string[]
  needsRegion?: boolean // the activity happens somewhere other than the site (hotels)
  dual?: boolean // reported location-based and market-based
}

export const CATEGORIES = {
  natural_gas: { scope: 1, group: 'fuels', units: ['kWh', 'MWh', 'GJ', 'm3'] },
  heating_oil: { scope: 1, group: 'fuels', units: ['litres', 'kWh', 'MWh'] },
  lpg: { scope: 1, group: 'fuels', units: ['litres', 'kWh', 'kg', 'tonnes'] },
  fleet_diesel: { scope: 1, group: 'fuels', units: ['litres'] },
  fleet_petrol: { scope: 1, group: 'fuels', units: ['litres'] },
  electricity: { scope: 2, group: 'energy', units: ['kWh', 'MWh'], dual: true },
  district_heating: { scope: 2, group: 'energy', units: ['kWh', 'MWh', 'GJ'] },
  air_domestic: { scope: 3, group: 'travel', units: ['pkm', 'pmiles'] },
  air_short_haul: { scope: 3, group: 'travel', units: ['pkm', 'pmiles'] },
  air_long_haul: { scope: 3, group: 'travel', units: ['pkm', 'pmiles'] },
  rail: { scope: 3, group: 'travel', units: ['pkm', 'pmiles'] },
  rail_international: { scope: 3, group: 'travel', units: ['pkm', 'pmiles'] },
  car_travel: { scope: 3, group: 'travel', units: ['km', 'miles'] },
  hotel_nights: { scope: 3, group: 'travel', units: ['room-nights'], needsRegion: true },
  commute_car: { scope: 3, group: 'commuting', units: ['km', 'miles'] },
  commute_bus: { scope: 3, group: 'commuting', units: ['pkm', 'pmiles'] },
  commute_rail: { scope: 3, group: 'commuting', units: ['pkm', 'pmiles'] },
} as const satisfies Record<string, CategoryDef>

export type Category = keyof typeof CATEGORIES
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[]
export const isCategory = (v: string): v is Category => v in CATEGORIES
export const categoryDef = (c: Category): CategoryDef => CATEGORIES[c]

export const SCOPES: Scope[] = [1, 2, 3]
export const QUALITY = ['measured', 'calculated', 'estimated'] as const
export type Quality = (typeof QUALITY)[number]
