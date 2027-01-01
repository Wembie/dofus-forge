import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AppSpell, ClassSpells } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { NO_STATS, spellHits, type DamageSpell } from '../forgeDamage.ts'
import { bestRotations, castsPerTurn, changesLaterCasts, independentDamage, rotationSpells, type ComboCast, type ComboDamageFn } from '../rotation.ts'

function spell(id: number, ap: number, maxPerTurn: number, base: number, buffs?: string[]): DamageSpell {
  const app: AppSpell = {
    id, name: `spell ${id}`, element: 'neutral', is_variant: false, image_url: null,
    levels: [{ grade: 1, ap, minRange: 1, maxRange: 1, maxPerTurn, critChance: 0, effects: [], ...(buffs ? { buffs } : {}) }],
  }
  const normal = base > 0 ? [{ element: 'neutral' as const, min: base, max: base, share: 1 }] : []
  return { spell: app, elements: ['neutral'], ap, maxPerTurn, critChance: 0, minRange: 1, maxRange: 1, normal, crit: [], source: 'direct', extras: [] }
}

const base = new Map<number, number>()
function mk(id: number, ap: number, maxPerTurn: number, dmg: number, buffs?: string[]) {
  base.set(id, dmg)
  return spell(id, ap, maxPerTurn, dmg, buffs)
}

/** Each cast deals its base, independent of the others. */
const flat: ComboDamageFn = casts => {
  const perCast = casts.map(c => ({ spellId: c.spell.spell.id, damage: (base.get(c.spell.spell.id) ?? 0) * c.times }))
  return { total: perCast.reduce((t, p) => t + p.damage, 0), perCast, notes: [] }
}

/** Casts after any of `buffIds` deal `factor` times their base. */
const buffed = (buffIds: number[], factor: number): ComboDamageFn => casts => {
  let on = false
  const perCast = casts.map(c => {
    if (buffIds.includes(c.spell.spell.id)) { on = true; return { spellId: c.spell.spell.id, damage: 0 } }
    return { spellId: c.spell.spell.id, damage: Math.round((base.get(c.spell.spell.id) ?? 0) * c.times * (on ? factor : 1)) }
  })
  return { total: perCast.reduce((t, p) => t + p.damage, 0), perCast, notes: on ? [{ key: 'buff_applied', values: {} }] : [] }
}

const stats = NO_STATS as StatBlock
const ids = (casts: ComboCast[]) => casts.map(c => [c.spell.spell.id, c.times])

describe('bestRotations: what fits in the turn', () => {
  it('stays within the AP budget and picks the highest total', () => {
    const spells = [mk(1, 3, 2, 100), mk(2, 4, 1, 150), mk(3, 2, 3, 60)]
    const [best, ...rest] = bestRotations(spells, stats, 'expected', { ap: 7, damage: flat })
    expect(best.total).toBe(250)
    expect(best.ap).toBe(7)
    expect(best.casts.map(c => c.spell.spell.id).sort()).toEqual([1, 2])
    for (const r of [best, ...rest]) expect(r.ap).toBeLessThanOrEqual(7)
  })

  it('respects each spell\'s casts per turn, 0 meaning no limit', () => {
    const once = [mk(10, 2, 1, 100), mk(11, 2, 3, 50)]
    const [r] = bestRotations(once, stats, 'expected', { ap: 8, damage: flat })
    expect(r.total).toBe(250)
    expect(r.casts.find(c => c.spell.spell.id === 10)!.times).toBe(1)
    expect(r.casts.find(c => c.spell.spell.id === 11)!.times).toBe(3)

    const unlimited = mk(12, 2, 0, 100)
    expect(castsPerTurn(unlimited, 7)).toBe(3)
    expect(ids(bestRotations([unlimited], stats, 'expected', { ap: 7, damage: flat })[0].casts)).toEqual([[12, 3]])
  })

  it('prefers the bigger total even when it leaves AP unused', () => {
    const [r] = bestRotations([mk(20, 6, 1, 500), mk(21, 4, 2, 200)], stats, 'expected', { ap: 8, damage: flat })
    expect(ids(r.casts)).toEqual([[20, 1]])
    expect(r.ap).toBe(6)
  })

  it('lists distinct alternatives, best first, with their per-cast damage', () => {
    const rs = bestRotations([mk(30, 3, 2, 100), mk(31, 4, 1, 150), mk(32, 2, 3, 60)], stats, 'expected', { ap: 7, damage: flat, limit: 3 })
    expect(rs).toHaveLength(3)
    expect(rs.map(r => r.total)).toEqual([...rs.map(r => r.total)].sort((a, b) => b - a))
    expect(new Set(rs.map(r => JSON.stringify(ids(r.casts).sort()))).size).toBe(3)
    for (const r of rs) expect(r.casts.reduce((t, c) => t + c.damage, 0)).toBe(r.total)
  })

  it('returns nothing when no spell fits the AP', () => {
    expect(bestRotations([mk(40, 5, 1, 100)], stats, 'expected', { ap: 4, damage: flat })).toEqual([])
    expect(bestRotations([], stats, 'expected', { ap: 12 })).toEqual([])
  })

  it('falls back to independent hits from the spells sheet', () => {
    const s = spell(50, 3, 2, 40)
    const [r] = bestRotations([s], stats, 'normal', { ap: 6 })
    expect(r.total).toBe(Math.round(spellHits(s, stats, 'normal').average * 2))
    expect(independentDamage([{ spell: s, times: 2 }], stats, 'normal').perCast).toEqual([{ spellId: 50, damage: r.total }])
  })
})

describe('bestRotations: order of casts that change later ones', () => {
  it('casts a weapon buff first when it beats another hit (Weapon Skill + weapon ×2 vs weapon ×2 + a 2 AP spell)', () => {
    const skill = mk(60, 2, 1, 0, ['300 Power (weapons) (3T)'])
    const weapon = mk(61, 3, 2, 100)
    const other = mk(62, 2, 1, 80)
    const rs = bestRotations([other, weapon, skill], stats, 'expected', { ap: 8, damage: buffed([60], 1.5) })
    expect(ids(rs[0].casts)).toEqual([[60, 1], [61, 2]])
    expect(rs[0].total).toBe(300)
    expect(rs[0].notes).toEqual([{ key: 'buff_applied', values: {} }])
    expect(rs[1].total).toBe(280)
  })

  it('leaves the buff out when the plain hits deal more', () => {
    const skill = mk(70, 2, 1, 0, ['300 Power (weapons) (3T)'])
    const rs = bestRotations([skill, mk(71, 3, 2, 100), mk(72, 2, 3, 95)], stats, 'expected', { ap: 8, damage: buffed([70], 1.02) })
    expect(rs[0].casts.some(c => c.spell.spell.id === 70)).toBe(false)
  })

  it('tries the buffs\' order and keeps the one that deals more', () => {
    const a = mk(80, 1, 1, 0, ['100 Power (2T)'])
    const b = mk(81, 1, 1, 0, ['100 Power (2T)'])
    const hitter = mk(82, 4, 2, 100)
    // Only "b before a" doubles the hits.
    const fn: ComboDamageFn = casts => {
      const order = casts.map(c => c.spell.spell.id)
      const good = order.indexOf(81) >= 0 && order.indexOf(81) < order.indexOf(80)
      const perCast = flat(casts, stats, 'expected').perCast.map(p => ({ ...p, damage: p.damage * (good ? 2 : 1) }))
      return { total: perCast.reduce((t, p) => t + p.damage, 0), perCast, notes: [] }
    }
    const [r] = bestRotations([a, b, hitter], stats, 'expected', { ap: 10, damage: fn })
    expect(ids(r.casts)).toEqual([[81, 1], [80, 1], [82, 2]])
    expect(r.total).toBe(400)
  })

  it('reads a buff from its boosts, not from a hit description, a debuff or a shield', () => {
    const boost = (buffs: string[]) => changesLaterCasts(spell(1, 2, 1, 0, buffs).spell)
    expect(boost(['300 Power (weapons) (3T)'])).toBe(true)
    expect(boost(['30 Damage (4T)'])).toBe(true)
    expect(boost(['x115% damage sustained'])).toBe(true)
    expect(boost(['-150 Power (2T)'])).toBe(false)
    expect(boost(['Neutral damage: 20% of the caster\'s HP'])).toBe(false)
    expect(boost(['Heals 50% of damage inflicted', '75% of level to shield (2T)'])).toBe(false)
    expect(boost(['120 Pushback Damage (3T)'])).toBe(false)
  })
})

describe('bestRotations: a real class stays fast', () => {
  const load = (slug: string) => (JSON.parse(readFileSync(join(process.cwd(), 'public/data/en/spells', `${slug}.json`), 'utf8')) as ClassSpells).spells

  it('adds the buffs that deal nothing themselves (Weapon Skill) to the damage spells', () => {
    const spells = rotationSpells([...load('iop'), ...load('common')], 200)
    const skill = spells.find(s => s.spell.name === 'Weapon Skill')
    expect(skill).toBeDefined()
    expect(skill!.normal).toEqual([])
    expect((skill as { weaponPower?: number }).weaponPower).toBe(300)
    expect(spells.some(s => s.spell.name === 'Power')).toBe(true)
    expect(spells.some(s => s.spell.name === 'Pressure' && s.normal.length > 0)).toBe(true)
  })

  it('ranks an Iop\'s ~40 spells for 12 AP in a few milliseconds', () => {
    const spells = rotationSpells([...load('iop'), ...load('common')], 200)
    expect(spells.length).toBeGreaterThanOrEqual(30)
    const built = { ...NO_STATS, strength: 900, power: 150, damage: 40, earthDamage: 60, critChance: 40, critDamage: 50 } as StatBlock
    bestRotations(spells, built, 'expected', { ap: 12 })
    const times: number[] = []
    let result = bestRotations(spells, built, 'expected', { ap: 12 })
    for (let i = 0; i < 7; i++) {
      const t0 = performance.now()
      result = bestRotations(spells, built, 'expected', { ap: 12 })
      times.push(performance.now() - t0)
    }
    times.sort((a, b) => a - b)
    const median = times[3]
    expect(result).toHaveLength(3)
    expect(result[0].ap).toBeLessThanOrEqual(12)
    expect(result[0].total).toBeGreaterThan(0)
    // A few ms locally; loose bound for slow CI runners.
    expect(median).toBeLessThan(60)
  })
})
