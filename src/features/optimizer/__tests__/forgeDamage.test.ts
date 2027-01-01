import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AppItem } from '@/data/loaders.ts'
import type { AppSpell, AppSpellEffect, AppSpellLevel, ClassSpells } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { equippedSpellEffects } from '@/features/spells/itemSpellModifiers.ts'
import { calcDamage, type ElemKey } from '@/features/spells/spellDamage.ts'
import {
  CAST_CAP, DAMAGE_HITS, NO_STATS, castsOf, comboTotals, damageSpell, damageSpells, damageWire, extraHits, orderSpells, playedElements, spellHits, suggestedSpells, withItems,
} from '../forgeDamage.ts'
import { makeDefaultConfig, parseConfig, sanitizeDamage, toWireConfig, withCasts } from '../forgeConfig.ts'
import { prepareDracoCatalog } from '../dracoCatalog.ts'
import { decodeOrder, encodeOrder } from '../forgeShare.ts'
import type { ForgeDamage } from '../types.ts'

const hit = (element: AppSpellEffect['element'], min: number, max: number, extra: Partial<AppSpellEffect> = {}): AppSpellEffect =>
  ({ element, min, max, kind: 'damage', ...extra })

function spell(id: number, element: AppSpell['element'], level: Partial<AppSpellLevel>): AppSpell {
  return {
    id, name: `spell ${id}`, element, is_variant: false, image_url: null,
    levels: [{ grade: 6, ap: 4, minRange: 1, maxRange: 8, maxPerTurn: 2, critChance: 15, effects: [], ...level }],
  }
}

function stats(over: Partial<StatBlock> = {}): StatBlock {
  return { ...NO_STATS, ...over }
}

const mid = (r: [number, number]) => (r[0] + r[1]) / 2

describe('damage mode: the sure hit of a spell', () => {
  it('keeps the instant hits, each with its critical twin, and sets aside poison and conditional branches', () => {
    const s = damageSpell(spell(1, 'fire', {
      effects: [hit('fire', 14, 17), hit('fire', 14, 17), hit('fire', 20, 22, { kind: 'poison', turns: 2 }), hit('fire', 40, 44, { condition: { kind: 'shield' } })],
      critEffects: [hit('fire', 18, 21), hit('fire', 18, 21), hit('fire', 25, 27, { kind: 'poison', turns: 2 }), hit('fire', 50, 54, { condition: { kind: 'shield' } })],
    }), 200)!
    expect(s.normal).toEqual([{ element: 'fire', min: 14, max: 17, share: 1 }])
    expect(s.crit).toEqual([{ element: 'fire', min: 18, max: 21, share: 1 }])
    expect(s.source).toBe('direct')
    expect(s.extras).toEqual([{ kind: 'poison', element: 'fire', min: 20, max: 22, turns: 2 }])
  })

  it('never adds a delayed hit to the cast (Persecuting Arrow: steal now, damage later out of sight)', () => {
    const s = damageSpell(spell(2, 'air', {
      effects: [hit('air', 34, 38, { kind: 'steal' }), hit('air', 34, 38, { delayed: 1 })],
      critEffects: [hit('air', 41, 46, { kind: 'steal' }), hit('air', 41, 46, { delayed: 1 })],
    }), 200)!
    expect(s.normal).toEqual([{ element: 'air', min: 34, max: 38, share: 1 }])
    expect(s.crit).toEqual([{ element: 'air', min: 41, max: 46, share: 1 }])
    expect(s.extras).toEqual([{ kind: 'delayed', element: 'air', min: 34, max: 38, turns: 1 }])
  })

  it('leaves out tooltip lines that land elsewhere, and counts them when they are the only damage', () => {
    // Hard Cash: 29-33 on the target, a 11-13 splash on the cells around.
    const splash = damageSpell(spell(3, 'air', { effects: [hit('air', 29, 33), hit('air', 11, 13, { display: true })] }), 200)!
    expect(splash.normal.map(l => [l.min, l.max])).toEqual([[29, 33]])
    expect(splash.extras).toEqual([{ kind: 'secondary', element: 'air', min: 11, max: 13 }])
    // A tooltip copy of the hit itself is the same hit.
    const copy = damageSpell(spell(4, 'fire', { effects: [hit('fire', 25, 28), hit('fire', 25, 28, { display: true })] }), 200)!
    expect(copy.normal).toHaveLength(1)
    expect(copy.extras).toEqual([])
    // Damage dealt only through a sub-spell, or only later.
    expect(damageSpell(spell(5, 'air', { effects: [hit('air', 31, 35, { display: true })] }), 200)!.source).toBe('secondary')
    const later = damageSpell(spell(6, 'neutral', { effects: [hit('neutral', 26, 30, { display: true, delayed: 3 })] }), 200)!
    expect([later.source, later.normal[0].min]).toEqual(['delayed', 26])
  })

  it('counts random outcomes by their odds and keeps the base tier of a charge', () => {
    // Topkaj: 16, 19 or 22, a third each.
    const topkaj = damageSpell(spell(7, 'fire', { critChance: 0, effects: [16, 19, 22].map(v => hit('fire', v, 0, { chance: 16.67 })) }), 200)!
    expect(topkaj.normal.map(l => l.share)).toEqual([1 / 3, 1 / 3, 1 / 3])
    expect(spellHits(topkaj, NO_STATS, 'normal').average).toBeCloseTo(19)
    const charge = damageSpell(spell(8, 'water', {
      effects: [hit('water', 20, 22), { element: 'neutral', min: 10, max: 0, kind: 'spell_buff', spellId: 8, stack: 0, turns: 3 }],
    }), 200)!
    expect(charge.normal.map(l => [l.min, l.max])).toEqual([[20, 22]])
    expect(charge.extras).toEqual([{ kind: 'charged', bonuses: [10, 20, 30] }])
    expect(extraHits(charge, charge.extras[0], NO_STATS)).toEqual([50, 52])
  })

  it('reads a fixed value as min..min, adds simultaneous steal and damage, and drops what cannot crit', () => {
    const s = damageSpell(spell(9, 'air', { critChance: 0, effects: [hit('air', 20, 0), hit('air', 30, 34, { kind: 'steal' })] }), 200)!
    expect(s.normal.map(l => [l.min, l.max])).toEqual([[20, 20], [30, 34]])
    expect([s.crit, s.critChance]).toEqual([[], 0])
  })

  it('subtracts fixed resistance from each roll before percent resistance and crit mixing', () => {
    const lines = [hit('earth', 10, 30), hit('fire', 5, 5)]
    const cast = damageSpell(spell(15, 'earth', { critChance: 25, effects: lines, critEffects: lines }), 200)!
    const resistances = { earth: { fixed: 20, percent: 30 } }
    const sheet = stats({ critDamage: 10 })
    expect(spellHits(cast, sheet, 'expected', resistances)).toEqual({
      normal: [5, 12], crit: [15, 29], critPct: 25, average: 8.5 * 0.75 + 22 * 0.25,
    })
    expect(spellHits(cast, sheet, 'expected', { earth: { fixed: 0, percent: 0 } })).toEqual(spellHits(cast, sheet, 'expected'))
    const entry = damageWire([cast], 'expected', [], sheet, undefined, resistances)!.spells[0]
    expect(entry.resistances).toEqual(resistances)
    expect(entry.normal).toEqual([
      { element: 'earth', base: 10, share: 0.5 }, { element: 'earth', base: 30, share: 0.5 }, { element: 'fire', base: 5, share: 1 },
    ])
  })

  it('takes the grade learnt at the level and leaves out locked spells', () => {
    const base = spell(12, 'fire', {}).levels[0]
    const s: AppSpell = {
      ...spell(12, 'fire', {}),
      levels: [{ ...base, grade: 1, minLevel: 70, effects: [hit('fire', 10, 12)] }, { ...base, grade: 2, minLevel: 137, effects: [hit('fire', 20, 22)] }],
    }
    expect(damageSpell(s, 69)).toBeNull()
    expect(damageSpell(s, 136)!.normal[0].min).toBe(10)
    expect(damageSpell(s, 137)!.normal[0].min).toBe(20)
  })

  it('leaves out support spells and random-element ones', () => {
    expect(damageSpell(spell(10, 'neutral', { effects: [{ element: 'neutral', min: 2, max: 0, kind: 'push' }] }), 200)).toBeNull()
    expect(damageSpell(spell(11, 'mixed', { effects: [hit('fire', 10, 12)] }), 200)).toBeNull()
  })
})

describe('damage mode: which spells', () => {
  const catalog = damageSpells([
    spell(20, 'air', { effects: [hit('air', 30, 34)] }),
    spell(21, 'fire', { effects: [hit('fire', 20, 24)] }),
    spell(22, 'air', { effects: [hit('air', 10, 12), hit('fire', 10, 12)] }),
    spell(23, 'neutral', { effects: [hit('neutral', 15, 18)] }),
  ], 200)

  it('plays the elements of the order, else the build’s strongest characteristics', () => {
    expect(playedElements(['agility', 'ap'], null)).toEqual(['air'])
    expect(playedElements(['strength'], null)).toEqual(['neutral', 'earth'])
    expect(playedElements([], stats({ agility: 900, intelligence: 700, strength: 100 }))).toEqual(['fire', 'air'])
    expect(playedElements([], stats({ agility: 900, intelligence: 500 }))).toEqual(['air'])
    expect(playedElements([], NO_STATS)).toEqual([])
  })

  it('picks only the spells all in those elements; a multi build picks its mixed spells too', () => {
    expect(suggestedSpells(catalog, ['air'])).toEqual([20])
    expect(suggestedSpells(catalog, ['air', 'fire'])).toEqual([20, 21, 22])
    expect(orderSpells(catalog, { on: true, hit: 'expected', spells: [22, 99] }).map(s => s.spell.id)).toEqual([22])
  })

  it('sends each line’s average roll and odds to the engine', () => {
    const wire = damageWire(orderSpells(catalog, { on: true, hit: 'crit', spells: [21] }), 'crit')!
    expect(wire).toEqual({ hit: 'crit', spells: [{ weight: 1, critChance: 0, range: 'ranged', normal: [{ element: 'fire', base: 22, share: 1 }], crit: [] }] })
    expect(damageWire([], 'normal')).toBeNull()
    for (const hit of DAMAGE_HITS) expect(damageWire(catalog, hit)!.hit).toBe(hit)
  })

  it('weighs each spell by its casts, so the engine ranks by the combo total', () => {
    const chosen = orderSpells(catalog, { on: true, hit: 'normal', spells: [20, 21] })
    expect(damageWire(chosen, 'normal', [], null, { 20: 2 })!.spells.map(s => s.weight)).toEqual([2, 1])
    expect(damageWire(chosen, 'normal')!.spells.map(s => s.weight)).toEqual([1, 1])
  })

  it('caps the casts at the spell’s casts per turn, or at CAST_CAP when it has no limit', () => {
    const [limited] = damageSpells([spell(30, 'air', { maxPerTurn: 2, effects: [hit('air', 10, 12)] })], 200)
    const [free] = damageSpells([spell(31, 'air', { maxPerTurn: 0, effects: [hit('air', 10, 12)] })], 200)
    expect(castsOf(limited, { 30: 5 })).toBe(2)
    expect(castsOf(limited, { 30: 0 })).toBe(1)
    expect(castsOf(limited, undefined)).toBe(1)
    expect(castsOf(free, { 31: 50 })).toBe(CAST_CAP)
    expect(castsOf(free, { 31: 2.6 })).toBe(3)
    expect(comboTotals([limited, free], { 30: 2, 31: 3 })).toEqual({ casts: 5, ap: 20 })
    expect(comboTotals([], undefined)).toEqual({ casts: 0, ap: 0 })
  })

  it('sends a combo: casts with their weight and bonuses, and weapon hits the engine reads from each build', () => {
    const [fire] = orderSpells(catalog, { on: true, hit: 'expected', spells: [21] })
    const wire = damageWire([
      { cast: fire, weight: 2, flat: 10 },
      { weapon: true, power: 300 },
      { weapon: true, weight: 0.5 },
      { weight: 3 },
      fire,
    ], 'expected', ['water'])!
    const fireWire = { critChance: 0, range: 'ranged', normal: [{ element: 'fire', base: 22, share: 1 }], crit: [] }
    expect(wire.spells).toEqual([
      { weight: 2, ...fireWire, flat: 10 },
      { weight: 1, critChance: 0, range: '', normal: [], crit: [], weapon: true, bestElement: 'water', power: 300 },
      { weight: 0.5, critChance: 0, range: '', normal: [], crit: [], weapon: true, bestElement: 'water' },
      { weight: 1, ...fireWire },
    ])
    expect(damageWire([{ weight: 2 }], 'normal')).toBeNull()
  })

  it("counts a best-element spell in any played element and sends the order's", () => {
    const spells = damageSpells([
      spell(26, 'neutral', { effects: [hit('neutral', 8, 10, { best: 'best' })] }),
      spell(27, 'neutral', { effects: [hit('neutral', 20, 20, { best: 'best' }), hit('neutral', 10, 10, { best: 'worst' })] }),
      spell(28, 'neutral', { effects: [hit('neutral', 8, 10, { best: 'worst' })] }),
    ], 200)
    expect(spells[0].elements).toEqual(['earth', 'fire', 'water', 'air'])
    expect(suggestedSpells(spells, ['fire'])).toEqual([26, 27])
    expect(suggestedSpells(spells, ['neutral'])).toEqual([])
    const sent = (played: ElemKey[], st: StatBlock | null) => damageWire([spells[1]], 'normal', played, st)!.spells[0].normal.map(l => l.element)
    expect(sent(['fire'], null)[0]).toBe('fire')
    expect(sent(['neutral', 'earth'], stats({ agility: 900 }))[0]).toBe('earth')
    expect(sent(['fire', 'air'], stats({ intelligence: 300, agility: 900, chance: 50 }))).toEqual(['air', 'earth'])
    // The figures follow each build's own best element.
    expect(spellHits(spells[0], stats({ intelligence: 1000 }), 'normal').normal).toEqual([88, 110])
    expect(spellHits(spells[0], stats({ agility: 1000 }), 'normal').normal).toEqual([88, 110])
  })

  it('averages each hit mode on its own hit: normal, critical, and both by the chance to crit', () => {
    const s = damageSpell(spell(25, 'earth', { critChance: 40, effects: [hit('earth', 20, 20)], critEffects: [hit('earth', 30, 30)] }), 200)!
    expect(spellHits(s, NO_STATS, 'normal').average).toBe(20)
    expect(spellHits(s, NO_STATS, 'crit').average).toBe(30)
    expect(spellHits(s, NO_STATS, 'expected').average).toBeCloseTo(20 * 0.6 + 30 * 0.4)
    expect(spellHits(s, stats({ critChance: 80 }), 'expected').average).toBe(30)
  })

  it("shows a piece's exact hits, as the spells sheet computes them", () => {
    const s = damageSpell(spell(24, 'earth', { minRange: 1, maxRange: 1, effects: [hit('earth', 30, 34)], critEffects: [hit('earth', 36, 41)] }), 200)!
    const st = stats({ strength: 600, power: 80, earthDamage: 40, critDamage: 30, critChance: 35, meleeDamagePercent: 10, spellDamagePercent: 6 })
    const h = spellHits(s, st, 'expected')
    const mods = { kindPct: 6, rangePct: 10 }
    expect(h.normal).toEqual([calcDamage(30, 'earth', st, mods), calcDamage(34, 'earth', st, mods)])
    expect(h.crit).toEqual([calcDamage(36, 'earth', st, mods, 30), calcDamage(41, 'earth', st, mods, 30)])
    expect(h.critPct).toBe(50)
    expect(h.average).toBeCloseTo(mid(h.normal) / 2 + mid(h.crit!) / 2)
    expect(spellHits(s, st, 'normal').average).toBe(mid(h.normal))
    expect(spellHits(s, st, 'crit').average).toBe(mid(h.crit!))
  })
})

// The game's own data, every class: what damage mode counts for the spells
// whose mechanics trip a naive sum.
describe('damage mode on the real spells', () => {
  const dir = join(process.cwd(), 'public/data/en/spells')
  const classes = readdirSync(dir).filter(f => f !== 'common.json').map(f => JSON.parse(readFileSync(join(dir, f), 'utf8')) as ClassSpells)
  const byId = new Map(classes.flatMap(c => c.spells.map(s => [s.id, s] as const)))
  const at200 = (id: number) => damageSpell(byId.get(id)!, 200)!

  it('Persecuting Arrow steals 34–38 now; its delayed hit out of sight is set aside', () => {
    const s = at200(32433)
    expect(s.normal).toEqual([{ element: 'air', min: 34, max: 38, share: 1 }])
    expect(s.extras).toContainEqual({ kind: 'delayed', element: 'air', min: 34, max: 38, turns: 1 })
  })

  it('Sword of Judgement and Xelor’s Sandglass hit once now, the bigger hit later', () => {
    expect(at200(13117).normal.map(l => [l.min, l.max])).toEqual([[31, 35]])
    expect(at200(13117).extras).toContainEqual({ kind: 'delayed', element: 'water', min: 48, max: 52, turns: 2 })
    expect(at200(13261).normal.map(l => [l.min, l.max])).toEqual([[10, 12]])
  })

  it('Hard Cash hits 29–33, its splash elsewhere; Tyrannical Arrow hits once, its poison apart', () => {
    expect(at200(13353).normal.map(l => [l.min, l.max])).toEqual([[29, 33]])
    expect(at200(13353).extras).toContainEqual({ kind: 'secondary', element: 'air', min: 11, max: 13 })
    const tyrannical = at200(32448)
    expect(tyrannical.normal.map(l => [l.min, l.max])).toEqual([[28, 32]])
    expect(tyrannical.extras.some(x => x.kind === 'poison')).toBe(true)
  })

  it('Lazybeam counts once: it steals through a portal, else it damages', () => {
    expect(at200(14606).normal.map(l => [l.min, l.max])).toEqual([[23, 26]])
    expect(at200(14606).crit.map(l => [l.min, l.max])).toEqual([[28, 31]])
  })

  it('Cataract counts both of its hits, in the figures and in the engine', () => {
    const s = at200(13711)
    expect(spellHits(s, NO_STATS, 'normal').normal).toEqual([28, 32])
    expect(damageWire([s], 'normal')!.spells[0].normal).toEqual([{ element: 'water', base: 15, share: 2 }])
  })

  it('Devouring Arrow counts its first steal, 11–13; the discharge comes later', () => {
    const s = at200(32446)
    expect(s.normal).toEqual([{ element: 'fire', min: 11, max: 13, share: 1 }])
    expect(s.extras.map(x => (x.kind === 'delayed' ? x.min : x.kind))).toEqual([34, 52, 70])
  })

  it('Slow-Down Arrow gains the +6 of a Robbie Hoodie Cap in the figures of a build wearing it', () => {
    const cap = (JSON.parse(readFileSync(join(process.cwd(), 'public/data/en/equipment.json'), 'utf8')) as AppItem[]).find(it => it.ankama_id === 8636)!
    const [plain] = classes.flatMap(c => c.spells).filter(s => s.name === 'Slow-Down Arrow').map(s => at200(s.id))
    const worn = withItems(plain, 200, equippedSpellEffects({ hat: 8636 }, id => (id === 8636 ? cap : undefined)))
    expect(spellHits(plain, NO_STATS, 'normal').normal).toEqual([31, 33])
    expect(spellHits(worn, NO_STATS, 'normal').normal).toEqual([37, 39])
    expect(withItems(plain, 200, [])).toBe(plain)
  })

  it('Topkaj averages its three draws; Plotter counts its delayed blast', () => {
    expect(spellHits(at200(12846), NO_STATS, 'normal').average).toBeCloseTo(19)
    expect(at200(12936).source).toBe('delayed')
  })

  it('every class spell that deals damage gets a clean sure hit', () => {
    let counted = 0
    for (const c of classes) {
      for (const s of damageSpells(c.spells, 200)) {
        counted++
        expect(s.normal.length, `${c.classSlug} ${s.spell.name}`).toBeGreaterThan(0)
        for (const l of s.normal) expect(l.min > 0 && l.max >= l.min && l.share > 0 && (l.share <= 1 || Number.isInteger(l.share)), `${c.classSlug} ${s.spell.name}`).toBe(true)
        if (s.crit.length) expect(s.crit.length).toBe(s.normal.length)
        const sum = s.normal.reduce((t, l) => t + (l.share < 1 ? l.share : 0), 0)
        if (s.normal.some(l => l.share < 1)) expect(sum).toBeCloseTo(1)
      }
    }
    expect(counted).toBeGreaterThan(300)
  })
})

describe('damage mode in the order', () => {
  it('is off by default, survives a save and a shared code, and rejects junk', () => {
    expect(makeDefaultConfig().damage).toEqual({ on: false, hit: 'expected', spells: [] })
    const damage: ForgeDamage = { on: true, hit: 'crit', spells: [7, 9] }
    expect(parseConfig(JSON.parse(JSON.stringify({ ...makeDefaultConfig(), lockedSlots: [], damage }))).damage).toEqual(damage)
    expect(decodeOrder(encodeOrder({ ...makeDefaultConfig(), damage }, { required: [], banned: [] }, null))!.config.damage).toEqual(damage)
    expect(sanitizeDamage({ on: 'yes', hit: 'huge', spells: [3, -1, 2.5, 3] })).toEqual({ on: false, hit: 'expected', spells: [3] })
  })

  it('keeps the casts of each spell, reads an old order as one cast each and drops junk counts', () => {
    const damage: ForgeDamage = { on: true, hit: 'expected', spells: [7, 9], casts: { 7: 2 } }
    expect(parseConfig(JSON.parse(JSON.stringify({ ...makeDefaultConfig(), lockedSlots: [], damage }))).damage).toEqual(damage)
    expect(decodeOrder(encodeOrder({ ...makeDefaultConfig(), damage }, { required: [], banned: [] }, null))!.config.damage).toEqual(damage)
    expect(sanitizeDamage({ on: true, hit: 'normal', spells: [7, 9] })).toEqual({ on: true, hit: 'normal', spells: [7, 9] })
    expect(sanitizeDamage({ on: true, hit: 'normal', spells: [7, 9], casts: [2, 3] })).not.toHaveProperty('casts')
    expect(sanitizeDamage({ on: true, hit: 'normal', spells: [4, 5, 6, 7, 9], casts: { 4: 2.6, 5: 0, 6: '3', 7: 99, 9: 1, 12: 4 } }).casts)
      .toEqual({ 4: 3, 7: 20 })
  })

  it('forgets the count of a spell taken out of the combo', () => {
    expect(withCasts({ on: true, hit: 'normal', spells: [7], casts: { 7: 2, 9: 3 } }, { 7: 2, 9: 3 })).toEqual({ on: true, hit: 'normal', spells: [7], casts: { 7: 2 } })
    expect(withCasts({ on: true, hit: 'normal', spells: [7], casts: { 7: 2 } }, { 7: 1 })).toEqual({ on: true, hit: 'normal', spells: [7] })
  })

  it('sends the engine the spells only when asked', () => {
    expect(toWireConfig(makeDefaultConfig(), 96, 200).damage).toBeNull()
    const spells = { hit: 'normal' as const, spells: [{ weight: 1 }] }
    expect(toWireConfig(makeDefaultConfig(), 96, 200, undefined, [], spells).damage).toBe(spells)
  })
})

describe('converted pieces in damage mode', () => {
  it('keep the runes the spells hit with, which no minimum names', () => {
    const cloak = { ankama_id: 50, name: 'Cloak', level: 200, type: 'Cloak', slot: 'cape', set_id: null, image_url: null, effects: [{ stat: 'Earth Damage', min: 7, max: 10 }] } as unknown as AppItem
    const order = makeDefaultConfig()
    const stats = order.stats.map(r => ({ ...r, weight: 0, minimum: r.stat === 'ap' ? 11 : 0 }))
    const damage = { hit: 'expected' as const, spells: [{ weight: 1, critChance: 10, range: 'ranged', normal: [{ element: 'air', base: 30, share: 1 }], crit: [{ element: 'air', base: 36, share: 1 }] }] }
    const base = { selectedClass: 'cra', level: 200, allocated: {}, scrolled: {}, equipped: {}, runes: {} } as never
    const runesOf = (wire: typeof damage | null, kind: 'ebony' | 'air') => {
      const config = toWireConfig({ ...order, stats }, 1, 200, { required: [], banned: [] }, [], wire)
      const { items } = prepareDracoCatalog(config, [cloak], [], base, {}, [kind])
      return items.find(i => i.identity_id === 50)!.forge_runes!.map(r => `${r.stat} ${r.value}`).sort()
    }
    expect(runesOf(null, 'air')).toEqual([])
    expect(runesOf(damage, 'air')).toEqual(['% Critical 2', '% Ranged Damage 1', '% Spell Damage 1', 'Agility 20', 'Air Damage 2', 'Critical Damage 8', 'Power 12'])
    expect(runesOf({ ...damage, hit: 'normal' as never }, 'air')).not.toContain('Critical Damage 8')
    // Any elemental damage rune turns into general Damage on an Ebony piece.
    expect(runesOf(damage, 'ebony').some(r => r.startsWith('Damage '))).toBe(true)
    // A weapon hit alone: its range and the order's element are still read.
    const weapon = { hit: 'expected' as const, spells: [{ weight: 1, critChance: 0, range: '', normal: [], crit: [], weapon: true, bestElement: 'air' }] } as unknown as typeof damage
    expect(runesOf(weapon, 'air')).toEqual(expect.arrayContaining(['% Ranged Damage 1', 'Agility 20', 'Air Damage 2', 'Critical Damage 8', '% Critical 2']))
  })
})
