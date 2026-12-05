// CSV import: parse, map columns, validate each row, find duplicates. Pure, so it is tested alone.
import Papa from 'papaparse'
import { CATEGORY_KEYS, QUALITY, type Conversion, type Factor, type Result } from '@/engine'
import { activitySchema, resultsFor, type ActivityDraft } from '@/lib/activity'
import { parseLocaleNumber } from '@/lib/format'

export const FIELDS = ['site', 'category', 'quantity', 'unit', 'period_start', 'period_end', 'quality', 'region', 'notes'] as const
export type FieldKey = (typeof FIELDS)[number]
export const REQUIRED: FieldKey[] = ['site', 'category', 'quantity', 'unit', 'period_start', 'period_end', 'quality']
export type Mapping = Partial<Record<FieldKey, string>>

// Header names recognised automatically, in the six interface languages.
const SYNONYMS: Record<FieldKey, string[]> = {
  site: ['site', 'standort', 'site_name', 'sitio', 'sede', 'locatie', 'vestiging', 'location'],
  category: ['category', 'kategorie', 'catégorie', 'categorie', 'categoría', 'categoria', 'type'],
  quantity: ['quantity', 'menge', 'quantité', 'cantidad', 'quantità', 'hoeveelheid', 'amount', 'value'],
  unit: ['unit', 'einheit', 'unité', 'unidad', 'unità', 'eenheid'],
  period_start: ['period_start', 'start', 'from', 'von', 'début', 'desde', 'dal', 'van', 'start_date'],
  period_end: ['period_end', 'end', 'to', 'bis', 'fin', 'hasta', 'al', 'tot', 'end_date'],
  quality: ['quality', 'qualität', 'qualité', 'calidad', 'qualità', 'kwaliteit', 'data_quality'],
  region: ['region', 'country', 'land', 'pays', 'país', 'paese'],
  notes: ['notes', 'notizen', 'remarques', 'notas', 'note', 'opmerkingen', 'comment'],
}

export function parseCsv(text: string) {
  const { data, meta } = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '\t'],
    transformHeader: (h) => h.trim(),
  })
  return { headers: meta.fields ?? [], rows: data }
}

export function guessMapping(headers: string[]): Mapping {
  const m: Mapping = {}
  for (const f of FIELDS) {
    const hit = headers.find((h) => SYNONYMS[f].includes(h.toLowerCase().replace(/\s+/g, '_')))
    if (hit) m[f] = hit
  }
  return m
}

/** ISO dates, or day-first dates as written in Europe (31.12.2026, 31/12/2026). */
export function parseDate(s: string): string | null {
  const v = s.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  const m = v.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/)
  if (!m) return null
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  const d = new Date(iso + 'T00:00:00Z')
  return d.toISOString().slice(0, 10) === iso ? iso : null
}

export type Decimal = 'auto' | ',' | '.'

export interface RowError {
  line: number // line in the file, counting the header as line 1
  fields: string[] // message keys
}

export interface ValidRow {
  line: number
  draft: ActivityDraft
  results: Result[]
  key: string
}

export interface Validation {
  valid: ValidRow[]
  errors: RowError[]
  duplicates: { line: number; reason: 'file' | 'existing' }[]
}

export const importKey = (a: Pick<ActivityDraft, 'site_id' | 'category' | 'quantity' | 'unit' | 'period_start' | 'period_end'>) =>
  [a.site_id, a.category, a.quantity, a.unit, a.period_start, a.period_end].join('|')

export function validateRows(
  rows: Record<string, string>[],
  mapping: Mapping,
  ctx: {
    sites: { id: string; name: string; country: string }[]
    lng: string
    decimal: Decimal
    factors: Factor[]
    conversions: Conversion[]
    existingKeys: Set<string>
  },
): Validation {
  const out: Validation = { valid: [], errors: [], duplicates: [] }
  const seen = new Set<string>()
  const cell = (r: Record<string, string>, f: FieldKey) => (mapping[f] ? (r[mapping[f]!] ?? '').trim() : '')
  const num = (s: string) =>
    ctx.decimal === 'auto' ? parseLocaleNumber(s, ctx.lng) : parseLocaleNumber(s, ctx.decimal === ',' ? 'de' : 'en')

  rows.forEach((r, i) => {
    const line = i + 2
    const fields: string[] = []
    const siteRaw = cell(r, 'site').toLowerCase()
    const site = ctx.sites.find((s) => s.id === siteRaw || s.name.toLowerCase() === siteRaw)
    if (!site) fields.push('site')
    const category = cell(r, 'category').toLowerCase()
    if (!CATEGORY_KEYS.includes(category as never)) fields.push('category')
    const quantity = num(cell(r, 'quantity'))
    if (quantity === null) fields.push('quantity')
    const start = parseDate(cell(r, 'period_start'))
    const end = parseDate(cell(r, 'period_end'))
    if (!start) fields.push('period_start')
    if (!end) fields.push('period_end')
    const quality = cell(r, 'quality').toLowerCase() || 'measured'
    if (!QUALITY.includes(quality as never)) fields.push('quality')
    if (fields.length) return void out.errors.push({ line, fields })

    const parsed = activitySchema.safeParse({
      site_id: site!.id,
      category,
      quantity,
      unit: cell(r, 'unit'),
      period_start: start,
      period_end: end,
      quality,
      region: cell(r, 'region').toUpperCase() || null,
      notes: cell(r, 'notes') || null,
    })
    if (!parsed.success) return void out.errors.push({ line, fields: [...new Set(parsed.error.issues.map((x) => String(x.path[0])))] })

    let results: Result[]
    try {
      results = resultsFor(parsed.data, site!.country, ctx.factors, ctx.conversions)
    } catch {
      return void out.errors.push({ line, fields: ['factor'] })
    }
    const key = importKey(parsed.data)
    if (ctx.existingKeys.has(key)) return void out.duplicates.push({ line, reason: 'existing' })
    if (seen.has(key)) return void out.duplicates.push({ line, reason: 'file' })
    seen.add(key)
    out.valid.push({ line, draft: parsed.data, results, key })
  })
  return out
}

export const TEMPLATE_CSV = [
  'site,category,quantity,unit,period_start,period_end,quality,region,notes',
  'Main office,electricity,1250.5,kWh,2026-01-01,2026-01-31,measured,,Example row: replace or delete',
  'Main office,hotel_nights,3,room-nights,2026-02-10,2026-02-13,calculated,FR,Example row: replace or delete',
].join('\n')
