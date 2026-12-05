// Imports emission factors from published datasets. Never type a factor by hand.
// Usage: npm run import-factors
// Writes data/factors.json (used by tests and the demo seed) and a new
// supabase/migrations/<timestamp>_import_factors.sql. Re-running is safe: the SQL
// calls import_factor(), which adds a new version only when a value changed.
import { mkdir, readFile, writeFile, access } from 'node:fs/promises'
import readXlsxFile from 'read-excel-file/node'
import Papa from 'papaparse'

const CACHE = '.cache/factors'
const today = new Date().toISOString().slice(0, 10)

const OGL = 'Open Government Licence v3.0 (https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)'
const CCBY = 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)'

// UK Government GHG Conversion Factors for Company Reporting (DESNZ), flat files.
const DESNZ = [
  {
    year: 2026,
    page: 'https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026',
    file: 'https://assets.publishing.service.gov.uk/media/6a6c9748862aaf18d9c62ac9/ghg-conversion-factors-2026-flat-format-revised.xlsx',
  },
  {
    year: 2025,
    page: 'https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2025',
    file: 'https://assets.publishing.service.gov.uk/media/6846b6ea57f3515d9611f0dd/ghg-conversion-factors-2025-flat-format.xlsx',
  },
]

// DESNZ row ID -> Footnote category and unit. IDs are stable across DESNZ years.
const DESNZ_MAP = {
  '1_100_1004_6_1': ['natural_gas', 'kWh'],
  '1_100_1004_1_1': ['natural_gas', 'm3'],
  '1_101_1014_8_1': ['heating_oil', 'litres'],
  '1_101_1014_6_1': ['heating_oil', 'kWh'],
  '1_100_1003_8_1': ['lpg', 'litres'],
  '1_100_1003_6_1': ['lpg', 'kWh'],
  '1_100_1003_15_1': ['lpg', 'tonnes'],
  '1_101_1011_8_1': ['fleet_diesel', 'litres'],
  '1_101_1017_8_1': ['fleet_petrol', 'litres'],
  '7_400_4000_5_1': ['electricity', 'kWh'],
  '10_401_4003_5_1': ['district_heating', 'kWh'],
  '21_316_3160_11_1': ['air_domestic', 'pkm'],
  '21_316_3162_11_1': ['air_short_haul', 'pkm'],
  '21_316_3168_11_1': ['air_long_haul', 'pkm'],
  '25_315_3147_11_1': ['rail', 'pkm'],
  '25_315_3148_11_1': ['rail_international', 'pkm'],
  '25_301_3074_4_1': ['car_travel', 'km'],
  '25_301_3074_4_1#commute': ['commute_car', 'km'],
  '25_314_3145_11_1': ['commute_bus', 'pkm'],
  '25_315_3147_11_1#commute': ['commute_rail', 'pkm'],
}

// Hotel stays: DESNZ gives a factor per country. Level 3 name -> ISO 3166-1 alpha-2.
const HOTEL_COUNTRIES = {
  UK: 'GB', Austria: 'AT', Belgium: 'BE', 'Czech Republic': 'CZ', Czechia: 'CZ', Denmark: 'DK', Finland: 'FI', France: 'FR',
  Germany: 'DE', Greece: 'GR', Hungary: 'HU', Ireland: 'IE', Italy: 'IT', Luxembourg: 'LU', Netherlands: 'NL',
  Norway: 'NO', Poland: 'PL', Portugal: 'PT', Romania: 'RO', Spain: 'ES', Sweden: 'SE', Switzerland: 'CH',
}

// Ember yearly electricity data: lifecycle emissions intensity of generation, by country.
const EMBER = {
  page: 'https://ember-energy.org/data/yearly-electricity-data/',
  file: 'https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_yearly_global.csv',
  years: [2023, 2024, 2025],
}
const EMBER_COUNTRIES = {
  AUT: 'AT', BEL: 'BE', BGR: 'BG', HRV: 'HR', CYP: 'CY', CZE: 'CZ', DNK: 'DK', EST: 'EE', FIN: 'FI', FRA: 'FR', DEU: 'DE',
  GRC: 'GR', HUN: 'HU', IRL: 'IE', ITA: 'IT', LVA: 'LV', LTU: 'LT', LUX: 'LU', MLT: 'MT', NLD: 'NL', POL: 'PL', PRT: 'PT',
  ROU: 'RO', SVK: 'SK', SVN: 'SI', ESP: 'ES', SWE: 'SE', GBR: 'GB', NOR: 'NO', CHE: 'CH', ISL: 'IS',
}

async function fetchCached(url, name) {
  const path = `${CACHE}/${name}`
  try {
    await access(path)
  } catch {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`)
    await writeFile(path, Buffer.from(await res.arrayBuffer()))
  }
  return path
}

const rows = []

for (const set of DESNZ) {
  const path = await fetchCached(set.file, `desnz-${set.year}.xlsx`)
  const sheets = await readXlsxFile(path)
  const front = sheets[0].data.find((r) => r.includes('Version:'))
  const sourceVersion = String(front[front.indexOf('Version:') + 1])
  const data = sheets.find((s) => s.sheet === 'Factors by Category').data
  const header = data.findIndex((r) => r[0] === 'ID')
  const byId = new Map(data.slice(header + 1).filter((r) => r[8] === 'kg CO2e').map((r) => [r[0], r]))
  const base = {
    year: set.year,
    source_name: `UK Government GHG Conversion Factors for Company Reporting ${set.year} (DESNZ), flat file v${sourceVersion}`,
    source_url: set.page,
    publication_year: set.year,
    retrieved_on: today,
    licence: OGL,
  }
  for (const [key, [category, unit]] of Object.entries(DESNZ_MAP)) {
    const id = key.split('#')[0]
    const r = byId.get(id)
    if (!r || typeof r[9] !== 'number') throw new Error(`DESNZ ${set.year}: row ${id} missing or empty`)
    rows.push({
      ...base,
      factor_key: `desnz-${set.year}/${category}/${unit}`,
      category,
      region: 'GB',
      unit,
      method: category === 'electricity' ? 'location' : null,
      kg_co2e_per_unit: r[9],
      source_ref: `${id}: ${r.slice(1, 7).filter(Boolean).join(' > ')} (${r[7]})`,
    })
  }
  for (const r of byId.values()) {
    if (r[2] !== 'Hotel stay' || r[7] !== 'Room per night' || typeof r[9] !== 'number') continue
    const region = HOTEL_COUNTRIES[r[4]]
    if (!region) continue
    rows.push({
      ...base,
      factor_key: `desnz-${set.year}/hotel_nights/${region}`,
      category: 'hotel_nights',
      region,
      unit: 'room-nights',
      method: null,
      kg_co2e_per_unit: r[9],
      source_ref: `${r[0]}: Hotel stay > ${r[4]} (Room per night)`,
    })
  }
}

{
  const path = await fetchCached(EMBER.file, 'ember-yearly.csv')
  const { data } = Papa.parse(await readFile(path, 'utf8'), { header: true, skipEmptyLines: true })
  for (const r of data) {
    const region = EMBER_COUNTRIES[r['ISO 3 code']]
    const year = Number(r.Year)
    if (!region || r['Area type'] !== 'Country or economy' || r['Electricity source'] !== 'Total generation') continue
    if (!EMBER.years.includes(year) || r['Emissions intensity (gCO2e/kWh)'] === '') continue
    if (region === 'GB') continue // the UK uses the DESNZ factor
    rows.push({
      factor_key: `ember-${year}/electricity/${region}`,
      category: 'electricity',
      region,
      year,
      unit: 'kWh',
      method: 'location',
      kg_co2e_per_unit: Number(r['Emissions intensity (gCO2e/kWh)']) / 1000,
      source_name: `Ember, Yearly Electricity Data (${r.Area}, ${year}): lifecycle emissions intensity of generation`,
      source_url: EMBER.page,
      source_ref: `${r['ISO 3 code']} ${year} Total generation, ${r['Emissions intensity (gCO2e/kWh)']} gCO2e/kWh`,
      publication_year: year + 1,
      retrieved_on: today,
      licence: CCBY,
    })
  }
}

for (const r of rows) {
  if (!(r.kg_co2e_per_unit > 0) || !r.source_name || !r.source_url || !r.licence) throw new Error(`Bad factor ${r.factor_key}`)
}

await mkdir('data', { recursive: true })
await writeFile('data/factors.json', JSON.stringify(rows, null, 1) + '\n')

const q = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`)
const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
const sql = [
  `-- Generated by scripts/import-factors.mjs on ${today}. Do not edit by hand.`,
  ...rows.map(
    (r) =>
      `select public.import_factor(${[r.factor_key, r.category, r.region, r.year, r.unit, r.method, r.kg_co2e_per_unit, r.source_name, r.source_url, r.source_ref, r.publication_year, r.retrieved_on, r.licence].map(q).join(', ')});`,
  ),
].join('\n')
await writeFile(`supabase/migrations/${stamp}_import_factors.sql`, sql + '\n')
console.log(`Imported ${rows.length} factors -> data/factors.json, supabase/migrations/${stamp}_import_factors.sql`)
