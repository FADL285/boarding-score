import { z } from 'zod'
import texts from '../i18n/locales/en.json'
import { assessAustralia, australiaAnswerRules, australiaRules, australiaSample } from '../lib/australia'
import { assessAustria, austriaAnswerRules, austriaRules, austriaSample } from '../lib/austria'
import { assessCanada, canadaAnswerRules, canadaRules, canadaSample } from '../lib/canada'
import type { AnswerRules } from '../lib/core'
import { assessGermany, germanyAnswerRules, germanyRules, germanySample } from '../lib/germany'
import type { Assessment } from '../lib/types'

export type Dates = { invitation?: string, application?: string }
export type Route = {
  /** Strict, so a misspelled answer is refused and never ignored. */
  schema: z.ZodType<Record<string, unknown>>
  sample: Record<string, unknown>
  rules: object
  /** English texts for the ids in inputs and results. */
  texts: object
  assess: (answers: Record<string, unknown>, today: string, dates: Dates) => Assessment
}
type Country = 'australia' | 'canada' | 'austria' | 'germany'

/** For answers whose question on the page is not stored under the same name. */
const ownQuestions: Record<string, string> = {
  birthDate: 'Used in place of age when given. Prefer age, because a birth date is personal.',
  overseasMonths: texts.australia.q.overseas,
  australianMonths: texts.australia.q.australian,
  level1Months: texts.australia.q.level1,
  level2Months: texts.australia.q.level2,
  nomination: 'Nominated by a state, territory or province. For subclass 491, eligible family sponsorship counts too.',
  first: 'CLB levels in the first official language: speaking, listening, reading, writing. 3 means below 4.',
  second: 'CLB levels in the other official language: speaking, listening, reading, writing. Used only when secondTested is true.',
  secondTested: 'Whether the other official language was tested too.'
}

function schemaFor(country: Country, sample: object, { options, ranges }: AnswerRules): Route['schema'] {
  const { q, extras } = texts[country] as { q: Record<string, string>, extras?: Record<string, string> }
  const fields = Object.entries(sample).map(([key, value]) => {
    const [least, most] = ranges[key] ?? [0, 0]
    const number = z.int().min(least).max(most)
    const field = key === 'birthDate'
      ? z.iso.date().nullable()
      : typeof value === 'boolean'
        ? z.boolean()
        : Array.isArray(value)
          ? z.array(number).length(value.length)
          : typeof value === 'number' ? number : z.enum(options[key]!)
    const question = [q[key] ?? extras?.[key] ?? ownQuestions[key], q[`${key}Note`]].filter(Boolean).join(' ')
    return [key, field.describe(question).optional()] as const
  })
  return z.strictObject(Object.fromEntries(fields))
}

/** Answers reach `assess` only after the schema has accepted them. */
function route<Answers extends object>(
  country: Country, sample: Answers, answerRules: AnswerRules, rules: object,
  assess: (answers: Answers, today: string, dates: Dates) => Assessment<Answers>
): Route {
  return {
    schema: schemaFor(country, sample, answerRules), sample: { ...sample } as Route['sample'], rules, texts: texts[country],
    assess: (answers, today, dates) => assess({ ...sample, ...answers }, today, dates) as Assessment
  }
}

export const routes: Record<Country, Route> = {
  australia: route('australia', australiaSample, australiaAnswerRules, australiaRules, (answers, assessed, dates) => assessAustralia(answers, { assessed, ...dates })),
  canada: route('canada', canadaSample, canadaAnswerRules, canadaRules, (answers, assessed) => assessCanada(answers, { assessed })),
  austria: route('austria', austriaSample, austriaAnswerRules, austriaRules, (answers, assessed) => assessAustria(answers, { assessed })),
  germany: route('germany', germanySample, germanyAnswerRules, germanyRules, (answers, assessed) => assessGermany(answers, { assessed }))
}
export const routeIds = Object.keys(routes) as [Country, ...Country[]]
