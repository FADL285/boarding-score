// @env node
// Fetches the icon of each site the pages link to. Run it by hand after adding a source. The files are committed,
// so a visitor's browser asks no other site for them. A site with no icon keeps a plain link.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const folder = 'app/assets/link-icons'
const others = ['github.com', 'chatgpt.com', 'claude.ai', 'gemini.google.com']
// The service returns a blank, generic or damaged picture for these.
const without = ['kpmg.com', 'www.govinfo.gov']
const sources = JSON.parse(readFileSync('data/sources.json', 'utf8')).map(source => new URL(source.url).hostname)

for (const host of new Set([...sources, ...others])) {
  const file = `${folder}/${host}.png`
  if (existsSync(file) || without.includes(host)) continue
  const reply = await fetch(`https://www.google.com/s2/favicons?domain=${host}&sz=32`, { signal: AbortSignal.timeout(20_000) })
  const image = Buffer.from(await reply.arrayBuffer())
  const isPng = image.subarray(1, 4).toString() === 'PNG'
  if (reply.ok && isPng) writeFileSync(file, image)
  console.log(`${host}: ${reply.ok && isPng ? `${image.length} bytes` : `none (${reply.status})`}`)
}
