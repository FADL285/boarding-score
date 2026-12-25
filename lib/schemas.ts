import { z } from 'zod'

const date = z.iso.date()
const points = z.number().int().positive()
const item = z.string().regex(/^6D\d+[A-Z]?\d*$/)
const english = z.enum(['competent', 'proficient', 'superior'])
const sourced = {
  sources: z.array(z.string()).min(1),
  sourceType: z.enum(['official', 'derived', 'secondary']),
  lastVerified: date
}
const single = z.strictObject({ item, points })
const months = z.array(z.strictObject({ item, months: points, points })).min(1)
const nomination = z.array(z.strictObject({ item, points, group: z.number().int().min(1).max(5).nullable() }))

export const sourcesSchema = z.array(z.strictObject({
  id: z.string(),
  title: z.string(),
  publisher: z.string(),
  url: z.url({ protocol: /^https$/ }),
  official: z.boolean()
}))

const australiaVersion = z.strictObject({
  id: z.enum(['au-current', 'au-2027-07']),
  from: date,
  until: date.nullable(),
  ...sourced,
  passMark: z.strictObject({ value: points.nullable(), ...sourced }),
  age: z.array(z.strictObject({ item, min: points, max: points, points })),
  english: z.array(z.strictObject({ item, level: english, points })),
  work: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('place'), overseas: months, australian: months, cap: single }),
    z.strictObject({ kind: z.literal('skill_level'), level1: months, level2: months })
  ]),
  education: z.array(z.strictObject({ item, level: z.enum(['doctorate', 'bachelor', 'diploma', 'trade', 'recognised']), points })),
  prioritySkills: single.nullable(),
  specialistEducation: single.nullable(),
  professionalYear: single.nullable(),
  australianStudy: single,
  communityLanguage: single,
  regionalStudy: z.strictObject({ item, points, visas: z.array(z.enum(['189', '190', '491'])) }),
  partner: z.array(z.strictObject({
    item,
    points,
    who: z.enum(['none', 'applying']),
    under45: z.literal(true).optional(),
    skilled: z.literal(true).optional(),
    education: z.enum(['bachelor', 'doctorate']).optional(),
    english: english.optional()
  })),
  nomination: z.strictObject({ 189: nomination, 190: nomination, 491: nomination })
})

export const australiaSchema = z.strictObject({
  maxAge: z.strictObject({ value: points, ...sourced }),
  minEnglish: z.strictObject({ value: english, ...sourced }),
  invitationDays: z.strictObject({ value: points, ...sourced }),
  ielts: z.strictObject({ competent: points, proficient: points, superior: points, ...sourced }),
  versions: z.array(australiaVersion)
})

const pair = { with: z.number().int().nonnegative(), without: z.number().int().positive() }
const credential = z.enum(['secondary', 'one_year', 'two_years', 'bachelor', 'two_credentials', 'master', 'doctorate'])
const level = z.enum(['130', '150', '200'])
const clb = z.number().int().min(4).max(10)
const byClb = z.array(z.strictObject({ clb, points }))
const byYears = z.array(z.strictObject({ years: points, points }))
const byLevel = z.array(z.strictObject({ level, points }))
const byCredential = z.array(z.strictObject({ level: credential, points }))
const lowerHigher = z.strictObject({ lower: points, higher: points })

export const canadaSchema = z.strictObject({
  crs: z.strictObject({
    id: z.literal('ca-2026-11'),
    from: date,
    until: date.nullable(),
    ...sourced,
    maximum: points,
    age: z.array(z.strictObject({ min: points, max: points, ...pair })),
    education: z.array(z.strictObject({ level: credential, ...pair })),
    firstLanguage: z.array(z.strictObject({ clb, ...pair })),
    secondLanguage: z.array(z.strictObject({ clb, ...pair })),
    secondLanguageCap: z.strictObject(pair),
    canadianWork: z.array(z.strictObject({ years: points, ...pair })),
    highWageWork: byLevel,
    jobOffer: byLevel,
    spouse: z.strictObject({ education: byCredential, language: byClb, canadianWork: byYears }),
    transferability: z.strictObject({
      max: points,
      pairMax: points,
      education: z.array(z.strictObject({ levels: z.array(credential), lower: points, higher: points })),
      foreignWork: z.array(z.strictObject({ years: points, lower: points, higher: points })),
      certificate: lowerHigher,
      languageLevels: lowerHigher,
      certificateLevels: lowerHigher,
      canadianYears: lowerHigher
    }),
    additional: z.strictObject({
      max: points,
      sibling: points,
      frenchLevel: clb,
      englishLevel: clb,
      french: points,
      frenchWithEnglish: points,
      study: z.array(z.strictObject({ credential: z.enum(['one_year', 'two_years', 'graduate', 'three_years']), points })),
      nomination: points
    })
  }),
  programs: z.strictObject({
    worker: z.strictObject({
      ...sourced,
      passMark: points,
      minLanguage: clb,
      minYears: points,
      firstLanguage: byClb,
      secondLanguage: z.strictObject({ clb, points }),
      education: byCredential,
      work: byYears,
      age: z.array(z.strictObject({ min: points, max: points, points })),
      arrangedEmployment: points,
      adaptability: z.strictObject({
        max: points,
        partnerLanguage: z.strictObject({ clb, points }),
        study: points,
        partnerStudy: points,
        work: points,
        partnerWork: points,
        arrangedEmployment: points,
        relatives: points
      })
    }),
    experience: z.strictObject({ ...sourced, minYears: points, minLanguage: z.strictObject({ '0-1': clb, '2-3': clb }) }),
    trades: z.strictObject({ ...sourced, minLanguage: z.strictObject({ speaking: clb, listening: clb, reading: clb, writing: clb }) })
  }),
  ielts: z.strictObject({ ...sourced, levels: z.array(z.strictObject({ clb, scores: z.array(z.string()).length(4) })) }),
  funds: z.strictObject({ ...sourced, amounts: z.array(points), eachAdditional: points })
})

export const drawsSchema = z.strictObject({
  ...sourced,
  rounds: z.array(z.strictObject({
    number: points,
    date,
    category: z.enum(['researchers', 'french', 'military', 'experience', 'nominee', 'stem', 'transport', 'trades']),
    invitations: points,
    cutoff: points
  }))
})

const byBand = z.array(z.strictObject({ level: z.string(), points }))

export const austriaSchema = z.strictObject({
  id: z.literal('at-vhq'),
  ...sourced,
  threshold: points,
  maximum: points,
  qualifications: z.strictObject({ max: points, degree: byBand, salary: z.array(z.strictObject({ band: z.enum(['50', '60', '70']), points })), research: points, awards: points }),
  work: z.strictObject({ max: points, halfYear: points, inAustria: points }),
  language: z.strictObject({ max: points, main: byBand, other: points }),
  age: z.array(z.strictObject({ under: points, points })),
  studies: byBand
})

export const germanySchema = z.strictObject({
  id: z.literal('de-oc'),
  ...sourced,
  threshold: points,
  points: z.strictObject({
    partialRecognition: points,
    german: byBand,
    englishC1: points,
    experience: byBand,
    shortage: points,
    age: z.array(z.strictObject({ max: points, points })),
    stay: points,
    spouse: points
  }),
  livingCosts: z.strictObject({ ...sourced, monthly: z.array(z.strictObject({ year: z.number().int(), amount: points.nullable() })) })
})

export type AustriaRules = z.infer<typeof austriaSchema>
export type GermanyRules = z.infer<typeof germanySchema>
export type CanadaRules = z.infer<typeof canadaSchema>
export type Draws = z.infer<typeof drawsSchema>
export type Source = z.infer<typeof sourcesSchema>[number]
export type AustraliaRules = z.infer<typeof australiaSchema>
export type AustraliaVersion = AustraliaRules['versions'][number]

const currency = z.enum(['AUD', 'CAD', 'DKK', 'EUR', 'GBP', 'SEK'])
const country = z.enum(['australia', 'canada', 'austria', 'germany', 'netherlands', 'ireland', 'luxembourg', 'uk', 'sweden', 'denmark'])
const money = z.number().positive()

export const compareSchema = z.array(z.strictObject({
  id: z.string(),
  country,
  /** `later` lets you arrive first and find the job there. `optional` adds points or opens a program. */
  jobOffer: z.enum(['no', 'optional', 'later', 'yes']),
  /** `not_listed`: the page or law we read sets no language condition. `null`: we could not confirm one either way. */
  language: z.enum(['needed', 'points', 'not_listed']).nullable(),
  calculator: z.enum(['australia', 'canada', 'austria', 'germany']).nullable(),
  points: z.strictObject({ needed: points, maximum: points }).nullable(),
  pay: z.array(z.strictObject({
    id: z.string(),
    amount: money.nullable(),
    currency,
    period: z.enum(['year', 'month']),
    from: date.nullable(),
    until: date.nullable(),
    formula: z.string().optional(),
    ...sourced
  })),
  ...sourced,
  /** Nationalities the route is limited to. */
  countries: z.array(z.string().length(2)).nullable()
}))

/** `none` means this person does not pay it. `null` means the amount is not confirmed. */
const fee = money.nullable().or(z.literal('none'))

export const feesSchema = z.array(z.strictObject({
  id: z.string(),
  currency,
  charges: z.array(z.strictObject({ id: z.string(), main: fee, partner: fee, child: fee, maximum: money.nullable() })).min(1),
  conditional: z.array(z.strictObject({ id: z.string(), amount: money })),
  ...sourced
}))

/** What a state charges to nominate someone, before GST. `interest` is charged earlier, to register interest. */
export const nominationsSchema = z.array(z.strictObject({ id: z.string(), fee: money.nullable(), interest: money.nullable(), ...sourced }))

export const timelineSchema = z.array(z.strictObject({ id: z.string(), date, country, ...sourced }))

export const dvSchema = z.strictObject({
  program: z.string(),
  opens: date.nullable(),
  closes: date.nullable(),
  officialSite: z.url({ protocol: /^https$/ }),
  /** When papers on whether the orders stay paused are due. Not decision dates. */
  filings: z.tuple([date, date]),
  orders: z.array(z.strictObject({ id: z.string(), date, ...sourced })),
  entry: z.strictObject({
    fee: z.strictObject({ currency: z.string(), amount: z.number() }),
    /** The day the passport rule took effect. */
    passportFrom: date,
    visas: z.int(),
    /** The most visas one country can receive in a year, as a percentage. */
    countryShare: z.int(),
    ...sourced
  }),
  ...sourced
})

export type RouteFees = z.infer<typeof feesSchema>[number]
export type ComparedRoute = z.infer<typeof compareSchema>[number]
export type DvStatus = z.infer<typeof dvSchema>
