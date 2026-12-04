/**
 * Safety net for the hourly game-data refresh: flags any item/set effect
 * whose `stat` string the engine doesn't recognize yet (src/engine/statMap.ts),
 * so a new mechanic shipped by Ankama shows up as a visible warning instead of
 * being silently ignored or mis-displayed.
 *
 * Usage: pnpm check:unmapped-effects
 */
import { readFileSync, appendFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { unmappedEffectStats, unmappedSetEffectStats, KNOWN_CAP_STATS } from './lib/unmappedEffects.ts'
import type { AppItem, AppSet } from './lib/normalize.ts'

const root = process.cwd()
const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T

const equipment = read<AppItem[]>(resolve(root, 'public/data/en/equipment.json'))
const sets = read<AppSet[]>(resolve(root, 'public/data/en/sets.json'))

const stats = [
  ...new Set([
    ...unmappedEffectStats(equipment, KNOWN_CAP_STATS),
    ...unmappedSetEffectStats(sets, KNOWN_CAP_STATS),
  ]),
].sort()

if (stats.length === 0) {
  console.log('No unmapped effect stats found in the official catalog.')
  process.exit(0)
}

const summary = [
  '## New unmapped effect stats in the official game data',
  '',
  "These item/set effects use a `stat` string that isn't in `src/engine/statMap.ts`'s",
  '`STAT_MAP`, `IGNORED_STATS`, or the known PA/PM/Alcance/Invocaciones cap keys.',
  "They're currently invisible to the stats engine — they neither compute nor display.",
  '',
  ...stats.map(s => `- \`${s}\``),
].join('\n')

console.log(summary)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${summary}\n`)
process.exitCode = 1
