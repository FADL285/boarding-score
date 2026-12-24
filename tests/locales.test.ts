import { describe, expect, it } from 'vitest'
import ar from '../i18n/locales/ar.json'
import en from '../i18n/locales/en.json'

function keys(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'object' ? keys(child, `${prefix}${key}.`) : `${prefix}${key}`)
}

describe('translations', () => {
  it('have the same keys in both languages', () => {
    expect(keys(ar).sort()).toEqual(keys(en).sort())
  })

  it('use Latin digits in Arabic', () => {
    expect(JSON.stringify(ar).replace(/[0-9]/g, '')).not.toMatch(/\p{Nd}/u)
  })
})
