// Runs the 38 Sakaï searches through the Forger's engine (the native runner
// of bench/forge) and compares each best build with the benchmark's maximum,
// both scored with the Forger's damage formula.
//
//   npx tsx --tsconfig tsconfig.bench.json bench/sakai/run.ts [--only 1,5,22] [--generations 300] [--jobs 1] [--workers 12]
//
// Writes bench/sakai/.work/results.json and prints a table.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { buildStats } from '@/engine/buildStats.ts'
import { damageWire } from '@/features/optimizer/forgeDamage.ts'
import { normalizeDracoResult } from '@/features/optimizer/dracoCatalog.ts'
import type { OptimizerStatKey } from '@/features/optimizer/types.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import type { AppSpell } from '@/data/spellLoaders.ts'
import { HAMMER_EVERY, HAMMER_MS, TEMPER_MS, WORKERS, prepareScenario } from '../forge/prepare.ts'
import { buildRunner, runOrder } from '../forge/runner.ts'
import type { Catalog } from '../forge/catalog.ts'
import type { Goal, Scenario } from '../forge/scenario.ts'
import { CLASS_OF, SAKAI_DIR, comboDamage, comboSpells, loadData, optimumBuild, optimumStats, readProblems, sakaiRule, type Data, type MinKey, type Problem } from './sakai.ts'
import type { Prepared } from '../forge/prepare.ts'

const CLOCK_STEP = 0.2
const ROOT = join(SAKAI_DIR, '../..')

const GOAL_OF: Record<MinKey, OptimizerStatKey> = {
  actionPoints: 'ap', movementPoints: 'mp', range: 'range', criticalHit: 'critChance', vitality: 'maxHp',
  tackleBlock: 'lock', tackleEvade: 'dodge',
  earthElementResistPercent: 'earthResPercent', fireElementResistPercent: 'fireResPercent',
  waterElementResistPercent: 'waterResPercent', airElementResistPercent: 'airResPercent',
}
const ELEMENT: Record<string, 'earth' | 'fire' | 'water' | 'air'> = { terre: 'earth', feu: 'fire', eau: 'water', air: 'air' }

function catalog(): Catalog {
  const read = <T>(path: string) => JSON.parse(readFileSync(join(ROOT, 'public/data', path), 'utf8')) as T
  return {
    pin: { gameVersion: read<{ gameVersion: string }>('version.json').gameVersion, commit: 'working-tree' },
    equipment: read<AppItem[]>('en/equipment.json'),
    sets: read<AppSet[]>('en/sets.json'),
    spells: cls => read<{ spells: AppSpell[] }>(`en/spells/${cls}.json`).spells,
  }
}

/** The benchmark's rules as a Forger order: minimums only (weight 0), damage mode decides. */
function scenario(p: Problem, n: number): Scenario {
  const goals: Goal[] = Object.entries(p.min).map(([k, v]) => [GOAL_OF[k as MinKey], v!, { w: 0 }])
  return {
    id: `sakai-${n}`, group: 'damage', tier: 'full', title: `${p.class} ${p.element} ${p.level}`,
    class: CLASS_OF[p.class], level: 200, goals,
    damage: { hit: 'expected', elements: [ELEMENT[p.element]] },
    options: {
      // Legendary items on: the benchmark's optimum gear wears them (Meriana's Clairvoyance and others); only their
      // legendary bonus is left out, which passives off already does.
      dracorunes: p.dracorunes, transcendence: false, passives: 'off', legendary: true, assumeFullyScrolled: true,
      exo: { ap: true, mp: true, range: false, summons: false, onlyOnRing: false, maxCount: 2 },
    },
  }
}

/** The search's optimum gear as the engine's items (a Dracorune as its prepared copy), for the runner to score. */
function reference(p: Problem, data: Data, prepared: Prepared): Record<string, number> {
  const b = optimumBuild(p, data)
  const out: Record<string, number> = {}
  for (const [slot, id] of Object.entries(b.equipped)) {
    // A piece with no stat (the Sylvan Dofus) fills a slot and nothing else: the engine never offers it.
    if (data.byId.get(id!)?.restriction) continue
    const rune = b.dracorunes[slot as keyof typeof b.dracorunes]?.rune
    const copy = rune && [...prepared.draco].find(([, v]) => v.itemId === id && !v.fixedRune && JSON.stringify(v.rune) === JSON.stringify(rune))
    out[slot] = copy ? copy[0] : id!
  }
  return out
}

async function main() {
  const { values } = parseArgs({ options: { only: { type: 'string' }, generations: { type: 'string' }, jobs: { type: 'string' }, workers: { type: 'string' }, work: { type: 'string' }, keep: { type: 'boolean' } } })
  // --work: where the runner's files go; --keep: one input file per search (to rerun one by hand).
  const WORK = values.work ?? join(SAKAI_DIR, '.work')
  // The site's Custom intensity picks the threads; Sakaï caps every optimizer at 12.
  const workers = Math.max(1, Number(values.workers ?? WORKERS))
  const generations = Number(values.generations ?? 300)
  const checkpoints = [10, 50, 150, 300, 600, 1200].filter(g => g < generations).concat(generations)
  const problems = readProblems()
  const only = values.only?.split(',').map(Number)
  const todo = problems.map((p, i) => ({ p, n: i + 1 })).filter(({ n }) => !only || only.includes(n))
  const data = loadData()
  const cat = catalog()
  const runner = buildRunner()
  mkdirSync(WORK, { recursive: true })
  const out: Record<string, unknown>[] = []
  let next = 0
  const jobs = Math.max(1, Number(values.jobs ?? 1))
  await Promise.all(Array.from({ length: Math.min(jobs, todo.length) }, async (_, slot) => {
    while (next < todo.length) {
      const { p, n } = todo[next++]
      const s = scenario(p, n)
      const combo = comboSpells(p, data)
      const prepared = prepareScenario({ ...s, damage: { ...s.damage!, spells: combo.map(c => c.spell.spell.id) } }, cat)
      const casts = Object.fromEntries(combo.map(c => [c.spell.spell.id, c.casts]))
      // The combo with the search's range and its casts as weights, as the Forger sends it.
      const wire = damageWire(combo.map(c => c.spell), 'expected', [ELEMENT[p.element]], null, casts)
      const config = { ...prepared.config, damage: wire }
      const [run] = await runOrder(runner, s.id, {
        id: s.id, seeds: [1], workers, checkpoints, hammerEvery: HAMMER_EVERY, hammerMs: HAMMER_MS, temperMs: TEMPER_MS, clockStep: CLOCK_STEP,
        watch: prepared.watch, config, items: prepared.items, sets: prepared.sets, base: prepared.base, reference: reference(p, data, prepared),
      }, join(WORK, values.keep ? `sakai-${n}` : `run-${slot}`))
      if (run.verifyErrors.length) console.error(`${s.id}: verify errors: ${run.verifyErrors.join('; ')}`)
      const raw = run.bestValid
      let damage: number | null = null
      let damageSakai: number | null = null
      let build: unknown = null
      if (raw) {
        const b = normalizeDracoResult(raw, prepared.draco)
        const allocated = { vitality: 0, wisdom: 0, strength: 0, intelligence: 0, chance: 0, agility: 0, ...raw.allocated }
        const scrolled = { vitality: true, wisdom: true, strength: true, intelligence: true, chance: true, agility: true, ...raw.scrolled }
        const score = () => {
          const stats = buildStats(s.class, 200, allocated, scrolled, b.equipped, data.equipment, data.sets, b.runes, b.dracorunes)
          return stats ? comboDamage(combo, stats) : null
        }
        damage = score()
        damageSakai = sakaiRule(score)
        build = {
          items: Object.entries(b.equipped).map(([slot, id]) => ({ slot, id, name: data.byId.get(id!)?.name, ...(b.dracorunes[slot] ? { dracorune: b.dracorunes[slot].rune } : {}) })),
          allocated, exo: raw.exo, stats: raw.stats,
        }
      }
      const ourRule = comboDamage(combo, optimumStats(p, data))
      const row = {
        n, search: s.title + (p.dracorunes ? ' draco' : ''),
        optimum: p.optimum, optimumOurRule: Math.round(ourRule * 100) / 100,
        found: damage == null ? null : Math.round(damage * 100) / 100,
        foundSakaiRule: damageSakai == null ? null : Math.round(damageSakai * 100) / 100,
        pct: damageSakai == null ? null : Math.round((damageSakai / p.optimum) * 10000) / 100,
        pctOurRule: damage == null ? null : Math.round((damage / ourRule) * 10000) / 100,
        met: raw ? `${raw.requirementsMet}/${raw.requirementsTotal}` : (run.best ? `${run.best.requirementsMet}/${run.best.requirementsTotal}` : '-'),
        // The search's optimum gear scored by the engine (per cast, like `score`), and its pieces the engine never offers.
        engineOptimum: run.reference?.result?.score ?? null,
        unreachable: run.reference?.unreachable.length ? run.reference.unreachable : undefined,
        seconds: Math.round(run.totalMs / 100) / 10,
        firstValidS: run.firstValid ? Math.round(run.firstValid.ms / 100) / 10 : null,
        // When the final best first showed up: the time Sakaï's table reports. No search proves it optimal.
        bestAtS: run.bestAtMs != null ? Math.round(run.bestAtMs / 100) / 10 : null,
        checkpoints: run.checkpoints.map(c => ({ g: c.generation, s: Math.round(c.ms / 100) / 10, score: c.bestValidScore })),
        sakai: p.results,
        build,
      }
      out.push(row)
      console.log(`[sakai] #${n} ${row.search}: ${row.found ?? 'no valid build'} / ${p.optimum} (Sakaï's rule ${row.foundSakaiRule ?? '-'} = ${row.pct ?? '-'}%; ours ${row.pctOurRule ?? '-'}% of ${row.optimumOurRule}) at ${row.bestAtS ?? '-'}s, done in ${row.seconds}s`)
      writeFileSync(join(WORK, 'results.json'), JSON.stringify(out.sort((a, b) => (a.n as number) - (b.n as number)), null, 1))
    }
  }))
  console.table(out.map(({ checkpoints: _c, sakai: _s, build: _b, unreachable: _u, ...r }) => r))
  const reached = (key: 'pct' | 'pctOurRule') => out.filter(r => (r[key] as number | null) != null && (r[key] as number) >= 99.995).length
  console.log(`reached the maximum: ${reached('pct')}/${out.length} (scored with Sakaï's primordial rule), ${reached('pctOurRule')}/${out.length} (at least Sakaï's gear, both scored with Dofus Forge's rule)`)
}

await main()
