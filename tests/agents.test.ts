import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import compare from '../data/compare.json'
import fees from '../data/fees.json'
import timeline from '../data/timeline.json'
import { agentCatalog, llmsText, serverCard } from '../lib/agents'
import { mcpServer } from '../lib/mcp-server'
import { pageMarkdown } from '../lib/page-markdown'
import { markdownPages } from '../lib/site-pages'
import type { SitePage } from '../lib/site-pages'

const site = 'https://example.test/'
function read(page: SitePage, language: 'en' | 'ar' = 'en', today = '2026-12-26'): string {
  const guide = page.startsWith('guides/') ? readFileSync(new URL(`../content/guides/${language}/${page.slice(7)}.md`, import.meta.url), 'utf8') : ''
  return pageMarkdown(page, language, { address: `${site}${page}`, today, guide })
}

describe('Markdown copies', () => {
  it.each(markdownPages)('$path has a title, its address, sources and no gaps', ({ page, language }) => {
    const text = read(page, language)
    expect(text).toMatch(/^# .+\n\n> .+\n\n/)
    expect(text).toContain(`${site}${page}`)
    expect(text).toMatch(/\]\(https:\/\/.+\d{4}-\d\d-\d\d/)
    expect(text).not.toMatch(/undefined|null|NaN|\[object|\{\w+\}|[\u2066-\u2069]/)
  })

  it('lists every route, fee and date', () => {
    expect(read('compare').match(/^## .+: /gm)).toHaveLength(compare.length)
    expect(read('fees').match(/^\| --- /gm)).toHaveLength(fees.length)
    expect(read('dates').match(/^- /gm)).toHaveLength(timeline.length)
  })

  it('keeps the dates of an amount, so an old copy cannot pass it off as current', () => {
    for (const { pay } of compare) for (const { until } of pay) {
      if (until) expect(read('compare')).toContain(`until ${new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(until))}`)
    }
  })

  it('writes an unknown amount as not confirmed', () => {
    expect(read('fees')).toContain('New South Wales: Not confirmed')
    expect(read('fees', 'ar')).toContain('غير مؤكد')
  })
})

describe('files that point to the MCP server', () => {
  it('describe the server within the limits of the card format', () => {
    const card = serverCard(site) as { name: string, version: string, description: string, remotes: { url: string }[] }
    expect(card.name).toMatch(/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/)
    expect(card.description.length).toBeLessThanOrEqual(100)
    expect(card.version).toBe(mcpServer.version)
    expect(card.remotes[0]!.url).toBe(mcpServer.address)
  })

  it('list one entry with the terms that a search needs', () => {
    const { entries } = agentCatalog(site) as { entries: { identifier: string, url: string, representativeQueries: string[] }[] }
    expect(entries).toHaveLength(1)
    expect(entries[0]!.identifier).toMatch(/^urn:air:example\.test:[a-z-]+$/)
    expect(entries[0]!.url).toBe(`${site}mcp-server-card.json`)
    expect(entries[0]!.representativeQueries.length).toBeGreaterThanOrEqual(2)
    expect(entries[0]!.representativeQueries.length).toBeLessThanOrEqual(5)
  })

  it('llms.txt links every Markdown copy, and names the server', () => {
    const text = llmsText(site, page => ({ title: page, lead: 'Lead' }))
    expect(text).toMatch(/^# .+\n\n> /)
    for (const { path } of markdownPages) expect(text).toContain(`(https://example.test${path})`)
    expect(text).toContain(mcpServer.address)
  })
})
