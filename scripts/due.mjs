// @env node
// Lists every source with the oldest date on which a value from it was checked, oldest first.
// "never" marks a source that only the site's text cites.
import { globSync, readFileSync } from 'node:fs'

const read = file => JSON.parse(readFileSync(file, 'utf8'))
const oldest = new Map()

function visit(value) {
  if (typeof value !== 'object' || value === null) return
  if (value.sources && value.lastVerified) {
    for (const id of value.sources) {
      if (!(oldest.get(id) <= value.lastVerified)) oldest.set(id, value.lastVerified)
    }
  }
  Object.values(value).forEach(visit)
}
globSync('data/*.json').filter(file => !file.endsWith('sources.json')).forEach(file => visit(read(file)))

const rows = read('data/sources.json').map(({ id, url }) => [oldest.get(id) ?? 'never', id, url])
// "never" would sort after the dates.
rows.sort(([a], [b]) => (b === 'never') - (a === 'never') || a.localeCompare(b))
for (const row of rows) console.log(...row)
