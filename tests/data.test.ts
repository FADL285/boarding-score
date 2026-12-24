import { describe, expect, it } from 'vitest'
import australia from '../data/australia.json'
import austria from '../data/austria.json'
import compare from '../data/compare.json'
import canada from '../data/canada.json'
import draws from '../data/draws.json'
import dv from '../data/dv.json'
import fees from '../data/fees.json'
import germany from '../data/germany.json'
import nominations from '../data/nominations.json'
import sources from '../data/sources.json'
import timeline from '../data/timeline.json'
import ar from '../i18n/locales/ar.json'
import en from '../i18n/locales/en.json'
import { addDays } from '../lib/core'
import { australiaSchema, austriaSchema, canadaSchema, compareSchema, drawsSchema, dvSchema, feesSchema, germanySchema, nominationsSchema, sourcesSchema, timelineSchema } from '../lib/schemas'

type Sourced = { sources: string[], sourceType: string, lastVerified: string }

function sourcedValues(value: unknown): Sourced[] {
  if (typeof value !== 'object' || value === null) return []
  return [...('sources' in value ? [value as Sourced] : []), ...Object.values(value).flatMap(sourcedValues)]
}

describe('rule data', () => {
  it('matches the schemas', () => {
    sourcesSchema.parse(sources)
    australiaSchema.parse(australia)
    austriaSchema.parse(austria)
    canadaSchema.parse(canada)
    germanySchema.parse(germany)
    drawsSchema.parse(draws)
    compareSchema.parse(compare)
    feesSchema.parse(fees)
    nominationsSchema.parse(nominations)
    timelineSchema.parse(timeline)
    dvSchema.parse(dv)
  })

  it('names real sources, and calls a value official only when all of them are', () => {
    const known = new Map(sources.map(source => [source.id, source]))
    expect(known.size).toBe(sources.length)
    const values = sourcedValues([australia, austria, canada, compare, draws, dv, fees, germany, nominations, timeline])
    expect(values.length).toBeGreaterThan(5)
    for (const value of values) {
      for (const id of value.sources) {
        expect(known.has(id), id).toBe(true)
        if (value.sourceType === 'official') expect(known.get(id)?.official, id).toBe(true)
      }
    }
  })

  it('has versions that follow each other without a gap or an overlap', () => {
    australia.versions.forEach((version, index) => {
      const next = australia.versions[index + 1]
      if (next) expect(next.from).toBe(addDays(version.until!, 1))
      else expect(version.until).toBeNull()
    })
  })

  it('lists draws from the newest, each once', () => {
    const numbers = draws.rounds.map(round => round.number)
    expect(numbers).toEqual([...new Set(numbers)].sort((a, b) => b - a))
  })

  it('has age bands that follow each other', () => {
    for (const { age } of [...australia.versions, canada.crs, canada.programs.worker]) {
      age.forEach((band, index) => {
        expect(band.min).toBeLessThanOrEqual(band.max)
        if (index) expect(band.min).toBe(age[index - 1]!.max + 1)
      })
    }
  })

  it('keeps the formula of each calculated pay threshold, and the formula gives its amount', () => {
    for (const row of compare.flatMap(route => route.pay)) {
      expect('formula' in row).toBe(row.sourceType === 'derived')
      if ('formula' in row) {
        const [left, right] = String(row.formula).split(' * ').map(Number)
        expect(left! * right!).toBeCloseTo(row.amount, 2)
      }
    }
  })

  it('describes every language condition in both languages', () => {
    for (const route of compare.filter(({ language }) => language === 'needed' || language === 'points')) {
      for (const texts of [en, ar]) {
        expect((texts.route as Record<string, { language?: string }>)[route.id]?.language, route.id).toBeTruthy()
      }
    }
  })

  it('shows one amount for each pay threshold on any day', () => {
    for (const route of compare) {
      for (const day of ['2026-12-24', '2027-01-01', '2027-07-01']) {
        const ids = route.pay.filter(row => (!row.from || row.from <= day) && (!row.until || row.until >= day)).map(row => row.id)
        expect(new Set(ids).size, `${route.id} ${day}`).toBe(ids.length)
      }
    }
  })
})
