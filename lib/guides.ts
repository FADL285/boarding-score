import australia from '../data/australia.json'
import austria from '../data/austria.json'
import canada from '../data/canada.json'
import compare from '../data/compare.json'
import draws from '../data/draws.json'
import fees from '../data/fees.json'
import germany from '../data/germany.json'
import guideSources from '../data/guides.json'

export const guideIds = ['australia', 'canada', 'austria', 'germany', 'job-offer-europe', 'sources-and-scams'] as const
export type GuideId = typeof guideIds[number]
export type GuideLanguage = 'en' | 'ar'

interface Sourced { sources: string[], sourceType: string, lastVerified: string }
/** An ISO date is written out in the language of the page, and `null` reads as "Not confirmed". */
type Value = number | string | null
interface Guide { values: Record<string, Value>, sources: Sourced[] }

interface Row { points: number }
interface Band extends Row { min: number, max: number }

const top = <T extends Row>(rows: T[]): T => rows.reduce((best, row) => row.points > best.points ? row : best)
const pointsFor = (rows: (Row & { level: string })[], level: string): number => rows.find(row => row.level === level)!.points

function australiaValues(): Record<string, Value> {
  const [now, later] = australia.versions as [typeof australia.versions[0], typeof australia.versions[1]]
  const ages = (prefix: string, bands: Band[]): Record<string, Value> => {
    const best = top(bands)
    return { [`${prefix}_age_points`]: best.points, [`${prefix}_age_min`]: best.min, [`${prefix}_age_max`]: best.max }
  }
  const groups = later.nomination[190].map(row => row.points)
  return {
    age_limit: australia.maxAge.value + 1,
    invitation_days: australia.invitationDays.value,
    ielts_competent: australia.ielts.competent,
    ielts_proficient: australia.ielts.proficient,
    ielts_superior: australia.ielts.superior,
    pass_mark: now.passMark.value,
    now_until: now.until,
    ...ages('now', now.age),
    now_superior: pointsFor(now.english, 'superior'),
    now_proficient: pointsFor(now.english, 'proficient'),
    now_work_cap: now.work.cap!.points,
    now_doctorate: pointsFor(now.education, 'doctorate'),
    now_bachelor: pointsFor(now.education, 'bachelor'),
    now_190: now.nomination[190][0]!.points,
    now_491: now.nomination[491][0]!.points,
    now_single: now.partner.find(row => row.who === 'none')!.points,
    new_from: later.from,
    ...ages('new', later.age),
    new_superior: pointsFor(later.english, 'superior'),
    new_proficient: pointsFor(later.english, 'proficient'),
    new_level1: later.work.level1![0]!.points,
    new_level2: later.work.level2![0]!.points,
    new_months: later.work.level1![0]!.months,
    new_doctorate: pointsFor(later.education, 'doctorate'),
    new_bachelor: pointsFor(later.education, 'bachelor'),
    new_priority: later.prioritySkills!.points,
    new_group_min: Math.min(...groups),
    new_group_max: Math.max(...groups),
    new_pass_mark: later.passMark.value
  }
}

/** Points on the grid for a person without a spouse. */
function canadaValues(): Record<string, Value> {
  const { crs, programs, funds } = canada
  const most = (rows: { without: number }[]): number => Math.max(...rows.map(row => row.without))
  const ages = crs.age.filter(row => row.without === most(crs.age))
  const round = draws.rounds.find(row => row.category === 'experience')!
  const abilities = 4
  const steps = guideSources.canada[0]!
  const times = guideSources.canadaTimes[0]!
  return {
    maximum: crs.maximum,
    rules_from: crs.from,
    age_points: most(crs.age),
    age_min: ages[0]!.min,
    age_max: ages.at(-1)!.max,
    age_none: crs.age.at(-1)!.max + 1,
    education: most(crs.education),
    language: most(crs.firstLanguage) * abilities,
    canadian_work: most(crs.canadianWork),
    high_wage: top(crs.highWageWork).points,
    job_offer: top(crs.jobOffer).points,
    combinations: crs.transferability.max,
    nomination: crs.additional.nomination,
    french: crs.additional.frenchWithEnglish,
    worker_mark: programs.worker.passMark,
    worker_language: programs.worker.minLanguage,
    experience_high: programs.experience.minLanguage['0-1'],
    experience_low: programs.experience.minLanguage['2-3'],
    trades_speaking: programs.trades.minLanguage.speaking,
    trades_reading: programs.trades.minLanguage.reading,
    funds_one: funds.amounts[0]!,
    profile_months: steps.profileMonths,
    apply_days: steps.applyDays,
    times_from: times.timesFrom,
    wait_experience: times.experience,
    wait_worker: times.worker,
    wait_nominee: times.nominee,
    round_number: round.number,
    round_date: round.date,
    round_invitations: round.invitations,
    round_cutoff: round.cutoff
  }
}

function austriaValues(): Record<string, Value> {
  const { qualifications, work, language, age, studies } = austria
  const [a, b, c] = age as [typeof age[0], typeof age[0], typeof age[0]]
  return {
    mark: austria.threshold,
    maximum: austria.maximum,
    qualifications: qualifications.max,
    degree: pointsFor(qualifications.degree, 'degree'),
    mint: pointsFor(qualifications.degree, 'mint'),
    doctorate: pointsFor(qualifications.degree, 'doctorate'),
    work: work.max,
    half_year: work.halfYear,
    in_austria: work.inAustria,
    language: language.max,
    a1: pointsFor(language.main, 'a1'),
    a2: pointsFor(language.main, 'a2'),
    other_language: language.other,
    age_a: a.under,
    age_a_points: a.points,
    age_b: b.under,
    age_b_points: b.points,
    age_c: c.under,
    age_c_points: c.points,
    studies: top(studies).points
  }
}

function germanyValues(): Record<string, Value> {
  const { points, livingCosts, threshold } = germany
  const [young, older] = points.age as [typeof points.age[0], typeof points.age[0]]
  const [first, second] = livingCosts.monthly as [typeof livingCosts.monthly[0], typeof livingCosts.monthly[0]]
  const cairo = guideSources.germany[0]!
  return {
    mark: threshold,
    partial: points.partialRecognition,
    german_a2: pointsFor(points.german, 'a2'),
    german_b1: pointsFor(points.german, 'b1'),
    german_b2: pointsFor(points.german, 'b2'),
    english: points.englishC1,
    work_two: pointsFor(points.experience, 'two'),
    work_five: pointsFor(points.experience, 'five'),
    shortage: points.shortage,
    age_a: young.max,
    age_a_points: young.points,
    age_b: older.max,
    age_b_points: older.points,
    stay: points.stay,
    spouse: points.spouse,
    living_a: first.amount,
    year_a: String(first.year),
    living_b: second.amount,
    year_b: String(second.year),
    living_total: cairo.total,
    insurance: cairo.insurance,
    visa_fee: fees.find(row => row.id === 'de-oc')!.charges[0]!.main
  }
}

function europeValues(): Record<string, Value> {
  const route = (id: string): typeof compare[number] => compare.find(row => row.id === id)!
  const { points } = route('at-shortage')
  const denmark = route('dk-cas')
  return {
    at_mark: points!.needed,
    at_maximum: points!.maximum,
    dk_from: denmark.pay[0]!.from,
    dk_countries: denmark.countries!.length
  }
}

export const guides: Record<GuideId, Guide> = {
  'australia': { values: australiaValues(), sources: [...australia.versions, australia.versions[0]!.passMark, australia.invitationDays, australia.ielts, ...guideSources.australia] },
  'canada': { values: canadaValues(), sources: [canada.crs, ...Object.values(canada.programs), canada.funds, draws, ...guideSources.canada, ...guideSources.canadaTimes] },
  'austria': { values: austriaValues(), sources: [austria] },
  'germany': { values: germanyValues(), sources: [germany, germany.livingCosts, ...guideSources.germany] },
  'job-offer-europe': { values: europeValues(), sources: guideSources.europe },
  'sources-and-scams': {
    values: { pass_mark: australia.versions[0]!.passMark.value },
    sources: guideSources.scams
  }
}

function written(value: Value, language: GuideLanguage): string {
  if (value === null) return language === 'ar' ? 'غير مؤكد' : 'Not confirmed'
  if (typeof value === 'number') return value.toLocaleString('en-GB')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(value))
}

/** Puts the rule values into a guide. A name with no value stops the build. */
export function fillGuide(markdown: string, id: GuideId, language: GuideLanguage): string {
  const { values } = guides[id]
  return markdown.replace(/\{(\w+)\}/g, (_, name: string) => {
    if (!(name in values)) throw new Error(`Guide ${id} has no value named ${name}`)
    return written(values[name]!, language)
  })
}

/** The first line is the title, and the paragraph under it is the lead. */
export function splitGuide(markdown: string): { title: string, lead: string, body: string } {
  const [title, lead, ...body] = markdown.trim().split('\n\n')
  return { title: title!.replace(/^# /, ''), lead: lead!, body: body.join('\n\n') }
}
