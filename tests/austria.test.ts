import { describe, expect, it } from 'vitest'
import { assessAustria, austriaSample, readAustriaAnswers } from '../lib/austria'
import type { AustriaAnswers } from '../lib/austria'

const assess = (answers: Partial<AustriaAnswers>) => assessAustria({ ...austriaSample, ...answers }, { assessed: '2026-12-23' })
const total = (answers: Partial<AustriaAnswers>): number => assess(answers).score.guaranteed
const points = (answers: Partial<AustriaAnswers>, id: string) => assess(answers).score.factors.find(factor => factor.id === id)?.points

describe('Austria points', () => {
  it.each([[15, 75], [8, 68], [10, 70]])('reference profile with %i half-years gives %i', (halfYears, expected) => {
    expect(total({ degree: 'mint', halfYears, language: 'a2', age: 26 })).toBe(expected)
  })

  it('gives the official example 72 points', () => {
    expect(total({ degree: 'mint', halfYears: 12, language: 'a2', age: 30 })).toBe(72)
  })

  it('stops at each section limit and at 100', () => {
    const highest: Partial<AustriaAnswers> = { degree: 'doctorate', salary: '70', research: true, awards: true, halfYears: 40, workInAustria: true, language: 'a2', french: true, spanish: true, bosnian: true, studies: 'completed' }
    expect(assess(highest).score.factors.map(factor => factor.points)).toEqual([40, 20, 10, 20, 10])
    expect(total(highest)).toBe(assess({}).score.maximum)
  })

  it.each([[34, 20], [35, 15], [39, 15], [40, 10], [44, 10], [45, 0]])('age %i gives %i', (age, expected) => {
    expect(points({ age }, 'age')).toBe(expected)
  })

  it.each([['none', 0], ['50', 20], ['60', 25], ['70', 30]] as const)('salary band %s gives %i', (salary, expected) => {
    expect(points({ degree: 'none', salary }, 'qualifications')).toBe(expected)
  })

  it('adds six months in Austria and says so', () => {
    expect(points({ halfYears: 4, workInAustria: true }, 'work')).toBe(14)
    expect(assess({ workInAustria: true }).assumptions).toContainEqual({ id: 'work_austria_added' })
  })

  it('asks for different conditions on each route', () => {
    const ready: Partial<AustriaAnswers> = { degree: 'mint' }
    expect(assess(ready).outcome).toBe('unknown')
    expect(assess({ ...ready, offer: 'yes', pay: 'yes', general: 'yes' }).outcome).toBe('met')
    expect(assess({ ...ready, route: 'visa', offer: 'no', accommodation: 'yes', insurance: 'yes', livingCosts: 'yes' }).outcome).toBe('met')
    expect(assess({ ...ready, offer: 'no' }).outcome).toBe('not_met')
    expect(assess({ halfYears: 9 }).outcome).toBe('not_met')
  })

  it('dates the next age change', () => {
    expect(assess({ birthDate: '1992-02-29' }).ageChanges.items).toMatchObject([{ age: 35, date: '2027-03-01', delta: -5 }])
    expect(assess({ age: 45 }).ageChanges.state).toBe('none')
  })

  it('drops damaged stored answers', () => {
    expect(readAustriaAnswers({ halfYears: 41, degree: 'phd', salary: '60' })).toEqual({ ...austriaSample, salary: '60' })
  })
})
