// Writes the prepared orders of the Forge bench (bench/forge/scenarios.ts),
// exactly as the site's Workers receive them, one JSON file per scenario, for
// the audit's wall-clock harnesses (anytime-wasm.mjs, forge_anytime.rs).
//   tsx --tsconfig tsconfig.bench.json bench/forge-audit/prepare-inputs.ts [--tier full] [--only id ...]
import { mkdirSync, openSync, closeSync, writeFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { loadCatalog } from '../forge/catalog.ts'
import { prepareScenario, WORKERS, HAMMER_EVERY, HAMMER_MS, TEMPER_MS } from '../forge/prepare.ts'
import { scenariosFor } from '../forge/scenarios.ts'

const OUT = join(import.meta.dirname, '../forge/.work/audit/inputs')

const { values } = parseArgs({ options: { tier: { type: 'string', default: 'full' }, only: { type: 'string', multiple: true }, force: { type: 'boolean', default: false } } })
const scenarios = scenariosFor(values.tier as 'quick' | 'full', values.only)
const catalog = loadCatalog()
mkdirSync(OUT, { recursive: true })
for (const s of scenarios) {
  const file = join(OUT, `${s.id}.json`)
  // Claims the file in the same call that checks it ('wx' fails when it
  // exists), so nothing can slip in between a check and the write.
  let fd: number
  try {
    fd = openSync(file, values.force ? 'w' : 'wx')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') continue
    throw err
  }
  try {
    const p = prepareScenario(s, catalog)
    writeFileSync(fd, JSON.stringify({
      id: s.id, seeds: [1], workers: WORKERS, checkpoints: [150], hammerEvery: HAMMER_EVERY, hammerMs: HAMMER_MS, temperMs: TEMPER_MS, clockStep: 0.2,
      watch: p.watch, config: p.config, items: p.items, sets: p.sets, base: p.base, reference: s.reference?.equipped ?? null,
      group: s.group, title: s.title,
    }))
    closeSync(fd)
    console.error(`[prepare] ${s.id}: ${p.items.length} items`)
  } catch (err) {
    // A half-written file would be skipped as done on the next run.
    closeSync(fd)
    unlinkSync(file)
    throw err
  }
}
