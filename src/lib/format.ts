// Locale formatting. Values are stored at full precision; these round for display only.

export const fmtNumber = (n: number, lng: string, digits = 0) =>
  new Intl.NumberFormat(lng, { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(n)

/** Emissions in tonnes, with sensible precision. */
export const fmtTonnes = (kg: number, lng: string) => {
  const t = kg / 1000
  return fmtNumber(t, lng, Math.abs(t) < 10 ? 2 : Math.abs(t) < 1000 ? 1 : 0)
}

export const fmtKg = (kg: number, lng: string) => fmtNumber(kg, lng, Math.abs(kg) < 10 ? 3 : Math.abs(kg) < 1000 ? 2 : 0)

export const fmtPercent = (share: number, lng: string, digits = 0) =>
  new Intl.NumberFormat(lng, { style: 'percent', maximumFractionDigits: digits }).format(share)

export const fmtMoney = (n: number, currency: string, lng: string) =>
  new Intl.NumberFormat(lng, { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)

export const fmtDate = (iso: string, lng: string) =>
  new Intl.DateTimeFormat(lng, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(iso.length === 10 ? iso + 'T00:00:00Z' : iso))

export const fmtMonth = (ym: string, lng: string, style: 'short' | 'long' = 'short') =>
  new Intl.DateTimeFormat(lng, { month: style, timeZone: 'UTC' }).format(new Date(ym + '-01T00:00:00Z'))

export function separators(lng: string) {
  const parts = new Intl.NumberFormat(lng).formatToParts(12345.6)
  return {
    group: parts.find((p) => p.type === 'group')?.value ?? ',',
    decimal: parts.find((p) => p.type === 'decimal')?.value ?? '.',
  }
}

/**
 * Parses a number typed in the user's locale: "1.234,5" in German, "1,234.5" in English,
 * "1 234,5" in French. A lone separator that cannot be a thousands group is read as the decimal mark,
 * so "12,5" and "12.5" both work everywhere. Returns null when it is not a number.
 */
export function parseLocaleNumber(input: string, lng: string): number | null {
  let s = input.trim().replace(/[\s  ']/g, '')
  if (!s) return null
  const { decimal } = separators(lng)
  const other = decimal === ',' ? '.' : ','
  const hasDec = s.includes(decimal)
  const hasOther = s.includes(other)
  if (hasDec && hasOther) {
    // Both present: whichever comes last is the decimal mark.
    const dec = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.'
    s = s.split(dec === ',' ? '.' : ',').join('').replace(dec, '.')
  } else if (hasOther) {
    // Only the locale's group mark: groups of exactly three digits mean thousands, otherwise a decimal.
    s = /^-?\d{1,3}(\D\d{3})+$/.test(s) && s.split(other).length > 1 && !/^-?0\D/.test(s) ? s.split(other).join('') : s.replace(other, '.')
  } else if (hasDec) {
    s = s.replace(decimal, '.')
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null
  return Number(s)
}
