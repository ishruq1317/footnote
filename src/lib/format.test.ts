import { describe, expect, it } from 'vitest'
import { parseLocaleNumber } from './format'

describe('parseLocaleNumber', () => {
  it.each([
    ['1234.5', 'en', 1234.5],
    ['1,234.5', 'en', 1234.5],
    ['1,234', 'en', 1234],
    ['12,5', 'en', 12.5],
    ['1.234,5', 'de', 1234.5],
    ['1.234', 'de', 1234],
    ['12,5', 'de', 12.5],
    ['12.5', 'de', 12.5],
    ['0.5', 'de', 0.5],
    ['1 234,5', 'fr', 1234.5],
    ['1 234,5', 'fr', 1234.5],
    ['1.234.567,89', 'it', 1234567.89],
    ['3,75', 'nl', 3.75],
    ['abc', 'en', null],
    ['', 'en', null],
    ['1,2,3', 'en', null],
  ])('%s (%s) -> %s', (input, lng, expected) => {
    expect(parseLocaleNumber(input, lng)).toBe(expected)
  })
})
