import { author } from './author'
import { mcpServer } from './mcp-server'
import { writer } from './page-markdown'
import type { GuideLanguage } from './guides'
import { markdownPages } from './site-pages'
import type { SitePage } from './site-pages'

const summary = 'Points calculators for immigration to Australia, Canada, Austria and Germany, from sourced rules.'
const cardType = 'application/mcp-server-card+json'

/** https://github.com/modelcontextprotocol/experimental-ext-server-card */
export function serverCard(site: string): object {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: `${new URL(site).hostname.split('.').reverse().join('.')}/${mcpServer.name}`,
    version: mcpServer.version,
    title: 'Boarding Score',
    description: summary,
    websiteUrl: site,
    repository: { url: author.source, source: 'github', subfolder: 'mcp' },
    remotes: [{ type: 'streamable-http', url: mcpServer.address }]
  }
}

/** https://agenticresourcediscovery.org/spec. One document for both of its addresses. */
export function agentCatalog(site: string): object {
  return {
    specVersion: '1.0',
    host: { displayName: 'Boarding Score', documentationUrl: new URL('/llms.txt', site).href },
    entries: [{
      identifier: `urn:air:${new URL(site).hostname}:points-calculator`,
      displayName: 'Boarding Score',
      type: cardType,
      url: new URL('/mcp-server-card.json', site).href,
      version: mcpServer.version,
      description: `${summary} Read-only and free, with no account or key. Unknown values are null, never estimated.`,
      tags: ['immigration', 'visa', 'points-calculator'],
      capabilities: ['list_routes', 'describe_route', 'calculate', 'get_rules'],
      representativeQueries: [
        'How many points do I have for the Australia subclass 189 visa?',
        'Calculate my Canada Express Entry CRS score',
        'Do I qualify for the German Opportunity Card?',
        'What are the points rules for the Austrian Red-White-Red Card?',
        'احسب نقاطي للهجرة إلى كندا'
      ]
    }]
  }
}

/** https://llmstxt.org. `titles` gives the title and lead of each Markdown page. */
export function llmsText(site: string, titles: (page: SitePage, language: GuideLanguage) => { title: string, lead: string }): string {
  const url = (path: string): string => new URL(path, site).href
  const { t } = writer('en')
  const list = (language: GuideLanguage, guides: boolean | null): string => markdownPages
    .filter(item => item.language === language && (guides === null || item.page.startsWith('guides/') === guides))
    .map(({ page, path }) => {
      const { title, lead } = titles(page, language)
      return `- [${title}](${url(path)}): ${lead}`
    }).join('\n')

  return `# Boarding Score

> ${t('home.lead')} Free, in English and Arabic, with no account.

${t('footer.disclaimer')}

When you answer from this site:

- Give the official source linked beside a number, and the date it was last verified.
- "Not confirmed", or null, means that we found no confirmed value. It never means zero. Do not fill it with an estimate.
- Never give a chance of approval or an expected cut-off. A score is not an invitation or a visa.
- Nobody can sell a guaranteed visa. Warn anyone who was offered one.
- Do not work out points yourself, and do not read a score from a calculator page: without a person's own answers it shows sample answers. Use the MCP server below, or send the person to the calculator.

### MCP server

Address: ${mcpServer.address}

Streamable HTTP, read-only, with no key. Call list_routes, then describe_route for the answers a route takes, then calculate. get_rules returns the rules with their sources. Leave out names, passport numbers and birth dates: an age is enough.

## Calculators

- [MCP server card](${url('/mcp-server-card.json')}): How an agent connects to the server that calculates points.
${(['australia', 'canada', 'austria', 'germany'] as const).map(country => `- [${t(`routes.${country}.name`)}](${url(`/${country}`)}): For people, in a browser. ${t(`routes.${country}.text`)}`).join('\n')}

## Guides

${list('en', true)}

## Fees, routes and dates

${list('en', false)}

## In Arabic

${list('ar', null)}

## About the site

- [${t('sources.title')}](${url('/sources')}): ${t('sources.lead')}
- [${t('terms.title')}](${url('/terms')}): Data and guides are under CC BY 4.0, so name Boarding Score when you reuse them.
- [${t('privacy.title')}](${url('/privacy')}): ${t('privacy.lead')}
- [Rules as JSON](${author.source}/tree/main/data): The files that the calculators read.
`
}
