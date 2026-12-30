// Refreshes explore-builds.json: real public builds from Explore, each turned
// into an order whose minimums are what that build actually reaches (with the
// pinned catalog). The bench then checks the Forge can match or beat it.
//
//   BENCH_SUPABASE_URL=... BENCH_SUPABASE_KEY=<public anon key> \
//     pnpm bench:forge:explore <build id> [...]
//   pnpm bench:forge:explore --file builds.json <build id> [...]
//
// Only public builds are read (the same rows Explore lists), and only what
// the bench needs is kept: id, name, class, level and the equipped items.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { snapshotStats } from '@/features/builds/snapshotStats.ts'
import type { BuildSnapshot } from '@/store/buildStore.ts'
import { ALL_SLOTS, type SlotId } from '@/engine/slots.ts'
import type { StatBlock } from '@/engine/types.ts'
import type { OptimizerStatKey } from '@/features/optimizer/types.ts'
import { BENCH_DIR, loadCatalog, type Catalog } from './catalog.ts'
import type { Goal } from './scenario.ts'

export type ExploreBuild = {
  buildId: string
  name: string
  class: string
  level: number
  equipped: Partial<Record<SlotId, number>>
  goals: Goal[]
}

type Row = { id: string; name: string; class_slug: string; level: number; snapshot: BuildSnapshot }

const RES: OptimizerStatKey[] = ['neutralResPercent', 'earthResPercent', 'fireResPercent', 'waterResPercent', 'airResPercent']
const CHARS: OptimizerStatKey[] = ['strength', 'intelligence', 'chance', 'agility']
/** Stats that make a build what it is, with the value from which they count as its signature. */
// Prospecting and summons are left out (most builds carry some by accident);
// lock and dodge also come from Agility, so they only count well above that.
const SIGNATURE: [OptimizerStatKey, number][] = [
  ['critChance', 50], ['critDamage', 40], ['apReduction', 100], ['mpReduction', 100], ['apParry', 80], ['mpParry', 80],
  ['pushbackDamage', 300], ['heals', 150], ['power', 400],
]
const down5 = (v: number) => Math.floor(v / 5) * 5

/** The order a build stands for: its AP/MP/Range, its HP, its main characteristics and signature stats. */
export function goalsFor(stats: StatBlock): Goal[] {
  const v = (k: OptimizerStatKey) => Number(stats[k] ?? 0)
  const goals: Goal[] = [['ap', v('ap'), 3, 12], ['mp', v('mp'), 3, 6]]
  if (v('range') > 0) goals.push(['range', v('range'), 2, 6])
  goals.push(['maxHp', down5(v('maxHp') * 0.95)])
  const top = Math.max(...CHARS.map(v))
  for (const c of CHARS) if (v(c) >= 600 && v(c) >= top * 0.5) goals.push([c, down5(v(c) * 0.95), 3])
  for (const [k, from] of SIGNATURE) if (v(k) >= from) goals.push([k, down5(v(k) * 0.95)])
  for (const k of ['lock', 'dodge'] as const) if (v(k) - v('agility') / 10 >= 80) goals.push([k, down5(v(k) * 0.95)])
  const resAvg = RES.reduce((a, k) => a + v(k), 0) / RES.length
  if (resAvg >= 35) for (const k of RES) if (v(k) >= 20) goals.push([k, Math.floor(v(k) * 0.9), 2, 50])
  return goals
}

export function exploreBuild(row: Row, catalog: Catalog): ExploreBuild {
  const stats = snapshotStats(row.snapshot, catalog.equipment, catalog.sets)
  if (!stats) throw new Error(`build ${row.id}: no stats`)
  const equipped: Partial<Record<SlotId, number>> = {}
  ALL_SLOTS.forEach((slot, i) => { const id = row.snapshot.e[i]; if (id != null) equipped[slot] = id })
  return { buildId: row.id, name: row.name, class: row.class_slug, level: row.level, equipped, goals: goalsFor(stats) }
}

async function rows(ids: string[], file: string | null): Promise<Row[]> {
  if (file) return (JSON.parse(readFileSync(file, 'utf8')) as Row[]).filter(r => ids.includes(r.id))
  const url = process.env.BENCH_SUPABASE_URL, key = process.env.BENCH_SUPABASE_KEY
  if (!url || !key) throw new Error('Set BENCH_SUPABASE_URL and BENCH_SUPABASE_KEY (the public anon key), or pass --file')
  const res = await fetch(`${url}/rest/v1/builds?select=id,name,class_slug,level,snapshot&visibility=eq.public&id=in.(${ids.join(',')})`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
  if (!res.ok) throw new Error(`Supabase: ${res.status}`)
  return await res.json() as Row[]
}

async function main() {
  const args = process.argv.slice(2)
  const fileAt = args.indexOf('--file')
  const file = fileAt >= 0 ? args[fileAt + 1] : null
  const ids = args.filter((a, i) => a !== '--file' && i !== fileAt + 1)
  if (!ids.length) throw new Error('Pass the ids of the public builds to keep')
  const catalog = loadCatalog()
  const found = await rows(ids, file)
  const missing = ids.filter(id => !found.some(r => r.id === id))
  if (missing.length) throw new Error(`Not public or not found: ${missing.join(', ')}`)
  const builds = ids.map(id => exploreBuild(found.find(r => r.id === id)!, catalog))
  writeFileSync(join(BENCH_DIR, 'explore-builds.json'), JSON.stringify(builds, null, 2) + '\n')
  for (const b of builds) console.log(`${b.class} ${b.level} "${b.name}": ${b.goals.map(g => `${g[0]} ${g[1]}`).join(', ')}`)
}

if (process.argv[1]?.endsWith('explore.ts')) main().catch(e => { console.error(e); process.exitCode = 1 })
