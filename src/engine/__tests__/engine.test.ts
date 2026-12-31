import { describe, it, expect } from 'vitest'
import { computeStats } from '../stats.ts'
import { pointCost, maxPointsForBudget, statBudget, SCROLL_BONUS } from '../characteristics.ts'
import type { BuildInput, AllocatedCharacteristics, ScrolledCharacteristics } from '../types.ts'
import { exoticOf, withoutExotic, flattenRunes, runeEffectsFrom } from '../runes.ts'
import { rankOptions, bestRank } from '../../features/equipment/transcendence.ts'
import type { AppItem } from '../../data/loaders.ts'
import { OPTIMIZER_STATS, STAT_GROUPS } from '../../features/optimizer/statList.ts'
import { readFileSync } from 'node:fs'

// ── Helpers ──────────────────────────────────────────────────────────────────

const ZERO_ALLOC: AllocatedCharacteristics = {
  vitality: 0, wisdom: 0, strength: 0, intelligence: 0, chance: 0, agility: 0,
}
const NO_SCROLLS: ScrolledCharacteristics = {
  vitality: false, wisdom: false, strength: false, intelligence: false, chance: false, agility: false,
}
const ALL_SCROLLS: ScrolledCharacteristics = {
  vitality: true, wisdom: true, strength: true, intelligence: true, chance: true, agility: true,
}

function emptyBuild(overrides: Partial<BuildInput> = {}): BuildInput {
  return {
    class:     'iop',
    level:     1,
    allocated: ZERO_ALLOC,
    scrolled:  NO_SCROLLS,
    items:     [],
    sets:      [],
    ...overrides,
  }
}

// ── Characteristic cost brackets ─────────────────────────────────────────────

describe('pointCost', () => {
  it('vitality: 1pt per point', () => {
    expect(pointCost('vitality', 0)).toBe(0)
    expect(pointCost('vitality', 1)).toBe(1)
    expect(pointCost('vitality', 100)).toBe(100)
    expect(pointCost('vitality', 999)).toBe(999)
  })

  it('wisdom: 3pt per point', () => {
    expect(pointCost('wisdom', 0)).toBe(0)
    expect(pointCost('wisdom', 1)).toBe(3)
    expect(pointCost('wisdom', 100)).toBe(300)
  })

  it('strength: bracket boundaries', () => {
    // First 100 @ 1pt each = 100pts
    expect(pointCost('strength', 100)).toBe(100)
    // 101st point costs 2pts → total 102
    expect(pointCost('strength', 101)).toBe(102)
    // First 200 = 100 + 200 = 300pts
    expect(pointCost('strength', 200)).toBe(300)
    // 201st point costs 3pts → total 303
    expect(pointCost('strength', 201)).toBe(303)
    // First 300 = 100 + 200 + 300 = 600pts
    expect(pointCost('strength', 300)).toBe(600)
    // 301st point costs 4pts → total 604
    expect(pointCost('strength', 301)).toBe(604)
  })

  it('same brackets for all elemental stats', () => {
    expect(pointCost('intelligence', 200)).toBe(pointCost('strength', 200))
    expect(pointCost('chance',       200)).toBe(pointCost('strength', 200))
    expect(pointCost('agility',      200)).toBe(pointCost('strength', 200))
  })

  it('throws on negative input', () => {
    expect(() => pointCost('vitality', -1)).toThrow()
  })
})

describe('maxPointsForBudget', () => {
  it('vitality: 1:1', () => {
    expect(maxPointsForBudget('vitality', 100)).toBe(100)
  })

  it('wisdom: floor(budget/3)', () => {
    expect(maxPointsForBudget('wisdom', 9)).toBe(3)
    expect(maxPointsForBudget('wisdom', 10)).toBe(3) // floor
  })

  it('elemental: respects brackets', () => {
    // 100 pts buys exactly 100 strength (first bracket)
    expect(maxPointsForBudget('strength', 100)).toBe(100)
    // 101 pts: still 100 (need 2pts for 101st point, only 1pt left)
    expect(maxPointsForBudget('strength', 101)).toBe(100)
    // 102 pts: can buy 101 strength
    expect(maxPointsForBudget('strength', 102)).toBe(101)
    // 300 pts: 100 + 100 = 200 strength
    expect(maxPointsForBudget('strength', 300)).toBe(200)
  })
})

describe('statBudget', () => {
  it('level 1 has 0 points', () => {
    expect(statBudget(1)).toBe(0)
  })
  it('level 2 has 5 points', () => {
    expect(statBudget(2)).toBe(5)
  })
  it('level 200 has 995 points', () => {
    expect(statBudget(200)).toBe(995)
  })
})

// ── Empty build ───────────────────────────────────────────────────────────────

describe('computeStats — empty build', () => {
  it('AP=6 MP=3 (base values)', () => {
    const s = computeStats(emptyBuild())
    expect(s.ap).toBe(6)
    expect(s.mp).toBe(3)
  })

  it('all damage/resist stats are 0', () => {
    const s = computeStats(emptyBuild())
    expect(s.strength).toBe(0)
    expect(s.vitality).toBe(0)
    expect(s.earthDamage).toBe(0)
    expect(s.earthResPercent).toBe(0)
  })

  it("applies the Dofus 3.8 equipment caps with today's real game data (gate open)", () => {
    const s = computeStats(emptyBuild())
    expect(s.caps).toEqual({ ap: 12, mp: 6, range: 6, summons: 6 })
  })

  it('HP = base at level 1 (55)', () => {
    const s = computeStats(emptyBuild({ level: 1 }))
    expect(s.maxHp).toBe(55)
  })

  it('HP scales with level', () => {
    const s = computeStats(emptyBuild({ level: 200 }))
    // 55 + 199*5 = 55 + 995 = 1050
    expect(s.maxHp).toBe(1050)
  })

  it('pointsBudget=0, pointsSpent=0 at level 1', () => {
    const s = computeStats(emptyBuild())
    expect(s.pointsBudget).toBe(0)
    expect(s.pointsSpent).toBe(0)
  })
})

// ── Characteristic allocation ─────────────────────────────────────────────────

describe('computeStats — characteristics', () => {
  it('allocated strength reflects in stat block', () => {
    const s = computeStats(emptyBuild({
      allocated: { ...ZERO_ALLOC, strength: 100 },
    }))
    expect(s.strength).toBe(100)
    expect(s.pointsSpent).toBe(100) // first bracket: 100pts
  })

  it('scroll adds SCROLL_BONUS to stat', () => {
    const s = computeStats(emptyBuild({
      scrolled: { ...NO_SCROLLS, vitality: true },
    }))
    expect(s.vitality).toBe(SCROLL_BONUS)
  })

  it('all scrolls add SCROLL_BONUS to each stat', () => {
    const s = computeStats(emptyBuild({ scrolled: ALL_SCROLLS }))
    expect(s.vitality).toBe(SCROLL_BONUS)
    expect(s.wisdom).toBe(SCROLL_BONUS)
    expect(s.strength).toBe(SCROLL_BONUS)
    expect(s.intelligence).toBe(SCROLL_BONUS)
    expect(s.chance).toBe(SCROLL_BONUS)
    expect(s.agility).toBe(SCROLL_BONUS)
  })

  it('HP includes allocated vitality', () => {
    const s = computeStats(emptyBuild({
      level:     1,
      allocated: { ...ZERO_ALLOC, vitality: 50 },
    }))
    expect(s.maxHp).toBe(55 + 50)
  })
})

// ── Set bonuses (Gobball Set, ankama_id=1) ────────────────────────────────────
// Data verified against live DofusDude EN API 2026-08-05.

const GOBBALL_SET = {
  ankama_id: 1,
  items: [2411, 2414, 2416, 2419, 2422, 2425, 2428, 18666],
  bonuses: {
    2: [{ stat: 'Strength', min: 5, max: 0 }, { stat: 'Intelligence', min: 5, max: 0 }, { stat: 'Vitality', min: 5, max: 0 }],
    3: [{ stat: 'Strength', min: 10, max: 0 }, { stat: 'Intelligence', min: 10, max: 0 }, { stat: 'Vitality', min: 10, max: 0 }],
    8: [{ stat: 'Strength', min: 50, max: 0 }, { stat: 'Intelligence', min: 50, max: 0 }, { stat: 'Vitality', min: 50, max: 0 }, { stat: 'AP', min: 1, max: 0 }],
  },
}

// Gobball Headgear (2411): Strength +16–20, Intelligence +16–20 — applyEffect()
// uses max over min for a real range ((max !== 0 && max > min) ? max : min,
// the "optimistic/best-roll" convention used throughout the engine), so 20/20.
const GOBBALL_HAT: BuildInput['items'][0] = {
  ankama_id: 2411,
  set_id:    1,
  slot:      'helmet',
  effects:   [{ stat: 'Strength', min: 16, max: 20 }, { stat: 'Intelligence', min: 16, max: 20 }],
}

// Gobball Amulet (2414): synthetic — using realistic placeholder values
const GOBBALL_AMULET: BuildInput['items'][0] = {
  ankama_id: 2414,
  set_id:    1,
  slot:      'amulet',
  effects:   [{ stat: 'Strength', min: 5, max: 8 }, { stat: 'Vitality', min: 11, max: 15 }],
}

// A third Gobball item to test 3-piece bonus
const GOBBALL_BELT: BuildInput['items'][0] = {
  ankama_id: 2416,
  set_id:    1,
  slot:      'belt',
  effects:   [{ stat: 'Chance', min: 6, max: 9 }],
}

describe('computeStats — set bonuses', () => {
  it('2-piece Gobball: applies 2-piece bonus once', () => {
    const s = computeStats(emptyBuild({
      items: [GOBBALL_HAT, GOBBALL_AMULET],
      sets:  [GOBBALL_SET],
    }))
    // Item effects (max of each range): Str 20+8=28, Int 20, Vit 15
    // Set bonus: only the highest reached tier applies (2pc, non-cumulative
    // in Dofus 3 — see computeSetBonuses()) → Str+5, Int+5, Vit+5
    expect(s.strength).toBe(20 + 8 + 5)     // 33
    expect(s.intelligence).toBe(20 + 5)      // 25
    expect(s.vitality).toBe(15 + 5)          // 20
  })

  it('3-piece Gobball: only the 3-piece tier applies, not 2pc+3pc stacked', () => {
    const s = computeStats(emptyBuild({
      items: [GOBBALL_HAT, GOBBALL_AMULET, GOBBALL_BELT],
      sets:  [GOBBALL_SET],
    }))
    // Set bonuses are NOT cumulative in Dofus 3 — only the single highest
    // reached tier (3pc: Str+10 Int+10 Vit+10) applies, the 2pc tier does not
    // additionally stack on top of it.
    expect(s.strength).toBe(20 + 8 + 10)    // 38
    expect(s.intelligence).toBe(20 + 10)     // 30
    expect(s.chance).toBe(9)                 // only from belt (max of 6-9), no set bonus for chance
  })

  it('1 item from set: no set bonus applied', () => {
    const s = computeStats(emptyBuild({
      items: [GOBBALL_HAT],
      sets:  [GOBBALL_SET],
    }))
    // No set bonus — only hat effects (max of range)
    expect(s.strength).toBe(20)
    expect(s.vitality).toBe(0)
  })

  it('8-piece Gobball: only the 8-piece tier applies, not 2pc+3pc+8pc stacked', () => {
    const fullSet: BuildInput['items'] = GOBBALL_SET.items.map(id => ({
      ankama_id: id,
      set_id:    1,
      slot:      'ring',
      effects:   [],
    }))
    const s = computeStats(emptyBuild({ items: fullSet, sets: [GOBBALL_SET] }))
    // 8-piece bonus includes AP+1; lower tiers (2pc/3pc) do not also stack
    expect(s.ap).toBe(6 + 1)   // base 6 + set bonus
    expect(s.strength).toBe(50)   // 8pc tier only
  })
})

// ── Item effects ─────────────────────────────────────────────────────────────

describe('computeStats — item effects', () => {
  it('maps AP/MP from gear correctly', () => {
    const s = computeStats(emptyBuild({
      items: [{ ankama_id: 999, set_id: null, slot: 'ring', effects: [{ stat: 'AP', min: 1, max: 1 }, { stat: 'MP', min: 1, max: 1 }] }],
      sets:  [],
    }))
    expect(s.ap).toBe(7)
    expect(s.mp).toBe(4)
  })

  it('tracks unknown stats in unknownStats map', () => {
    const s = computeStats(emptyBuild({
      items: [{ ankama_id: 999, set_id: null, slot: 'ring', effects: [{ stat: 'UnknownStat2099', min: 42, max: 42 }] }],
      sets:  [],
    }))
    expect(s.unknownStats['UnknownStat2099']).toBe(42)
  })

  it('ignores cosmetic stat entries silently', () => {
    const s = computeStats(emptyBuild({
      items: [{ ankama_id: 999, set_id: null, slot: 'ring', effects: [{ stat: 'Emote', min: 1, max: 1 }] }],
      sets:  [],
    }))
    expect(s.unknownStats['Emote']).toBeUndefined()
  })
})

// ── Exotic effects (exo / transcendence rune) ────────────────────────────────

describe('transcendence runes', () => {
  it('stores one per item and adds it to the stat like a normal rune', () => {
    const runes = { Strength: 30, 'exo:Strength': 20 }
    expect(exoticOf(runes)).toEqual({ key: 'exo:Strength', stat: 'Strength', value: 20 })
    expect(flattenRunes(runes)).toEqual({ Strength: 50 })
    expect(runeEffectsFrom([runes, undefined])).toEqual([{ stat: 'Strength', min: 50, max: 50 }])
  })

  it('leaves normal runes (AP / MP / Range included) out of the transcendence slot', () => {
    expect(exoticOf({ Vitality: 100, AP: 1 })).toBeNull()
    expect(withoutExotic({ Vitality: 100, AP: 1, 'exo:Power': 12 })).toEqual({ Vitality: 100, AP: 1 })
  })

  it('allows a transcendence rank only up to the weight of the item\'s own line', () => {
    const item = (effects: AppItem['effects']) => ({ slot: 'hat', effects }) as AppItem
    // 10 Earth Damage weighs 50: only rank 1 (limit 61) fits.
    expect(bestRank(item([{ stat: 'Earth Damage', min: 10, max: 10 }]), 'Earth Damage')?.value).toBe(2)
    // Up to 101 with the rune's own 80, 60 or 40: 3 MP Parry (21) still takes rank 3.
    const mpParry = (n: number) => bestRank(item([{ stat: 'MP Parry', min: n, max: n }]), 'MP Parry')?.value ?? null
    expect([3, 4, 5, 6, 8, 9].map(mpParry)).toEqual([6, 4, 4, 2, 2, null])
    // Bare item: the biggest rank.
    expect(bestRank(item([]), 'Strength')?.value).toBe(20)
    // 70 Strength weighs 70: no rank fits.
    expect(bestRank(item([{ stat: 'Strength', min: 60, max: 70 }]), 'Strength')).toBeNull()
    // Ranks a rune doesn't have are left out.
    expect(rankOptions(item([]), '% Critical').map(o => o.value)).toEqual([1, 2])
  })
})

// ── La Forjadora order form ──────────────────────────────────────────────────

describe('forge order form', () => {
  const keys = OPTIMIZER_STATS.map(m => m.key)

  it('places every stat in exactly one section', () => {
    const placed = STAT_GROUPS.flatMap(g => g.statKeys)
    expect([...placed].sort()).toEqual([...keys].sort())
    expect(new Set(placed).size).toBe(placed.length)
  })

  it('orders fixed and percent elemental resistances Neutral, Earth, Fire, Water, Air', () => {
    const resistanceGroup = STAT_GROUPS.find(g => g.key === 'res')
    expect(resistanceGroup?.sections[0].statKeys.slice(0, 5)).toEqual([
      'neutralResFixed',
      'earthResFixed',
      'fireResFixed',
      'waterResFixed',
      'airResFixed',
    ])
    expect(resistanceGroup?.sections[1].statKeys.slice(0, 5)).toEqual([
      'neutralResPercent',
      'earthResPercent',
      'fireResPercent',
      'waterResPercent',
      'airResPercent',
    ])
  })

  it('only offers stats the engine scores', () => {
    const src = readFileSync(new URL('../../../rust-optimizer/src/forge.rs', import.meta.url), 'utf8')
    const fields = src.slice(src.indexOf('const FIELDS'), src.indexOf('];', src.indexOf('const FIELDS')))
    for (const k of keys) expect(fields, k).toContain(`"${k}"`)
  })

  it('has every label in all four languages', () => {
    const tKeys = [
      ...OPTIMIZER_STATS.map(m => m.tKey),
      ...STAT_GROUPS.flatMap(g => [g.tKey, ...g.sections.flatMap(s => (s.tKey ? [s.tKey] : []))]),
    ]
    for (const lang of ['es', 'en', 'fr', 'pt']) {
      const dict = JSON.parse(readFileSync(new URL(`../../../public/locales/${lang}/translation.json`, import.meta.url), 'utf8'))
      for (const k of tKeys) expect(dict[k], `${lang}: ${k}`).toBeTruthy()
    }
  })
})
