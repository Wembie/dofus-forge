// The bench's own logic: scenarios, order building, comparison and report.
// Running the engine is bench/forge/run.ts's job (pnpm bench:forge).
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GROUPS, type Scenario } from './scenario.ts'
import { SCENARIOS, scenariosFor } from './scenarios.ts'
import { orderConfig, prepareScenario, scenarioOrder } from './prepare.ts'
import { goalsFor } from './explore.ts'
import { gearKey, guideOrders, toGear } from './guide.ts'
import { compareRuns, compareScenario, compareSeed, crossCompare, dropHolds, failed, mergeBaseline, rankSeed, sameBuild, summarize } from './compare.ts'
import { wearPrepared } from './score.ts'
import { mergeRuns, parseShard, seedsByScenario, shardCount, shardUnits, unitWeights, units } from './shard.ts'
import { dracoruneLabel, toBuild, toSeedResult, type BenchRun, type RawBuild, type RawRun, type ScenarioResult, type SeedResult } from './results.ts'
import { median, renderReport } from './report.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { transformDracorune, type Dracorune } from '@/engine/dracorunes.ts'
import { itemStatEffects } from '@/engine/stats.ts'
import { gearSnapshot } from '@/features/class-guide/gear.ts'

describe('scenarios', () => {
  it('have unique, stable ids', () => {
    const ids = SCENARIOS.map(s => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  it('hands the engine the 3.8 caps and primordial sets with Dracorunes off too', () => {
    const wings = { ankama_id: 1, name: 'Wings', level: 200, type: 'Cloak', slot: 'cape', set_id: null, effects: [{ stat: 'Strength', min: 50, max: 0 }, { stat: 'MP Max.', min: 4, max: 0 }] } as unknown as AppItem
    const catalog = { pin: { gameVersion: '3.8.4.9', commit: '' }, equipment: [wings], sets: [{ ankama_id: 1122, items: [], bonuses: {} }] as unknown as AppSet[], spells: () => [] }
    const order: Scenario = { ...SCENARIOS[0], order: undefined, goals: [['strength', 100]], damage: undefined, required: undefined, banned: undefined, locked: undefined }
    const off = prepareScenario({ ...order, options: { dracorunes: false } }, catalog)
    expect(off.items).toEqual([{ ...wings, stat_caps: [12, 4, 6, 6] }])
    expect(off.sets).toMatchObject([{ dofus_id: 739 }])
    expect(off.config).not.toHaveProperty('prune')
    const on = prepareScenario({ ...order, options: { dracorunes: true } }, catalog)
    expect(on.items.length).toBeGreaterThan(1)
    // The engine tells what a cap protects: pruning stays on with Dracorunes too.
    expect(on.config).not.toHaveProperty('prune')
  })

  it('every order builds: goals kept, order codes decoded', () => {
    for (const s of SCENARIOS) expect(() => scenarioOrder(s), s.id).not.toThrow()
  })

  it('cover every group, and the quick tier the meta, damage and player ones', () => {
    for (const g of Object.keys(GROUPS)) expect(SCENARIOS.some(s => s.group === g), g).toBe(true)
    const quick = scenariosFor('quick')
    for (const g of ['pvm-meta', 'pvp-meta', 'damage', 'options', 'edge', 'player', 'explore']) expect(quick.some(s => s.group === g), g).toBe(true)
    expect(quick.length).toBeLessThanOrEqual(16)
    expect(scenariosFor('full')).toHaveLength(SCENARIOS.length)
  })

  it('filter by id, id prefix or group', () => {
    expect(scenariosFor('full', ['pvm-tank']).map(s => s.id)).toEqual(['pvm-tank'])
    expect(scenariosFor('full', ['dmg-air']).map(s => s.id)).toEqual(['dmg-air-expected', 'dmg-air-crit', 'dmg-air-normal'])
    expect(scenariosFor('quick', ['player']).map(s => s.id)).toEqual(['player-str-crit-res'])
  })

  it('stay demanding: 12 AP and 6 MP in every level-200 meta order', () => {
    for (const s of SCENARIOS.filter(x => x.level === 200 && ['pvm-meta', 'pvp-meta'].includes(x.group))) {
      const stats = orderConfig(s).stats
      expect(stats.find(r => r.stat === 'ap')?.minimum, s.id).toBe(12)
      expect(stats.find(r => r.stat === 'mp')?.minimum, s.id).toBe(6)
    }
  })

  it("decode the player's order code as placed", () => {
    const s = SCENARIOS.find(x => x.id === 'player-str-crit-res')!
    const { config } = scenarioOrder(s)
    expect(config.stats.filter(r => r.minimum > 0)).toHaveLength(14)
    expect(config.stats.find(r => r.stat === 'strength')).toMatchObject({ minimum: 1500, weight: 5 })
    expect(config.exo).toMatchObject({ onlyOnRing: true, maxCount: 3 })
    expect(config.dracorunes).toBe(true)
    expect(config.passives).toBe('off')
  })

  it('reject an order code mixed with goals, and goals the Forge drops', () => {
    const base: Scenario = { id: 'x', group: 'edge', tier: 'full', title: 'x', class: 'iop', level: 200 }
    expect(() => scenarioOrder({ ...base, order: SCENARIOS.find(s => s.order)!.order, goals: [['ap', 12]] })).toThrow(/order code/)
    expect(() => scenarioOrder({ ...base, order: 'f1.nope' })).toThrow(/not a valid/)
    expect(() => scenarioOrder(base)).toThrow(/goals or an order code/)
    expect(() => orderConfig({ ...base, goals: [['ap', 0, { w: 0 }]] })).toThrow(/dropped ap/)
  })
})

describe('goalsFor (Explore builds)', () => {
  const stats = (s: Record<string, number>) => s as unknown as StatBlock
  it('keeps AP/MP/Range, 95% of HP and main characteristics, PvP resistances', () => {
    const goals = goalsFor(stats({ ap: 12, mp: 6, range: 2, maxHp: 5000, agility: 1200, chance: 700, strength: 100, critChance: 60, neutralResPercent: 40, earthResPercent: 40, fireResPercent: 40, waterResPercent: 30, airResPercent: 30 }))
    expect(goals).toContainEqual(['ap', 12, 3, 12])
    expect(goals).toContainEqual(['range', 2, 2, 6])
    expect(goals).toContainEqual(['maxHp', 4750])
    expect(goals).toContainEqual(['agility', 1140, 3])
    expect(goals).toContainEqual(['chance', 665, 3])
    expect(goals.some(g => g[0] === 'strength')).toBe(false)
    expect(goals).toContainEqual(['critChance', 55])
    expect(goals).toContainEqual(['waterResPercent', 27, 2, 50])
  })
  it('leaves resistances out of PvM builds and lock that only comes from Agility', () => {
    const goals = goalsFor(stats({ ap: 12, mp: 6, maxHp: 4000, agility: 1000, lock: 150, neutralResPercent: 10 }))
    expect(goals.some(g => g[0].endsWith('ResPercent'))).toBe(false)
    expect(goals.some(g => g[0] === 'lock')).toBe(false)
    expect(goals.some(g => g[0] === 'range')).toBe(false)
  })
})

const build = (score: number, valid: boolean, met: number) => ({ score, valid, met, total: 5, stats: {}, items: [], exo: {}, runes: {} })
const seed = (n: number, score: number, valid = true, met = 5, firstValid: number | null = 20): SeedResult => ({
  seed: n, best: build(score, valid, met), validScore: valid ? score : null, firstValid: firstValid == null ? null : { generation: firstValid, ms: 100 },
  checkpoints: [], ms: { init: 1, search: 2, total: 3 }, evaluations: 10, topScores: [score], reference: null, verifyErrors: [],
})
const scenario = (id: string, seeds: SeedResult[]): ScenarioResult => ({ id, group: 'pvm-meta', tier: 'quick', title: id, class: 'iop', level: 200, seeds })
const benchRun = (scenarios: ScenarioResult[], over: Partial<BenchRun> = {}): BenchRun => ({
  tier: 'quick', pin: { gameVersion: '3.8.2.5', commit: 'a'.repeat(40) }, generations: 150, date: '2026-12-08', engine: 'b'.repeat(40), scenarios, ...over,
})

describe('compare', () => {
  it('ranks validity first, then minimums met, then score', () => {
    expect(rankSeed(seed(1, 10, true), seed(1, 9_000, false, 4))).toBe(1)
    expect(rankSeed(seed(1, -500, false, 4), seed(1, 100, false, 3))).toBe(1)
    expect(rankSeed(seed(1, 100), seed(1, 101))).toBe(-1)
    expect(rankSeed(seed(1, 100), seed(1, 100 + 1e-9))).toBe(0)
  })

  it('calls a scenario worse when any seed is worse, even if another improved', () => {
    const base = scenario('a', [seed(1, 100), seed(2, 100)])
    expect(compareScenario(scenario('a', [seed(1, 120), seed(2, 99)]), base).verdict).toBe('worse')
    expect(compareScenario(scenario('a', [seed(1, 120), seed(2, 100)]), base).verdict).toBe('better')
    expect(compareScenario(scenario('a', [seed(1, 100), seed(2, 100)]), base).verdict).toBe('equal')
    expect(compareScenario(scenario('a', [seed(1, 100)]), undefined).verdict).toBe('new')
  })

  it('notes lost validity and a slower first valid build', () => {
    const d = compareScenario(scenario('a', [seed(1, 50, false, 4, null), seed(2, 100, true, 5, 35)]), scenario('a', [seed(1, 100), seed(2, 100, true, 5, 20)]))
    expect(d.seeds[0]).toMatchObject({ verdict: 'worse', validity: 'lost', met: -1 })
    expect(d.notes).toContain('seed 1: no longer meets every minimum')
    expect(d.notes).toContain('seed 2: first valid build 15 generations later')
  })

  it('does not count generations against a first valid build found while tempering', () => {
    const late = { ...seed(1, 100), firstValid: { generation: 300, ms: 900, temper: true as const } }
    expect(compareSeed(late, seed(1, 100, true, 5, 20)).firstValid).toBeNull()
    expect(compareSeed(seed(1, 100, true, 5, 20), late).firstValid).toBeNull()
  })

  it('fails on a build that does not verify', () => {
    const bad = seed(1, 100)
    bad.verifyErrors = ['score drift']
    const c = compareRuns(benchRun([scenario('a', [bad])]), benchRun([scenario('a', [seed(1, 100)])]))
    expect(c.counts.broken).toBe(1)
    expect(failed(c)).toBe(true)
  })

  it('refuses to compare against another data pin or budget', () => {
    const cur = benchRun([scenario('a', [seed(1, 100)])])
    expect(compareRuns(cur, benchRun([scenario('a', [seed(1, 200)])], { generations: 300 })).mismatch).toMatch(/300 generations/)
    const other = compareRuns(cur, benchRun([], { pin: { gameVersion: '3.8.2.4', commit: 'c'.repeat(40) } }))
    expect(other.mismatch).toMatch(/3\.8\.2\.4/)
    expect(failed(other)).toBe(true)
    expect(other.counts.new).toBe(1)
  })

  it('lists baseline scenarios a full run skipped, not a filtered one', () => {
    const base = benchRun([scenario('a', [seed(1, 1)]), scenario('b', [seed(1, 1)])])
    expect(compareRuns(benchRun([scenario('a', [seed(1, 1)])]), base).missing).toEqual(['b'])
    expect(compareRuns(benchRun([scenario('a', [seed(1, 1)])]), base, { partial: true }).missing).toEqual([])
    expect(failed(compareRuns(benchRun([scenario('a', [seed(1, 1)])]), base))).toBe(false)
  })

  it('updates only the scenarios a filtered run covered', () => {
    const base = benchRun([scenario('a', [seed(1, 1)]), scenario('b', [seed(1, 1)])])
    const merged = mergeBaseline(benchRun([scenario('a', [seed(1, 5)])]), base, true)
    expect(merged.scenarios.map(s => [s.id, s.seeds[0].best!.score])).toEqual([['b', 1], ['a', 5]])
    expect(mergeBaseline(benchRun([scenario('a', [seed(1, 5)])]), base, false).scenarios).toHaveLength(1)
  })
})

describe('results', () => {
  const names = new Map([[100, 'Gelano'], [200, 'Ochre Dofus']])
  it('names items and resolves Dracorune variants to the real item', () => {
    const b = toBuild(
      { score: 1, meetsRequired: true, requirementsMet: 2, requirementsTotal: 2, equipped: { dofus1: 200, ring1: 900001 }, exo: { ring1: 'ap' }, runes: { ring1: { stat: 'Critical Damage', value: 8 } }, stats: { ap: 12 } },
      names, { 900001: { realId: 100, rune: { kind: 'element', from: 'earth', to: 'air' } } },
    )
    expect(b.items).toEqual([{ slot: 'ring1', id: 100, name: 'Gelano', dracorune: 'Earth→Air' }, { slot: 'dofus1', id: 200, name: 'Ochre Dofus' }])
    expect(b.runes).toEqual({ ring1: '8 Critical Damage' })
  })
  it('labels every Dracorune kind', () => {
    expect(dracoruneLabel({ kind: 'ebony' })).toBe('Ebony')
    expect(dracoruneLabel({ kind: 'ivory', from: 'fire', to: 'water' })).toBe('Ivory Fire→Water')
  })
  it('keeps the valid score apart from the best one', () => {
    const raw: RawRun = {
      id: 'a', seed: 1, initMs: 1.4, searchMs: 2.6, totalMs: 3.5, evaluations: 9, firstValid: null, checkpoints: [{ generation: 10, ms: 5.5, bestScore: -3, bestValidScore: null, requirementsMet: 1 }],
      best: { score: -3, meetsRequired: false, requirementsMet: 1, requirementsTotal: 2, equipped: {}, exo: {}, runes: {}, stats: {} }, bestValid: null, topScores: [-3], reference: null, verifyErrors: [],
    }
    const r = toSeedResult(raw, names, {})
    expect(r.validScore).toBeNull()
    expect(r.best?.score).toBe(-3)
    expect(r.ms).toEqual({ init: 1, search: 3, total: 4 })
    expect(r.checkpoints[0]).toEqual({ generation: 10, ms: 6, score: -3, validScore: null, met: 1 })
  })

  it('keeps the flag of a first valid build found while tempering', () => {
    const raw: RawRun = {
      id: 'a', seed: 1, initMs: 1, searchMs: 2, totalMs: 3, evaluations: 9, firstValid: { generation: 300, ms: 2.6, temper: true }, checkpoints: [],
      best: null, bestValid: null, topScores: [], reference: null, verifyErrors: [],
    }
    expect(toSeedResult(raw, names, {}).firstValid).toEqual({ generation: 300, ms: 3, temper: true })
    expect(toSeedResult({ ...raw, firstValid: { generation: 15, ms: 2 } }, names, {}).firstValid).toEqual({ generation: 15, ms: 2 })
  })
})

describe('report', () => {
  it('medians', () => {
    expect(median([])).toBeNull()
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 2, 3])).toBe(2.5)
  })
  it('renders one table per group with the verdict and the best builds', () => {
    const run = benchRun([scenario('pvm-a', [seed(1, 1200)])])
    const md = renderReport(run, compareRuns(run, benchRun([scenario('pvm-a', [seed(1, 1000)])])))
    expect(md).toContain('## PvM meta (stats mode)')
    expect(md).toContain('| `pvm-a` | pvm-a | 1/1 | 1,000 → 1,200 (+200) | +20.00% | 5/5 | 20 |')
    expect(md).toContain('Score change: **median +20.00% · mean +20.00%** over 1 scenarios')
    expect(md).toContain('🟢 better')
    expect(md).toContain('**1 better · 0 equal · 0 worse · 0 broken · 0 new**')
    expect(md).toContain('<summary><code>pvm-a</code>')
  })
  it('shows temper when only the final temper found a valid build', () => {
    const late = { ...seed(1, 1200), firstValid: { generation: 150, ms: 900, temper: true as const } }
    const run = benchRun([scenario('pvm-a', [late, seed(2, 900, false, 4, null)]), scenario('pvm-b', [late, seed(2, 1200, true, 5, 40)])])
    const md = renderReport(run, compareRuns(run, null))
    expect(md).toMatch(/\| `pvm-a` \|[^\n]*\| temper \|/)
    expect(md).toMatch(/\| `pvm-b` \|[^\n]*\| 40 \|/)
  })
  it('warns instead of comparing against a mismatched baseline', () => {
    const run = benchRun([scenario('a', [seed(1, 1)])])
    expect(renderReport(run, compareRuns(run, benchRun([], { generations: 300 })))).toContain('⚠️ Not compared')
  })
})

describe('percent change', () => {
  it('is the score change over the baseline score, only between builds of the same kind', () => {
    expect(compareSeed(seed(1, 1100), seed(1, 1000)).pct).toBeCloseTo(10)
    expect(compareSeed(seed(1, -90, false, 4), seed(1, -100, false, 4)).pct).toBeCloseTo(10)
    expect(compareSeed(seed(1, 50), seed(1, -100, false, 4)).pct).toBeNull()
    expect(compareSeed(seed(1, 50), seed(1, 0)).pct).toBeNull()
    expect(compareSeed(seed(1, -1e9 - 5, false, 4), seed(1, -1e9, false, 4)).pct).toBeNull()
  })
  it('summarizes the median over seeds of each scenario', () => {
    const base = benchRun([scenario('a', [seed(1, 100), seed(2, 100), seed(3, 100)]), scenario('b', [seed(1, 200)])])
    const cur = benchRun([scenario('a', [seed(1, 110), seed(2, 90), seed(3, 101)]), scenario('b', [seed(1, 190, false, 4, null)])])
    const sum = summarize(compareRuns(cur, base))
    expect(sum).toMatchObject({ compared: 1, best: { id: 'a' }, worst: { id: 'a' }, gained: 0, lost: 1 })
    expect(sum.median).toBeCloseTo(1)
  })
})

describe('shards', () => {
  const ids = ['a', 'b', 'c', 'd', 'e']
  const all = units(ids, [1, 2, 3])

  it('split every scenario seed into exactly one shard, seeds of one scenario apart', () => {
    for (const count of [1, 2, 3, 7, 15, 20]) {
      const shards = Array.from({ length: count }, (_, i) => shardUnits(all, i + 1, count))
      expect(shards.flat().map(u => `${u.id}:${u.seed}`).sort()).toEqual(all.map(u => `${u.id}:${u.seed}`).sort())
      expect(Math.max(...shards.map(s => s.length)) - Math.min(...shards.map(s => s.length))).toBeLessThanOrEqual(1)
    }
    expect(seedsByScenario(shardUnits(all, 1, 3))).toEqual(new Map(ids.map(id => [id, [1]])))
  })

  it('balance by expected time: every unit once, no shard far above the mean', () => {
    const many = units(Array.from({ length: 78 }, (_, i) => `s${i}`), [1, 2, 3])
    const weight = (u: { id: string; seed: number }) => 10 + ((Number(u.id.slice(1)) * 37 + u.seed * 11) % 90)
    const shards = Array.from({ length: 20 }, (_, i) => shardUnits(many, i + 1, 20, weight))
    expect(shards.flat().map(u => `${u.id}:${u.seed}`).sort()).toEqual(many.map(u => `${u.id}:${u.seed}`).sort())
    const loads = shards.map(s => s.reduce((n, u) => n + weight(u), 0))
    const mean = loads.reduce((a, b) => a + b) / loads.length
    expect(Math.max(...loads)).toBeLessThanOrEqual(mean + 100)
    expect(shardUnits(many, 7, 20, weight)).toEqual(shards[6])
  })

  it('weigh a unit by its baseline time, else its scenario, else every seed', () => {
    const base = benchRun([scenario('a', [{ ...seed(1, 1), ms: { init: 0, search: 0, total: 40 } }, { ...seed(2, 1), ms: { init: 0, search: 0, total: 60 } }]), scenario('b', [{ ...seed(1, 1), ms: { init: 0, search: 0, total: 10 } }])])
    const w = unitWeights(base)
    expect([w({ id: 'a', seed: 1 }), w({ id: 'a', seed: 3 }), w({ id: 'z', seed: 1 })]).toEqual([40, 60, 40])
    expect(unitWeights(null)({ id: 'a', seed: 1 })).toBe(1)
  })

  it('parse i/N and size the matrix', () => {
    expect(parseShard('3/20')).toEqual({ index: 3, count: 20 })
    for (const bad of ['0/3', '4/3', '3', 'a/b', '1/0']) expect(() => parseShard(bad), bad).toThrow()
    expect(shardCount(234, 12, 20)).toBe(20)
    expect(shardCount(15, 12, 20)).toBe(2)
    expect(shardCount(400, 12, 20)).toBe(20)
    expect(shardCount(0, 12, 20)).toBe(1)
  })

  it('merge back into the whole run, in scenario order', () => {
    const whole = benchRun(ids.map(id => scenario(id, [seed(1, 10), seed(2, 20), seed(3, 30)])))
    const shard = (index: number, count: number) => {
      const wanted = seedsByScenario(shardUnits(all, index, count))
      return { ...whole, scenarios: whole.scenarios.filter(s => wanted.has(s.id)).map(s => ({ ...s, seeds: s.seeds.filter(x => wanted.get(s.id)!.includes(x.seed)) })) }
    }
    const parts = [shard(3, 3), shard(1, 3), shard(2, 3)]
    expect(mergeRuns(parts, ['e', 'd', 'c', 'b', 'a']).scenarios.map(s => s.id)).toEqual(['e', 'd', 'c', 'b', 'a'])
    expect(mergeRuns(parts, ids)).toEqual(whole)
    expect(() => mergeRuns([shard(1, 3), shard(1, 3)], ids)).toThrow(/two shards/)
    expect(() => mergeRuns([shard(1, 3), { ...shard(2, 3), generations: 300 }], ids)).toThrow(/shards differ/)
  })
})

describe('drops confirmed with more seeds', () => {
  const seeds = (...scores: number[]) => scores.map((s, i) => seed(i + 1, s))

  // `best` seeds reach 1,098.7 and the rest stop at 1,088.7.
  const reaching = (best: number, of = 12) => seeds(...Array.from({ length: of }, (_, i) => i < best ? 1098.7 : 1088.7))

  it('holds when the best build is reached much less often', () => {
    expect(dropHolds(reaching(5), reaching(12))).toBe(true)
    // Both medians are the best build: the median alone missed this one.
    expect(dropHolds(reaching(7), reaching(12))).toBe(true)
    expect(dropHolds(reaching(12), reaching(5))).toBe(false)
  })

  it('is noise when luck explains the lower median', () => {
    // pvp-air-sram on 0.4.70: 0.04% lower over 6 seeds, better over 24 more.
    expect(dropHolds(seeds(6541, 6751, 6571, 6541, 6541, 6631), seeds(6576, 6541, 6541, 6751, 6576, 6541))).toBe(false)
    expect(dropHolds(reaching(5), reaching(7))).toBe(false)
    expect(dropHolds(reaching(11), reaching(12))).toBe(false)
  })

  it('never holds for the same results or a higher median', () => {
    expect(dropHolds(reaching(6), reaching(6))).toBe(false)
    expect(dropHolds(reaching(0), reaching(0))).toBe(false)
    expect(dropHolds(seeds(1, 1, 1, 1, 1, 9, 9, 9, 9, 9, 9, 9), seeds(8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8))).toBe(false)
  })

  it('ranks a build meeting every minimum above any score', () => {
    const invalid = Array.from({ length: 12 }, (_, i) => seed(i + 1, 9e9, false, 4))
    expect(dropHolds(invalid, reaching(0))).toBe(true)
    expect(dropHolds(reaching(0), invalid)).toBe(false)
  })

  it('never holds without results on both sides', () => {
    expect(dropHolds([], seeds(1, 2, 3))).toBe(false)
    expect(dropHolds(seeds(1, 2, 3), [])).toBe(false)
  })
})

describe('two sides with their own rules', () => {
  const run = (...results: SeedResult[]) => benchRun([scenario('a', results)])
  const gone = { ...seed(1, 0), best: null, validScore: null }

  it('is a search regression when the change\'s own rules prefer the base\'s build, whatever the raw scores say', () => {
    // New rules double every score: 100 → 180 looks like a gain, but the old build is now worth 200.
    const [d, ...rest] = crossCompare(run(seed(1, 180)), run(seed(1, 100)), run(seed(1, 200)), run(seed(1, 90)))
    expect(rest).toEqual([])
    expect(d).toMatchObject({ id: 'a', seed: 1, kind: 'search' })
  })

  it('is a cost of the edit when only the base\'s rules rate the new build lower', () => {
    // The change drops a minimum: its build scores more by its own rules and misses that minimum by the base's.
    expect(crossCompare(run(seed(1, 300)), run(seed(1, 100)), run(seed(1, 250)), run(seed(1, 900, false, 4))).map(d => d.kind)).toEqual(['rules'])
    // The change no longer offers a piece of the base's build.
    expect(crossCompare(run(seed(1, 80)), run(seed(1, 100)), run(gone), run(seed(1, 80))).map(d => d.kind)).toEqual(['rules'])
  })

  it('is no drop when neither side\'s rules prefer the base\'s build, even at a lower raw score', () => {
    expect(crossCompare(run(seed(1, 50)), run(seed(1, 100)), run(seed(1, 45)), run(seed(1, 100)))).toEqual([])
    // The base's build was never legal by the corrected rules, and the new one is better by the old ones.
    expect(crossCompare(run(seed(1, 90)), run(seed(1, 100)), run(gone), run(seed(1, 101)))).toEqual([])
  })

  it('skips an order the base does not have and refuses a build only one side scored', () => {
    expect(crossCompare(run(seed(1, 1)), benchRun([]), benchRun([]), run(seed(1, 1)))).toEqual([])
    expect(() => crossCompare(run(seed(1, 1)), run(seed(1, 1)), benchRun([]), run(seed(1, 1)))).toThrow(/not scored by both/)
  })

  it('tells the same build from another with the same score', () => {
    const worn = (id: number) => { const s = seed(1, 100); s.best!.items = [{ slot: 'hat', id, name: 'x' }]; return s }
    expect(sameBuild(worn(1), worn(1))).toBe(true)
    expect(sameBuild(worn(1), worn(2))).toBe(false)
    expect(sameBuild(worn(1), undefined)).toBe(false)
  })

  it('finds the copy of a converted piece with its own rune, and says when the order offers none', () => {
    const ebony = { kind: 'ebony' }
    const variants = { 900: { realId: 1, rune: ebony, fixed: '20 Strength' }, 901: { realId: 1, rune: ebony } }
    const wearing = (item: object) => ({ ...build(1, true, 5), items: [{ slot: 'hat', id: 1, name: 'Hat', ...item }] })
    expect(wearPrepared(wearing({ dracorune: 'Ebony' }), variants).equipped).toEqual({ hat: 901 })
    expect(wearPrepared(wearing({ dracorune: 'Ebony', fixed: '20 Strength' }), variants).equipped).toEqual({ hat: 900 })
    expect(wearPrepared(wearing({}), variants)).toEqual({ equipped: { hat: 1 }, missing: [] })
    expect(wearPrepared(wearing({ dracorune: 'Fire→Air' }), variants).missing).toEqual(['Hat [Fire→Air]'])
  })
})

describe("the class guides' gear", () => {
  it('is forged again when the items or sets are corrected under the same game version', () => {
    const orders = guideOrders()
    const catalog = { pin: { gameVersion: '3.8.4.9', commit: 'a' }, equipment: [], sets: [] }
    const item = { ankama_id: 1, effects: [{ stat: 'Vitality', min: 1, max: 2 }] } as unknown as AppItem
    const set = { ankama_id: 1, name: 'Set', items: [1], bonuses: {} }
    const keys = [catalog, { ...catalog, equipment: [item] }, { ...catalog, sets: [set] }].map(c => gearKey(c, orders))
    expect(new Set(keys).size).toBe(3)
    expect(gearKey({ ...catalog, pin: { ...catalog.pin, commit: 'b' } }, orders)).toBe(keys[0])
  })

  it('keeps every Dracorune the Forge found: its rune goes on the item before the conversion', () => {
    type Forged = AppItem & { forge_runes?: { stat: string; value: number }[] }
    const equipment = JSON.parse(readFileSync('public/data/en/equipment.json', 'utf8')) as AppItem[]
    // Epeni's Belt, Water to Fire with an Intelligence rune, is one the published fire build lost.
    const belt = equipment.find(i => i.name === "Epeni's Belt")!
    const order = guideOrders().find(o => o.id === 'fire-200')!
    const p = prepareScenario(order, { pin: { gameVersion: '3.8.4.9', commit: 'a' }, equipment: [belt], sets: [], spells: () => [] })
    const raw = (id: number, rune?: { stat: string; value: number }): RawBuild =>
      ({ score: 1, meetsRequired: true, requirementsMet: 5, requirementsTotal: 5, equipped: { belt: id }, exo: {}, runes: rune ? { belt: rune } : {}, stats: {} })
    const total = (effects: AppItem['effects'], stat: string) =>
      itemStatEffects({ slot: 'belt', effects }).filter(e => e.stat === stat).reduce((n, e) => n + Math.max(e.min, e.max), 0)

    let checked = 0
    for (const item of p.items as Forged[]) {
      if (item.ankama_id === belt.ankama_id) continue
      for (const rune of [undefined, ...(item.forge_runes ?? [])]) {
        const gear = toGear(order, raw(item.ankama_id, rune), p.draco)
        const saved = gear.dracorunes!.belt
        expect(gear.equipped.belt).toBe(belt.ankama_id)
        const snap = gearSnapshot(gear, 'iop')
        const converted = transformDracorune(belt, snap.r?.belt ?? {}, { kind: saved.k, from: saved.f, to: saved.t } as Dracorune)
        const label = `${JSON.stringify(saved)} ${JSON.stringify(rune)}`
        expect(converted, label).not.toBeNull()
        if (rune) expect(total(converted!, rune.stat), label).toBe(total(item.effects, rune.stat) + rune.value)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(20)
    const water = [...p.draco].find(([, v]) => v.rune.kind === 'element' && v.rune.from === 'water' && v.rune.to === 'fire' && !v.fixedRune)![0]
    expect(toGear(order, raw(water, { stat: 'Intelligence', value: 15 }), p.draco).runes.belt).toEqual({ stat: 'Chance', value: 15 })
  })
})

describe('the bench outside Vite', () => {
  // vitest defines import.meta.env, plain Node does not: a store or loader
  // reaching these modules breaks the CI bench and only shows there.
  it('loads its modules in plain Node', () => {
    const load = "await import('./bench/forge/prepare.ts'); await import('./bench/forge/explore.ts'); console.log('loaded')"
    const out = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', load], {
      encoding: 'utf8', env: { ...process.env, TSX_TSCONFIG_PATH: 'tsconfig.bench.json' },
    })
    expect(out.trim()).toBe('loaded')
  }, 60_000)
})
