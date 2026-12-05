// Countries offered for companies and sites: the EU, the UK and EFTA.
export const COUNTRIES = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'NO', 'CH', 'IS'] as const

export const countryName = (code: string, lng: string) => new Intl.DisplayNames([lng], { type: 'region' }).of(code) ?? code

export const sortedCountries = (lng: string) =>
  [...COUNTRIES].map((c) => ({ code: c, name: countryName(c, lng) })).sort((a, b) => a.name.localeCompare(b.name, lng))

export const CURRENCIES = ['EUR', 'GBP', 'CHF', 'SEK', 'DKK', 'NOK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'ISK'] as const
