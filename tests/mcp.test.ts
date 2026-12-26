import { describe, expect, it, vi } from 'vitest'
import { agentCatalog } from '../lib/agents'
import { assessCanada, canadaSample } from '../lib/canada'
import { routeIds, routes } from '../mcp/routes'
import worker from '../mcp/worker'

const address = 'https://example.test/mcp'
const open = { LIMIT: { limit: async () => ({ success: true }) } }
const send = (body: unknown, headers: Record<string, string> = {}, env = open): Promise<Response> => worker.fetch(new Request(address, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body)
}), env)
async function rpc(method: string, params: object = {}) {
  const text = await (await send({ jsonrpc: '2.0', id: 1, method, params })).text()
  return JSON.parse(text.startsWith('{') ? text : text.split('\n').find(line => line.startsWith('data: {'))!.slice(6))
}
async function call(name: string, args: object) {
  const { result, error } = await rpc('tools/call', { name, arguments: args })
  const text: string = result?.content[0].text ?? error.message
  return { failed: Boolean(error ?? result.isError), text, data: text.startsWith('{') ? JSON.parse(text) : null }
}

describe('MCP tools', () => {
  it('starts, and lists four read-only tools', async () => {
    const start = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })
    expect(start.result.serverInfo.name).toBe('boarding-score')
    const { result } = await rpc('tools/list')
    const [entry] = (agentCatalog('https://example.test/') as { entries: { capabilities: string[] }[] }).entries
    expect(entry!.capabilities).toEqual(result.tools.map((tool: { name: string }) => tool.name))
    expect(result.tools.map((tool: { name: string }) => tool.name)).toEqual(['list_routes', 'describe_route', 'calculate', 'get_rules'])
    expect(result.tools.every((tool: { annotations: { readOnlyHint: boolean } }) => tool.annotations.readOnlyHint)).toBe(true)
  })

  it('gives the same result as the calculation module', async () => {
    const answers = { ...canadaSample, nomination: true }
    const { data } = await call('calculate', { route: 'canada', answers })
    expect(data.assessment).toEqual(JSON.parse(JSON.stringify(assessCanada(answers, { assessed: new Date().toISOString().slice(0, 10) }))))
    expect(data.assumedAnswers).toEqual({})
  })

  it('asks each country about its own kind of nomination', async () => {
    const about = async (route: string): Promise<string> => (await call('describe_route', { route })).data.inputs.properties.nomination.description
    expect(await about('canada')).toBe('A province or territory has nominated me')
    expect(await about('australia')).toContain('family sponsorship')
  })

  it.each(routeIds)('describes, calculates and sources %s', async (route) => {
    const { data } = await call('describe_route', { route })
    expect(Object.keys(data.inputs.properties)).toEqual(Object.keys(routes[route].sample))
    for (const [key, input] of Object.entries<{ description?: string }>(data.inputs.properties)) {
      expect(input.description, key).toBeTruthy()
      if (/months/i.test(key)) expect(input.description, key).toMatch(/months/i)
      if (/years/i.test(key)) expect(input.description, key).toMatch(/years/i)
    }
    const result = await call('calculate', { route, answers: { age: 31 } })
    expect(result.data.assumedAnswers).not.toHaveProperty('age')
    expect(Object.keys(result.data.assumedAnswers).length).toBeGreaterThan(5)
    expect((await call('get_rules', { route })).data.sources.length).toBeGreaterThan(0)
  })

  it('refuses unknown, misspelled and out of range answers', async () => {
    for (const answers of [{ agee: 30 }, { age: 300 }, { age: '30' }, { education: 'wizard' }, { first: [9, 9, 9] }, { birthDate: '2026-02-30' }]) {
      expect(await call('calculate', { route: 'canada', answers }), JSON.stringify(answers)).toMatchObject({ failed: true })
    }
    expect(await call('calculate', { route: 'france', answers: {} })).toMatchObject({ failed: true })
    expect(await call('calculate', { route: 'canada', answers: {}, extra: 1 })).toMatchObject({ failed: true })
  })

  it('picks the Australian test by application date and refuses dates without rules', async () => {
    const on = (application: string) => call('calculate', { route: 'australia', answers: {}, application })
    expect((await on('2027-06-30')).data.assessment.ruleVersion).toBe('au-current')
    expect((await on('2027-07-01')).data.assessment.ruleVersion).toBe('au-2027-07')
    expect((await on('1990-01-01')).text).toBe('We hold no rules for that date.')
    expect(await call('calculate', { route: 'canada', answers: {}, application: '2027-01-01' })).toMatchObject({ failed: true })
  })
})

describe('MCP requests', () => {
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }

  it('answers apps without an origin and our own pages, and no other page', async () => {
    expect((await send(list)).status).toBe(200)
    expect((await send(list, { Origin: 'https://example.test' })).status).toBe(200)
    expect((await send(list, { Origin: 'https://other.test' })).status).toBe(403)
    expect((await send(list, { Origin: 'null' })).status).toBe(403)
  })

  it('refuses oversized and malformed bodies, other methods and other paths', async () => {
    expect((await send({ ...list, params: { pad: 'x'.repeat(17_000) } })).status).toBe(413)
    expect((await send('{')).status).toBe(400)
    expect((await worker.fetch(new Request(address), open)).status).toBe(405)
    expect((await worker.fetch(new Request('https://example.test/mcp/x', { method: 'POST' }), open)).status).toBe(404)
  })

  it('checks the rate limit before reading anything', async () => {
    const request = new Request(address, { method: 'POST', body: '{', headers: { 'CF-Connecting-IP': '192.0.2.1' } })
    const limit = vi.fn(async () => ({ success: false }))
    const response = await worker.fetch(request, { LIMIT: { limit } })
    expect([response.status, response.headers.get('Retry-After'), request.bodyUsed]).toEqual([429, '60', false])
    expect(limit).toHaveBeenCalledWith({ key: '192.0.2.1' })
  })

  it('never logs or caches a request', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map(name => vi.spyOn(console, name))
    const response = await send({ ...list, method: 'tools/call', params: { name: 'calculate', arguments: { route: 'canada', answers: { secret: 1 } } } })
    await send('{')
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
  })
})
