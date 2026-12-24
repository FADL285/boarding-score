import { describe, expect, it } from 'vitest'
import sources from '../data/sources.json'
import { assessAustralia, australiaRules, australiaSample } from '../lib/australia'
import { assessAustria, austriaRules, austriaSample } from '../lib/austria'
import { assessCanada, canadaRules, canadaSample } from '../lib/canada'
import { assessGermany, germanyRules, germanySample } from '../lib/germany'
import { promptParts, promptText } from '../lib/prompt'

const today = '2026-12-24'
const titles = { intro: 'INTRO', answers: 'ANSWERS', results: 'RESULTS', rules: 'RULES', sources: 'SOURCES', question: 'QUESTION' }
const birthDate = '1991-02-03'
const make = <A extends { age: number, birthDate: string | null }>(answers: A, assess: (answers: A) => Parameters<typeof promptParts<A>>[1][number], rules: object) =>
  promptText(titles, official => official ? 'Official' : 'Secondary', promptParts(answers, [assess(answers)], rules, sources, today))

describe('prepared prompt', () => {
  it.each([
    ['australia', () => make({ ...australiaSample, birthDate }, a => assessAustralia(a, { assessed: today, invitation: today, application: today }), australiaRules)],
    ['austria', () => make({ ...austriaSample, birthDate }, a => assessAustria(a, { assessed: today }), austriaRules)],
    ['canada', () => make({ ...canadaSample, birthDate }, a => assessCanada(a, { assessed: today }), canadaRules)],
    ['germany', () => make({ ...germanySample, birthDate }, a => assessGermany(a, { assessed: today }), germanyRules)]
  ])('holds the score, rules and sources for %s, and an age in place of the birth date', (_, build) => {
    const text = build()
    expect(text).toContain('"age":35')
    expect(text).toContain('"guaranteed":')
    expect(text).toContain('(Official)')
    // Neither the birth date nor a later birthday, which would give it away.
    expect(text).not.toMatch(/1991|birthDate|\d{4}-02-03/)
    expect(text.length).toBeLessThan(30_000)
  })

  it('gives each result the age it was calculated with', () => {
    const answers = { ...australiaSample, birthDate: '1993-12-20' }
    const on = (invitation: string) => assessAustralia(answers, { assessed: today, invitation, application: today })
    const parts = promptParts(answers, [on('2026-12-18'), on(today)], australiaRules, sources, today)
    expect(parts.results).toMatchObject([{ age: 32 }, { age: 33 }])
    expect(parts.answers).not.toHaveProperty('age')
  })
})
