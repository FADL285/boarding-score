type Rules = { id: string, sources: readonly string[] }

/** Opens a report that already names the rules on screen and their sources. */
export function reportUrl(country: string, rules: Rules[]): string {
  const title = `Wrong number: ${country}, ${rules.map(({ id }) => id).join(', ')}`
  const body = `Rule and source: ${rules.map(({ id, sources }) => `${id} (${sources.join(', ')})`).join('; ')}\n\nWhich number is wrong, and what does the official page say?\n`
  return `https://github.com/FADL285/boarding-score/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`
}
