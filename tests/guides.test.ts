import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import sources from '../data/sources.json'
import { fillGuide, guideIds, guides, splitGuide } from '../lib/guides'

const read = (language: string, id: string): string => readFileSync(new URL(`../content/guides/${language}/${id}.md`, import.meta.url), 'utf8')
const names = (text: string): string[] => [...new Set(text.match(/\{\w+\}/g))].sort()
const shape = (text: string): string[] => text.split('\n').map(line => /^(#+|-|\d\.)/.exec(line)?.[0] ?? '').filter(Boolean)

describe.each(guideIds)('guide: %s', (id) => {
  it('says the same in both languages, and uses every value it is given', () => {
    const [en, ar] = [read('en', id), read('ar', id)]
    expect(names(ar)).toEqual(names(en))
    expect(shape(ar)).toEqual(shape(en))
    expect(names(en)).toEqual(Object.keys(guides[id].values).map(name => `{${name}}`).sort())
  })

  it.each(['en', 'ar'] as const)('writes no rule number by hand, and leaves no name unfilled: %s', (language) => {
    const text = read(language, id)
    const byHand = text.replace(/^\d\. /gm, '').replace(/\{\w+\}/g, '').replace(/\b(189|190|491|[ABC][12])\b|(Form|النموذج) \d+a?|(TEER|level|المهارة|المستوى) \d( (or|أو) \d)?/g, '')
    expect(byHand.match(/.*\d.*/g)).toBeNull()
    const { title, lead, body } = splitGuide(fillGuide(text, id, language))
    for (const part of [title, lead, body]) expect(part).toMatch(/^(?![{}])[^{}]+$/)
  })

  it('names known sources', () => {
    const known = sources.map(source => source.id)
    for (const { sources: used } of guides[id].sources) for (const source of used) expect(known).toContain(source)
  })
})

describe('guide text', () => {
  it('writes an unpublished value as not confirmed, and a date in the language of the page', () => {
    expect(fillGuide('{new_pass_mark}, {new_from}', 'australia', 'en')).toBe('Not confirmed, 1 July 2027')
    expect(fillGuide('{new_pass_mark}, {new_from}', 'australia', 'ar')).toBe('غير مؤكد, 1 يوليو 2027')
  })

  it('refuses a name that has no value', () => {
    expect(() => fillGuide('{nothing}', 'canada', 'en')).toThrow('nothing')
  })
})
