import { describe, expect, it } from 'vitest'
import fees from '../data/fees.json'
import { dvState, readFamily, totalFees } from '../lib/fees'
import type { RouteFees } from '../lib/schemas'

const route = (id: string): RouteFees => (fees as RouteFees[]).find(item => item.id === id)!
const alone = { partner: false, children: 0 }

describe('fees', () => {
  it('adds the published charge of each person', () => {
    expect(totalFees(route('au-189'), alone)).toMatchObject({ total: 6135, complete: true })
    expect(totalFees(route('au-189'), { partner: true, children: 1 })).toMatchObject({ total: 6135 + 3070 + 1540, complete: true })
  })

  it('limits Canadian biometrics to the family maximum, and charges children no residence fee', () => {
    expect(totalFees(route('ca-ee'), alone)).toMatchObject({ total: 1590 + 85, complete: true })
    expect(totalFees(route('ca-ee'), { partner: true, children: 2 })).toMatchObject({ total: 1590 * 2 + 270 * 2 + 170, complete: true })
  })

  it('marks a total incomplete when a charge that applies is not confirmed', () => {
    expect(totalFees(route('au-190'), alone)).toMatchObject({ total: 6140, complete: false })
    expect(totalFees(route('at-vhq'), alone)).toMatchObject({ total: 195 + 218, complete: true })
    const family = totalFees(route('at-vhq'), { partner: true, children: 0 })
    expect(family).toMatchObject({ total: 195 + 218, complete: false })
    expect(family.lines).toContainEqual({ id: 'at_card_family', amount: null })
  })

  it('replaces damaged stored answers', () => {
    expect(readFamily({ partner: 'yes', children: 99 })).toEqual(alone)
    expect(readFamily(null)).toEqual(alone)
    expect(readFamily({ partner: true, children: 2 })).toEqual({ partner: true, children: 2 })
  })
})

describe('Diversity Visa state', () => {
  it('follows the entry period', () => {
    const period = { opens: '2027-01-10', closes: '2027-02-10' }
    expect(dvState({ opens: null, closes: null }, '2026-12-24')).toBe('not_open')
    expect(dvState(period, '2027-01-09')).toBe('closed_until')
    expect(dvState(period, '2027-01-10')).toBe('open')
    expect(dvState(period, '2027-02-10')).toBe('open')
    expect(dvState(period, '2027-02-11')).toBe('closed')
    expect(dvState({ opens: '2027-01-10', closes: null }, '2027-01-10')).toBe('open')
  })
})
