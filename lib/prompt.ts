import { ageOn } from './core'
import type { Assessment } from './types'

type Source = { id: string, title: string, url: string, official: boolean }
type PromptParts = { answers: object, results: { age: number }[], rules: object, sources: Source[] }

function sourceIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(sourceIds)
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, item]) => key === 'sources' ? item as string[] : sourceIds(item))
}

/** Every source a set of rules names. */
export function sourcesIn(rules: object, all: Source[]): Source[] {
  const used = new Set(sourceIds(rules))
  return all.filter(source => used.has(source.id))
}

/** Kept out because they only help the page, or are listed once under the sources. */
const pageOnly = ['sources', 'compareKey']
const trimmed = <Value extends object>(value: Value): Value => JSON.parse(JSON.stringify(value, (key, item) =>
  pageOnly.includes(key) || (Array.isArray(item) && !item.length) ? undefined : item))

/**
 * What the prepared prompt holds. A birth date, or a birthday that would give it away, becomes an age.
 * Each result has its own age, because two results can use two dates.
 */
export function promptParts<Answers extends { age: number, birthDate: string | null }>(
  answers: Answers, assessments: Assessment<Answers>[], rules: object, allSources: Source[], today: string
): PromptParts {
  const { birthDate, ...rest } = answers
  const { age: _, ...withoutAge } = rest
  const ageIn = (assumptions: Assessment<Answers>['assumptions']): number =>
    birthDate ? ageOn(birthDate, String(assumptions.find(item => item.id === 'age_on_date')?.params?.date ?? today)) : rest.age
  return {
    answers: birthDate ? withoutAge : rest,
    results: assessments.map(({ ageChanges, ...result }) => trimmed({
      age: ageIn(result.assumptions), ...result, ageChanges: ageChanges.items.map(({ date: _, ...item }) => item)
    })),
    rules,
    sources: sourcesIn(rules, allSources)
  }
}

type Titles = Record<keyof PromptParts, string>

/** The answers, result, rules and sources, without instructions or a question. */
export function promptData(titles: Titles, badge: (official: boolean) => string, parts: PromptParts): string {
  const block = (title: string, data: object): string => `## ${title}\n${JSON.stringify(data)}`
  return [
    block(titles.answers, parts.answers),
    block(titles.results, parts.results),
    block(titles.rules, parts.rules),
    `## ${titles.sources}\n${parts.sources.map(({ id, title, url, official }) => `- ${id}: ${title}, ${url} (${badge(official)})`).join('\n')}`
  ].join('\n\n')
}

export function promptText(titles: Titles & Record<'intro' | 'question', string>, badge: (official: boolean) => string, parts: PromptParts): string {
  return [titles.intro, promptData(titles, badge, parts), `## ${titles.question}\n`].join('\n\n')
}
