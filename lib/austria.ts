import data from '../data/austria.json'
import { DatesRefused, addUp, ageOn, all, asked, best, birthday, capped, check, factor, isDate, known, reaches, readAnswers } from './core'
import type { Known } from './core'
import type { AustriaRules } from './schemas'
import type { Assessment, Message, PointsScore, Suggestion } from './types'

export const austriaRules = data as AustriaRules

export const austriaOptions = {
  route: ['card', 'visa'],
  degree: ['none', 'degree', 'mint', 'doctorate'],
  salary: ['none', '50', '60', '70'],
  language: ['none', 'a1', 'a2'],
  studies: ['none', 'half', 'completed'],
  known
} as const

type Options = typeof austriaOptions

export type AustriaAnswers = {
  /** The card needs a job offer. The visa is for coming to look for one. */
  route: Options['route'][number]
  age: number
  birthDate: string | null
  degree: Options['degree'][number]
  /** Gross pay last year as a senior manager, in thousands of euros. */
  salary: Options['salary'][number]
  research: boolean
  awards: boolean
  /** Outside Austria. */
  halfYears: number
  workInAustria: boolean
  /** The better of German and English. */
  language: Options['language'][number]
  french: boolean
  spanish: boolean
  bosnian: boolean
  studies: Options['studies'][number]
  offer: Known
  pay: Known
  general: Known
  accommodation: Known
  insurance: Known
  livingCosts: Known
}

export const austriaSample: AustriaAnswers = {
  route: 'card',
  age: 30,
  birthDate: null,
  degree: 'degree',
  salary: 'none',
  research: false,
  awards: false,
  halfYears: 10,
  workInAustria: false,
  language: 'a2',
  french: false,
  spanish: false,
  bosnian: false,
  studies: 'none',
  offer: 'unknown',
  pay: 'unknown',
  general: 'unknown',
  accommodation: 'unknown',
  insurance: 'unknown',
  livingCosts: 'unknown'
}

export const austriaAnswerRules = {
  options: { ...austriaOptions, offer: known, pay: known, general: known, accommodation: known, insurance: known, livingCosts: known },
  ranges: { age: [18, 60], halfYears: [0, 40] }
} as const

export function readAustriaAnswers(stored: unknown): AustriaAnswers {
  return readAnswers(austriaSample, austriaAnswerRules, stored)
}

function scoreFor(answers: AustriaAnswers, age: number): PointsScore {
  const { sources, qualifications, work, language, studies } = austriaRules
  const make = (id: string, points: number) => factor(id, sources, points)
  const bounds = addUp([
    capped('qualifications', sources, qualifications.max, [
      make('degree', best(qualifications.degree.filter(row => row.level === answers.degree))),
      make('salary', best(qualifications.salary.filter(row => row.band === answers.salary))),
      make('research', answers.research ? qualifications.research : 0),
      make('awards', answers.awards ? qualifications.awards : 0)
    ]),
    capped('work', sources, work.max, [
      make('work_total', answers.halfYears * work.halfYear),
      make('work_austria', answers.workInAustria ? work.inAustria : 0)
    ]),
    capped('language', sources, language.max, [
      make('language_main', best(language.main.filter(row => row.level === answers.language))),
      make('french', answers.french ? language.other : 0),
      make('spanish', answers.spanish ? language.other : 0),
      make('bosnian', answers.bosnian ? language.other : 0)
    ]),
    make('age', best(austriaRules.age.filter(row => age < row.under))),
    make('studies', best(studies.filter(row => row.level === answers.studies)))
  ])
  const threshold = { kind: 'fixed' as const, value: austriaRules.threshold, sources }
  return { mode: 'points', threshold, reached: reaches(bounds, threshold), ...bounds, maximum: austriaRules.maximum }
}

function suggestionsFor(answers: AustriaAnswers, age: number, score: PointsScore): Suggestion<AustriaAnswers>[] {
  const options: Omit<Suggestion<AustriaAnswers>, 'delta'>[] = []
  const add = (change: string, patch: Partial<AustriaAnswers>, params: Message['params'] = {}): void => {
    options.push({ change, params, answers: patch })
  }
  if (answers.degree === 'none') add('degree', { degree: 'degree' })
  if (answers.degree !== 'doctorate') add('doctorate', { degree: 'doctorate' })
  if (!answers.research) add('research', { research: true })
  if (!answers.awards) add('awards', { awards: true })
  if (answers.halfYears < austriaRules.work.max) add('work_total', { halfYears: Math.min(answers.halfYears + 2, austriaRules.work.max) })
  if (!answers.workInAustria) add('work_austria', { workInAustria: true })
  if (answers.language !== 'a2') add('language', { language: 'a2' })
  for (const key of ['french', 'spanish', 'bosnian'] as const) if (!answers[key]) add(key, { [key]: true })
  if (answers.studies !== 'completed') add('studies', { studies: 'completed' })

  return options.flatMap((option) => {
    const delta = scoreFor({ ...answers, ...option.answers }, age).guaranteed - score.guaranteed
    return delta > 0 ? [{ ...option, delta }] : []
  }).sort((a, b) => b.delta - a.delta)
}

function nextAgeChange(answers: AustriaAnswers, age: number, score: PointsScore): Assessment['ageChanges'] {
  const next = austriaRules.age.map(row => row.under).filter(under => under > age).sort((a, b) => a - b)[0]
  if (!next) return { state: 'none', items: [] }
  const after = scoreFor(answers, next)
  const date = answers.birthDate && birthday(answers.birthDate, next)
  return { state: 'found', items: [{ affects: 'score', date, age: next, delta: after.guaranteed - score.guaranteed, before: score.reached, after: after.reached }] }
}

export function assessAustria(answers: AustriaAnswers, dates: { assessed: string }): Assessment<AustriaAnswers> & { score: PointsScore } {
  if (!isDate(dates.assessed) || (answers.birthDate !== null && !isDate(answers.birthDate))) throw new DatesRefused('invalid')
  if (answers.birthDate && answers.birthDate > dates.assessed) throw new DatesRefused('order')
  const { sources } = austriaRules
  const age = answers.birthDate ? ageOn(answers.birthDate, dates.assessed) : answers.age
  const score = scoreFor(answers, age)
  const conditions = answers.route === 'card' ? ['offer', 'pay', 'general'] as const : ['accommodation', 'insurance', 'livingCosts'] as const
  const eligibility = all('austria', [
    check('points', score.reached, sources, { score: score.guaranteed, mark: austriaRules.threshold }),
    ...conditions.map(id => check(id, asked(answers[id]), sources))
  ])
  const assumptions: Message[] = [{ id: answers.birthDate ? 'age_on_date' : 'age_given', params: { date: dates.assessed } }, { id: 'work_matches' }]
  if (answers.workInAustria) assumptions.push({ id: 'work_austria_added' })
  assumptions.push({ id: 'authority_decides' })

  return {
    basis: 'confirmed',
    route: `austria_${answers.route}`,
    ruleVersion: austriaRules.id,
    dates: { assessed: dates.assessed, invitation: { kind: 'not_given' }, application: { kind: 'not_given' } },
    score,
    eligibility,
    outcome: eligibility.outcome,
    ageChanges: nextAgeChange(answers, age, score),
    suggestions: suggestionsFor(answers, age, score),
    assumptions
  }
}
