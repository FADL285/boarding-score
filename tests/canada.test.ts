import { describe, expect, it } from 'vitest'
import { assessCanada, canadaFunds, canadaSample, readCanadaAnswers } from '../lib/canada'
import type { Abilities, CanadaAnswers } from '../lib/canada'
import type { Check, PointsScore } from '../lib/types'

const today = { assessed: '2026-12-23' }
const each = (level: number): Abilities => [level, level, level, level]
const assess = (answers: Partial<CanadaAnswers>, dates = today) => assessCanada({ ...canadaSample, ...answers }, dates)
const total = (answers: Partial<CanadaAnswers>): number => assess(answers).score.guaranteed
const points = (answers: Partial<CanadaAnswers>, id: string): number | undefined => assess(answers).score.factors.find(factor => factor.id === id)?.points
const program = (answers: Partial<CanadaAnswers>, id: string) => {
  const { eligibility } = assess(answers)
  return ('checks' in eligibility ? eligibility.checks : []).find(check => check.id === id) as Check & { checks: Check[], score?: PointsScore }
}
const outcome = (answers: Partial<CanadaAnswers>, id: string, check: string) => program(answers, id).checks.find(item => item.id === check)?.outcome

describe('reference profiles from the original kit', () => {
  const base = { spouse: 'accompanying', age: 26, education: 'bachelor', foreignYears: 7, spouseEducation: 'bachelor' } as const
  const french = { secondTested: true, second: each(7) }
  it.each([
    ['CA-1', { first: each(8), spouseLanguage: each(7) }, 358],
    ['CA-2', { first: each(8), spouseLanguage: each(9) }, 366],
    ['CA-3', { first: each(9), spouseLanguage: each(7) }, 423],
    ['CA-4', { first: each(9), spouseLanguage: each(9) }, 431],
    ['CA-5', { first: each(10), spouseLanguage: each(7) }, 435],
    ['CA-6', { first: each(10), spouseLanguage: each(9) }, 443],
    ['CA-7', { first: each(9), spouseLanguage: each(7), ...french }, 485],
    ['CA-8', { first: each(9), spouseLanguage: each(9), ...french }, 493],
    ['CA-9', { first: each(9), spouseLanguage: each(7), jobOffer: '150' }, 493],
    ['CA-10', { first: each(10), spouseLanguage: each(9), jobOffer: '150' }, 513],
    ['CA-11', { first: each(9), spouseLanguage: each(7), jobOffer: '130' }, 473],
    ['CA-12', { first: each(9), spouseLanguage: each(7), nomination: true }, 1023]
  ] as [string, Partial<CanadaAnswers>, number][])('%s', (_, answers, expected) => expect(total({ ...base, ...answers })).toBe(expected))
})

describe('ranking score', () => {
  const highest: Partial<CanadaAnswers> = {
    age: 29, education: 'doctorate', first: each(10), secondTested: true, second: each(10), canadianYears: 5, highWageWork: '200',
    foreignYears: 3, nomination: true, sibling: true, canadianStudy: 'three_years', certificate: true, spouseEducation: 'doctorate', spouseLanguage: each(9), spouseCanadianYears: 5
  }
  it('stops at the published section limits', () => {
    expect(total(highest)).toBe(570 + 100 + 600)
    expect(assess({}).score.maximum).toBe(570 + 100 + 600)
    expect(total({ ...highest, spouse: 'accompanying' })).toBe(530 + 40 + 100 + 600)
  })

  it('scores a spouse who stays behind or is Canadian as no spouse', () => {
    const alone = total({})
    expect(total({ spouse: 'staying' })).toBe(alone)
    expect(total({ spouse: 'canadian' })).toBe(alone)
    expect(total({ spouse: 'accompanying' })).not.toBe(alone)
  })

  it.each([[17, 0], [18, 99], [19, 105], [20, 110], [29, 110], [30, 105], [40, 50], [44, 6], [45, 0]])('age %i gives %i', (age, expected) => {
    expect(points({ age }, 'age')).toBe(expected)
  })

  it.each([[3, 0], [4, 6], [5, 6], [6, 9], [7, 17], [8, 23], [9, 31], [10, 34]])('CLB %i gives %i in each ability', (clb, expected) => {
    expect(points({ first: each(clb) }, 'first_language')).toBe(expected * 4)
  })

  it('counts Canadian work or a job offer, whichever is higher', () => {
    expect(points({ canadianYears: 1, highWageWork: '130', jobOffer: '130' }, 'labour_market')).toBe(60)
    expect(points({ canadianYears: 1, highWageWork: '130', jobOffer: '200' }, 'labour_market')).toBe(100)
    expect(points({ canadianYears: 0, highWageWork: '200' }, 'labour_market')).toBe(0)
    expect(points({ jobOffer: 'other' }, 'labour_market')).toBe(0)
  })

  it('lets one weak ability decide the combinations', () => {
    expect(points({ first: each(9), foreignYears: 3 }, 'transferability')).toBe(75)
    expect(points({ first: [9, 9, 9, 8], foreignYears: 3 }, 'transferability')).toBe(38)
    expect(points({ first: [9, 9, 9, 6], foreignYears: 3 }, 'transferability')).toBe(0)
    expect(points({ first: each(5), certificate: true }, 'transferability')).toBe(25)
    expect(points({ first: each(9), education: 'master', foreignYears: 3, certificate: true }, 'transferability')).toBe(100)
  })

  it.each([
    [{ language: 'french', first: each(7) }, 25],
    [{ language: 'french', first: each(7), secondTested: true, second: each(4) }, 25],
    [{ language: 'french', first: each(7), secondTested: true, second: each(5) }, 50],
    [{ secondTested: true, second: each(7) }, 50],
    [{ secondTested: true, second: [7, 7, 7, 6] }, 0],
    [{ secondTested: false, second: each(7) }, 0]
  ] as [Partial<CanadaAnswers>, number][])('French in %o adds %i', (answers, expected) => expect(points(answers, 'additional')).toBe(expected))
})

describe('programs', () => {
  const ready = { outsideQuebec: 'yes', resultsValid: 'yes', admissible: 'yes', savings: 20_000 } as const
  const worker = { ...ready, assessed: 'yes', continuousYear: 'yes' } as const

  it('gives a short Canadian graduate degree full ranking points but no grid points', () => {
    expect(total({ canadianStudy: 'graduate' }) - total({})).toBe(30)
    expect(program({ canadianStudy: 'graduate' }, 'worker').score?.factors.at(-1)).toMatchObject({ points: 0 })
    expect(program({ canadianStudy: 'three_years' }, 'worker').score?.factors.at(-1)).toMatchObject({ points: 5 })
  })

  it('scores the worker grid on its own', () => {
    // 20 language, 21 education, 13 work, 12 age
    expect(program({}, 'worker').score).toMatchObject({ guaranteed: 66, reached: 'not_met' })
    expect(program({ first: [9, 8, 8, 8] }, 'worker').score).toMatchObject({ guaranteed: 67, reached: 'met' })
    expect(program({ jobOffer: 'other' }, 'worker').score?.guaranteed).toBe(66 + 10 + 5)
    expect(program({ canadianYears: 1, relatives: true, canadianStudy: 'two_years' }, 'worker').score?.factors.at(-1)).toMatchObject({ raw: 20, points: 10 })
  })

  it.each([[35, 12], [36, 11], [46, 1], [47, 0]])('gives age %i %i points on the worker grid', (age, expected) => {
    expect(program({ age }, 'worker').score?.factors.find(factor => factor.id === 'grid_age')?.points).toBe(expected)
  })

  it('needs one program only', () => {
    expect(assess({ ...worker, first: each(9) }).outcome).toBe('met')
    expect(assess({ ...worker, first: each(8) }).outcome).toBe('not_met')
    expect(assess({ ...worker, first: each(9), outsideQuebec: 'unknown' }).outcome).toBe('unknown')
    expect(assess({ ...worker, first: each(9), outsideQuebec: 'no' }).outcome).toBe('not_met')
  })

  it('sets the experience class language by job level and never asks for funds', () => {
    const working = { ...ready, savings: 0, first: each(5), canadianYears: 1, canadianRecent: 'yes' } as const
    expect(program({ ...working, canadianTeer: '2-3' }, 'experience').outcome).toBe('met')
    expect(program({ ...working, canadianTeer: '0-1' }, 'experience').outcome).toBe('not_met')
    expect(outcome({ canadianYears: 0, canadianRecent: 'yes' }, 'experience', 'experience_year')).toBe('not_met')
  })

  it('accepts a trade certificate or an offer in the trade', () => {
    const trade = { ...ready, tradeWork: 'yes', first: [5, 5, 4, 4] as Abilities, education: 'none' } as const
    expect(program({ ...trade, certificate: true }, 'trades').outcome).toBe('met')
    expect(program({ ...trade, jobOffer: 'other', tradeOffer: 'yes' }, 'trades').outcome).toBe('met')
    expect(program({ ...trade, jobOffer: 'other' }, 'trades').outcome).toBe('unknown')
    expect(program(trade, 'trades').outcome).toBe('not_met')
    expect(program({ ...trade, certificate: true, first: [5, 4, 4, 4] }, 'trades').outcome).toBe('not_met')
  })
})

describe('proof of funds', () => {
  it.each([[1, 15263], [2, 19001], [7, 40392], [8, 44504], [9, 48616]])('a family of %i needs %i', (familySize, amount) => {
    expect(canadaFunds({ ...canadaSample, familySize }).amount).toBe(amount)
  })

  it('counts a spouse who stays behind', () => {
    expect(canadaFunds({ ...canadaSample, familySize: 1, spouse: 'staying' })).toEqual({ size: 2, amount: 19001 })
  })

  it('needs both a right to work in Canada and a job offer for the exemption', () => {
    expect(outcome({}, 'worker', 'funds')).toBe('unknown')
    expect(outcome({ savings: 15262 }, 'worker', 'funds')).toBe('not_met')
    expect(outcome({ savings: 15263 }, 'worker', 'funds')).toBe('met')
    expect(outcome({ canWorkInCanada: true }, 'worker', 'funds')).toBe('unknown')
    expect(outcome({ canWorkInCanada: true, jobOffer: 'other' }, 'worker', 'funds')).toBe('not_applicable')
  })
})

describe('changes over time', () => {
  it('reports the next birthday for the ranking and the worker grid', () => {
    expect(assess({ birthDate: '1996-03-01' }).ageChanges.items).toMatchObject([{ affects: 'score', date: '2027-03-01', age: 31, delta: -6 }])
    expect(assess({ age: 35 }).ageChanges.items).toMatchObject([{ affects: 'score', age: 36, delta: -5 }, { affects: 'grid', age: 36, delta: -1 }])
  })

  it('refuses dates before the rules it holds', () => {
    expect(() => assess({}, { assessed: '2026-11-02' })).toThrow('no_rules')
    expect(() => assess({ birthDate: '2027-01-01' })).toThrow('order')
  })

  it('suggests changes with their full effect, never a spouse or a relative', () => {
    const changes = Object.fromEntries(assess({}).suggestions.map(({ change, params, delta }) => [`${change}${params.clb ?? params.years ?? ''}`, delta]))
    expect(changes).toMatchObject({ nomination: 600, first_language9: 32 + 12 + 25, job_offer: 50, second_french7: 12 + 50 })
    expect(Object.keys(changes).join()).not.toMatch(/sibling|relative/)
  })
})

describe('family in Canada', () => {
  const grid = (answers: Partial<CanadaAnswers>) =>
    program(answers, 'worker').score!.factors.find(factor => factor.id === 'grid_adaptability')!.children.find(factor => factor.id === 'adapt_relatives')!.points

  it.each([['sibling', 'spouseSibling', 15], ['relatives', 'spouseRelatives', 0]] as const)('counts the %s of a spouse only while the spouse is coming', (own, spouses, bonus) => {
    const gain = (answers: Partial<CanadaAnswers>) => total({ ...answers, [spouses]: true }) - total(answers)
    expect([gain({ spouse: 'accompanying' }), grid({ spouse: 'accompanying', [spouses]: true })]).toEqual([bonus, 5])
    expect([gain({ spouse: 'staying' }), grid({ spouse: 'staying', [spouses]: true })]).toEqual([0, 0])
    expect(grid({ spouse: 'staying', [own]: true })).toBe(5)
  })
})

describe('stored answers', () => {
  it('keeps valid answers and drops anything else', () => {
    expect(readCanadaAnswers({ first: [9, 9, 9, 11], second: [7, 7, 7], spouseLanguage: each(9), savings: -1, jobOffer: '150', known: 'yes', admissible: 'maybe' }))
      .toEqual({ ...canadaSample, spouseLanguage: each(9), jobOffer: '150' })
  })
})
