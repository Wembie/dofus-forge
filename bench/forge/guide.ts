// Forges the gear the class guides show (src/pages/ClassGuidePage.tsx): one
// order per element and level (20 to 200), plus a PvP order per element at
// 200, run through the same native engine and Standard run as the bench, on
// the site's current game data. Writes public/data/class-gear.json.
//
//   pnpm forge:guides             skips when the game version, the items, the sets and the orders are unchanged
//   pnpm forge:guides --force     forges again
//   pnpm forge:guides --only fire-110,pvp-air-200
//
// Stats-mode orders do not depend on the class (no spells are averaged), so
// every class page reads the same builds and shows the elements it plays.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { BENCH_DIR, type Catalog } from './catalog.ts'
import { HAMMER_EVERY, HAMMER_MS, TEMPER_MS, WORKERS, prepareScenario } from './prepare.ts'
import { buildRunner, runOrder } from './runner.ts'
import type { RawBuild } from './results.ts'
import type { Goal, Scenario } from './scenario.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import type { AppSpell } from '@/data/spellLoaders.ts'
import { normalizeDracoResult, type Variant } from '@/features/optimizer/dracoCatalog.ts'
import { GUIDE_LEVELS, type GearBuild, type GearData, type GearElement } from '@/features/class-guide/gear.ts'

const ROOT = resolve(BENCH_DIR, '../..')
const DATA = join(ROOT, 'public', 'data')
const OUT = join(DATA, 'class-gear.json')
const WORK = join(BENCH_DIR, '.work')
const SCHEMA = 2
const GENERATIONS = 150
const CLOCK_STEP = 0.2

const MAIN: Record<GearElement, { stat: Goal[0]; damage: Goal[0] }> = {
  earth: { stat: 'strength', damage: 'earthDamage' },
  fire: { stat: 'intelligence', damage: 'fireDamage' },
  water: { stat: 'chance', damage: 'waterDamage' },
  air: { stat: 'agility', damage: 'airDamage' },
}

// Minimums a player of that level usually reaches (Explore's public builds at
// 200: 12 AP / 6 MP, 1,000–1,300 in one element, 4,400–5,500 HP), scaled down
// for the lower levels, where items give far less. The ley does the rest.
const TARGETS: Record<number, { ap: number; mp: number; main: number; hp: number }> = {
  20: { ap: 6, mp: 3, main: 60, hp: 200 },
  50: { ap: 7, mp: 4, main: 180, hp: 600 },
  80: { ap: 8, mp: 4, main: 320, hp: 1100 },
  110: { ap: 10, mp: 5, main: 480, hp: 1800 },
  140: { ap: 11, mp: 5, main: 650, hp: 2600 },
  170: { ap: 11, mp: 6, main: 800, hp: 3400 },
  200: { ap: 12, mp: 6, main: 1000, hp: 4400 },
}
const RES = (min: number): Goal[] =>
  (['neutralResPercent', 'earthResPercent', 'fireResPercent', 'waterResPercent', 'airResPercent'] as const).map(k => [k, min, 2, 50])

/** The guide's orders: PvM per element and level, PvP per element at 200. */
export function guideOrders(): Scenario[] {
  const out: Scenario[] = []
  for (const element of Object.keys(MAIN) as GearElement[]) {
    const { stat, damage } = MAIN[element]
    for (const level of GUIDE_LEVELS) {
      const t = TARGETS[level]
      // Exos, transcendence runes and Dracorunes are endgame: a levelling
      // character's gear goes without them.
      const endgame = level === 200
      out.push({
        id: `${element}-${level}`, group: 'levels', tier: 'quick', title: `Level ${level} ${stat}`, class: 'iop', level,
        goals: [['ap', t.ap, 3, 12], ['mp', t.mp, 3, 6], [stat, t.main, 3], [damage, 0, 2], ['maxHp', t.hp, 2]],
        options: endgame ? {} : { exo: { ap: false, mp: false, range: false }, transcendence: false, dracorunes: false },
      })
    }
    out.push({
      id: `pvp-${element}-200`, group: 'pvp-meta', tier: 'quick', title: `PvP ${stat}`, class: 'iop', level: 200,
      goals: [['ap', 11, 3, 12], ['mp', 6, 3, 6], [stat, 850, 3], [damage, 0, 2], ...RES(35), ['maxHp', 4500, 2]],
    })
  }
  return out
}

function currentCatalog(): Catalog {
  const read = <T>(path: string) => JSON.parse(readFileSync(join(DATA, path), 'utf8')) as T
  const { gameVersion } = read<{ gameVersion: string }>('version.json')
  return {
    pin: { gameVersion, commit: 'working-tree' },
    equipment: read<AppItem[]>('en/equipment.json'),
    sets: read<AppSet[]>('en/sets.json'),
    spells: (cls: string) => read<{ spells: AppSpell[] }>(`en/spells/${cls}.json`).spells,
  }
}

/** What the guides keep of a found build: real pieces, and each rune as it is
 * put on the item before the conversion (the game refuses it after). */
export function toGear(order: Scenario, raw: RawBuild, variants: ReadonlyMap<number, Variant>): GearBuild {
  const { equipped, runes, dracorunes: converted } = normalizeDracoResult(raw, variants)
  const dracorunes: GearBuild['dracorunes'] = {}
  for (const [slot, { itemId, rune }] of Object.entries(converted)) {
    dracorunes[slot] = { i: itemId, k: rune.kind, ...(rune.kind === 'ebony' ? {} : { f: rune.from, t: rune.to }) }
  }
  const [element, level] = order.id.replace(/^pvp-/, '').split('-')
  return {
    id: order.id,
    element: element as GearElement,
    level: Number(level),
    pvp: order.id.startsWith('pvp-'),
    met: raw.requirementsMet,
    total: raw.requirementsTotal,
    stats: raw.stats,
    equipped,
    exo: raw.exo,
    runes,
    ...(Object.keys(dracorunes).length ? { dracorunes } : {}),
    allocated: raw.allocated ?? {},
    scrolled: raw.scrolled ?? {},
  }
}

/** The file's previous contents, or null when it does not exist yet (read once: no check-then-read race). */
function readPrevious<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

/** Names what the builds were forged from. The items and sets count too: the
 * provider corrects them without a new game version. */
export function gearKey({ pin, equipment, sets }: Pick<Catalog, 'pin' | 'equipment' | 'sets'>, orders: Scenario[]): string {
  return createHash('sha256').update(JSON.stringify({ SCHEMA, GENERATIONS, game: pin.gameVersion, orders, equipment, sets })).digest('hex').slice(0, 16)
}

async function main() {
  const { values } = parseArgs({ options: { force: { type: 'boolean' }, only: { type: 'string' }, jobs: { type: 'string' } } })
  const catalog = currentCatalog()
  const orders = guideOrders()
  const key = gearKey(catalog, orders)
  const previous = readPrevious<GearData>(OUT)
  const only = values.only?.split(',').map(s => s.trim()).filter(Boolean)
  if (!values.force && !only && previous?.key === key) {
    console.log(`[gear] up to date for ${catalog.pin.gameVersion}`)
    return
  }
  const todo = only ? orders.filter(o => only.includes(o.id)) : orders
  const runner = buildRunner()
  mkdirSync(WORK, { recursive: true })
  const builds = new Map((previous?.builds ?? []).map(b => [b.id, b]))
  let next = 0
  const jobs = Math.max(1, Number(values.jobs ?? 6))
  await Promise.all(Array.from({ length: Math.min(jobs, todo.length) }, async (_, slot) => {
    while (next < todo.length) {
      const order = todo[next++]
      const p = prepareScenario(order, catalog)
      const started = Date.now()
      const [run] = await runOrder(runner, order.id, {
        id: order.id, seeds: [1], workers: WORKERS, checkpoints: [GENERATIONS], hammerEvery: HAMMER_EVERY, hammerMs: HAMMER_MS, temperMs: TEMPER_MS, clockStep: CLOCK_STEP,
        watch: p.watch, config: p.config, items: p.items, sets: p.sets, base: p.base, reference: null,
      }, join(WORK, `gear-${slot}`))
      if (run.verifyErrors.length) throw new Error(`${order.id}: ${run.verifyErrors.join('; ')}`)
      const raw = run.bestValid ?? run.best
      if (!raw) throw new Error(`${order.id}: no build`)
      builds.set(order.id, toGear(order, raw, p.draco))
      console.log(`[gear] ${order.id}: ${raw.requirementsMet}/${raw.requirementsTotal} minimums, ${Math.round((Date.now() - started) / 1000)} s`)
    }
  }))
  const data: GearData = {
    schema: SCHEMA,
    key: only ? previous?.key ?? '' : key,
    gameVersion: catalog.pin.gameVersion,
    generated: new Date().toISOString().slice(0, 10),
    builds: orders.flatMap(o => (builds.has(o.id) ? [builds.get(o.id)!] : [])),
  }
  writeFileSync(OUT, JSON.stringify(data) + '\n')
  console.log(`[gear] wrote ${data.builds.length} builds to public/data/class-gear.json`)
}

if (process.argv[1]?.endsWith('guide.ts')) await main()
