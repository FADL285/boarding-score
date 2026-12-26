/** The pages a model may read. A calculator is left out: read from the server it shows sample answers. */
export const sitePages = ['guides/australia', 'guides/canada', 'guides/austria', 'guides/germany', 'guides/job-offer-europe', 'guides/sources-and-scams', 'fees', 'compare', 'dates', 'dv'] as const
export type SitePage = typeof sitePages[number]

/** Null for anything that is not one of our pages, whatever the model wrote. */
export function requestedPage(input: unknown): SitePage | null {
  const asked: unknown = Object(input).page
  if (typeof asked !== 'string') return null
  const page = asked.replace(/^\/+|(?<!\/)\/+$/g, '')
  return sitePages.find(item => item === page) ?? null
}

/** Models follow a tool best in English, whatever language the chat is in. */
export const readPageTool = {
  name: 'read_page',
  description: `Opens another page of this website and returns its text, with checked rules, numbers, dates and links to official sources. Use it whenever the question needs something that the text you already have does not contain. Pages:
- guides/australia, guides/canada, guides/austria, guides/germany: how that country's points route works, step by step.
- guides/job-offer-europe: routes to European countries that start with a job offer.
- guides/sources-and-scams: how to check a source and recognise a scam.
- fees: government fees of every route, and the savings to show.
- compare: all routes side by side, with their main conditions.
- dates: rule changes, past and coming.
- dv: the United States diversity visa lottery.`,
  parameters: { type: 'object', properties: { page: { type: 'string', enum: sitePages } }, required: ['page'] }
}
