// @env worker
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import sources from '../data/sources.json'
import texts from '../i18n/locales/en.json'
import { DatesRefused } from '../lib/core'
import { mcpServer } from '../lib/mcp-server'
import { sourcesIn } from '../lib/prompt'
import { routeIds, routes } from './routes'

type Env = { LIMIT: { limit: (options: { key: string }) => Promise<{ success: boolean }> } }

const maxBody = 16_384
const notes = 'Planning help, not licensed immigration advice. null means not confirmed, never zero. Do not estimate missing values, approval chances or cut-offs. Only a government decides, and nobody can sell a guaranteed visa.'
const refusals = {
  invalid: 'A date is not valid.',
  order: 'The dates are out of order: the birth date comes first, then the invitation, then the application.',
  no_rules: 'We hold no rules for that date.'
}

const answer = (data: object) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data) }] })
const refuse = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] })
const routeInput = { route: z.enum(routeIds) }
const readOnly = { readOnlyHint: true, openWorldHint: false }

function createServer(): McpServer {
  const server = new McpServer({ name: mcpServer.name, version: mcpServer.version }, { instructions: notes })

  server.registerTool('list_routes', {
    description: 'List the immigration routes this server can calculate.',
    inputSchema: z.strictObject({}),
    annotations: readOnly
  }, () => answer({ routes: routeIds.map(id => ({ id, name: texts[id].title, about: texts[id].lead })), notes }))

  server.registerTool('describe_route', {
    description: 'Get the answers a route accepts, as JSON Schema, with sample answers and English texts for every id used in inputs and results.',
    inputSchema: z.strictObject(routeInput),
    annotations: readOnly
  }, ({ route }) => answer({ inputs: z.toJSONSchema(routes[route].schema), sample: routes[route].sample, texts: routes[route].texts }))

  server.registerTool('calculate', {
    description: 'Calculate points and check conditions as of today. Call describe_route first. Any answer left out takes its sample value and is listed under assumedAnswers, so ask the person about those. A birth date left out is not listed: age is used alone, and birthdays get no calendar date.',
    inputSchema: z.strictObject({
      ...routeInput,
      answers: z.record(z.string(), z.unknown()),
      invitation: z.iso.date().optional().describe('Australia only. Planned invitation date.'),
      application: z.iso.date().optional().describe('Australia only. Planned visa application date. It decides which points test applies.')
    }),
    annotations: readOnly
  }, ({ route, answers, invitation, application }) => {
    if (route !== 'australia' && (invitation || application)) return refuse('invitation and application are for Australia only.')
    const { schema, sample, assess } = routes[route]
    const checked = schema.safeParse(answers)
    if (!checked.success) return refuse(z.prettifyError(checked.error))
    try {
      const today = new Date().toISOString().slice(0, 10)
      const assumed = Object.entries(sample).filter(([key]) => key !== 'birthDate' && checked.data[key] === undefined)
      return answer({ assessment: assess(checked.data, today, { invitation, application }), assumedAnswers: Object.fromEntries(assumed), notes })
    } catch (error) {
      if (error instanceof DatesRefused) return refuse(refusals[error.code])
      throw error
    }
  })

  server.registerTool('get_rules', {
    description: 'Get the rules a route uses, with official sources and the date each was last checked.',
    inputSchema: z.strictObject(routeInput),
    annotations: readOnly
  }, ({ route }) => answer({ rules: routes[route].rules, sources: sourcesIn(routes[route].rules, sources), notes }))

  return server
}

const quiet = (): void => {}
const handler = createMcpHandler(createServer, {
  maxRequestBodySize: maxBody,
  responseMode: 'json',
  // Rules never change while a client waits, so no stream is kept open.
  maxSubscriptions: 0,
  // Errors can quote tool arguments, so none is logged.
  onerror: quiet,
  logger: { debug: quiet, warn: quiet }
})

const plain = (status: number, text: string, headers = {}): Response => new Response(text, { status, headers })

async function respond(request: Request, env: Env): Promise<Response> {
  const { success } = await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' })
  if (!success) return plain(429, 'Too many requests. Try again in a minute.', { 'Retry-After': '60' })
  const url = new URL(request.url)
  if (url.pathname !== '/mcp') return plain(404, 'Not found')
  // AI apps send no origin. A web page does, and only our own may call this.
  const origin = request.headers.get('Origin')
  if (origin !== null && origin !== url.origin) return plain(403, 'Origin not allowed')
  if (request.method !== 'POST') return plain(405, 'Use POST', { Allow: 'POST' })
  return handler.fetch(request)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const response = await respond(request, env)
    const headers = new Headers(response.headers)
    headers.set('Cache-Control', 'no-store')
    headers.set('X-Content-Type-Options', 'nosniff')
    return new Response(response.body, { status: response.status, headers })
  }
}
