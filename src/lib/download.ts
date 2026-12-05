import Papa from 'papaparse'

export function downloadBlob(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Leading =, +, - or @ would run as a formula in a spreadsheet; prefix such text cells.
const safe = (v: unknown) => (typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v)

export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  const clean = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, safe(v)])))
  downloadBlob(name, '﻿' + Papa.unparse(clean), 'text/csv;charset=utf-8')
}
