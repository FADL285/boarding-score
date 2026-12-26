import compare from '../data/compare.json'
import dv from '../data/dv.json'
import fees from '../data/fees.json'
import nominations from '../data/nominations.json'
import allSources from '../data/sources.json'
import timeline from '../data/timeline.json'
import ar from '../i18n/locales/ar.json'
import en from '../i18n/locales/en.json'
import { canadaRules } from './canada'
import { languageRule, payRule } from './compare'
import { countryOf, dvState } from './fees'
import { germanyRules } from './germany'
import { fillGuide, guides, splitGuide } from './guides'
import type { GuideId, GuideLanguage } from './guides'
import type { ComparedRoute, DvStatus, RouteFees } from './schemas'
import type { SitePage } from './site-pages'

type Sourced = { sources: string[], sourceType: string, lastVerified: string }
type Params = Record<string, string | number>
export type Write = ReturnType<typeof writer>

/** The site's own words, outside Vue. */
export function writer(language: GuideLanguage) {
  const t = (path: string, params: Params = {}): string => {
    const text = path.split('.').reduce<unknown>((part, key) => Object(part)[key], language === 'ar' ? ar : en)
    if (typeof text !== 'string') throw new Error(`No text named ${path}`)
    return text.replace(/\{(\w+)\}/g, (_, name: string) => {
      if (!(name in params)) throw new Error(`${path} has no value for ${name}`)
      return String(params[name])
    })
  }
  const day = (date: string): string => new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date))
  const money = (value: number | null, currency: string): string => value === null
    ? t('unconfirmed')
    : `${currency} ${new Intl.NumberFormat('en-GB', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value)}`
  const note = ({ sources, sourceType, lastVerified }: Sourced): string => {
    const links = allSources.filter(({ id }) => sources.includes(id)).map(({ title, url }) => `[${title}](${url})`)
    return `${t(`source.${sourceType}`)}: ${links.join(', ')}. ${t('source.verified', { date: lastVerified })}`
  }
  /** Values read from the same page on the same day share one note. */
  const notes = (values: Sourced[]): string => [...new Set(values.map(note))].map(text => `- ${text}`).join('\n')
  return { t, day, money, note, notes }
}

type Page = { title: string, lead: string, body: string[] }

function guidePage(id: GuideId, markdown: string, language: GuideLanguage, { t, notes }: Write): Page {
  const { title, lead, body } = splitGuide(fillGuide(markdown, id, language))
  return { title, lead, body: [body, `## ${t('guides.sources')}`, notes(guides[id].sources)] }
}

/** An amount keeps its dates, because this text does not change on the day the amount does. */
function payLine(row: ComparedRoute['pay'][number], { t, day, money }: Write): string {
  const amount = row.amount === null ? t('unconfirmed') : t(`compare.pay.${row.period}`, { amount: money(row.amount, row.currency) })
  const dates = [row.from && t('markdown.from', { date: day(row.from) }), row.until && t('markdown.until', { date: day(row.until) })].filter(Boolean).join(' ')
  return `  - ${t(`compare.pay.level.${row.id}`)}: ${amount}${dates ? ` (${dates})` : ''}`
}

function comparePage(language: GuideLanguage, write: Write): Page {
  const { t, notes } = write
  const names = new Intl.DisplayNames([language], { type: 'region' })
  const routes = (compare as ComparedRoute[]).map(route => [
    `## ${t(`country.${route.country}`)}: ${t(`route.${route.id}.name`)}`,
    [
      ...(route.points ? [`- ${t('compare.points', route.points)}`] : []),
      `- ${t('compare.offer.title')}: ${t(`compare.offer.${route.jobOffer}`)}`,
      `- ${t('compare.language.title')}: ${t(languageRule(route))}`,
      `- ${t('compare.pay.title')}:${route.pay.length ? '' : ` ${t(payRule(route))}`}`,
      ...route.pay.map(row => payLine(row, write)),
      `- ${t('compare.jobs')}: ${t(`route.${route.id}.jobs`)}`,
      ...(route.countries ? [`- ${t('compare.countries')}: ${route.countries.map(code => names.of(code)).join(', ')}`] : [])
    ].join('\n'),
    notes([route, ...route.pay])
  ].join('\n\n'))
  return { title: t('compare.title'), lead: t('compare.lead'), body: [...routes, `## ${t('compare.note.title')}`, t('compare.note.text')] }
}

function feesPage({ t, money, note, notes }: Write): Page {
  const row = (cells: string[]): string => `| ${cells.join(' | ')} |`
  const routes = (fees as RouteFees[]).map((route) => {
    const amount = (value: number | 'none' | null, id: string): string =>
      value === 'none' ? t('markdown.free') : value === null && id === 'au_nomination' ? t('fees.byState') : money(value, route.currency)
    return [
      `## ${t(`country.${countryOf(route.id)}`)}: ${t(`route.${route.id}.name`)}`,
      [
        row((['charge', 'main', 'partner', 'child'] as const).map(key => t(`markdown.${key}`))),
        row(['---', '---', '---', '---']),
        ...route.charges.map(({ id, main, partner, child, maximum }) => row([
          t(`fees.charge.${id}`) + (maximum === null ? '' : ` (${t('markdown.most', { amount: money(maximum, route.currency) })})`),
          ...[main, partner, child].map(value => amount(value, id))
        ]))
      ].join('\n'),
      ...(route.conditional.length ? [`${t('fees.maybe')}:`, route.conditional.map(({ id, amount }) => `- ${t(`fees.charge.${id}`)}: ${money(amount, route.currency)}`).join('\n')] : []),
      note(route)
    ].join('\n\n')
  })
  const { funds } = canadaRules
  const { livingCosts } = germanyRules
  return {
    title: t('fees.title'),
    lead: t('fees.lead'),
    body: [
      ...routes,
      t('fees.pacific'),
      `## ${t('fees.states.title')}`,
      t('fees.states.text'),
      nominations.map(({ id, fee, interest }) => `- ${t(`fees.states.${id}`)}: ${money(fee, 'AUD')}${interest ? `, ${t('fees.states.interest', { amount: money(interest, 'AUD') })}` : ''}`).join('\n'),
      notes(nominations),
      `## ${t('fees.funds.title')}`,
      `### ${t('country.canada')}`,
      t('fees.funds.canadaText'),
      [
        ...funds.amounts.map((amount, index) => `- ${t('fees.funds.canada', { size: index + 1 })}: ${money(amount, 'CAD')}`),
        `- ${t('markdown.additional')}: ${money(funds.eachAdditional, 'CAD')}`
      ].join('\n'),
      note(funds),
      `### ${t('country.germany')}`,
      t('fees.funds.germanyText'),
      livingCosts.monthly.map(({ year, amount }) => `- ${t('fees.funds.germany', { year })}: ${money(amount, 'EUR')}`).join('\n'),
      note(livingCosts),
      ...(['austria', 'australia'] as const).flatMap(country => [`### ${t(`country.${country}`)}`, t(`fees.funds.${country}Text`)]),
      `## ${t('fees.not.title')}`,
      t('fees.not.text')
    ]
  }
}

function datesPage({ t, day, note }: Write): Page {
  const events = timeline.map(event => `- ${day(event.date)} (${t(`country.${event.country}`)}): ${t(`dates.event.${event.id}`)} (${note(event)})`)
  return { title: t('dates.title'), lead: t('dates.lead'), body: [`## ${t('markdown.events')}`, events.join('\n')] }
}

function dvPage(today: string, { t, day, money, note }: Write): Page {
  const status = dv as DvStatus
  const { entry } = status
  const state = dvState(status, today)
  const date = state === 'open' ? status.closes : status.opens
  const numbers = { amount: money(entry.fee.amount, entry.fee.currency), from: day(entry.passportFrom), visas: entry.visas.toLocaleString('en-GB'), share: entry.countryShare }
  return {
    title: t('dv.title'),
    lead: t('dv.lead'),
    body: [
      `## ${t('dv.program', { program: status.program })}`,
      state === 'open' && !date ? t('dv.state.open_undated') : t(`dv.state.${state}`, date ? { date: day(date) } : {}),
      note(status),
      ...(state === 'not_open'
        ? [
            t('dv.why'),
            ...(today <= status.papersUntil ? [t('dv.next', { date: day(status.papersUntil) })] : []),
            t('dv.checked'),
            `### ${t('dv.orders.title')}`,
            status.orders.map(order => `- ${day(order.date)}: ${t(`dv.orders.${order.id}`)} (${note(order)})`).join('\n')
          ]
        : []),
      `[${t('dv.site')}](${status.officialSite})`,
      `## ${t('dv.entry.title')}`,
      (['birth', 'school', 'passport', 'once', 'fee', 'after'] as const).map(rule => `- ${t(`dv.entry.${rule}.title`)}: ${t(`dv.entry.${rule}.text`, numbers)}`).join('\n'),
      t('dv.entry.note'),
      note(entry),
      `## ${t('dv.scam.title')}`,
      t(state === 'open' ? 'dv.scam.open' : 'dv.scam.text')
    ]
  }
}

/** A page as Markdown, from the same data and words as the page itself. `guide` is the Markdown file of a guide. */
export function pageMarkdown(id: SitePage, language: GuideLanguage, { address, today, guide }: { address: string, today: string, guide: string }): string {
  const write = writer(language)
  const { t, day } = write
  const { title, lead, body } = id === 'compare'
    ? comparePage(language, write)
    : id === 'fees'
      ? feesPage(write)
      : id === 'dates'
        ? datesPage(write)
        : id === 'dv'
          ? dvPage(today, write)
          : guidePage(id.slice('guides/'.length) as GuideId, guide, language, write)
  return [
    `# ${title}`,
    `> ${lead}`,
    `${t('markdown.page', { url: address })}\n${t('markdown.written', { date: day(today) })}\n${t('footer.disclaimer')}`,
    ...body
  ].join('\n\n') + '\n'
}
