// Generates the brand files: outlined logo SVGs (no font needed to display them), app icons and
// share images. Run: node scripts/brand.mjs   (needs Playwright's Chromium for the PNGs)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import opentype from 'opentype.js'
import { chromium } from '@playwright/test'

const C = { paper: '#FAF7F2', ink: '#1B1B18', pine: '#1F5C4D', ochre: '#C98A1B', stone: '#6B6A63', rule: '#E4DFD5' }
const serifFile = 'node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff'
const buf = readFileSync(serifFile)
const serif = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
const r = (n) => Math.round(n * 100) / 100
// Glyph by glyph with kerning: opentype.js cannot run every shaping feature in this font.
function textPath(str, x, y, size) {
  const scale = size / serif.unitsPerEm
  const parts = []
  let prev = null
  for (const ch of str) {
    const g = serif.charToGlyph(ch)
    if (prev) x += serif.getKerningValue(prev, g) * scale
    parts.push(g.getPath(x, y, size))
    x += g.advanceWidth * scale
    prev = g
  }
  // Path.extend() corrupts repeated glyphs in opentype.js 2.0, so join the path data instead.
  const boxes = parts.map((q) => q.getBoundingBox())
  const box = { x1: Math.min(...boxes.map((b) => b.x1)), y1: Math.min(...boxes.map((b) => b.y1)), x2: Math.max(...boxes.map((b) => b.x2)), y2: Math.max(...boxes.map((b) => b.y2)) }
  const f = (n) => String(r(n))
  const d = parts.flatMap((q) => q.commands).map((c) => c.type === 'Z' ? 'Z' : c.type === 'Q' ? `Q${f(c.x1)} ${f(c.y1)} ${f(c.x)} ${f(c.y)}` : c.type === 'C' ? `C${f(c.x1)} ${f(c.y1)} ${f(c.x2)} ${f(c.y2)} ${f(c.x)} ${f(c.y)}` : `${c.type}${f(c.x)} ${f(c.y)}`).join('')
  return { getBoundingBox: () => box, toPathData: () => d }
}

// Wordmark: "Footnote" with a superscript 1, like a footnote marker.
function wordmark() {
  const size = 100
  const word = textPath('Footnote', 0, size, size)
  const wb = word.getBoundingBox()
  const one = textPath('1', wb.x2 + 4, size * 0.62, size * 0.5)
  const ob = one.getBoundingBox()
  const x0 = Math.min(wb.x1, ob.x1), y0 = Math.min(wb.y1, ob.y1), x1 = Math.max(wb.x2, ob.x2), y1 = Math.max(wb.y2, ob.y2)
  const pad = 4
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(x0 - pad)} ${r(y0 - pad)} ${r(x1 - x0 + 2 * pad)} ${r(y1 - y0 + 2 * pad)}" role="img" aria-label="Footnote">
  <path fill="${C.ink}" d="${word.toPathData()}"/>
  <path fill="${C.ochre}" d="${one.toPathData()}"/>
</svg>
`
}

// Mark: the footnote 1 in ochre on a pine rounded square.
function mark() {
  const one = textPath('1', 0, 0, 26)
  const b = one.getBoundingBox()
  const dx = 16 - (b.x1 + b.x2) / 2, dy = 16 - (b.y1 + b.y2) / 2
  const centred = textPath('1', dx, dy, 26)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="${C.pine}"/>
  <path fill="${C.ochre}" d="${centred.toPathData()}"/>
</svg>
`
}

mkdirSync('public', { recursive: true })
mkdirSync('docs', { recursive: true })
mkdirSync('.cache/brand', { recursive: true })
writeFileSync('public/logo.svg', wordmark())
writeFileSync('public/favicon.svg', mark())

const fontUrl = (f) => pathToFileURL(resolve('node_modules', f)).href
const fontCss = `
@font-face { font-family: 'Serif'; src: url('${fontUrl('@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2')}'); }
@font-face { font-family: 'Sans'; src: url('${fontUrl('@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2')}'); font-weight: 100 900; }
* { margin: 0; box-sizing: border-box; }
body { background: ${C.paper}; color: ${C.ink}; font-family: 'Sans', sans-serif; }`

const share = (w, h) => `<!doctype html><html><head><style>${fontCss}
.wrap { width: ${w}px; height: ${h}px; padding: ${h * 0.11}px ${w * 0.075}px; display: flex; flex-direction: column; justify-content: space-between; border-bottom: 10px solid ${C.pine}; }
.logo { height: ${h * 0.085}px; align-self: flex-start; }
h1 { font-family: 'Serif'; font-weight: 400; font-size: ${h * 0.155}px; line-height: 1.02; letter-spacing: -0.01em; max-width: 85%; }
h1 sup { font-family: 'Sans'; font-weight: 600; font-size: 0.4em; color: ${C.ochre}; vertical-align: super; }
.formula { font-size: ${h * 0.042}px; color: ${C.stone}; border-top: 1px solid ${C.rule}; padding-top: ${h * 0.035}px; display: flex; justify-content: space-between; }
.formula b { color: ${C.ink}; font-weight: 500; }
</style></head><body><div class="wrap">
<img class="logo" src="${pathToFileURL(resolve('public/logo.svg')).href}" alt="">
<h1>Carbon accounting where every number cites its source<sup>1</sup></h1>
<div class="formula"><span><sup style="color:${C.ochre};font-weight:600">1</sup> <b>quantity × factor = result</b> &nbsp;(source, year, version)</span><span>Scope 1 · 2 · 3</span></div>
</div></body></html>`

const icon = (size, padding) => `<!doctype html><html><head><style>${fontCss} body{background:transparent}</style></head><body>
<img src="${pathToFileURL(resolve('public/favicon.svg')).href}" style="width:${size - 2 * padding}px;height:${size - 2 * padding}px;margin:${padding}px;display:block"></body></html>`

const browser = await chromium.launch()
async function shot(html, w, h, out, transparent = false) {
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  // A file page, so the file:// fonts and images it references are allowed to load.
  const file = resolve('.cache', 'brand', out.replace(/[/]/g, '_') + '.html')
  writeFileSync(file, html)
  await page.goto(pathToFileURL(file).href, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: out, omitBackground: transparent })
  await page.close()
}
await shot(share(1200, 630), 1200, 630, 'public/og.png')
await shot(share(1280, 640), 1280, 640, 'docs/social-preview.png')
await shot(icon(180, 0), 180, 180, 'public/apple-touch-icon.png')
await shot(icon(192, 0), 192, 192, 'public/icon-192.png', true)
await shot(icon(512, 0), 512, 512, 'public/icon-512.png', true)
await browser.close()
console.log('Wrote public/logo.svg, favicon.svg, og.png, icons and docs/social-preview.png')
