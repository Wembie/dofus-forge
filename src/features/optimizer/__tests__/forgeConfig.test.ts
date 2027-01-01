// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { useBuildStore } from '@/store/buildStore.ts'
import { useHistoryStore, trackBuildChange } from '@/store/historyStore.ts'
import { makeDefaultConfig, toWireConfig, migrateReq, isActive, normalizeCap, clampLevel, emptyReq, loadSavedConfig, persistConfig, STORAGE_KEY, withLegendaryBans, proValue, activatedReq, exosLeft, parseConfig, ALL_DRACORUNE_KINDS, TRANSCENDENCE_STATS, damagePassiveMode, sanitizeDamage, targetResistances } from '../forgeConfig.ts'
import { limitTranscendence, prepareDracoCatalog } from '../dracoCatalog.ts'
import { loadForgeResult } from '../loadForgeResult.ts'
import type { AppItem } from '@/data/loaders.ts'
import { HW, INTENSITY, forgeSettings, statsIntensity } from '../useForge.ts'
import { leyPreset } from '../statList.ts'
import type { BuildResult, DracoruneKind, ForgeRequirement, OptimizerBuildBase, OptimizerConfig } from '../types.ts'

const withReq = (req: ForgeRequirement): OptimizerConfig => {
  const config = makeDefaultConfig()
  return { ...config, stats: config.stats.map(s => s.stat === req.stat ? req : s) }
}
const wireStat = (config: OptimizerConfig, stat: string) => toWireConfig(config, 96, 200).stats.find(s => s.stat === stat)

describe('damage rules', () => {
  it('inherits the order passive profile and keeps legacy buffs and targets', () => {
    const config = makeDefaultConfig()
    expect(config.damage.buffs).not.toBe(false)
    expect(targetResistances(config.damage)).toBeUndefined()
    expect(damagePassiveMode(config)).toBe('off')
    const order: OptimizerConfig = { ...config, passives: 'planner', damage: { ...config.damage, on: true } }
    expect(damagePassiveMode(order)).toBe('planner')
    order.damage.passives = false
    expect(damagePassiveMode(order)).toBe('off')
    order.damage.on = false
    expect(damagePassiveMode(order)).toBe('planner')
    order.passives = 'off'
    order.damage = { ...order.damage, on: true, passives: true }
    expect(damagePassiveMode(order)).toBe('max')
  })

  it('sanitizes flags and saves only known elements with finite bounded values', () => {
    const raw = {
      passives: 'yes', buffs: 0, useResistances: 'yes',
      resistances: { air: { fixed: -4, percent: -999 }, water: { fixed: 5.6, percent: 120 }, earth: { fixed: Infinity, percent: '80' }, fire: null, unknown: {} },
    }
    const resistances = { air: { fixed: 0, percent: -100 }, water: { fixed: 6, percent: 100 } }
    const damage = sanitizeDamage(raw)
    expect(damage).toEqual({ ...makeDefaultConfig().damage, resistances })
    expect(targetResistances(damage)).toBeUndefined()
    const enabled = sanitizeDamage({ ...raw, passives: false, buffs: false, useResistances: true })
    expect(targetResistances(enabled)).toEqual(resistances)
    persistConfig({ ...makeDefaultConfig(), damage: enabled })
    expect(loadSavedConfig().damage).toEqual(enabled)
  })
})

describe('custom intensity', () => {
  beforeEach(() => localStorage.clear())

  it('remembers the player settings and keeps only the offered choices', () => {
    persistConfig({ ...makeDefaultConfig(), intensity: 'custom', custom: { threads: 6, capSec: 90, stallSec: 15 } })
    expect(loadSavedConfig()).toMatchObject({ intensity: 'custom', custom: { threads: 6, capSec: 90, stallSec: 15 } })
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ intensity: 'custom', custom: { threads: 99, capSec: 77, stallSec: 'x' } }))
    expect(loadSavedConfig().custom).toEqual({ threads: 32, capSec: 120, stallSec: 20 })
  })

  it('runs a preset as defined, and custom settings within the machine', () => {
    expect(forgeSettings({ intensity: 'standard', custom: makeDefaultConfig().custom })).toBe(INTENSITY.standard)
    const custom = forgeSettings({ intensity: 'custom', custom: { threads: 999, capSec: 0, stallSec: 15 } })
    expect(custom).toMatchObject({ threads: HW, capSec: Infinity, stallSec: 15 })
  })

  it('files a custom run in the usage stats under the nearest preset', () => {
    const at = (capSec: number) => statsIntensity({ intensity: 'custom', custom: { threads: 4, capSec, stallSec: 20 } })
    expect([30, 120, 300, 0].map(at)).toEqual(['quick', 'standard', 'master', 'eternal'])
    expect(statsIntensity({ intensity: 'master', custom: makeDefaultConfig().custom })).toBe('master')
  })
})

describe('a new order', () => {
  beforeEach(() => localStorage.clear())

  it('starts empty, every goal closed', () => {
    expect(toWireConfig(makeDefaultConfig(), 96, 200).stats).toEqual([])
    expect(loadSavedConfig().stats.filter(isActive)).toEqual([])
  })

  it('fills in the usual minimum and cap when a goal is turned on', () => {
    expect(activatedReq('ap')).toEqual({ stat: 'ap', minimum: 12, weight: leyPreset('ap', 2), cap: 12, strictCap: false })
    expect(activatedReq('mp')).toMatchObject({ minimum: 6, cap: 6 })
    expect(activatedReq('agility')).toEqual({ stat: 'agility', minimum: 1250, weight: leyPreset('agility', 2), cap: null, strictCap: false })
    expect(activatedReq('earthResPercent')).toMatchObject({ minimum: 30, cap: 50 })
    expect(activatedReq('maxHp')).toMatchObject({ minimum: 4500 })
    expect(activatedReq('range')).toMatchObject({ minimum: 6, cap: 6 })
    // Power and general Damage start without a minimum on purpose.
    expect(activatedReq('power')).toMatchObject({ minimum: 0 })
    expect(activatedReq('damage')).toMatchObject({ minimum: 0 })
    expect(activatedReq('meleeDamagePercent')).toMatchObject({ minimum: 0 })
  })
})

describe('exosLeft', () => {
  const exo = { ap: true, mp: true, range: true, summons: true, onlyOnRing: true, maxCount: 3 }

  it('turns off the exo a kept piece already carries: the game counts one of each', () => {
    expect(exosLeft(exo, { ring1: { AP: 1 }, hat: { Vitality: 50 } })).toEqual({ ...exo, ap: false })
    expect(exosLeft(exo, { ring1: { MP: 1 }, hat: { Range: 1, Summons: 1 } })).toEqual({ ...exo, mp: false, range: false })
    expect(exosLeft(exo, {})).toEqual(exo)
    expect(exosLeft({ ...exo, ap: false }, {}).ap).toBe(false)
  })
})

describe('toWireConfig', () => {
  it('never asks for gear above the character level', () => {
    const config = { ...makeDefaultConfig(), maxLevel: 200 }
    expect(toWireConfig(config, 96, 90).maxLevel).toBe(90)
    expect(toWireConfig({ ...config, maxLevel: 60 }, 96, 90).maxLevel).toBe(60)
  })

  it('sends a cap of 0 as no cap, the way the empty field shows it', () => {
    const wire = wireStat(withReq({ stat: 'ap', minimum: 11, weight: 50, cap: 0, strictCap: true }), 'ap')
    expect(wire).toMatchObject({ max: null, absolute: false })
    expect(normalizeCap(0)).toBeNull()
    expect(normalizeCap(12)).toBe(12)
  })

  it('keeps a strict cap with no minimum and no ley', () => {
    const req: ForgeRequirement = { stat: 'ap', minimum: 0, weight: 0, cap: 11, strictCap: true }
    expect(isActive(req)).toBe(true)
    expect(wireStat(withReq(req), 'ap')).toEqual({ stat: 'ap', goal: 0, weight: 0, max: 11, absolute: true })
    expect(isActive({ ...req, strictCap: false })).toBe(false)
    expect(isActive(emptyReq('ap'))).toBe(false)
  })
})

describe('Dofus slot kinds', () => {
  beforeEach(() => localStorage.clear())

  it('lets the Forge use every kind by default', () => {
    expect(toWireConfig(makeDefaultConfig(), 96, 200).bannedTypes).toEqual([])
  })

  it('sends the unchecked kinds to the engine as banned item types', () => {
    const config = { ...makeDefaultConfig(), excludedKinds: ['Trophy' as const, 'Prysmaradite' as const] }
    expect(toWireConfig(config, 96, 200).bannedTypes).toEqual(['Trophy', 'Prysmaradite'])
  })

  it('remembers the unchecked kinds and drops anything unknown', () => {
    persistConfig({ ...makeDefaultConfig(), excludedKinds: ['Dofus'] })
    expect(loadSavedConfig().excludedKinds).toEqual(['Dofus'])
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ excludedKinds: ['Hat', 'Trophy', 7] }))
    expect(loadSavedConfig().excludedKinds).toEqual(['Trophy'])
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ excludedKinds: 'Trophy' }))
    expect(loadSavedConfig().excludedKinds).toEqual([])
  })
})

describe('legendary items', () => {
  const items = [
    { ankama_id: 1, legendary: true },
    { ankama_id: 2, legendary: true },
    { ankama_id: 3, legendary: true },
    { ankama_id: 4 },
  ] as AppItem[]
  beforeEach(() => localStorage.clear())

  it('are allowed by default and change nothing', () => {
    const picks = { required: [], banned: [9] }
    expect(makeDefaultConfig().legendary).toBe(true)
    expect(withLegendaryBans(makeDefaultConfig(), picks, items)).toBe(picks)
  })

  it('switched off, bans every legendary but the pinned ones, once each', () => {
    const config = { ...makeDefaultConfig(), legendary: false }
    expect(withLegendaryBans(config, { required: [2], banned: [3, 9] }, items)).toEqual({ required: [2], banned: [3, 9, 1] })
  })

  it('remember the choice, and an old save keeps them on', () => {
    persistConfig({ ...makeDefaultConfig(), legendary: false })
    expect(loadSavedConfig().legendary).toBe(false)
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ maxLevel: 150 }))
    expect(loadSavedConfig().legendary).toBe(true)
  })
})

describe('summons exo', () => {
  it('is off by default and in orders saved before it existed, kept when turned on', () => {
    expect(makeDefaultConfig().exo.summons).toBe(false)
    expect(toWireConfig(makeDefaultConfig(), 96, 200).exo.summons).toBe(false)
    const { summons: _, ...older } = makeDefaultConfig().exo
    persistConfig({ ...makeDefaultConfig(), exo: older as OptimizerConfig['exo'] })
    expect(loadSavedConfig().exo.summons).toBe(false)
    persistConfig({ ...makeDefaultConfig(), exo: { ...makeDefaultConfig().exo, summons: true } })
    expect(loadSavedConfig().exo.summons).toBe(true)
    expect(toWireConfig(loadSavedConfig(), 96, 200).exo.summons).toBe(true)
  })
})

describe('pro magesmithy exos', () => {
  beforeEach(() => localStorage.clear())

  it('are off by default, so the engine gets no pro exo', () => {
    const wire = toWireConfig(makeDefaultConfig(), 96, 200)
    expect(makeDefaultConfig().proExo).toBe(false)
    expect(wire.proExoMax).toBe(0)
  })

  it('send weight 30, the limit and every stat of the allowed lines once switched on', () => {
    const config = { ...makeDefaultConfig(), proExo: true, proExoMax: 3, proExoLines: ['resElemental' as const, 'spellDamagePercent' as const] }
    expect(toWireConfig(config, 96, 200)).toMatchObject({
      proExoMax: 3,
      proExoWeight: 30,
      proExoLines: ['neutralResPercent', 'earthResPercent', 'fireResPercent', 'waterResPercent', 'airResPercent', 'spellDamagePercent'],
    })
  })

  it('send a line cap for every stat of the line', () => {
    const wire = toWireConfig({ ...makeDefaultConfig(), proExo: true, proExoCaps: { resElemental: 3, spellDamagePercent: 1 } }, 96, 200)
    expect(wire.proExoCaps).toMatchObject({
      neutralResPercent: 3, earthResPercent: 3, fireResPercent: 3, waterResPercent: 3, airResPercent: 3, spellDamagePercent: 1,
    })
    persistConfig({ ...makeDefaultConfig(), proExoCaps: { resElemental: 3 } })
    expect(loadSavedConfig().proExoCaps).toEqual({ resElemental: 3 })
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ proExoCaps: { resElemental: 0, nope: 2, spellDamagePercent: 2.7 } }))
    expect(loadSavedConfig().proExoCaps).toEqual({ spellDamagePercent: 2 })
  })

  it('do nothing when every line is unchecked', () => {
    expect(toWireConfig({ ...makeDefaultConfig(), proExo: true, proExoLines: [] }, 96, 200).proExoMax).toBe(0)
  })

  it('default to 5% elemental resistance and 2% on the other lines', () => {
    expect([6, 15].map(proValue)).toEqual([5, 2])
    expect(toWireConfig({ ...makeDefaultConfig(), proExo: true }, 96, 200).proExoCaps).toEqual({
      neutralResPercent: 5, earthResPercent: 5, fireResPercent: 5, waterResPercent: 5, airResPercent: 5,
      meleeResistPercent: 2, rangedResistPercent: 2, spellDamagePercent: 2,
      weaponDamagePercent: 2, meleeDamagePercent: 2, rangedDamagePercent: 2,
    })
  })

  it('lets the engine reach a chosen 5% without raising the other default caps', () => {
    const config = { ...makeDefaultConfig(), proExo: true, proExoCaps: { meleeDamagePercent: 5 } }
    const wire = toWireConfig(config, 96, 200)
    expect(wire.proExoWeight).toBe(75)
    expect(wire.proExoCaps).toEqual({
      neutralResPercent: 5, earthResPercent: 5, fireResPercent: 5, waterResPercent: 5, airResPercent: 5,
      meleeResistPercent: 2, rangedResistPercent: 2, spellDamagePercent: 2,
      weaponDamagePercent: 2, meleeDamagePercent: 5, rangedDamagePercent: 2,
    })
    persistConfig(config)
    expect(loadSavedConfig().proExoCaps).toEqual({ meleeDamagePercent: 5 })
  })

  it('clamps saved and direct cap settings to the available 1–5% choices', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ proExoCaps: { meleeResistPercent: 9, rangedDamagePercent: 4 } }))
    expect(loadSavedConfig().proExoCaps).toEqual({ meleeResistPercent: 5, rangedDamagePercent: 4 })
    const wire = toWireConfig({ ...makeDefaultConfig(), proExoCaps: { spellDamagePercent: 12 } }, 96, 200)
    expect(wire.proExoCaps.spellDamagePercent).toBe(5)
    expect(wire.proExoCaps.earthResPercent).toBe(5)
    expect(wire.proExoWeight).toBe(75)
  })

  it('remember the settings and keep only what is valid', () => {
    persistConfig({ ...makeDefaultConfig(), proExo: true, proExoMax: 4, proExoLines: ['meleeDamagePercent'] })
    expect(loadSavedConfig()).toMatchObject({ proExo: true, proExoMax: 4, proExoLines: ['meleeDamagePercent'] })
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ proExo: 'yes', proExoMax: 40, proExoLines: ['nope'] }))
    expect(loadSavedConfig()).toMatchObject({ proExo: false, proExoMax: 9, proExoLines: [] })
    localStorage.setItem(STORAGE_KEY, JSON.stringify({}))
    expect(loadSavedConfig().proExoLines).toHaveLength(7)
  })
})

describe('migrateReq', () => {
  it('gives an old minimum saved with importance 0 the default ley', () => {
    expect(migrateReq('ap', { minimum: 11, importance: 0 }).weight).toBe(leyPreset('ap', 2))
    expect(migrateReq('ap', { minimum: 0, importance: 0 }).weight).toBe(0)
    expect(migrateReq('ap', { minimum: 11, importance: 4 }).weight).toBe(leyPreset('ap', 3))
  })

  it('keeps a minimum above 10,000 when the order is saved', () => {
    const config = makeDefaultConfig()
    persistConfig({ ...config, stats: config.stats.map(r => (r.stat === 'maxHp' ? { ...r, minimum: 12000 } : r)) })
    expect(loadSavedConfig().stats.find(r => r.stat === 'maxHp')!.minimum).toBe(12000)
  })

  it("keeps every class's damage spells when the order is saved", () => {
    const spells = Array.from({ length: 900 }, (_, i) => i + 1)
    persistConfig({ ...makeDefaultConfig(), damage: { on: true, hit: 'expected', spells } })
    expect(loadSavedConfig().damage.spells).toEqual(spells)
  })

  it('keeps the automatic combo when the order is saved, and reads older orders without it as off', () => {
    persistConfig({ ...makeDefaultConfig(), damage: { on: true, hit: 'expected', spells: [1], auto: true } })
    expect(loadSavedConfig().damage).toMatchObject({ on: true, auto: true })
    persistConfig({ ...makeDefaultConfig(), damage: { on: true, hit: 'expected', spells: [1] } })
    expect(loadSavedConfig().damage).not.toHaveProperty('auto')
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(STORAGE_KEY)!), damage: { on: true, hit: 'expected', spells: [1], auto: 'yes' } }))
    expect(loadSavedConfig().damage).not.toHaveProperty('auto')
  })

  it('reads a saved cap of 0 as no cap', () => {
    expect(migrateReq('ap', { minimum: 11, weight: 50, cap: 0, strictCap: true }).cap).toBeNull()
  })
})

describe('clampLevel', () => {
  it('clamps to 1–200 and falls back to 200 when empty', () => {
    expect(clampLevel(150)).toBe(150)
    expect(clampLevel(0)).toBe(1)
    expect(clampLevel(200150)).toBe(200)
    expect(clampLevel(null)).toBe(200)
  })
})

describe('loadForgeResult', () => {
  useBuildStore.subscribe(trackBuildChange)
  const build = () => useBuildStore.getState()
  const history = () => useHistoryStore.getState()

  beforeEach(() => {
    build().reset()
    history().clear()
    build().setClass('iop')
    build().equipItem('weapon', 1)
    build().setWeaponTransform('weapon', { element: 'fire', ratio: 85 })
    build().setForjamagoName('weapon', 'Smith')
    build().equipItem('hat', 10)
    build().setRune('hat', 'Vitality', 50)
  })

  it('loads a piece as one undo step and drops the old weapon forgemagie', () => {
    const before = history().past.length
    const result = {
      equipped:  { weapon: 2, hat: 10, ring1: 3 },
      allocated: { ...build().allocated, vitality: 10 },
      scrolled:  build().scrolled,
      exo:       { ring1: 'ap' },
      runes:     { hat: { stat: 'Vitality', value: 100 } },
    } as unknown as BuildResult
    loadForgeResult(result, new Set())

    const s = build()
    expect(history().past.length).toBe(before + 1)
    expect(s.equipped).toEqual({ weapon: 2, hat: 10, ring1: 3 })
    expect(s.allocated.vitality).toBe(10)
    expect(s.weaponTransforms.weapon).toBeNull()
    expect(s.forjamagoNames.weapon).toBe('')
    expect(s.runes.ring1).toEqual({ AP: 1 })
    expect(Object.values(s.runes.hat ?? {})).toEqual([100])
  })

  it('puts a pro exo in the normal forgemagie, a transcendence rune apart', () => {
    const result = {
      equipped:  { weapon: 2, hat: 10, cape: 11 },
      allocated: build().allocated,
      scrolled:  build().scrolled,
      exo:       {},
      runes:     {
        hat:  { stat: '% Earth Resistance', value: 5, exotic: true },
        cape: { stat: 'Vitality', value: 100 },
      },
    } as unknown as BuildResult
    loadForgeResult(result, new Set())
    expect(build().runes.hat).toEqual({ '% Earth Resistance': 5 })
    expect(build().runes.cape).toEqual({ 'exo:Vitality': 100 })
  })

  const piece = (over: Partial<BuildResult>) => ({
    equipped: { weapon: 1, hat: 10, companion: 21 }, allocated: build().allocated, scrolled: build().scrolled, exo: {}, runes: {}, ...over,
  }) as unknown as BuildResult

  it("drops the old pet's legendary bonus with the pet, and keeps it while the pet stays", () => {
    build().equipItem('companion', 20)
    build().setLegendaryBonus('kwakarticho.leopena', 1)
    loadForgeResult(piece({ equipped: { weapon: 2, hat: 10, companion: 20 } }), new Set())
    expect(build().legendaryBonus).toEqual({ id: 'kwakarticho.leopena', value: 1 })
    loadForgeResult(piece({}), new Set())
    expect(build().equipped.companion).toBe(21)
    expect(build().legendaryBonus).toBeNull()
  })

  it('clears the bonus of a pet that stays when the search tried some and took none', () => {
    build().equipItem('companion', 20)
    build().setLegendaryBonus('kwakarticho.leopena', 1)
    loadForgeResult(piece({ equipped: { weapon: 2, hat: 10, companion: 20 } }), new Set())
    expect(build().legendaryBonus).not.toBeNull()
    loadForgeResult({ ...piece({ equipped: { weapon: 2, hat: 10, companion: 20 } }), petBonus: null }, new Set())
    expect(build().legendaryBonus).toBeNull()
  })

  it('loads the pet bonus the search picked in the same undo step', () => {
    const before = history().past.length
    loadForgeResult(piece({ petBonus: { id: 'magicrabe.kanig', value: 2 } }), new Set())
    expect(build().legendaryBonus).toEqual({ id: 'magicrabe.kanig', value: 2 })
    expect(history().past.length).toBe(before + 1)
  })

  it('leaves locked slots untouched', () => {
    const hatRunes = build().runes.hat
    const result = {
      equipped: { weapon: 2, hat: 10 }, allocated: build().allocated, scrolled: build().scrolled, exo: {}, runes: {},
    } as unknown as BuildResult
    loadForgeResult(result, new Set(['hat']))
    expect(build().runes.hat).toEqual(hatRunes)
  })
})

describe('Forge rune choice', () => {
  const hat = { ankama_id: 900, name: 'Hat', level: 200, type: 'Hat', slot: 'hat', effects: [{ stat: 'Earth Damage', min: 11, max: 15 }], set_id: null, image_url: null } as unknown as AppItem
  const dofus = { ...hat, ankama_id: 901, type: 'Dofus', slot: 'dofus' } as AppItem
  const base = { selectedClass: 'iop', level: 200, allocated: {}, scrolled: {}, equipped: {}, runes: {} } as unknown as OptimizerBuildBase
  const ordered = (over: Partial<OptimizerConfig> = {}) => {
    const c = makeDefaultConfig()
    return { ...c, ...over, stats: c.stats.map(r => (['airDamage', 'fireDamage', 'earthDamage', 'strength', 'vitality'].includes(r.stat) ? activatedReq(r.stat) : r)) }
  }

  it('lets the search use every Dracorune and transcendence rune by default', () => {
    const c = makeDefaultConfig()
    expect(c.dracoruneKinds).toEqual([...ALL_DRACORUNE_KINDS])
    expect(c.transcendenceRunes).toEqual([...TRANSCENDENCE_STATS])
    expect(TRANSCENDENCE_STATS).toHaveLength(36)
  })

  it('reads an order saved before the choice existed as every rune', () => {
    const saved = JSON.parse(JSON.stringify({ ...makeDefaultConfig(), lockedSlots: [] }))
    delete saved.dracoruneKinds
    delete saved.transcendenceRunes
    const c = parseConfig(saved)
    expect(c.dracoruneKinds).toEqual([...ALL_DRACORUNE_KINDS])
    expect(c.transcendenceRunes).toEqual([...TRANSCENDENCE_STATS])
    expect(parseConfig({ dracoruneKinds: 'fire', transcendenceRunes: 7 })).toMatchObject({ dracoruneKinds: [...ALL_DRACORUNE_KINDS], transcendenceRunes: [...TRANSCENDENCE_STATS] })
  })

  it('keeps known entries only, in the game order, and an empty choice as empty', () => {
    const c = parseConfig({ dracoruneKinds: ['ebony', 'fire', 'gold', 'fire'], transcendenceRunes: ['Power', 'Nope', 'Vitality'] })
    expect(c.dracoruneKinds).toEqual(['fire', 'ebony'])
    expect(c.transcendenceRunes).toEqual(['Vitality', 'Power'])
    expect(parseConfig({ dracoruneKinds: [], transcendenceRunes: [] })).toMatchObject({ dracoruneKinds: [], transcendenceRunes: [] })
  })

  it('survives a save and reload', () => {
    persistConfig({ ...makeDefaultConfig(), dracoruneKinds: ['air', 'ivory'], transcendenceRunes: ['Strength'] })
    expect(loadSavedConfig()).toMatchObject({ dracoruneKinds: ['air', 'ivory'], transcendenceRunes: ['Strength'] })
  })

  it('tells the engine which transcendence runes it may place only when some are left out', () => {
    expect(toWireConfig(makeDefaultConfig(), 96, 200)).toMatchObject({ transcendence: true, transcendenceStats: null })
    expect(toWireConfig({ ...makeDefaultConfig(), transcendenceRunes: ['Power', 'Vitality'] }, 96, 200)).toMatchObject({ transcendence: true, transcendenceStats: ['Vitality', 'Power'] })
    expect(toWireConfig({ ...makeDefaultConfig(), transcendenceRunes: [] }, 96, 200)).toMatchObject({ transcendence: false, transcendenceStats: null })
    expect(toWireConfig({ ...makeDefaultConfig(), transcendence: false, transcendenceRunes: ['Power'] }, 96, 200)).toMatchObject({ transcendence: false, transcendenceStats: null })
  })

  it('gives forgeable items the menu of the runes still allowed, and leaves a full choice alone', () => {
    const items = [hat, dofus]
    expect(limitTranscendence(items, toWireConfig(ordered(), 96, 200))).toBe(items)
    const [limitedHat, limitedDofus] = limitTranscendence(items, toWireConfig(ordered({ transcendenceRunes: ['Strength', 'Vitality'] }), 96, 200))
    expect(limitedHat.forge_runes).toEqual([{ stat: 'Vitality', value: 100 }, { stat: 'Strength', value: 20 }])
    expect(limitedDofus).toBe(dofus)
    const [none] = limitTranscendence(items, toWireConfig(ordered({ transcendence: false, transcendenceRunes: ['Strength'] }), 96, 200))
    expect(none).toBe(hat)
  })

  it('searches no conversion of a Dracorune family left out', () => {
    const wire = toWireConfig(ordered(), 96, 200)
    const targets = (kinds: DracoruneKind[]) => [...prepareDracoCatalog(wire, [hat], [], base, {}, kinds).variants.values()].map(v => v.rune)
    const fireOnly = targets(['fire'])
    expect(fireOnly.length).toBeGreaterThan(0)
    expect(fireOnly.every(r => r.kind === 'element' && r.to === 'fire')).toBe(true)
    const all = targets([...ALL_DRACORUNE_KINDS])
    expect(all.some(r => r.kind === 'element' && r.to === 'air')).toBe(true)
    expect(all.some(r => r.kind === 'ebony')).toBe(true)
    expect(targets(['ivory']).every(r => r.kind === 'ivory')).toBe(true)
    expect(targets([])).toEqual([])
  })

  it('narrows the transcendence runes of both plain and converted pieces in the catalog', () => {
    const sources = (runes: string[]) => {
      const prepared = prepareDracoCatalog(toWireConfig(ordered({ transcendenceRunes: runes }), 96, 200), [hat], [], base, {}, ['fire'])
      const plain = prepared.items.find(it => it.ankama_id === hat.ankama_id)!
      return { plain: plain.forge_runes, converted: [...prepared.variants.values()].flatMap(v => [...v.transcendence.values()].map(r => r.stat)) }
    }
    // Every rune allowed: the plain piece keeps the engine's own table.
    const all = sources([...TRANSCENDENCE_STATS])
    expect(all.plain).toBeUndefined()
    expect(all.converted).toContain('Power')
    const some = sources(['Vitality', 'Air Damage'])
    expect(some.plain).toEqual([{ stat: 'Vitality', value: 100 }, { stat: 'Air Damage', value: 6 }])
    expect(some.converted.sort()).toEqual(['Air Damage', 'Vitality'])
  })
})
