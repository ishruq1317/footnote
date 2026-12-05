// Lists every translation key the code uses, with the interpolation values passed to it.
// Usage: node scripts/i18n-usage.mjs [prefix]   (dev aid for writing src/locales/en.json)
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const files = []
const walk = (d) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && files.push(join(d, f))))
walk('src')
const prefix = process.argv[2] ?? ''
const out = new Map()
for (const file of files) {
  const src = readFileSync(file, 'utf8')
  for (const m of src.matchAll(/\bt\(\s*(['`])([^'`]+)\1\s*(,\s*\{([^}]*)\})?/g)) {
    const key = m[2]
    if (!key.startsWith(prefix)) continue
    const vars = m[4] ? [...m[4].matchAll(/(\w+)\s*:/g)].map((x) => x[1]).filter((v) => !['returnObjects', 'defaultValue'].includes(v)) : []
    const e = out.get(key) ?? { vars: new Set(), files: new Set() }
    vars.forEach((v) => e.vars.add(v))
    e.files.add(file.replace(/^src[\\/]/, '').replace(/\\/g, '/').replace(/\.tsx?$/, ''))
    out.set(key, e)
  }
}
for (const [k, e] of [...out].sort()) console.log(`${k}${e.vars.size ? ' {' + [...e.vars].join(',') + '}' : ''}  ${[...e.files].join(',')}`)
