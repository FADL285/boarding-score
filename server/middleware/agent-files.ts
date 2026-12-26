import { agentCatalog, llmsText, serverCard } from '~~/lib/agents'
import type { GuideLanguage } from '~~/lib/guides'
import { pageMarkdown } from '~~/lib/page-markdown'
import { markdownPages } from '~~/lib/site-pages'
import type { SitePage } from '~~/lib/site-pages'

/** Runs only while the site is built and in `pnpm dev`. The published site is files, and `scripts/headers.mjs` sets their types. */
export default defineEventHandler(async (event) => {
  const { url } = getSiteConfig(event)
  const site = new URL('/', url).href
  const today = new Date().toISOString().slice(0, 10)
  const markdown = async (page: SitePage, language: GuideLanguage): Promise<string> => {
    const guide = page.startsWith('guides/') ? await useStorage('assets:guides').getItem<string>(`${language}/${page.slice('guides/'.length)}.md`) : ''
    if (guide === null) throw new Error(`No guide for ${language}/${page}`)
    return pageMarkdown(page, language, { address: new URL(`${language === 'ar' ? 'ar/' : ''}${page}`, site).href, today, guide })
  }

  const file = markdownPages.find(({ path }) => path === event.path)
  if (file) {
    setHeader(event, 'Content-Type', 'text/markdown; charset=utf-8')
    return markdown(file.page, file.language)
  }
  switch (event.path) {
    case '/llms.txt': {
      const heads = new Map(await Promise.all(markdownPages.map(async ({ page, language }) => {
        const [title, lead] = (await markdown(page, language)).split('\n\n')
        return [`${language}/${page}`, { title: title!.slice(2), lead: lead!.slice(2) }] as const
      })))
      setHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
      return llmsText(site, (page, language) => heads.get(`${language}/${page}`)!)
    }
    case '/.well-known/ai-catalog.json':
    case '/.well-known/ard.json':
      return agentCatalog(site)
    case '/mcp-server-card.json':
      return serverCard(site)
  }
})
