import data from '../data/canada.json'
import { DatesRefused, addUp, ageOn, all, any, best, birthday, compare, isDate, readAnswers } from './core'
import type { CanadaRules } from './schemas'
import type { AgeChange, Assessment, Bounds, Check, Factor, Message, Outcome, PointsScore, Suggestion } from './types'

export const canadaRules = data as CanadaRules
const { crs, programs, funds } = canadaRules

const known = ['yes', 'no', 'unknown'] as const
const credentials = ['none', 'secondary', 'one_year', 'two_years', 'bachelor', 'two_credentials', 'master', 'doctorate'] as const
/** Percent of the median wage. A dot in these ids would break translation keys. */
const highWage = ['none', '130', '150', '200'] as const

export const canadaOptions = {
  spouse: ['none', 'accompanying', 'staying', 'canadian'],
  education: credentials,
  assessed: ['yes', 'canadian', 'no', 'unknown'],
  language: ['english', 'french'],
  canadianTeer: ['0-1', '2-3'],
  highWageWork: highWage,
  jobOffer: ['none', 'other', '130', '150', '200'],
  /** `graduate` is a master's or professional degree of under 2 years: full ranking points, but too short for the selection grid. */
  canadianStudy: ['none', 'one_year', 'two_years', 'graduate', 'three_years'],
  spouseEducation: credentials,
  known
} as const

type Options = typeof canadaOptions
type Known = Options['known'][number]
type Credential = Options['education'][number]
/** CLB or NCLC levels for speaking, listening, reading and writing. 3 stands for anything below 4, and 10 for 10 or more. */
export type Abilities = [number, number, number, number]

export type CanadaAnswers = {
  /** `staying` is not coming to Canada; `canadian` is a citizen or permanent resident. Both score as no spouse. */
  spouse: Options['spouse'][number]
  age: number
  birthDate: string | null
  education: Credential
  /** `canadian` when the credential is from Canada and needs no assessment. */
  assessed: Options['assessed'][number]
  /** The first official language. The second, if tested, is the other one. */
  language: Options['language'][number]
  first: Abilities
  secondTested: boolean
  second: Abilities
  foreignYears: number
  continuousYear: Known
  canadianYears: number
  canadianTeer: Options['canadianTeer'][number]
  canadianRecent: Known
  /** The highest wage level at which the visitor has 12 months of Canadian work combined. */
  highWageWork: Options['highWageWork'][number]
  /** `other` is a valid offer outside the high-wage list. */
  jobOffer: Options['jobOffer'][number]
  tradeWork: Known
  tradeOffer: Known
  certificate: boolean
  canadianStudy: Options['canadianStudy'][number]
  sibling: boolean
  relatives: boolean
  nomination: boolean
  spouseEducation: Credential
  spouseLanguage: Abilities
  spouseCanadianYears: number
  spouseStudy: boolean
  /** Asked apart from the visitor's own family, because these count only while the spouse is coming. */
  spouseSibling: boolean
  spouseRelatives: boolean
  familySize: number
  /** Canadian dollars, or 0 when not given. */
  savings: number
  canWorkInCanada: boolean
  outsideQuebec: Known
  resultsValid: Known
  admissible: Known
}

export const canadaSample: CanadaAnswers = {
  spouse: 'none',
  age: 30,
  birthDate: null,
  education: 'bachelor',
  assessed: 'unknown',
  language: 'english',
  first: [8, 8, 8, 8],
  secondTested: false,
  second: [5, 5, 5, 5],
  foreignYears: 4,
  continuousYear: 'unknown',
  canadianYears: 0,
  canadianTeer: '0-1',
  canadianRecent: 'unknown',
  highWageWork: 'none',
  jobOffer: 'none',
  tradeWork: 'no',
  tradeOffer: 'unknown',
  certificate: false,
  canadianStudy: 'none',
  sibling: false,
  relatives: false,
  nomination: false,
  spouseEducation: 'bachelor',
  spouseLanguage: [5, 5, 5, 5],
  spouseCanadianYears: 0,
  spouseStudy: false,
  spouseSibling: false,
  spouseRelatives: false,
  familySize: 1,
  savings: 0,
  canWorkInCanada: false,
  outsideQuebec: 'unknown',
  resultsValid: 'unknown',
  admissible: 'unknown'
}

const answerRules = {
  options: { ...canadaOptions, continuousYear: known, canadianRecent: known, tradeWork: known, tradeOffer: known, outsideQuebec: known, resultsValid: known, admissible: known },
  ranges: {
    age: [17, 60], first: [3, 10], second: [3, 10], spouseLanguage: [3, 10], foreignYears: [0, 10], canadianYears: [0, 10],
    spouseCanadianYears: [0, 10], familySize: [1, 12], savings: [0, 10_000_000]
  }
} as const

export function readCanadaAnswers(stored: unknown): CanadaAnswers {
  return readAnswers(canadaSample, answerRules, stored)
}

const factor = (id: string, sources: string[], points: number, extra: Partial<Factor> = {}): Factor =>
  ({ id, compareKey: id, combine: 'sum', raw: points, points, possible: points, cap: null, unresolved: [], children: [], sources, ...extra })

function capped(id: string, sources: string[], cap: number, children: Factor[]): Factor {
  const raw = children.reduce((sum, child) => sum + child.points, 0)
  const points = Math.min(raw, cap)
  return factor(id, sources, points, { combine: 'capped_sum', raw, cap, possible: points, children })
}

function sum(id: string, sources: string[], children: Factor[]): Factor {
  return factor(id, sources, children.reduce((total, child) => total + child.points, 0), { children })
}

const least = (levels: Abilities): number => Math.min(...levels)
const second = (answers: CanadaAnswers): Abilities => answers.secondTested ? answers.second : [0, 0, 0, 0]
const hasOffer = (answers: CanadaAnswers): boolean => answers.jobOffer !== 'none'
const accompanied = (answers: CanadaAnswers): boolean => answers.spouse === 'accompanying'
const hasSibling = (answers: CanadaAnswers): boolean => answers.sibling || (accompanied(answers) && answers.spouseSibling)
const hasRelative = (answers: CanadaAnswers): boolean => hasSibling(answers) || answers.relatives || (accompanied(answers) && answers.spouseRelatives)

function ranking(answers: CanadaAnswers, age: number): Bounds {
  const { sources, transferability, additional } = crs
  const column = accompanied(answers) ? 'with' : 'without'
  const take = (rows: { with: number, without: number }[]): number => Math.max(0, ...rows.map(row => row[column]))
  const make = (id: string, points: number, extra?: Partial<Factor>): Factor => factor(id, sources, points, extra)

  const inFirst = answers.first.reduce((sum, level) => sum + take(crs.firstLanguage.filter(row => level >= row.clb)), 0)
  const inSecond = second(answers).reduce((sum, level) => sum + take(crs.secondLanguage.filter(row => level >= row.clb)), 0)

  const canadianWork = make('canadian_work', take(crs.canadianWork.filter(row => answers.canadianYears >= row.years))
    + (answers.canadianYears >= 1 ? best(crs.highWageWork.filter(row => row.level === answers.highWageWork)) : 0))
  const jobOffer = make('job_offer', best(crs.jobOffer.filter(row => row.level === answers.jobOffer)))

  const spouse = accompanied(answers)
    ? [sum('spouse', sources, [
        make('spouse_education', best(crs.spouse.education.filter(row => row.level === answers.spouseEducation))),
        make('spouse_language', answers.spouseLanguage.reduce((sum, level) => sum + best(crs.spouse.language.filter(row => level >= row.clb)), 0)),
        make('spouse_work', best(crs.spouse.canadianWork.filter(row => answers.spouseCanadianYears >= row.years)))
      ])]
    : []

  const band = (value: number, levels: { lower: number, higher: number }): 'lower' | 'higher' | null =>
    value >= levels.higher ? 'higher' : value >= levels.lower ? 'lower' : null
  const language = band(least(answers.first), transferability.languageLevels)
  const canadian = band(answers.canadianYears, transferability.canadianYears)
  const certificate = band(least(answers.first), transferability.certificateLevels)
  const education = transferability.education.find(row => (row.levels as string[]).includes(answers.education))
  const foreign = transferability.foreignWork.filter(row => answers.foreignYears >= row.years).at(-1)
  const combine = (id: string, row: { lower: number, higher: number } | undefined): Factor => capped(id, sources, transferability.pairMax, [
    make(`${id}_language`, row && language ? row[language] : 0),
    make(`${id}_canadian_work`, row && canadian ? row[canadian] : 0)
  ])

  const [french, english] = answers.language === 'french' ? [answers.first, second(answers)] : [second(answers), answers.first]
  const frenchPoints = least(french) < additional.frenchLevel ? 0 : least(english) >= additional.englishLevel ? additional.frenchWithEnglish : additional.french

  const bounds = addUp([
    make('age', take(crs.age.filter(row => age >= row.min && age <= row.max))),
    make('education', take(crs.education.filter(row => row.level === answers.education))),
    make('first_language', inFirst),
    make('second_language', Math.min(inSecond, crs.secondLanguageCap[column]), { combine: 'capped_sum', raw: inSecond, cap: crs.secondLanguageCap[column] }),
    make('labour_market', Math.max(canadianWork.points, jobOffer.points), { combine: 'highest', children: [canadianWork, jobOffer] }),
    ...spouse,
    capped('transferability', sources, transferability.max, [
      combine('education_with', education),
      combine('foreign_work_with', foreign),
      make('certificate', answers.certificate && certificate ? transferability.certificate[certificate] : 0)
    ]),
    capped('additional', sources, additional.max, [
      make('nomination', answers.nomination ? additional.nomination : 0),
      make('french', frenchPoints),
      make('canadian_study', best(additional.study.filter(row => row.credential === answers.canadianStudy))),
      make('sibling', hasSibling(answers) ? additional.sibling : 0)
    ])
  ])
  return { ...bounds, maximum: crs.maximum }
}

/** The worker program's own grid of 100 points. It decides eligibility, not rank. */
function workerGrid(answers: CanadaAnswers, age: number): PointsScore {
  const rules = programs.worker
  const { sources, adaptability } = rules
  const make = (id: string, points: number): Factor => factor(id, sources, points)
  const partner = accompanied(answers)
  const secondEnough = least(second(answers)) >= rules.secondLanguage.clb
  const bounds = addUp([
    make('grid_language', answers.first.reduce((sum, level) => sum + best(rules.firstLanguage.filter(row => level >= row.clb)), 0) + (secondEnough ? rules.secondLanguage.points : 0)),
    make('grid_education', best(rules.education.filter(row => row.level === answers.education))),
    make('grid_work', best(rules.work.filter(row => answers.foreignYears + answers.canadianYears >= row.years))),
    make('grid_age', best(rules.age.filter(row => age >= row.min && age <= row.max))),
    make('grid_offer', hasOffer(answers) ? rules.arrangedEmployment : 0),
    capped('grid_adaptability', sources, adaptability.max, [
      make('adapt_work', answers.canadianYears >= 1 ? adaptability.work : 0),
      make('adapt_study', ['two_years', 'three_years'].includes(answers.canadianStudy) ? adaptability.study : 0),
      make('adapt_offer', hasOffer(answers) ? adaptability.arrangedEmployment : 0),
      make('adapt_relatives', hasRelative(answers) ? adaptability.relatives : 0),
      make('adapt_partner_language', partner && least(answers.spouseLanguage) >= adaptability.partnerLanguage.clb ? adaptability.partnerLanguage.points : 0),
      make('adapt_partner_study', partner && answers.spouseStudy ? adaptability.partnerStudy : 0),
      make('adapt_partner_work', partner && answers.spouseCanadianYears >= 1 ? adaptability.partnerWork : 0)
    ])
  ])
  const threshold = { kind: 'fixed' as const, value: rules.passMark, sources }
  return { mode: 'points', threshold, reached: compare(bounds, rules.passMark), ...bounds }
}

/** What a family of this size must show. A spouse and dependent children count even when they stay behind. */
export function canadaFunds(answers: CanadaAnswers): { size: number, amount: number } {
  const size = Math.max(answers.familySize, answers.spouse === 'none' ? 1 : 2)
  const listed = funds.amounts[size - 1]
  return { size, amount: listed ?? funds.amounts.at(-1)! + (size - funds.amounts.length) * funds.eachAdditional }
}

function eligibilityFor(answers: CanadaAnswers, grid: PointsScore): Check {
  const { worker, experience, trades } = programs
  const check = (id: string, outcome: Outcome, sources: string[], params?: Message['params']): Check =>
    ({ id, outcome, sources, reason: { id: `${id}.${outcome}`, params } })
  const when = (condition: boolean): Outcome => condition ? 'met' : 'not_met'
  const asked = (answer: Known): Outcome => answer === 'yes' ? 'met' : answer === 'no' ? 'not_met' : 'unknown'

  const general = [
    check('outside_quebec', asked(answers.outsideQuebec), worker.sources),
    check('results_valid', asked(answers.resultsValid), worker.sources),
    check('admissible', asked(answers.admissible), worker.sources)
  ]
  const { size, amount } = canadaFunds(answers)
  const exempt = answers.canWorkInCanada && hasOffer(answers)
  const savings = check('funds', exempt ? 'not_applicable' : answers.savings ? when(answers.savings >= amount) : 'unknown', funds.sources, { amount, size })

  const totalYears = answers.foreignYears + answers.canadianYears
  const program = (id: string, checks: Check[], score?: PointsScore): Check =>
    ({ ...all(id, [...checks, ...(id === 'experience' ? [] : [savings]), ...general]), ...(score ? { score } : {}) } as Check)

  const teer = answers.canadianTeer
  const [speaking, listening, reading, writing] = answers.first
  const { minLanguage } = trades
  return any('canada', [
    program('worker', [
      check('worker_year', totalYears < worker.minYears ? 'not_met' : asked(answers.continuousYear), worker.sources),
      check('worker_language', when(least(answers.first) >= worker.minLanguage), worker.sources, { clb: worker.minLanguage }),
      check('worker_education', answers.education === 'none' || answers.assessed === 'no' ? 'not_met' : answers.assessed === 'unknown' ? 'unknown' : 'met', worker.sources),
      check('worker_grid', grid.reached, worker.sources, { score: grid.guaranteed, mark: worker.passMark })
    ], grid),
    program('experience', [
      check('experience_year', answers.canadianYears < experience.minYears ? 'not_met' : asked(answers.canadianRecent), experience.sources),
      check('experience_language', when(least(answers.first) >= experience.minLanguage[teer]), experience.sources, { clb: experience.minLanguage[teer], teer })
    ]),
    program('trades', [
      check('trades_work', asked(answers.tradeWork), trades.sources),
      check('trades_language', when(speaking >= minLanguage.speaking && listening >= minLanguage.listening && reading >= minLanguage.reading && writing >= minLanguage.writing), trades.sources, { spoken: minLanguage.speaking, written: minLanguage.reading }),
      check('trades_offer', answers.certificate ? 'met' : hasOffer(answers) ? asked(answers.tradeOffer) : 'not_met', trades.sources)
    ])
  ])
}

function nextAgeChange(answers: CanadaAnswers, age: number, score: Bounds, grid: PointsScore): Assessment['ageChanges'] {
  for (let next = age + 1; next <= 50; next++) {
    const date = answers.birthDate && birthday(answers.birthDate, next)
    const delta = ranking(answers, next).guaranteed - score.guaranteed
    const later = workerGrid(answers, next)
    const items: AgeChange[] = []
    if (delta) items.push({ affects: 'score', date, age: next, delta, before: 'not_applicable', after: 'not_applicable' })
    if (later.guaranteed !== grid.guaranteed) items.push({ affects: 'grid', date, age: next, delta: later.guaranteed - grid.guaranteed, before: grid.reached, after: later.reached })
    if (items.length) return { state: 'found', items }
  }
  return { state: 'none', items: [] }
}

function suggestionsFor(answers: CanadaAnswers, age: number, score: Bounds): Suggestion<CanadaAnswers>[] {
  const options: Omit<Suggestion<CanadaAnswers>, 'delta'>[] = []
  const add = (change: string, patch: Partial<CanadaAnswers>, params: Message['params'] = {}): void => {
    options.push({ change, params, answers: patch })
  }
  const raise = (levels: Abilities, clb: number): Abilities => levels.map(level => Math.max(level, clb)) as Abilities

  for (const clb of [7, 9, 10]) if (least(answers.first) < clb) add('first_language', { first: raise(answers.first, clb) }, { clb })
  const other = answers.language === 'english' ? 'french' : 'english'
  if (least(second(answers)) < 7) add(`second_${other}`, { secondTested: true, second: raise(second(answers), 7) }, { clb: 7 })
  const nextForeign = crs.transferability.foreignWork.find(row => row.years > answers.foreignYears)
  if (nextForeign) add('foreign_work', { foreignYears: nextForeign.years }, { years: nextForeign.years })
  if (answers.canadianYears < 5) add('canadian_work', { canadianYears: answers.canadianYears + 1 }, { years: answers.canadianYears + 1 })
  for (const level of ['two_credentials', 'master', 'doctorate'] as const) {
    if (credentials.indexOf(level) > credentials.indexOf(answers.education)) add(`education_${level}`, { education: level })
  }
  if (!['130', '150', '200'].includes(answers.jobOffer)) add('job_offer', { jobOffer: '130' })
  if (!answers.nomination) add('nomination', { nomination: true })
  if (accompanied(answers) && least(answers.spouseLanguage) < 9) add('spouse_language', { spouseLanguage: raise(answers.spouseLanguage, 9) }, { clb: 9 })

  return options.flatMap((option) => {
    const delta = ranking({ ...answers, ...option.answers }, age).guaranteed - score.guaranteed
    return delta > 0 ? [{ ...option, delta }] : []
  }).sort((a, b) => b.delta - a.delta)
}

export function assessCanada(answers: CanadaAnswers, dates: { assessed: string }): Assessment<CanadaAnswers> & { score: { mode: 'ranking' } & Bounds } {
  if (!isDate(dates.assessed) || (answers.birthDate !== null && !isDate(answers.birthDate))) throw new DatesRefused('invalid')
  if (answers.birthDate && answers.birthDate > dates.assessed) throw new DatesRefused('order')
  if (dates.assessed < crs.from || (crs.until && dates.assessed > crs.until)) throw new DatesRefused('no_rules')

  const age = answers.birthDate ? ageOn(answers.birthDate, dates.assessed) : answers.age
  const score = ranking(answers, age)
  const grid = workerGrid(answers, age)
  const eligibility = eligibilityFor(answers, grid)
  const assumptions: Message[] = [{ id: answers.birthDate ? 'age_on_date' : 'age_given', params: { date: dates.assessed } }]
  if (answers.education !== 'none' && ['no', 'unknown'].includes(answers.assessed)) assumptions.push({ id: 'education_assessed' })
  if (hasOffer(answers)) assumptions.push({ id: 'offer_genuine' })
  assumptions.push({ id: 'work_counts' }, { id: 'authority_decides' })

  return {
    basis: 'confirmed',
    route: 'canada_express_entry',
    ruleVersion: crs.id,
    dates: { assessed: dates.assessed, invitation: { kind: 'not_given' }, application: { kind: 'not_given' } },
    score: { mode: 'ranking', ...score },
    eligibility,
    outcome: eligibility.outcome,
    ageChanges: nextAgeChange(answers, age, score, grid),
    suggestions: suggestionsFor(answers, age, score),
    assumptions
  }
}
