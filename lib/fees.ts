import type { DvStatus, RouteFees } from './schemas'

export type Family = { partner: boolean, children: number }
export type FeeLine = { id: string, amount: number | null }
export type FeeTotal = {
  lines: FeeLine[]
  /** Everything confirmed. */
  total: number
  /** False when a charge that applies has no confirmed amount. */
  complete: boolean
}

const countries = { au: 'australia', ca: 'canada', at: 'austria', de: 'germany' } as const
export type FeeCountry = typeof countries[keyof typeof countries]

/** For the ids in `fees.json`, such as `au-189`. The calculators name their routes in another way. */
export function countryOf(route: string): FeeCountry {
  return countries[route.slice(0, 2) as keyof typeof countries]
}

export const familySample: Family = { partner: false, children: 0 }
export const mostChildren = 8

export function readFamily(stored: unknown): Family {
  const { partner, children } = Object(stored) as Partial<Family>
  return {
    partner: partner === true,
    children: Number.isInteger(children) && children! >= 0 && children! <= mostChildren ? children! : 0
  }
}

export function totalFees(route: RouteFees, family: Family): FeeTotal {
  const lines = route.charges.map(({ id, main, partner, child, maximum }) => {
    const parts = [main, ...(family.partner ? [partner] : []), ...Array.from({ length: family.children }, () => child)]
      .filter(part => part !== 'none')
    if (parts.some(part => part === null)) {
      // What is confirmed still counts, so it gets its own line beside the unconfirmed rest.
      const confirmed = parts.reduce<number>((sum, part) => sum + (part ?? 0), 0)
      return confirmed ? [{ id, amount: confirmed }, { id: `${id}_family`, amount: null }] : [{ id, amount: null }]
    }
    const sum = parts.reduce<number>((total, part) => total + part!, 0)
    return [{ id, amount: maximum === null ? sum : Math.min(sum, maximum) }]
  }).flat()
  return {
    lines,
    total: lines.reduce((sum, line) => sum + (line.amount ?? 0), 0),
    complete: lines.every(line => line.amount !== null)
  }
}

/** Dates decide the state, so an entry period ends by itself. Without a closing date it stays open. */
export function dvState({ opens, closes }: Pick<DvStatus, 'opens' | 'closes'>, today: string): 'open' | 'closed_until' | 'closed' | 'not_open' {
  if (!opens) return 'not_open'
  if (today < opens) return 'closed_until'
  return !closes || today <= closes ? 'open' : 'closed'
}
