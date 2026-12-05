// Every key the code uses exists in English; every language has the same keys and placeholders.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CATEGORIES, CATEGORY_KEYS, QUALITY } from '@/engine'
import { FIELDS } from '@/import/csv'
import { SECTIONS } from '@/report/build'

type Tree = { [k: string]: string | string[] | Tree | Tree[] }
const load = (lng: string) => JSON.parse(readFileSync(join(__dirname, `${lng}.json`), 'utf8')) as Tree
const en = load('en')
const PLURAL = /_(zero|one|two|few|many|other)$/

function flatten(t: unknown, prefix = '', out = new Map<string, string>()) {
  if (typeof t === 'string') out.set(prefix, t)
  else if (Array.isArray(t)) t.forEach((v, i) => flatten(v, `${prefix}[${i}]`, out))
  else if (t && typeof t === 'object') for (const [k, v] of Object.entries(t)) flatten(v, prefix ? `${prefix}.${k}` : k, out)
  return out
}
const flatEn = flatten(en)
const has = (key: string) => [...flatEn.keys()].some((k) => k === key || k.replace(PLURAL, '') === key || k.startsWith(key + '.') || k.startsWith(key + '['))

const files: string[] = []
const walk = (d: string) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : /\.tsx?$/.test(f) && !f.includes('.test.') && files.push(join(d, f))))
walk(join(__dirname, '..'))

describe('translation keys', () => {
  it('has every literal key the code uses', () => {
    const missing: string[] = []
    for (const f of files) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/\bt\(\s*'([\w.]+)'/g)) if (!has(m[1])) missing.push(`${m[1]} (${f})`)
      // keys picked in a ternary: t(x ? 'a.b' : 'a.c')
      for (const m of src.matchAll(/\bt\([^()']*\?\s*'([\w.]+)'\s*:\s*'([\w.]+)'/g)) for (const k of [m[1], m[2]]) if (!has(k)) missing.push(`${k} (${f})`)
    }
    expect(missing).toEqual([])
  })

  it('has every key built from a list', () => {
    const units = new Set(Object.values(CATEGORIES).flatMap((c) => c.units as readonly string[]))
    const families: string[] = [
      ...CATEGORY_KEYS.map((c) => `categories.${c}`),
      ...[...units].map((u) => `units.${u}`),
      ...QUALITY.flatMap((q) => [`quality.${q}`, `quality.hint.${q}`]),
      ...FIELDS.map((f) => `app.import.fields.${f}`),
      ...[...FIELDS, 'factor'].map((f) => `app.import.problems.${f}`),
      ...SECTIONS.map((s) => `app.reports.section.${s}`),
      ...['1', '2', '3'].flatMap((s) => [`scopes.${s}`, `scopes.desc${s}`]),
      ...['location', 'market'].map((m) => `methods.${m}`),
      ...['region_fallback', 'market_fallback'].map((n) => `notes.${n}`),
      ...['planned', 'in_progress', 'done'].map((s) => `app.plan.statuses.${s}`),
      ...['active', 'expired', 'revoked'].map((s) => `app.reports.statuses.${s}`),
      ...['viewer', 'editor', 'owner'].map((r) => `app.settings.roles.${r}`),
      ...['system', 'light', 'dark'].map((r) => `app.settings.themes.${r}`),
      ...['insert', 'update', 'delete'].map((a) => `app.audit.${a}`),
      ...['file', 'existing'].map((a) => `app.import.dup.${a}`),
      ...['tooShort', 'weak', 'fair', 'good', 'strong'].map((s) => `auth.strength.${s}`),
      ...['necessary', 'preferences', 'analytics'].flatMap((c) => [`consent.categories.${c}.title`, `consent.categories.${c}.description`]),
      ...['months6', 'untilSignOut', 'untilChanged', 'session'].map((l) => `consent.lifetimes.${l}`),
      ...['consent', 'session', 'security', 'language', 'preferences', 'analytics'].map((p) => `consent.purposes.${p}`),
      ...['cookie', 'localStorage', 'sessionStorage'].map((k) => `cookiePolicy.kinds.${k}`),
      ...['what', 'factors', 'claims', 'methods', 'check', 'data', 'export', 'demo'].flatMap((k) => [`faq.items.${k}.q`, `faq.items.${k}.a`]),
      ...['cited', 'entry', 'import', 'dashboard', 'targets', 'report'].flatMap((k) => ['title', 'body', 'alt'].map((p) => `landing.features.${k}.${p}`)),
      ...['copied', 'trail', 'reproduce'].flatMap((k) => [`landing.why.${k}.title`, `landing.why.${k}.body`]),
      ...['add', 'see', 'send'].flatMap((k) => [`landing.how.${k}.title`, `landing.how.${k}.body`]),
      ...['single', 'growing', 'multi'].flatMap((k) => [`pricing.plans.${k}.name`, `pricing.plans.${k}.features`]),
      ...['privacy', 'terms', 'imprint'].flatMap((d) => [`legal.${d}.title`, `legal.${d}.sections`]),
    ]
    expect(families.filter((k) => !has(k))).toEqual([])
  })

  it('never claims certification or compliance', () => {
    const text = [...flatEn.values()].join('\n')
    // The only allowed uses ask the question or say what Footnote is NOT.
    for (const m of text.matchAll(/[^.\n]*\b(certified|compliant|science-based)\b[^.\n]*/gi)) expect(m[0]).toMatch(/\bnot\b|\bno\b|\?/i)
  })
})

const others = readdirSync(__dirname).filter((f) => /^[a-z]{2}\.json$/.test(f) && f !== 'en.json').map((f) => f.slice(0, 2))
const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',')
const base = (m: Map<string, string>) => new Set([...m.keys()].map((k) => k.replace(PLURAL, '')))

describe.each(others)('%s', (lng) => {
  const flat = flatten(load(lng))
  it('has the same keys as English', () => {
    const want = base(flatEn), got = base(flat)
    expect([...want].filter((k) => !got.has(k) && !/\[\d+\]$/.test(k))).toEqual([])
    expect([...got].filter((k) => !want.has(k) && !/\[\d+\]$/.test(k))).toEqual([])
  })
  it('keeps every placeholder', () => {
    const bad: string[] = []
    for (const [k, v] of flat) {
      const enKey = flatEn.has(k) ? k : [...flatEn.keys()].find((x) => x.replace(PLURAL, '') === k.replace(PLURAL, ''))
      if (enKey && !/\[\d+\]$/.test(k) && vars(v) !== vars(flatEn.get(enKey)!)) bad.push(k)
    }
    expect(bad).toEqual([])
  })
  it('keeps [PLACEHOLDERS] in the legal templates', () => {
    expect(JSON.stringify(load(lng).legal).match(/\[[A-Z ]{4,}\]/g)?.length ?? 0).toBeGreaterThan(5)
  })
})
