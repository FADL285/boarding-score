// @env node
// Lists every source with the oldest date on which a value from it was checked, oldest first.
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

const urls = new Map(read('data/sources.json').map(source => [source.id, source.url]))
for (const [id, date] of [...oldest].sort((a, b) => a[1].localeCompare(b[1]))) console.log(date, id, urls.get(id))
