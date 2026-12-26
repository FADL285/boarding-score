// @env node
// Finishes the static build: page texts requested early, and response headers with a hash for each inline script.
import { createHash } from 'node:crypto'
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const out = '.output/public'
const headerLineLimit = 2000

const texts = Object.fromEntries(globSync('_i18n/*/*/messages.json', { cwd: out }).map(file => [file.split('/')[2], `/${file}`]))
const hashes = new Set()
for (const file of globSync('**/*.html', { cwd: out })) {
  let html = readFileSync(join(out, file), 'utf8')
  const locale = /<html[^>]* lang="?(\w+)/.exec(html)?.[1]
  if (!texts[locale]) throw new Error(`No texts for the language of ${file}.`)
  // The page needs its texts before it reacts to anything, and without this the browser learns about them last.
  html = html.replace('</head>', `<link rel="preload" as="fetch" crossorigin="anonymous" href="${texts[locale]}"></head>`)
  writeFileSync(join(out, file), html)
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const isData = /type="?application\/(ld\+)?json/.test(attributes)
    if (body && !isData) hashes.add(`'sha256-${createHash('sha256').update(body).digest('base64')}'`)
  }
}

// Only the companies this build offers, read from the build itself so the two cannot differ.
const offered = /aiProviders:"([^"]*)"/.exec(readFileSync(join(out, 'index.html'), 'utf8'))
if (!offered) throw new Error('The built page does not say which AI companies it offers.')
const companies = { openrouter: 'https://openrouter.ai', openai: 'https://api.openai.com', anthropic: 'https://api.anthropic.com', gemini: 'https://generativelanguage.googleapis.com' }
const connect = offered[1].split(',').filter(Boolean).map((id) => {
  if (!companies[id]) throw new Error(`Unknown AI company "${id}" in NUXT_PUBLIC_AI_PROVIDERS.`)
  return companies[id]
})

const policy = [
  `default-src 'self'`,
  `script-src 'self' ${[...hashes].sort().join(' ')}`,
  `style-src 'self' 'unsafe-inline'`,
  ['connect-src', `'self'`, ...connect].join(' '),
  `img-src 'self' data:`,
  `object-src 'none'`,
  `base-uri 'none'`,
  `form-action 'self'`,
  `frame-ancestors 'none'`
].join('; ')

const headers = `/*
  Content-Security-Policy: ${policy}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000
  Link: </llms.txt>; rel="describedby", </.well-known/ai-catalog.json>; rel="ai-catalog"

/llms.txt
  ! Content-Type
  Content-Type: text/plain; charset=utf-8

# The page itself belongs in search results, not its copy for AI agents.
/*.md
  ! Content-Type
  Content-Type: text/markdown; charset=utf-8
  X-Robots-Tag: noindex

/.well-known/*
  ! Content-Type
  Content-Type: application/ai-catalog+json

/mcp-server-card.json
  ! Content-Type
  Content-Type: application/mcp-server-card+json

# Only our own address belongs in search results, never the free copy.
https://:project.pages.dev/*
  X-Robots-Tag: noindex

https://:version.:project.pages.dev/*
  X-Robots-Tag: noindex

/_nuxt/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
`
const longest = Math.max(...headers.split('\n').map(line => line.length))
if (longest > headerLineLimit) throw new Error(`Header line is ${longest} characters; Cloudflare allows ${headerLineLimit}.`)

writeFileSync(join(out, '_headers'), headers)
console.log(`Wrote _headers with ${hashes.size} script hashes`)
