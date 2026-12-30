import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import ar from '../i18n/locales/ar.json'
import en from '../i18n/locales/en.json'
import { guideIds } from '../lib/guides'

function keys(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'object' ? keys(child, `${prefix}${key}.`) : `${prefix}${key}`)
}

describe('translations', () => {
  it('have the same keys in both languages', () => {
    expect(keys(ar).sort()).toEqual(keys(en).sort())
  })

  it('have no dot inside a key, which vue-i18n would read as a path', () => {
    JSON.stringify(en, (key, value) => {
      expect(key).not.toContain('.')
      return value
    })
  })

  it('use Latin digits in Arabic', () => {
    expect(JSON.stringify(ar).replace(/[0-9]/g, '')).not.toMatch(/\p{Nd}/u)
  })

  it.each(Object.entries({ en, ar }))('keep page titles under 70 characters, the most Bing accepts: %s', (language, texts) => {
    const pages = Object.values<string | object>(texts).flatMap(section => typeof section === 'object' && 'title' in section && 'lead' in section ? [String(section.title)] : [])
    const articles = guideIds.map(id => /^# (.+)/.exec(readFileSync(new URL(`../content/guides/${language}/${id}.md`, import.meta.url), 'utf8'))![1]!)
    expect(pages).toContain(texts.home.title)
    for (const title of [...pages, ...articles]) expect(`${title} | Boarding Score`.length, title).toBeLessThan(70)
  })
})
