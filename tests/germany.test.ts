import { describe, expect, it } from 'vitest'
import { assessGermany, germanySample, readGermanyAnswers } from '../lib/germany'
import type { GermanyAnswers } from '../lib/germany'
import type { PointsScore } from '../lib/types'

const assess = (answers: Partial<GermanyAnswers>, assessed = '2026-12-23') => assessGermany({ ...germanySample, ...answers }, { assessed })
const score = (answers: Partial<GermanyAnswers>) => assess(answers).score as PointsScore
const points = (answers: Partial<GermanyAnswers>, id: string) => score(answers).factors.find(factor => factor.id === id)?.points
const reasons = (answers: Partial<GermanyAnswers>, assessed?: string) => {
  const { eligibility } = assess(answers, assessed)
  return 'checks' in eligibility ? eligibility.checks.map(check => 'reason' in check ? check.reason.id : '') : []
}

describe('Germany Opportunity Card points', () => {
  const base = { age: 26, german: 'none', experience: 'five' } as const
  it.each([
    [{ ...base, shortage: 'yes' }, 6],
    [{ ...base, shortage: 'no' }, 5],
    [{ ...base, shortage: 'yes', english: 'c1' }, 7]
  ] as [Partial<GermanyAnswers>, number][])('reference profile %o gives %i', (answers, expected) => {
    expect(score(answers).guaranteed).toBe(expected)
  })

  it.each([[35, 2], [36, 1], [40, 1], [41, 0]])('age %i gives %i', (age, expected) => expect(points({ age }, 'age')).toBe(expected))
  it.each([['none', 0], ['a1', 0], ['a2', 1], ['b1', 2], ['b2', 3]] as const)('German %s gives %i', (german, expected) => expect(points({ german }, 'german')).toBe(expected))
  it.each([['none', 0], ['two', 2], ['five', 3]] as const)('experience %s gives %i', (experience, expected) => expect(points({ experience }, 'experience')).toBe(expected))

  it('keeps an open answer out of the score but shows what it could add', () => {
    expect(score({ ...base, shortage: 'unknown' })).toMatchObject({ guaranteed: 5, possible: 6, reached: 'unknown' })
  })

  it('needs no points for a recognised qualification', () => {
    const result = assess({ qualification: 'recognised', german: 'none', english: 'below', age: 60, livingCosts: 'yes' })
    expect(result.score).toEqual({ mode: 'not_needed' })
    expect(result.outcome).toBe('met')
    expect(result.suggestions).toEqual([])
    expect(assess({ qualification: 'recognised', livingCosts: 'no' }).outcome).toBe('not_met')
  })

  it('asks for a qualification and German A1 or English B2', () => {
    const ready = { ...base, shortage: 'yes', livingCosts: 'yes' } as const
    expect(assess(ready).outcome).toBe('met')
    expect(assess({ ...ready, english: 'below' }).outcome).toBe('not_met')
    expect(assess({ ...ready, english: 'below', german: 'a1' }).outcome).toBe('met')
    expect(assess({ ...ready, qualification: 'none' }).outcome).toBe('not_met')
    expect(assess({ ...ready, qualification: 'partial' }).outcome).toBe('met')
    expect(assess({ ...ready, location: 'other' }).outcome).toBe('not_met')
    expect(assess({ ...ready, location: 'permit' }).outcome).toBe('met')
  })

  it('never reuses the 2026 living costs for a year without a confirmed amount', () => {
    expect(reasons({})).toContain('living_costs.unknown')
    expect(reasons({}, '2027-01-01')).toContain('living_costs_unconfirmed.unknown')
    expect(reasons({}, '2028-01-01')).toContain('living_costs_unconfirmed.unknown')
  })

  it('flags the ages whose treatment is not confirmed', () => {
    for (const age of [35, 40]) expect(assess({ age }).assumptions).toContainEqual({ id: 'age_boundary', params: { age } })
    expect(assess({ age: 36 }).assumptions.map(item => item.id)).not.toContain('age_boundary')
  })

  it('dates the next age change', () => {
    expect(assess({ birthDate: '1991-05-10' }).ageChanges.items).toMatchObject([{ age: 36, date: '2027-05-10', delta: -1 }])
  })

  it('drops damaged stored answers', () => {
    expect(readGermanyAnswers({ german: 'c2', english: 'c1', spouse: 'yes' })).toEqual({ ...germanySample, english: 'c1' })
  })
})
