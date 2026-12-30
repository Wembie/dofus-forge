// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { ITEM_PASSIVES, sanitizePassiveState, controlMax, passiveBonus } from '@/engine/passives.ts'
import { maxPassiveState, forgePassiveState, forgePassiveBonus, forgePassiveItems, forgePassiveEffects, passiveStateFor, passiveSection, orderPassiveItems, sanitizeExcluded, rankLegendaryBonuses, sanitizeLegendaryCandidates, petBonusWire, petFinalDamage, sanitizeOverrides, withOverrides } from '../forgePassives.ts'
import type { AppItem } from '@/data/loaders.ts'
import { makeDefaultConfig, toWireConfig, loadSavedConfig, persistConfig, STORAGE_KEY } from '../forgeConfig.ts'
import { loadForgeResult } from '../loadForgeResult.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import type { BuildResult } from '../types.ts'

const JAHASH = 20362   // five % resistance stacks sharing one cap
const ABYSSAL = 18043  // MP with no adjacent enemy, or AP
const TURQUOISE = 739  // final damage only: no order stat
const RYKKE = '20361.0' // loses ranged damage per stack, gains nothing the planner models

describe('maxPassiveState', () => {
  it('is a valid state: every stack full, every choice on its first case', () => {
    const state = maxPassiveState()
    expect(sanitizePassiveState(state)).toEqual(state)
    for (const controls of ITEM_PASSIVES.values()) {
      for (const c of controls) {
        if (c.kind === 'choice') expect(state[c.id], c.id).toBe(1)
        else if (!c.shared && c.id !== RYKKE) expect(state[c.id], c.id).toBe(controlMax(c))
      }
    }
  })

  it('leaves a passive that only takes away at 0 stacks (Rykke Errel: -1% ranged damage per cell)', () => {
    expect(maxPassiveState()[RYKKE] ?? 0).toBe(0)
    expect(forgePassiveEffects(maxPassiveState()).some(e => e.id === 20361)).toBe(false)
    // The player can still count it by hand.
    expect(forgePassiveBonus(20361, withOverrides(maxPassiveState(), { [RYKKE]: 4 }))).toEqual({ rangedDamagePercent: -4 })
  })

  it('spreads shared stacks over every element instead of piling them on the first', () => {
    const state = maxPassiveState()
    const controls = ITEM_PASSIVES.get(JAHASH)!
    const values = controls.map(c => state[c.id] ?? 0)
    const cap = controls[0].kind === 'stacks' ? controls[0].shared! : 0
    expect(values.reduce((a, b) => a + b, 0)).toBe(cap)
    expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1)
  })

  it('is computed once', () => {
    expect(maxPassiveState()).toBe(maxPassiveState())
  })
})

describe('per-passive adjustments', () => {
  const OCHRE = 7754
  const ochre = ITEM_PASSIVES.get(OCHRE)![0].id

  it('keep known controls, clamp stacks, turn off a case that no longer exists, and keep an explicit 0', () => {
    expect(sanitizeOverrides({ [ochre]: 9, nope: 1 })).toEqual({ [ochre]: 0 })
    expect(sanitizeOverrides({ '739.0': 99 })).toEqual({ '739.0': 10 })
    // Thousand-League Boots saved as "-1 MP", a case the game never applies.
    expect(sanitizeOverrides({ '20363.0': 2 })).toEqual({ '20363.0': 0 })
    expect(sanitizeOverrides({ [ochre]: 0 })).toEqual({ [ochre]: 0 })
    expect(sanitizeOverrides('x')).toEqual({})
  })

  it('switch one passive to another case or off, on top of the mode', () => {
    const max = maxPassiveState()
    expect(withOverrides(max, {})).toBe(max)
    const dodge = forgePassiveEffects(withOverrides(max, { [ochre]: 2 })).find(p => p.id === OCHRE)!
    expect(dodge.effects.map(e => e.stat)).toEqual(forgePassiveEffects({ [ochre]: 2 }).find(p => p.id === OCHRE)!.effects.map(e => e.stat))
    expect(forgePassiveEffects(withOverrides(max, { [ochre]: 0 })).some(p => p.id === OCHRE)).toBe(false)
  })

  it('never lets shared stacks pass their cap', () => {
    const controls = ITEM_PASSIVES.get(JAHASH)!
    const cap = controls[0].kind === 'stacks' ? controls[0].shared! : 0
    const state = withOverrides(maxPassiveState(), { [controls[0].id]: cap })
    expect(controls.reduce((sum, c) => sum + (state[c.id] ?? 0), 0)).toBeLessThanOrEqual(cap)
  })
})

describe('forgePassiveEffects', () => {
  it('turns each item bonus into engine effects with the same totals as the planner', () => {
    const state = maxPassiveState()
    const effects = forgePassiveEffects(state)
    const abyssal = effects.find(e => e.id === ABYSSAL)!
    const bonus = passiveBonus([ABYSSAL], state)
    expect(abyssal.effects).toEqual([{ stat: 'MP', min: bonus.mp, max: bonus.mp }])
    const jahash = effects.find(e => e.id === JAHASH)!
    expect(jahash.effects.map(e => e.stat).sort()).toEqual(['% Air Resistance', '% Earth Resistance', '% Fire Resistance', '% Neutral Resistance', '% Water Resistance'])
  })

  it('leaves out items whose passive is no order stat (final damage)', () => {
    expect(forgePassiveEffects(maxPassiveState()).some(e => e.id === TURQUOISE)).toBe(false)
  })

  it('planner mode counts only what the player set; off counts nothing', () => {
    const [mp] = ITEM_PASSIVES.get(ABYSSAL)!
    const planner = { [mp.id]: 2 }
    const effects = forgePassiveEffects(forgePassiveState('planner', planner))
    expect(effects.map(e => e.id)).toEqual([ABYSSAL])
    expect(effects[0].effects[0].stat).toBe('AP')
    expect(forgePassiveState('off', planner)).toEqual({})
    expect(forgePassiveState('planner', { 'nope.0': 3 })).toEqual({})
  })

  it('skips the items the player left out', () => {
    const effects = forgePassiveEffects(maxPassiveState(), new Set([ABYSSAL]))
    expect(effects.some(e => e.id === ABYSSAL)).toBe(false)
    expect(effects.some(e => e.id === JAHASH)).toBe(true)
  })

  it('lists every configurable passive, including Dofus with combat-only effects', () => {
    expect(forgePassiveItems()).toEqual([...ITEM_PASSIVES.keys()])
    for (const id of [694, TURQUOISE, 6980, 8698, 20286, 31794]) expect(forgePassiveItems()).toContain(id)
    expect(orderPassiveItems()).toEqual(forgePassiveEffects(maxPassiveState()).map(p => p.id))
  })

  it('previews the full combat bonus without dropping final damage or vulnerability', () => {
    const state = maxPassiveState()
    for (const id of forgePassiveItems()) expect(forgePassiveBonus(id, state)).toEqual(passiveBonus([id], state))
    expect(forgePassiveBonus(694, state)).toEqual({ finalDamagePercent: 10 })
    expect(forgePassiveBonus(TURQUOISE, state)).toEqual({ finalDamagePercent: 10 })
    expect(forgePassiveBonus(31794, state)).toEqual({ finalDamagePercent: 10 })
    expect(forgePassiveBonus(6980, state)).toEqual({ finalDamagePercent: 10 })
    expect(forgePassiveBonus(21996, state)).toEqual({ finalDamagePercent: -10, ap: 1 })
  })

  it('switches the Vulbis between its final-damage and Lock cases without inventing order stats', () => {
    const control = ITEM_PASSIVES.get(6980)![0].id
    const state = withOverrides(maxPassiveState(), { [control]: 2 })
    expect(forgePassiveBonus(6980, state)).toEqual({ lock: 20 })
    expect(forgePassiveEffects(state).find(p => p.id === 6980)?.effects).toEqual([{ stat: 'Lock', min: 20, max: 20 }])
  })

  it('carries combat-only settings and explicit zeros for disabled or excluded effects', () => {
    const crimson = ITEM_PASSIVES.get(694)![0].id
    const turquoise = ITEM_PASSIVES.get(TURQUOISE)![0].id
    const dofzzbz = ITEM_PASSIVES.get(31794)![0].id
    const state = withOverrides(maxPassiveState(), { [crimson]: 4, [dofzzbz]: 0 })
    expect(passiveStateFor(state, [694, TURQUOISE, 31794], new Set([TURQUOISE])))
      .toEqual({ [crimson]: 4, [turquoise]: 0, [dofzzbz]: 0 })
  })

  it('sorts passive items into Dofus, Prysmaradites and legendary gear', () => {
    const it = (slot: string, type: string) => ({ slot, type }) as AppItem
    expect(passiveSection(it('dofus', 'Dofus'))).toBe('dofus')
    expect(passiveSection(it('dofus', 'Prysmaradite'))).toBe('prysmaradite')
    expect(passiveSection(it('cloak', 'Cloak'))).toBe('legendary')
  })

  it('rankLegendaryBonuses offers every pet bonus with a stat, ranked by the order’s weights', () => {
    const ranked = rankLegendaryBonuses([{ stat: 'range', weight: 10 }])
    // All 11, final damage ones (Boowolf, Kanig) included: the engine weighs those in damage mode.
    expect(ranked).toHaveLength(11)
    expect(ranked.some(r => r.bonus.id === 'poukachi.boowolf') && ranked.some(r => r.bonus.id === 'magicrabe.kanig')).toBe(true)
    expect(ranked[0].parts).toEqual({ range: 3 })
    expect(ranked.every((r, i) => i === 0 || r.score <= ranked[i - 1].score)).toBe(true)
  })

  it('petBonusWire sends every setting of each picked bonus, final damage apart', () => {
    expect(petBonusWire(['bakushana.koalak', 'magicrabe.kanig', 'magicrabe.bwork', 'bakushana.chafer', 'nope'])).toEqual([
      { id: 'bakushana.koalak', value: 1, effects: [{ stat: 'AP', min: 1, max: 1 }], finalDamage: 0 },
      { id: 'magicrabe.kanig', value: 1, effects: [], finalDamage: 5 },
      { id: 'magicrabe.kanig', value: 2, effects: [], finalDamage: 10 },
      { id: 'magicrabe.kanig', value: 3, effects: [], finalDamage: 15 },
      { id: 'magicrabe.bwork', value: 1, effects: [{ stat: '% Melee Damage', min: 3, max: 3 }], finalDamage: 0 },
      { id: 'magicrabe.bwork', value: 2, effects: [{ stat: '% Ranged Damage', min: 3, max: 3 }], finalDamage: 0 },
    ])
    expect(petFinalDamage({ id: 'magicrabe.kanig', value: 3 })).toBe(15)
    expect(petFinalDamage(undefined)).toBe(0)
  })

  it('rankLegendaryBonuses scores a choice bonus at its better-fitting option', () => {
    const ranked = rankLegendaryBonuses([{ stat: 'rangedDamagePercent', weight: 10 }, { stat: 'meleeDamagePercent', weight: 1 }])
    const bwork = ranked.find(r => r.bonus.id === 'magicrabe.bwork')!
    expect(bwork.parts).toEqual({ rangedDamagePercent: 3 })
  })

  it('passiveStateFor keeps only the given items', () => {
    const state = maxPassiveState()
    const kept = passiveStateFor(state, [ABYSSAL, undefined as unknown as number])
    expect(Object.keys(kept).every(k => k.startsWith(`${ABYSSAL}.`))).toBe(true)
    expect(Object.keys(kept).length).toBe(ITEM_PASSIVES.get(ABYSSAL)!.length)
  })

  it('passiveStateFor also carries the Dofus a primordial set grants, as the engine counts it', () => {
    const ninma = [{ ankama_id: 1121, items: [34743, 34744] }]
    expect(passiveStateFor(maxPassiveState(), [34743, 34744], new Set(), ninma)).toEqual({ '7754.0': 1 })
    expect(passiveStateFor(maxPassiveState(), [34743], new Set(), ninma)).toEqual({})
  })
})

describe('passives in the order config', () => {
  beforeEach(() => localStorage.clear())

  it('passes the effects it was given through as-is — gating by mode is the caller\'s job (useForge.ts), so a companion legendary bonus survives passives: off', () => {
    const effects = forgePassiveEffects(maxPassiveState())
    expect(toWireConfig(makeDefaultConfig(), 96, 200, undefined, effects).passiveEffects).toBe(effects)
    expect(toWireConfig(makeDefaultConfig(), 96, 200, undefined, []).passiveEffects).toEqual([])
    expect(toWireConfig({ ...makeDefaultConfig(), passives: 'max' }, 96, 200, undefined, effects).passiveEffects).toBe(effects)
  })

  it('left-out passive items are saved; junk and unknown ids are dropped', () => {
    expect(makeDefaultConfig().passiveExcluded).toEqual([])
    persistConfig({ ...makeDefaultConfig(), passiveExcluded: [ABYSSAL] })
    expect(loadSavedConfig().passiveExcluded).toEqual([ABYSSAL])
    expect(sanitizeExcluded([ABYSSAL, ABYSSAL, 1, 'x', 1.5, JAHASH])).toEqual([ABYSSAL, JAHASH])
    expect(sanitizeExcluded('nope')).toEqual([])
  })

  it('legendary bonus candidates: unknown ids and text-only bonuses are dropped', () => {
    expect(sanitizeLegendaryCandidates(['magicrabe.bwork', 'bakushana.chafer', 'nope.nope', 1])).toEqual(['magicrabe.bwork'])
    expect(sanitizeLegendaryCandidates('nope')).toEqual([])
  })

  it('the mode is saved, and anything unknown reads as off', () => {
    expect(makeDefaultConfig().passives).toBe('off')
    persistConfig({ ...makeDefaultConfig(), passives: 'planner' })
    expect(loadSavedConfig().passives).toBe('planner')
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ passives: 'everything' }))
    expect(loadSavedConfig().passives).toBe('off')
  })

  it('loading a piece carries the counted passives into the planner, merged and sanitized', () => {
    const [mp] = ITEM_PASSIVES.get(ABYSSAL)!
    useBuildStore.setState({ passives: { [`${JAHASH}.0`]: 1 } })
    const result = { equipped: { dofus1: ABYSSAL }, allocated: useBuildStore.getState().allocated, scrolled: useBuildStore.getState().scrolled, exo: {}, runes: {} } as unknown as BuildResult
    loadForgeResult(result, new Set(), passiveStateFor(maxPassiveState(), [ABYSSAL]))
    expect(useBuildStore.getState().passives).toEqual({ [`${JAHASH}.0`]: 1, [mp.id]: 1 })
    loadForgeResult(result, new Set())
    expect(useBuildStore.getState().passives[mp.id]).toBe(1)
  })
})
