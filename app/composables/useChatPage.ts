import { countryOf, familySample, totalFees } from '~~/lib/fees'
import { author } from '~~/lib/author'
import { readPageTool, requestedPage } from '~~/lib/site-pages'
import type { SitePage } from '~~/lib/site-pages'
import type { RouteFees } from '~~/lib/schemas'
import type { Tool } from '~~/lib/ai'
import type { Material } from '~~/lib/conversation'

type Read = { title: string, text: string, links: string[] }

// Module state on purpose: only the browser changes it.
const open = ref(false)
const own = shallowRef<(() => string) | null>(null)

/** What the chat knows: the open page, and other pages of the site when a question needs them. */
export function useChatPage() {
  const { t } = useI18n()
  const { money, date } = useFormats()
  const localePath = useLocalePath()
  const route = useRoute()
  const today = useToday()

  /** For a page with a result: the result in words. It comes first, because a small model may not get further. */
  function offer(summary: () => string): void {
    onMounted(() => own.value = summary)
    onUnmounted(() => {
      // The next page may already have offered its own.
      if (own.value === summary) own.value = null
    })
  }

  const summary = computed(() => own.value?.() ?? null)
  const words = () => ({ yes: t('calc.known.yes'), no: t('calc.known.no') })

  /** The fees page shows one route at a time, so its text is written here for all of them. */
  async function fees(country?: string): Promise<Read> {
    // Loaded when a question needs it, because the chat is on every page.
    const [{ default: data }, { default: sources }, { canadaFunds, canadaRules, canadaSample }, { germanyLivingCosts, germanyRules }] = await Promise.all([import('~~/data/fees.json'), import('~~/data/sources.json'), import('~~/lib/canada'), import('~~/lib/germany')])
    const routes = (data as RouteFees[]).filter(({ id }) => !country || countryOf(id) === country)
    const links = new Set<string>()
    const cite = (ids: string[]): string => sources.filter(({ id }) => ids.includes(id)).map(({ title, url }) => {
      links.add(url)
      return `[${title}](${url})`
    }).join('\n')
    const text = routes.map((item) => {
      const { lines, total, complete } = totalFees(item, familySample)
      const amount = (line: { id: string, amount: number | null }): string =>
        `- ${t(`fees.charge.${line.id}`)}: ${line.id === 'au_nomination' ? t('fees.byState') : line.amount === null ? t('unconfirmed') : money(line.amount, item.currency)}`
      return [
        `## ${t(`country.${countryOf(item.id)}`)}: ${t(`route.${item.id}.name`)}`,
        `${t('askAi.oneAdult')}: ${money(total, item.currency)}. ${t(complete ? 'fees.complete' : 'fees.atLeast')}`,
        ...lines.map(amount),
        ...(item.conditional.length ? [`${t('fees.maybe')}:`, ...item.conditional.map(amount)] : []),
        cite(item.sources)
      ].join('\n')
    })
    const canada = canadaFunds({ ...canadaSample, familySize: 1 })
    const funds = !country || country === 'canada' ? `\n- ${t('country.canada')}, ${t('fees.funds.canada', { size: 1 })}: ${money(canada.amount, 'CAD')}. ${t('fees.funds.canadaText')} ${cite(canadaRules.funds.sources)}` : ''
    const living = germanyLivingCosts(today.value)
    const german = !country || country === 'germany' ? `\n- ${t('country.germany')}, ${t('fees.funds.germany', { year: living.year })}: ${living.amount === null ? t('unconfirmed') : money(living.amount, 'EUR')}. ${t('fees.funds.germanyText')} ${cite(germanyRules.livingCosts.sources)}` : ''
    const rest = (['austria', 'australia'] as const).filter(id => !country || id === country).map(id => `\n- ${t(`country.${id}`)}: ${t(`fees.funds.${id}Text`)}`).join('')
    return {
      title: t('fees.title'),
      text: `${text.join('\n\n')}${funds || german || rest ? `\n\n## ${t('fees.funds.title')}${funds}${german}${rest}` : ''}\n\n## ${t('fees.not.title')}\n${t('fees.not.text')}`.replace(/[\u2066-\u2069]/g, ''),
      links: [...links]
    }
  }

  const page = (id: SitePage): Promise<Read> => id === 'fees' ? fees() : readPage(localePath(`/${id}`), words())

  /** Plain words in the visitor's language. A small model repeats whatever names it is given, so no names from the code go in. */
  async function read(): Promise<Material> {
    // Taken before any waiting, so it is the page as it was when the visitor asked.
    const here = mainText(document.querySelector('main'), words())
    const path = route.path.replace(/^\/ar(?=\/|$)/, '') || '/'
    const result = summary.value
    const country = own.value && String(route.name).split('___')[0]
    // Without these a general question about the country would have no answer. The chat still works if one does not load.
    const more = country
      ? (await Promise.allSettled([page(`guides/${country}` as SitePage), fees(country)])).flatMap(item => item.status === 'fulfilled' ? [item.value] : [])
      : []
    return {
      page: { path, title: here.title },
      instructions: `${t('askAi.intro')}\n${t('askAi.style')}`,
      data: [
        ...(result ? [`# ${t('askAi.result')}\n${result}`] : []),
        `# ${t('askAi.page')}\n${here.text}`,
        ...more.map(({ title, text }) => `# ${title}\n${text}`),
        // The footer says this on every page, and the text above is only what is between the header and the footer.
        `# ${t('footer.label')}\n${t('askAi.site', { ...author, today: date(Date.now()) })}`
      ].join('\n\n'),
      links: [...new Set([here, ...more].flatMap(({ links }) => links).concat(author.site, author.github, author.source))]
    }
  }

  /** `found` hears about each page a model opens. */
  function reader(found: (title: string, links: string[]) => void): Tool {
    return {
      ...readPageTool,
      run: async (input) => {
        const id = requestedPage(input)
        if (!id) return 'There is no such page. Use one of the listed names.'
        try {
          const { title, text, links } = await page(id)
          found(title, links)
          return `# ${title}\n${text}`
        } catch {
          return 'This page could not be opened. Say so if the answer needs it.'
        }
      }
    }
  }

  return { open, calculator: computed(() => own.value !== null), summary, offer, read, reader }
}
