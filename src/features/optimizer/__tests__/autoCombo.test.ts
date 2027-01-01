import { describe, expect, it } from 'vitest'
import type { AppSpell } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { NO_STATS, damageWire, entriesWire, type DamageSpell, type WireEntry } from '../forgeDamage.ts'
import type { ComboGrants, ComboSpell } from '../comboSim.ts'
import { bestRotations, type Rotation } from '../rotation.ts'
import type { BuildResult } from '../types.ts'
import { AUTO_PASSES, autoStep, bestPass, rotationEntries, rotationKey, type AutoRun } from '../autoCombo.ts'

function spell(id: number, ap: number, base: number, extra: Partial<ComboSpell> = {}): ComboSpell {
  const app: AppSpell = { id, name: `spell ${id}`, element: 'earth', is_variant: false, image_url: null, levels: [] }
  const normal = base > 0 ? [{ element: 'earth' as const, min: base, max: base, share: 1 }] : []
  return { spell: app, elements: ['earth'], ap, maxPerTurn: 0, critChance: base > 0 ? 10 : 0, minRange: 1, maxRange: 1, normal, crit: normal, source: 'direct', extras: [], ...extra }
}
const buff = (id: number, ap: number, grants: ComboGrants) => spell(id, ap, 0, { grants })
const rotation = (casts: [DamageSpell, number][], total = 100): Rotation => ({
  casts: casts.map(([s, times]) => ({ spell: s, times, damage: 0 })), ap: casts.reduce((t, [s, n]) => t + s.ap * n, 0), total, notes: [],
})

// 100 Strength, 0 Power: every earth line scales by 200 / 100.
const STATS: StatBlock = { ...NO_STATS, strength: 100, ap: 12 }
const shape = (entries: WireEntry[]) => entries.map(({ spell: s, ...rest }) => ({ id: s.spell.id, ...rest }))

describe('rotationEntries', () => {
  it('weighs each hit by its casts and gives the buffs cast before it as Power, flat base and crit chance', () => {
    const power = buff(1, 3, { power: 300, critChance: 15 })
    const plot = buff(2, 2, { damage: 20 })
    const hit = spell(3, 3, 30)
    const entries = rotationEntries(rotation([[hit, 1], [power, 1], [plot, 1], [hit, 2]]), STATS)
    expect(shape(entries)).toEqual([
      { id: 3, weight: 1 },
      // 20 Damage at ×2 (100 Strength) is 10 base; Power raises the scale to ×5: 20 / 5 = 4.
      { id: 3, weight: 2, power: 300, flat: 4, critChance: 15 },
    ])
  })

  it('sends the weapon hit flagged, with Weapon Skill\'s Power on the weapon hits after it only', () => {
    const skill = spell(3506, 2, 0, { weaponPower: 300 })
    const weapon = spell(900, 4, 25, { weapon: { itemId: 900, critBonus: 5 } })
    const hit = spell(3, 3, 30)
    const entries = rotationEntries(rotation([[skill, 1], [weapon, 2], [hit, 1]]), STATS)
    expect(shape(entries)).toEqual([
      { id: 900, weight: 2, weapon: true, power: 300 },
      { id: 3, weight: 1 },
    ])
  })

  it('sends plain weighted hits and chooses the turn without setup casts when buffs are off', () => {
    const setup = buff(1, 2, { power: 800, damage: 20, critChance: 50, weaponPower: 200 })
    const weapon = spell(2, 2, 25, { weapon: { itemId: 2, critBonus: 0 } })
    const hit = spell(3, 2, 10, { grants: { power: 500 } })
    const turn = rotation([[setup, 1], [hit, 2], [weapon, 1]])
    expect(shape(rotationEntries(turn, STATS, false))).toEqual([{ id: 3, weight: 2 }, { id: 2, weight: 1, weapon: true }])
    const stats = { ...STATS, weaponDamagePercent: 20 }
    const [boosted] = bestRotations([setup, weapon], stats, 'normal', { ap: 4 })
    expect(boosted.casts.map(c => c.spell.spell.id)).toEqual([1, 2])
    const [plain] = bestRotations([setup, weapon], stats, 'normal', { ap: 4, buffs: false, resistances: { earth: { fixed: 10, percent: 50 } } })
    expect(plain.casts.map(c => [c.spell.spell.id, c.times])).toEqual([[2, 2]])
    expect(plain.total).toBe(50) // Two weapon hits of 60, each reduced to 25.
  })

  it('a hit that also buffs counts its first cast without its own buff', () => {
    const divine = spell(4, 3, 30, { grants: { power: 100 } })
    expect(shape(rotationEntries(rotation([[divine, 3]]), STATS))).toEqual([
      { id: 4, weight: 1 },
      { id: 4, weight: 2, power: 100 },
    ])
  })

  it('turns a % damage buff into the Power that raises the hit as much', () => {
    const fury = buff(5, 2, { finalDamagePercent: 10 })
    const berserk = buff(6, 2, { spellDamagePercent: 10 })
    const hit = spell(3, 3, 30)
    // Scale 200: +10% is worth 20 Power; spell % and final % multiply.
    expect(shape(rotationEntries(rotation([[fury, 1], [hit, 1]]), STATS))).toEqual([{ id: 3, weight: 1, power: 20 }])
    expect(shape(rotationEntries(rotation([[fury, 1], [berserk, 1], [hit, 1]]), STATS))).toEqual([{ id: 3, weight: 1, power: 42 }])
  })
})

describe('entriesWire', () => {
  it('passes the combo fields through and keeps the plain wire as it was', () => {
    const hit = spell(3, 3, 30)
    const weapon = spell(900, 4, 25, { weapon: { itemId: 900, critBonus: 5 } })
    const wire = entriesWire([{ spell: hit, weight: 2, power: 300, flat: 4, critChance: 15 }, { spell: weapon, weight: 1, weapon: true }], 'expected')!
    expect(wire.spells[0]).toMatchObject({ weight: 2, critChance: 25, power: 300, flat: 4 })
    expect(wire.spells[0]).not.toHaveProperty('weapon')
    expect(wire.spells[1]).toMatchObject({ weight: 1, weapon: true })
    expect(Object.keys(damageWire([hit], 'expected')!.spells[0]).sort()).toEqual(['crit', 'critChance', 'normal', 'range', 'weight'])
    expect(entriesWire([], 'expected')).toBeNull()
  })
})

describe('autoStep: the pass loop', () => {
  const a = spell(10, 3, 30), b = spell(11, 4, 50), c = spell(12, 2, 20)
  const R = { a: rotation([[a, 4]], 400), b: rotation([[b, 3]], 450), c: rotation([[c, 6]], 300) }
  const piece = (score: number, meetsRequired = true) => ({ score, meetsRequired, equipped: {}, stats: STATS }) as unknown as BuildResult

  /** Runs passes until autoStep stops, the engine and the rotations mocked. */
  function loop(rotations: (Rotation | null)[], meets: boolean[] = []) {
    const forged: (string | null)[] = []
    let run: AutoRun = { pass: 1, passes: [] }
    let combo: Rotation | null = null
    for (;;) {
      forged.push(combo ? rotationKey(combo) : null)
      const pass = run.pass
      const results = [piece(pass, meets[pass - 1] ?? true)]
      const step = autoStep(run, results, () => rotations[pass - 1] ?? null)
      if (step.done) return { forged, step }
      run = step.run
      combo = step.rotation
    }
  }

  it('stops when the rotation is the one the pass was forged with', () => {
    const { forged, step } = loop([R.a, R.b, R.b])
    expect(forged).toEqual([null, rotationKey(R.a), rotationKey(R.b)])
    expect(step.run.passes).toHaveLength(3)
    const stable = loop([R.a, R.a])
    expect(stable.forged).toEqual([null, rotationKey(R.a)])
    expect(stable.step.run.passes).toHaveLength(2)
  })

  it(`stops after ${AUTO_PASSES} passes even if the rotation keeps changing, and keeps the best one`, () => {
    const { forged, step } = loop([R.a, R.b, R.c, R.a])
    expect(forged).toHaveLength(AUTO_PASSES)
    expect(step.done && step.best.rotation).toBe(R.b)
    expect(step.done && step.best.results[0].score).toBe(2)
  })

  it('stops at once when the best piece plays no rotation', () => {
    const { step } = loop([null])
    expect(step.run.passes).toHaveLength(1)
    expect(step.done && step.best.results[0].score).toBe(1)
  })

  it('prefers a pass whose piece meets the minimums over more damage', () => {
    const { step } = loop([R.a, R.b, R.c], [true, false, true])
    expect(step.done && step.best.rotation).toBe(R.a)
    expect(bestPass([{ results: [], rotation: R.c }, { results: [], rotation: R.c }]).rotation).toBe(R.c)
  })
})
