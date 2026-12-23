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

export type Source = z.infer<typeof sourcesSchema>[number]
export type AustraliaRules = z.infer<typeof australiaSchema>
export type AustraliaVersion = AustraliaRules['versions'][number]
