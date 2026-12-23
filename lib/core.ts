import type { Bounds, Check, Factor, Outcome, Threshold } from './types'

export class DatesRefused extends Error {
  constructor(readonly code: 'invalid' | 'order' | 'no_rules') {
    super(`Dates refused: ${code}`)
  }
}

const day = 86_400_000

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false
  const time = Date.parse(value)
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value)
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * day).toISOString().slice(0, 10)
}

export function ageOn(birthDate: string, date: string): number {
  return Number(date.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (date.slice(5) < birthDate.slice(5) ? 1 : 0)
}

/** The day a person reaches an age. Someone born on 29 February gets there on 1 March in a common year. */
export function birthday(birthDate: string, age: number): string {
  const date = `${Number(birthDate.slice(0, 4)) + age}${birthDate.slice(4)}`
  const exists: boolean = isDate(date)
  return exists ? date : `${date.slice(0, 4)}-03-01`
}

export function allOf(outcomes: Outcome[]): Outcome {
  const relevant = outcomes.filter(outcome => outcome !== 'not_applicable')
  if (!relevant.length) return 'not_applicable'
  if (relevant.includes('not_met')) return 'not_met'
  return relevant.includes('unknown') ? 'unknown' : 'met'
}

export function all(id: string, checks: Check[]): Check {
  return { id, mode: 'all', checks, outcome: allOf(checks.map(check => check.outcome)) }
}

export function compare(score: Pick<Bounds, 'guaranteed' | 'possible'>, needed: number): Outcome {
  if (score.guaranteed >= needed) return 'met'
  return score.possible !== null && score.possible < needed ? 'not_met' : 'unknown'
}

export function reaches(score: Pick<Bounds, 'guaranteed' | 'possible'>, threshold: Threshold): Outcome {
  return threshold.kind === 'fixed' ? compare(score, threshold.value) : 'unknown'
}

/** Only for factors whose unknowns do not depend on each other. */
export function addUp(factors: Factor[]): Bounds {
  return {
    guaranteed: factors.reduce((sum, factor) => sum + factor.points, 0),
    possible: factors.reduce<number | null>((sum, factor) => sum === null || factor.possible === null ? null : sum + factor.possible, 0),
    maximum: null,
    factors,
    unresolved: factors.flatMap(factor => factor.unresolved)
  }
}
