import { describe, expect, it } from 'vitest'
import australia from '../data/australia.json'
import austria from '../data/austria.json'
import canada from '../data/canada.json'
import draws from '../data/draws.json'
import germany from '../data/germany.json'
import sources from '../data/sources.json'
import { addDays } from '../lib/core'
import { australiaSchema, austriaSchema, canadaSchema, drawsSchema, germanySchema, sourcesSchema } from '../lib/schemas'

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
  })

  it('names real sources, and calls a value official only when all of them are', () => {
    const known = new Map(sources.map(source => [source.id, source]))
    expect(known.size).toBe(sources.length)
    const values = sourcedValues([australia, austria, canada, draws, germany])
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
})
