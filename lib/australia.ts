import data from '../data/australia.json'
import { DatesRefused, addDays, addUp, ageOn, all, allOf, birthday, compare, isDate, reaches } from './core'
import type { AustraliaRules, AustraliaVersion } from './schemas'
import type { AgeChange, Assessment, Check, DateInput, Factor, Message, Outcome, PointsScore, Suggestion } from './types'

export const australiaRules = data as AustraliaRules

export const australiaOptions = {
  visa: ['189', '190', '491'],
  english: ['below', 'competent', 'proficient', 'superior'],
  education: ['none', 'recognised', 'trade', 'diploma', 'bachelor', 'doctorate'],
  skillLevel: ['1', '2', 'other', 'mixed'],
  partner: ['none', 'applying', 'not_applying'],
  partnerEducation: ['none', 'bachelor', 'doctorate'],
  known: ['yes', 'no', 'unknown']
} as const

type Options = typeof australiaOptions
type Known = Options['known'][number]
export type AustraliaVisa = Options['visa'][number]

export type AustraliaAnswers = {
  visa: AustraliaVisa
  /** Age at invitation. Ignored when a birth date is given. */
  age: number
  birthDate: string | null
  english: Options['english'][number]
  /** Paid work in the nominated or a closely related occupation, in the ten years before invitation. */
  overseasMonths: number
  australianMonths: number
  skillLevel: Options['skillLevel'][number]
  /** Used only when the work was at more than one skill level. */
  level1Months: number
  level2Months: number
  education: Options['education'][number]
  specialistEducation: boolean
  australianStudy: boolean
  regionalStudy: boolean
  professionalYear: boolean
  communityLanguage: boolean
  /** `none` also covers a partner who is an Australian citizen or permanent resident. */
  partner: Options['partner'][number]
  partnerUnder45: boolean
  partnerEnglish: Options['english'][number]
  partnerEducation: Options['partnerEducation'][number]
  partnerSkilled: boolean
  occupation: Known
  skillsAssessment: Known
  nomination: Known
}

export type AustraliaDates = {
  assessed: string
  invitation?: string
  application?: string
  /** Set once an invitation has arrived. */
  invited?: { score: number, relationshipChanged: boolean }
}

/** Values a visitor tries out for rules the government has not published. */
export type AustraliaTrial = { stateGroup?: number, prioritySkills?: boolean }

export const australiaSample: AustraliaAnswers = {
  visa: '189',
  age: 30,
  birthDate: null,
  english: 'proficient',
  overseasMonths: 48,
  australianMonths: 0,
  skillLevel: '1',
  level1Months: 0,
  level2Months: 0,
  education: 'bachelor',
  specialistEducation: false,
  australianStudy: false,
  regionalStudy: false,
  professionalYear: false,
  communityLanguage: false,
  partner: 'none',
  partnerUnder45: true,
  partnerEnglish: 'competent',
  partnerEducation: 'none',
  partnerSkilled: false,
  occupation: 'unknown',
  skillsAssessment: 'unknown',
  nomination: 'unknown'
}

const ranges = { age: [18, 50], overseasMonths: [0, 120], australianMonths: [0, 120], level1Months: [0, 120], level2Months: [0, 120] } as const

/** Keeps every valid stored answer and falls back to the sample for the rest. */
export function readAustraliaAnswers(stored: unknown): AustraliaAnswers {
  const input = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<string, unknown>
  const answers: Record<string, unknown> = { ...australiaSample }
  for (const [key, sample] of Object.entries(australiaSample)) {
    const value = input[key]
    const range = ranges[key as keyof typeof ranges]
    const options: readonly string[] | undefined = key === 'partnerEnglish'
      ? australiaOptions.english
      : key in australiaOptions ? australiaOptions[key as keyof Options] : ['occupation', 'skillsAssessment', 'nomination'].includes(key) ? australiaOptions.known : undefined
    const valid = key === 'birthDate'
      ? isDate(value)
      : range
        ? Number.isInteger(value) && (value as number) >= range[0] && (value as number) <= range[1]
        : options ? options.includes(value as string) : typeof value === typeof sample
    if (valid) answers[key] = value
  }
  return answers as AustraliaAnswers
}

const rank = (level: AustraliaAnswers['english']): number => australiaOptions.english.indexOf(level)

function versionOn(date: string): AustraliaVersion {
  const version = australiaRules.versions.find(({ from, until }) => date >= from && (until === null || date <= until))
  if (!version) throw new DatesRefused('no_rules')
  return version
}

function workMonths(answers: AustraliaAnswers): { level1: number, level2: number } {
  const total = answers.overseasMonths + answers.australianMonths
  switch (answers.skillLevel) {
    case '1': return { level1: total, level2: 0 }
    case '2': return { level1: 0, level2: total }
    case 'mixed': return { level1: answers.level1Months, level2: answers.level2Months }
    default: return { level1: 0, level2: 0 }
  }
}

function scoreFor(version: AustraliaVersion, answers: AustraliaAnswers, age: number, trial: AustraliaTrial): PointsScore {
  const { sources } = version
  const factor = (id: string, points: number, extra: Partial<Factor> = {}): Factor =>
    ({ id, compareKey: id, combine: 'sum', raw: points, points, possible: points, cap: null, unresolved: [], children: [], sources, ...extra })
  const best = (rows: { points: number }[]): number => Math.max(0, ...rows.map(row => row.points))
  const byMonths = (rows: { months: number, points: number }[], months: number): number => best(rows.filter(row => months >= row.months))
  const optional = (id: string, rule: { points: number } | null, claimed: boolean): Factor[] => rule ? [factor(id, claimed ? rule.points : 0)] : []

  function work(): Factor {
    if (version.work.kind === 'place') {
      const children = [
        factor('work_overseas', byMonths(version.work.overseas, answers.overseasMonths)),
        factor('work_australia', byMonths(version.work.australian, answers.australianMonths))
      ]
      const cap = version.work.cap.points
      const raw = children[0]!.points + children[1]!.points
      const points = Math.min(raw, cap)
      return factor('work', points, { combine: 'capped_sum', raw, cap, children })
    }
    const { level1, level2 } = workMonths(answers)
    const children = [
      factor('work_level_1', byMonths(version.work.level1, level1)),
      factor('work_level_2', byMonths(version.work.level2, level2))
    ]
    return factor('work', best(children), { combine: 'highest', children })
  }

  function education(): Factor {
    const qualification = best(version.education.filter(row => row.level === answers.education))
    const priority = version.prioritySkills?.points
    if (!priority) return factor('education', qualification)
    if (trial.prioritySkills !== undefined) return factor('education', Math.max(qualification, trial.prioritySkills ? priority : 0), { combine: 'highest' })
    const open = priority > qualification
    return factor('education', qualification, {
      combine: 'highest',
      possible: Math.max(qualification, priority),
      unresolved: open ? [{ kind: 'rule', id: 'priority_skills' }] : []
    })
  }

  function nomination(): Factor {
    const rows = version.nomination[answers.visa]
    const fixed = rows.filter(row => row.group === null)
    if (rows.length === fixed.length) return factor('nomination', best(fixed))
    if (trial.stateGroup) return factor('nomination', best(rows.filter(row => row.group === trial.stateGroup)))
    return factor('nomination', 0, { possible: best(rows), unresolved: [{ kind: 'rule', id: 'state_group' }] })
  }

  const partner = version.partner.filter(row => row.who === answers.partner
    && (!row.under45 || answers.partnerUnder45)
    && (!row.skilled || answers.partnerSkilled)
    && (!row.english || rank(answers.partnerEnglish) >= rank(row.english))
    && (!row.education || answers.partnerEducation === row.education || answers.partnerEducation === 'doctorate'))

  const bounds = addUp([
    factor('age', best(version.age.filter(row => age >= row.min && age <= row.max))),
    factor('english', best(version.english.filter(row => row.level === answers.english))),
    work(),
    education(),
    ...optional('specialist_education', version.specialistEducation, answers.specialistEducation),
    ...optional('australian_study', version.australianStudy, answers.australianStudy),
    ...optional('regional_study', version.regionalStudy, answers.australianStudy && answers.regionalStudy && version.regionalStudy.visas.includes(answers.visa)),
    ...optional('professional_year', version.professionalYear, answers.professionalYear),
    ...optional('community_language', version.communityLanguage, answers.communityLanguage),
    factor('partner', best(partner)),
    nomination()
  ])
  const threshold = version.passMark.value === null
    ? { kind: 'unconfirmed' as const, sources: version.passMark.sources }
    : { kind: 'fixed' as const, value: version.passMark.value, sources: version.passMark.sources }
  return { mode: 'points', threshold, reached: reaches(bounds, threshold), ...bounds }
}

function eligibilityFor(answers: AustraliaAnswers, age: number, score: PointsScore, dates: AustraliaDates, invitation: string, application: string): Check {
  const { maxAge, minEnglish, invitationDays } = australiaRules
  const regulations = maxAge.sources
  const check = (id: string, outcome: Outcome, sources: string[], params?: Message['params']): Check =>
    ({ id, outcome, sources, reason: { id: `${id}.${outcome}`, params } })
  const asked = (id: string, answer: Known): Check => check(id, answer === 'yes' ? 'met' : answer === 'no' ? 'not_met' : 'unknown', regulations)

  const checks = [
    check('age_limit', age <= maxAge.value ? 'met' : 'not_met', regulations, { age: maxAge.value + 1 }),
    check('english_minimum', rank(answers.english) >= rank(minEnglish.value) ? 'met' : 'not_met', minEnglish.sources),
    asked('occupation', answers.occupation),
    asked('skills_assessment', answers.skillsAssessment)
  ]
  if (answers.visa !== '189') checks.push(asked(`nomination_${answers.visa}`, answers.nomination))
  if (dates.invited) {
    const deadline = addDays(invitation, invitationDays.value)
    checks.push(check('invitation_deadline', dates.application === undefined ? 'unknown' : application <= deadline ? 'met' : 'not_met', invitationDays.sources, { date: deadline, days: invitationDays.value }))
    const reached = compare(score, dates.invited.score)
    // The Minister may accept a lower score after a change in relationship, so we cannot decide that case.
    const outcome = reached === 'not_met' && dates.invited.relationshipChanged ? 'unknown' : reached
    checks.push(check('invitation_score', outcome, regulations, { score: dates.invited.score }))
  }
  return all('australia', checks)
}

function nextAgeChange(version: AustraliaVersion, answers: AustraliaAnswers, age: number, trial: AustraliaTrial, score: PointsScore): Assessment['ageChanges'] {
  const limit = australiaRules.maxAge.value
  for (let next = age + 1; next <= limit + 1; next++) {
    const date = answers.birthDate && birthday(answers.birthDate, next)
    if (date && version.until && date > version.until) break
    const after = scoreFor(version, answers, next, trial)
    const items: AgeChange[] = []
    const delta = after.guaranteed - score.guaranteed
    if (delta) items.push({ affects: 'score', date, age: next, delta, before: score.reached, after: after.reached })
    if (next > limit) items.push({ affects: 'eligibility', date, age: next, delta: null, before: 'met', after: 'not_met' })
    if (items.length) return { state: 'found', items }
  }
  return { state: 'none', items: [] }
}

function suggestionsFor(version: AustraliaVersion, answers: AustraliaAnswers, age: number, trial: AustraliaTrial, score: PointsScore): Suggestion<AustraliaAnswers>[] {
  const options: Omit<Suggestion<AustraliaAnswers>, 'delta'>[] = []
  const add = (change: string, patch: Partial<AustraliaAnswers>, params: Suggestion<AustraliaAnswers>['params'] = {}): void => {
    options.push({ change, params, answers: patch })
  }

  for (const level of ['proficient', 'superior'] as const) if (rank(level) > rank(answers.english)) add(`english_${level}`, { english: level })
  if (version.work.kind === 'place') {
    const next = (rows: { months: number }[], months: number): number | undefined => rows.map(row => row.months).filter(needed => needed > months).sort((a, b) => a - b)[0]
    const overseas = next(version.work.overseas, answers.overseasMonths)
    const australian = next(version.work.australian, answers.australianMonths)
    if (overseas) add('work_overseas', { overseasMonths: overseas }, { years: overseas / 12 })
    if (australian) add('work_australia', { australianMonths: australian }, { years: australian / 12 })
  } else if (answers.skillLevel === '1' || answers.skillLevel === '2') {
    const { months } = version.work[answers.skillLevel === '1' ? 'level1' : 'level2'][0]!
    const total = answers.overseasMonths + answers.australianMonths
    if (total < months) add('work_total', { overseasMonths: months - answers.australianMonths }, { years: months / 12 })
  }
  if (!['bachelor', 'doctorate'].includes(answers.education)) add('education_bachelor', { education: 'bachelor' })
  if (answers.education !== 'doctorate') add('education_doctorate', { education: 'doctorate' })
  if (!answers.australianStudy) add('australian_study', { australianStudy: true })
  if (answers.australianStudy && !answers.regionalStudy) add('regional_study', { regionalStudy: true })
  if (!answers.professionalYear) add('professional_year', { professionalYear: true })
  if (!answers.communityLanguage) add('community_language', { communityLanguage: true })
  if (answers.partner === 'applying') {
    for (const level of ['competent', 'proficient', 'superior'] as const) if (rank(level) > rank(answers.partnerEnglish)) add(`partner_english_${level}`, { partnerEnglish: level })
    if (!answers.partnerSkilled) add('partner_skilled', { partnerSkilled: true })
  }
  for (const visa of ['190', '491'] as const) if (answers.visa === '189') add(`visa_${visa}`, { visa, nomination: 'unknown' })

  return options.flatMap((option) => {
    const changed = scoreFor(version, { ...answers, ...option.answers }, age, trial)
    const delta = changed.guaranteed - score.guaranteed
    return delta > 0 ? [{ ...option, delta }] : []
  }).sort((a, b) => b.delta - a.delta)
}

export function assessAustralia(answers: AustraliaAnswers, dates: AustraliaDates, trial: AustraliaTrial = {}): Assessment<AustraliaAnswers> & { score: PointsScore } {
  const given = [dates.assessed, dates.invitation, dates.application, answers.birthDate].filter(date => date !== undefined && date !== null)
  if (!given.every(isDate)) throw new DatesRefused('invalid')
  const application = dates.application ?? dates.invitation ?? dates.assessed
  const invitation = dates.invitation ?? (dates.assessed < application ? dates.assessed : application)
  if (invitation > application || (answers.birthDate && answers.birthDate > invitation)) throw new DatesRefused('order')

  const version = versionOn(application)
  const age = answers.birthDate ? ageOn(answers.birthDate, invitation) : answers.age
  const score = scoreFor(version, answers, age, trial)
  const eligibility = eligibilityFor(answers, age, score, dates, invitation, application)
  const dateInput = (date?: string): DateInput => date ? { kind: dates.invited ? 'actual' : 'hypothetical', date } : { kind: 'not_given' }

  const assumptions: Message[] = [{ id: answers.birthDate ? 'age_on_date' : 'age_given', params: { date: invitation } }]
  if (!dates.invited) assumptions.push({ id: 'dates_estimated', params: { date: application } })
  if (answers.visa !== '189') assumptions.push({ id: 'nomination_counted' })
  assumptions.push({ id: 'authority_decides' }, { id: 'other_conditions' })

  return {
    basis: trial.stateGroup || trial.prioritySkills !== undefined ? 'hypothetical' : 'confirmed',
    route: `australia_${answers.visa}`,
    ruleVersion: version.id,
    dates: { assessed: dates.assessed, invitation: dateInput(dates.invitation), application: dateInput(dates.application) },
    score,
    eligibility,
    outcome: allOf([score.reached, eligibility.outcome]),
    ageChanges: nextAgeChange(version, answers, age, trial, score),
    suggestions: suggestionsFor(version, answers, age, trial, score),
    assumptions
  }
}
