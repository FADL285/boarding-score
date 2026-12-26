import type { Bounds, Check, Factor, Message, Outcome, Suggestion, Threshold } from './types'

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

/** For the countries where one date decides everything. */
export function checkBirthDate(birthDate: string | null, assessed: string): void {
  if (!isDate(assessed) || (birthDate !== null && !isDate(birthDate))) throw new DatesRefused('invalid')
  if (birthDate && birthDate > assessed) throw new DatesRefused('order')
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

export function anyOf(outcomes: Outcome[]): Outcome {
  const relevant = outcomes.filter(outcome => outcome !== 'not_applicable')
  if (!relevant.length) return 'not_applicable'
  if (relevant.includes('met')) return 'met'
  return relevant.includes('unknown') ? 'unknown' : 'not_met'
}

export function any(id: string, checks: Check[]): Check {
  return { id, mode: 'any', checks, outcome: anyOf(checks.map(check => check.outcome)) }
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

export function best(rows: { points: number }[]): number {
  return Math.max(0, ...rows.map(row => row.points))
}

export type AnswerRules = { options: Record<string, readonly string[]>, ranges: Record<string, readonly [number, number]> }

/** Keeps every valid stored answer and falls back to the sample for the rest. */
export function readAnswers<Answers extends object>(sample: Answers, { options, ranges }: AnswerRules, stored: unknown): Answers {
  const input = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<string, unknown>
  const answers = { ...sample } as Record<string, unknown>
  for (const [key, fallback] of Object.entries(sample)) {
    const value = input[key]
    const range = ranges[key]
    const inRange = (item: unknown): boolean => Number.isInteger(item) && (item as number) >= range![0] && (item as number) <= range![1]
    const valid = key === 'birthDate'
      ? isDate(value)
      : range
        ? Array.isArray(fallback) ? Array.isArray(value) && value.length === fallback.length && value.every(inRange) : inRange(value)
        : options[key] ? options[key].includes(value as string) : typeof value === typeof fallback
    if (valid) answers[key] = value
  }
  return answers as Answers
}

export function factor(id: string, sources: string[], points: number, extra: Partial<Factor> = {}): Factor {
  return { id, compareKey: id, combine: 'sum', raw: points, points, possible: points, cap: null, unresolved: [], children: [], sources, ...extra }
}

export function capped(id: string, sources: string[], cap: number, children: Factor[]): Factor {
  const raw = children.reduce((sum, child) => sum + child.points, 0)
  const points = Math.min(raw, cap)
  return factor(id, sources, points, { combine: 'capped_sum', raw, cap, possible: points, children })
}

export function sum(id: string, sources: string[], children: Factor[]): Factor {
  return factor(id, sources, children.reduce((total, child) => total + child.points, 0), { children })
}

export const known = ['yes', 'no', 'unknown'] as const
export type Known = typeof known[number]

export function asked(answer: Known): Outcome {
  return answer === 'yes' ? 'met' : answer === 'no' ? 'not_met' : 'unknown'
}

export function when(condition: boolean): Outcome {
  return condition ? 'met' : 'not_met'
}

export function check(id: string, outcome: Outcome, sources: string[], params?: Message['params']): Check {
  return { id, outcome, sources, reason: { id: `${id}.${outcome}`, params } }
}

/** Scores each change on its own, and keeps those that add points, the best first. */
export function helpful<Answers>(
  options: Omit<Suggestion<Answers>, 'delta'>[],
  score: Pick<Bounds, 'guaranteed'>,
  scoreWith: (patch: Partial<Answers>) => Pick<Bounds, 'guaranteed'>
): Suggestion<Answers>[] {
  return options
    .map(option => ({ ...option, delta: scoreWith(option.answers).guaranteed - score.guaranteed }))
    .filter(({ delta }) => delta > 0)
    .sort((a, b) => b.delta - a.delta)
}
