import data from '../data/germany.json'
import { DatesRefused, addUp, ageOn, all, asked, best, birthday, check, factor, isDate, known, reaches, readAnswers, when } from './core'
import type { Known } from './core'
import type { GermanyRules } from './schemas'
import type { Assessment, Check, Message, PointsScore, Suggestion } from './types'

export const germanyRules = data as GermanyRules

export const germanyOptions = {
  qualification: ['recognised', 'partial', 'degree', 'vocational', 'chamber', 'none'],
  german: ['none', 'a1', 'a2', 'b1', 'b2'],
  english: ['below', 'b2', 'c1'],
  experience: ['none', 'two', 'five'],
  location: ['abroad', 'permit', 'other'],
  known
} as const

type Options = typeof germanyOptions

export type GermanyAnswers = {
  /** `recognised` is German or fully recognised, and needs no points. */
  qualification: Options['qualification'][number]
  age: number
  birthDate: string | null
  german: Options['german'][number]
  english: Options['english'][number]
  /** `two` in the last five years, `five` in the last seven. */
  experience: Options['experience'][number]
  shortage: Known
  stay: boolean
  spouse: boolean
  livingCosts: Known
  /** `permit` is a German residence title for study, training or work. */
  location: Options['location'][number]
}

export const germanySample: GermanyAnswers = {
  qualification: 'degree',
  age: 30,
  birthDate: null,
  german: 'a1',
  english: 'b2',
  experience: 'two',
  shortage: 'unknown',
  stay: false,
  spouse: false,
  livingCosts: 'unknown',
  location: 'abroad'
}

export const germanyAnswerRules = {
  options: { ...germanyOptions, shortage: known, livingCosts: known },
  ranges: { age: [18, 60] }
} as const

export function readGermanyAnswers(stored: unknown): GermanyAnswers {
  return readAnswers(germanySample, germanyAnswerRules, stored)
}

const agePoints = (age: number): number => germanyRules.points.age.find(row => age <= row.max)?.points ?? 0

function scoreFor(answers: GermanyAnswers, age: number): PointsScore {
  const { sources, points } = germanyRules
  const make = (id: string, value: number) => factor(id, sources, value)
  const shortage = answers.shortage === 'yes' ? points.shortage : 0
  const bounds = addUp([
    make('partial_recognition', answers.qualification === 'partial' ? points.partialRecognition : 0),
    make('german', best(points.german.filter(row => row.level === answers.german))),
    make('english', answers.english === 'c1' ? points.englishC1 : 0),
    make('experience', best(points.experience.filter(row => row.level === answers.experience))),
    factor('shortage', sources, shortage, answers.shortage === 'unknown' ? { possible: points.shortage, unresolved: [{ kind: 'answer', id: 'shortage' }] } : {}),
    make('age', agePoints(age)),
    make('stay', answers.stay ? points.stay : 0),
    make('spouse', answers.spouse ? points.spouse : 0)
  ])
  const threshold = { kind: 'fixed' as const, value: germanyRules.threshold, sources }
  return { mode: 'points', threshold, reached: reaches(bounds, threshold), ...bounds }
}

function eligibilityFor(answers: GermanyAnswers, score: PointsScore | null, assessed: string): Check {
  const { sources, threshold, livingCosts } = germanyRules
  const checks: Check[] = score
    ? [
        check('qualification', when(answers.qualification !== 'none'), sources),
        check('language', when(answers.german !== 'none' || answers.english !== 'below'), sources),
        check('points', score.reached, sources, { score: score.guaranteed, mark: threshold })
      ]
    : [check('skilled', 'met', ['de_20a', 'de_18'])]
  const year = Number(assessed.slice(0, 4))
  const amount = livingCosts.monthly.find(row => row.year === year)?.amount
  checks.push(check(amount ? 'living_costs' : 'living_costs_unconfirmed', asked(answers.livingCosts), amount ? [...sources, ...livingCosts.sources] : sources, { year, ...(amount ? { amount } : {}) }))
  if (answers.location !== 'abroad') checks.push(check('permit', when(answers.location === 'permit'), sources))
  return all('germany', checks)
}

function suggestionsFor(answers: GermanyAnswers, age: number, score: PointsScore): Suggestion<GermanyAnswers>[] {
  const options: Omit<Suggestion<GermanyAnswers>, 'delta'>[] = []
  const add = (change: string, patch: Partial<GermanyAnswers>): void => {
    options.push({ change, params: {}, answers: patch })
  }
  const level = germanyOptions.german.indexOf(answers.german)
  for (const german of ['a2', 'b1', 'b2'] as const) if (germanyOptions.german.indexOf(german) > level) add(`german_${german}`, { german })
  if (answers.english !== 'c1') add('english_c1', { english: 'c1' })
  if (answers.experience === 'none') add('experience_two', { experience: 'two' })
  if (answers.experience !== 'five') add('experience_five', { experience: 'five' })
  if (answers.qualification !== 'partial') add('partial_recognition', { qualification: 'partial' })
  if (!answers.stay) add('stay', { stay: true })

  return options.flatMap((option) => {
    const delta = scoreFor({ ...answers, ...option.answers }, age).guaranteed - score.guaranteed
    return delta > 0 ? [{ ...option, delta }] : []
  }).sort((a, b) => b.delta - a.delta)
}

function nextAgeChange(answers: GermanyAnswers, age: number, score: PointsScore): Assessment['ageChanges'] {
  const next = germanyRules.points.age.map(row => row.max + 1).find(first => first > age)
  if (!next) return { state: 'none', items: [] }
  const after = scoreFor(answers, next)
  const date = answers.birthDate && birthday(answers.birthDate, next)
  return { state: 'found', items: [{ affects: 'score', date, age: next, delta: after.guaranteed - score.guaranteed, before: score.reached, after: after.reached }] }
}

export function assessGermany(answers: GermanyAnswers, dates: { assessed: string }): Assessment<GermanyAnswers> & { score: PointsScore | { mode: 'not_needed' } } {
  if (!isDate(dates.assessed) || (answers.birthDate !== null && !isDate(answers.birthDate))) throw new DatesRefused('invalid')
  if (answers.birthDate && answers.birthDate > dates.assessed) throw new DatesRefused('order')
  const age = answers.birthDate ? ageOn(answers.birthDate, dates.assessed) : answers.age
  const score = answers.qualification === 'recognised' ? null : scoreFor(answers, age)
  const eligibility = eligibilityFor(answers, score, dates.assessed)
  const assumptions: Message[] = []
  if (score) {
    assumptions.push({ id: answers.birthDate ? 'age_on_date' : 'age_given', params: { date: dates.assessed } })
    // The law says "not older than 35"; how offices treat the year after that birthday is not confirmed.
    if (germanyRules.points.age.some(row => row.max === age)) assumptions.push({ id: 'age_boundary', params: { age } })
    if (answers.experience !== 'none') assumptions.push({ id: 'experience_related' })
    if (answers.spouse) assumptions.push({ id: 'spouse_applies' })
  }
  assumptions.push({ id: 'authority_decides' })

  return {
    basis: 'confirmed',
    route: 'germany_opportunity_card',
    ruleVersion: germanyRules.id,
    dates: { assessed: dates.assessed, invitation: { kind: 'not_given' }, application: { kind: 'not_given' } },
    score: score ?? { mode: 'not_needed' },
    eligibility,
    outcome: eligibility.outcome,
    ageChanges: score ? nextAgeChange(answers, age, score) : { state: 'none', items: [] },
    suggestions: score ? suggestionsFor(answers, age, score) : [],
    assumptions
  }
}
