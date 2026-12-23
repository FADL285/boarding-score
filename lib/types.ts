export type SourceId = string
export type Message = { id: string, params?: Record<string, string | number> }
export type Unresolved = { kind: 'answer' | 'rule', id: string }
export type Outcome = 'met' | 'not_met' | 'unknown' | 'not_applicable'

export type Threshold
  = | { kind: 'fixed', value: number, sources: SourceId[] }
    | { kind: 'unconfirmed', sources: SourceId[] }

export type Factor = {
  id: string
  /** Lines up the same factor across two rule versions. */
  compareKey: string
  combine: 'sum' | 'highest' | 'capped_sum'
  /** Before the cap. */
  raw: number
  /** Guaranteed points, after the cap. */
  points: number
  /** The most it could be once unknowns are settled. */
  possible: number | null
  cap: number | null
  unresolved: Unresolved[]
  children: Factor[]
  sources: SourceId[]
}

export type Check
  = | { id: string, outcome: Outcome, reason: Message, sources: SourceId[] }
    | { id: string, outcome: Outcome, mode: 'all' | 'any', checks: Check[], score?: Score }

export type Bounds = {
  guaranteed: number
  possible: number | null
  maximum: number | null
  factors: Factor[]
  unresolved: Unresolved[]
}

export type Score
  = | { mode: 'not_needed' }
    | ({ mode: 'ranking' } & Bounds)
    | PointsScore

export type PointsScore = { mode: 'points', threshold: Threshold, reached: Outcome } & Bounds

export type AgeChange = {
  affects: 'score' | 'grid' | 'eligibility'
  /** Null when only an age, not a birth date, is known. */
  date: string | null
  age: number
  /** Null when an unknown rule decides it. */
  delta: number | null
  before: Outcome
  after: Outcome
}

export type DateInput = { kind: 'actual' | 'hypothetical', date: string } | { kind: 'not_given' }

export type Suggestion<Answers> = { change: string, params: Record<string, string | number>, delta: number, answers: Partial<Answers> }

export type Assessment<Answers = unknown> = {
  /** Hypothetical when it uses a picked value for an unpublished rule. */
  basis: 'confirmed' | 'hypothetical'
  route: string
  ruleVersion: string
  dates: { assessed: string, invitation: DateInput, application: DateInput }
  score: Score
  eligibility: Check
  outcome: Outcome
  ageChanges: { state: 'found' | 'none' | 'unknown', items: AgeChange[] }
  suggestions: Suggestion<Answers>[]
  assumptions: Message[]
}
