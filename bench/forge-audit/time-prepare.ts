// Times the page-side preparation a cold forge waits for before any Worker
// can build its engine: the Dracorune catalog expansion (prepareDracoCatalog,
// run in the first Worker) and the JSON string handed to the others.
//   tsx --tsconfig tsconfig.bench.json bench/forge-audit/time-prepare.ts [--only id ...] [--repeat 3]
import { parseArgs } from 'node:util'
import { loadCatalog } from '../forge/catalog.ts'
import { prepareScenario } from '../forge/prepare.ts'
import { scenariosFor } from '../forge/scenarios.ts'

const { values } = parseArgs({ options: { only: { type: 'string', multiple: true }, repeat: { type: 'string', default: '3' } } })
const catalog = loadCatalog()
const rows: Record<string, unknown>[] = []
for (const s of scenariosFor('full', values.only)) {
  const times: number[] = []
  const strings: number[] = []
  let items = 0
  for (let r = 0; r < Number(values.repeat); r++) {
    const a = performance.now()
    const p = prepareScenario(s, catalog)
    const b = performance.now()
    const json = JSON.stringify({ config: p.config, items: p.items, sets: p.sets, base: p.base })
    strings.push(performance.now() - b)
    times.push(b - a)
    items = p.items.length
    void json
  }
  const med = (xs: number[]) => [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)]
  rows.push({ id: s.id, items, prepareMs: Math.round(med(times)), stringifyMs: Math.round(med(strings)) })
  console.error(JSON.stringify(rows[rows.length - 1]))
}
console.log(JSON.stringify(rows))
