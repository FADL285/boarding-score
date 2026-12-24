import { describe, expect, it } from 'vitest'
import { assessAustralia, australiaSample, readAustraliaAnswers } from '../lib/australia'
import type { AustraliaAnswers, AustraliaDates, AustraliaTrial } from '../lib/australia'
import type { Check } from '../lib/types'

const now: AustraliaDates = { assessed: '2026-12-23' }
const later: AustraliaDates = { assessed: '2026-12-23', invitation: '2027-07-01', application: '2027-07-01' }
/** Scores nothing in either test, so each case below shows one factor alone. */
const nothing: Partial<AustraliaAnswers> = { age: 44, english: 'competent', overseasMonths: 0, education: 'none', partner: 'not_applying' }

const assess = (answers: Partial<AustraliaAnswers>, dates = now, trial?: AustraliaTrial) => assessAustralia({ ...australiaSample, ...answers }, dates, trial)
const total = (answers: Partial<AustraliaAnswers>, dates = now, trial?: AustraliaTrial): number => assess(answers, dates, trial).score.guaranteed
const alone = (answers: Partial<AustraliaAnswers>, dates = now): number => total({ ...nothing, ...answers }, dates) - total(nothing, dates)
const checkOf = (check: Check, id: string): Check | undefined => 'checks' in check ? check.checks.find(item => item.id === id) : undefined

describe('reference profiles from the original kit', () => {
  const applying = { age: 26, partner: 'applying', partnerEnglish: 'competent' } as const
  it.each([
    ['AU-CUR-1', { overseasMonths: 66 }, 70],
    ['AU-CUR-2', { overseasMonths: 42 }, 65],
    ['AU-CUR-3', { overseasMonths: 66, english: 'superior' }, 80],
    ['AU-CUR-4', { overseasMonths: 42, english: 'superior' }, 75],
    ['AU-CUR-5', { overseasMonths: 66, visa: '190' }, 75],
    ['AU-CUR-6', { overseasMonths: 66, visa: '491', english: 'superior' }, 95]
  ] as const)('%s', (_, answers, expected) => expect(total({ ...applying, ...answers })).toBe(expected))

  it.each([
    ['AU-NEW-1', { overseasMonths: 66 }, 105],
    ['AU-NEW-2', { overseasMonths: 66, partnerEnglish: 'proficient' }, 110],
    ['AU-NEW-3', { overseasMonths: 42, english: 'superior' }, 125],
    ['AU-NEW-4', { overseasMonths: 42, english: 'superior', partnerEnglish: 'proficient' }, 130],
    ['AU-NEW-5', { overseasMonths: 66, english: 'superior', partnerEnglish: 'superior' }, 135],
    ['AU-NEW-6', { overseasMonths: 66, english: 'competent' }, 85]
  ] as const)('%s', (_, answers, expected) => expect(total({ ...applying, partnerEducation: 'bachelor', ...answers }, later)).toBe(expected))
})

describe('test until 30 June 2027', () => {
  it.each([[18, 25], [24, 25], [25, 30], [32, 30], [33, 25], [39, 25], [40, 15], [44, 15], [45, 0]])('age %i gives %i', (age, points) => {
    expect(total({ ...nothing, age })).toBe(points)
  })

  it.each([
    [35, 0, 0], [36, 0, 5], [59, 0, 5], [60, 0, 10], [95, 0, 10], [96, 0, 15],
    [0, 11, 0], [0, 12, 5], [0, 36, 10], [0, 60, 15], [0, 96, 20],
    [60, 36, 20], [96, 12, 20], [96, 36, 20], [120, 120, 20]
  ])('%i months abroad and %i in Australia give %i', (overseasMonths, australianMonths, points) => {
    expect(alone({ overseasMonths, australianMonths })).toBe(points)
  })

  it('shows work before and after the shared cap', () => {
    const work = assess({ overseasMonths: 96, australianMonths: 60 }).score.factors.find(factor => factor.id === 'work')
    expect(work).toMatchObject({ raw: 30, points: 20, cap: 20 })
    expect(work?.children.map(child => child.points)).toEqual([15, 15])
  })

  it.each([
    [{ education: 'doctorate' }, 20], [{ education: 'bachelor' }, 15], [{ education: 'diploma' }, 10],
    [{ education: 'trade' }, 10], [{ education: 'recognised' }, 10],
    [{ specialistEducation: true }, 10], [{ professionalYear: true }, 5], [{ communityLanguage: true }, 5],
    [{ australianStudy: true }, 5], [{ australianStudy: true, regionalStudy: true }, 10], [{ regionalStudy: true }, 0],
    [{ partner: 'none' }, 10],
    [{ partner: 'applying', partnerEnglish: 'below', partnerSkilled: true }, 0],
    [{ partner: 'applying' }, 5],
    [{ partner: 'applying', partnerSkilled: true }, 10],
    [{ partner: 'applying', partnerSkilled: true, partnerUnder45: false }, 5],
    [{ visa: '190' }, 5], [{ visa: '491' }, 15]
  ] as [Partial<AustraliaAnswers>, number][])('%o gives %i', (answers, points) => expect(alone(answers)).toBe(points))
})

describe('test from 1 July 2027', () => {
  it.each([[18, 35], [20, 35], [21, 40], [29, 40], [30, 32], [33, 32], [34, 24], [36, 24], [37, 16], [39, 16], [40, 8], [41, 8], [42, 4], [43, 4], [44, 0]])('age %i gives %i', (age, points) => {
    expect(total({ ...nothing, age }, later)).toBe(points)
  })

  it.each([
    [{ overseasMonths: 23 }, 0], [{ overseasMonths: 24 }, 20], [{ overseasMonths: 12, australianMonths: 12 }, 20],
    [{ overseasMonths: 24, skillLevel: '2' }, 10], [{ overseasMonths: 120, skillLevel: 'other' }, 0],
    [{ skillLevel: 'mixed', level1Months: 12, level2Months: 12 }, 0],
    [{ skillLevel: 'mixed', level1Months: 12, level2Months: 24 }, 10],
    [{ skillLevel: 'mixed', level1Months: 24, level2Months: 24 }, 20],
    [{ education: 'doctorate' }, 50], [{ education: 'bachelor' }, 20], [{ education: 'trade' }, 10],
    [{ specialistEducation: true, professionalYear: true }, 0],
    [{ communityLanguage: true }, 5], [{ australianStudy: true, regionalStudy: true }, 5],
    [{ visa: '190', australianStudy: true, regionalStudy: true }, 10]
  ] as [Partial<AustraliaAnswers>, number][])('%o gives %i', (answers, points) => expect(alone(answers, later)).toBe(points))

  it.each([
    ['none', 'competent', 0], ['none', 'proficient', 5], ['none', 'superior', 10],
    ['bachelor', 'below', 5], ['bachelor', 'proficient', 10], ['bachelor', 'superior', 15],
    ['doctorate', 'competent', 10], ['doctorate', 'proficient', 15], ['doctorate', 'superior', 20]
  ] as const)('partner with education %s and %s English gives %i, and nothing from 45', (partnerEducation, partnerEnglish, points) => {
    const partner = { partner: 'applying', partnerEducation, partnerEnglish } as const
    expect(alone(partner, later)).toBe(points)
    expect(alone({ ...partner, partnerUnder45: false }, later)).toBe(0)
  })

  it('names the priority list only when it could change the total', () => {
    expect(assess({ education: 'bachelor' }, later).score).toMatchObject({ guaranteed: 112, possible: 142, unresolved: [{ kind: 'rule', id: 'priority_skills' }] })
    expect(assess({ education: 'doctorate' }, later).score).toMatchObject({ guaranteed: 142, possible: 142, unresolved: [] })
  })

  it('never counts an unpublished state group, but can try one out', () => {
    const { score, basis } = assess({ visa: '190', education: 'doctorate' }, later)
    expect(basis).toBe('confirmed')
    expect(score).toMatchObject({ guaranteed: 142, possible: 167, unresolved: [{ kind: 'rule', id: 'state_group' }] })
    const trial = assess({ visa: '491', education: 'doctorate' }, later, { stateGroup: 3 })
    expect(trial.basis).toBe('hypothetical')
    expect(trial.score).toMatchObject({ guaranteed: 157, unresolved: [] })
  })

  it('has no confirmed pass mark, so no total reaches it', () => {
    const { score, outcome } = assess({ education: 'doctorate', english: 'superior', occupation: 'yes', skillsAssessment: 'yes' }, later)
    expect(score.threshold.kind).toBe('unconfirmed')
    expect(score.reached).toBe('unknown')
    expect(outcome).toBe('unknown')
  })
})

describe('dates', () => {
  it('changes rules between 30 June and 1 July 2027', () => {
    const on = (application: string) => assess({}, { assessed: '2026-12-23', invitation: '2027-06-01', application }).ruleVersion
    expect(on('2027-06-30')).toBe('au-current')
    expect(on('2027-07-01')).toBe('au-2027-07')
  })

  it('counts age on the invitation date, not the application date', () => {
    const answers = { ...nothing, birthDate: '1994-06-15' }
    expect(total(answers, { assessed: '2026-12-23', invitation: '2027-06-14', application: '2027-06-20' })).toBe(30)
    expect(total(answers, { assessed: '2026-12-23', invitation: '2027-06-15', application: '2027-06-20' })).toBe(25)
  })

  it('refuses dates in the wrong order, impossible dates and dates before our rules', () => {
    expect(() => assess({}, { assessed: '2026-12-23', invitation: '2027-02-02', application: '2027-02-01' })).toThrow('order')
    expect(() => assess({}, { assessed: '2026-12-23', application: '2027-02-30' })).toThrow('invalid')
    expect(() => assess({}, { assessed: '2026-12-01' })).toThrow('no_rules')
  })

  it('reports the next birthday that changes the score', () => {
    expect(assess({ birthDate: '1994-06-15' }).ageChanges).toEqual({
      state: 'found',
      items: [{ affects: 'score', date: '2027-06-15', age: 33, delta: -5, before: 'met', after: 'met' }]
    })
    expect(assess({ birthDate: '1994-07-15' }).ageChanges.state).toBe('none')
    expect(assess({ age: 30 }, later).ageChanges.items).toMatchObject([{ date: null, age: 34, delta: -8 }])
    expect(assess({ age: 44 }, later).ageChanges.items).toMatchObject([{ affects: 'eligibility', age: 45, after: 'not_met' }])
    expect(assess({ birthDate: '2002-02-28' }, later).ageChanges.items).toMatchObject([{ date: '2032-02-28', age: 30 }])
    expect(assess({ birthDate: '2004-02-29' }, later).ageChanges.items).toMatchObject([{ date: '2034-03-01', age: 30 }])
  })
})

describe('conditions other than points', () => {
  const ready = { occupation: 'yes', skillsAssessment: 'yes' } as const

  it('is met only when the points and every condition are', () => {
    expect(assess(ready).outcome).toBe('met')
    expect(assess({}).outcome).toBe('unknown')
    expect(assess({ ...ready, skillsAssessment: 'no' }).outcome).toBe('not_met')
    expect(assess({ ...ready, age: 45, english: 'superior', overseasMonths: 96, education: 'doctorate' })).toMatchObject({ outcome: 'not_met', score: { reached: 'met' } })
    expect(assess({ ...ready, english: 'below', overseasMonths: 96 }).outcome).toBe('not_met')
    expect(assess({ ...ready, overseasMonths: 0, english: 'competent' })).toMatchObject({ outcome: 'not_met', eligibility: { outcome: 'met' } })
  })

  it('asks for a nomination on 190 and 491 only', () => {
    expect(checkOf(assess(ready).eligibility, 'nomination_190')).toBeUndefined()
    expect(checkOf(assess({ ...ready, visa: '190' }).eligibility, 'nomination_190')?.outcome).toBe('unknown')
    expect(assess({ ...ready, visa: '491', nomination: 'yes' }).outcome).toBe('met')
  })

  it('never assumes that an undated application is on time', () => {
    const { eligibility } = assess(ready, { assessed: '2026-12-23', invitation: '2026-12-20', invited: { score: 65, relationshipChanged: false } })
    expect(checkOf(eligibility, 'invitation_deadline')?.outcome).toBe('unknown')
  })

  it('checks the deadline and the score stated in an invitation', () => {
    const invited = (application: string, score: number, relationshipChanged = false) =>
      assess(ready, { assessed: '2026-12-23', invitation: '2027-04-20', application, invited: { score, relationshipChanged } }).eligibility
    expect(checkOf(invited('2027-06-19', 70), 'invitation_deadline')?.outcome).toBe('met')
    expect(checkOf(invited('2027-06-20', 70), 'invitation_deadline')?.outcome).toBe('not_met')
    expect(checkOf(invited('2027-06-19', 70), 'invitation_score')?.outcome).toBe('met')
    expect(checkOf(invited('2027-06-19', 75), 'invitation_score')?.outcome).toBe('not_met')
    expect(checkOf(invited('2027-06-19', 75, true), 'invitation_score')?.outcome).toBe('unknown')
  })
})

describe('suggestions', () => {
  const list = (answers: Partial<AustraliaAnswers>, dates = now) => Object.fromEntries(assess(answers, dates).suggestions.map(item => [item.change, item.delta]))

  it('recalculates each change on its own', () => {
    expect(list({})).toEqual({
      visa_491: 15, english_superior: 10, work_overseas: 5, work_australia: 5, education_doctorate: 5,
      australian_study: 5, professional_year: 5, community_language: 5, visa_190: 5
    })
  })

  it('leaves out changes that add nothing or depend on an unpublished rule', () => {
    expect(list({}, later)).toEqual({ english_superior: 20, education_doctorate: 30, australian_study: 5, community_language: 5 })
    expect(list({ overseasMonths: 96, australianMonths: 36 })).not.toHaveProperty('work_australia')
  })
})

describe('stored answers', () => {
  it('keeps valid answers and drops anything else', () => {
    expect(readAustraliaAnswers({ age: 35, visa: '491', english: 'fluent', overseasMonths: 9999, australianStudy: 'yes', birthDate: '2000-02-30', extra: 1 }))
      .toEqual({ ...australiaSample, age: 35, visa: '491' })
    expect(readAustraliaAnswers(null)).toEqual(australiaSample)
    const changed: AustraliaAnswers = { ...australiaSample, birthDate: '1990-05-01', partnerEnglish: 'superior', partnerEducation: 'doctorate', nomination: 'yes', occupation: 'no' }
    expect(readAustraliaAnswers(JSON.parse(JSON.stringify(changed)))).toEqual(changed)
  })
})
