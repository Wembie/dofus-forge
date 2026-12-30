import type { BuildInput, StatBlock, ItemEffect, EquippedItem } from './types.ts'
import { pointCost, statBudget, SCROLL_BONUS } from './characteristics.ts'
import { STAT_MAP, IGNORED_STATS, WEAPON_ATTACK_IDS } from './statMap.ts'
import { dracoforgeGateOpen } from '../data/versionGate.ts'
import { primordialStatsInput } from './primordial.ts'
import { CAP_KEYS, DEFAULT_CAPS, effectCaps } from './statCaps.ts'

// Fallback name-based filter for legacy JSON without effect_id. Steal
// variants included too — a weapon's elemental/neutral attack can be a
// steal line instead of a plain damage line (e.g. Pandamonium Wand's only
// attack effect is "Neutral steal"), and missing them here would let a
// steal-only weapon's attack line leak into the passive stat totals below.
const WEAPON_ATTACK_STAT_NAMES = new Set([
  'Earth damage', 'Fire damage', 'Water damage', 'Air damage', 'Neutral damage',
  'Earth steal', 'Fire steal', 'Water steal', 'Air steal', 'Neutral steal',
])

// Base AP/MP/Pods in Dofus 3.
// TODO: Verify in Dofus 3. Assumption: 6 AP / 3 MP base for all classes.
const BASE_AP   = 6
const BASE_MP   = 3
const BASE_PODS = 1000

// Base HP formula.
// TODO: Verify class-specific base HP in Dofus 3.
// Assumption: 55 base HP at L1, +5 per additional level (same as Dofus 2).
function baseHp(level: number): number {
  return 55 + (level - 1) * 5
}

export function emptyStatBlock(): StatBlock {
  return {
    ap: 0, mp: 0, range: 0,
    vitality: 0, wisdom: 0, strength: 0, intelligence: 0, chance: 0, agility: 0,
    maxHp: 0,
    power: 0,
    damage: 0,
    neutralDamage: 0, earthDamage: 0, fireDamage: 0, waterDamage: 0, airDamage: 0,
    neutralSteal: 0, earthSteal: 0, fireSteal: 0, waterSteal: 0, airSteal: 0,
    bestElemSteal: 0, bestElemDamage: 0,
    neutralResFixed: 0, earthResFixed: 0, fireResFixed: 0, waterResFixed: 0, airResFixed: 0,
    neutralResPercent: 0, earthResPercent: 0, fireResPercent: 0, waterResPercent: 0, airResPercent: 0,
    apRaw: 0, mpRaw: 0, rangeRaw: 0,
    neutralResPercentRaw: 0, earthResPercentRaw: 0, fireResPercentRaw: 0, waterResPercentRaw: 0, airResPercentRaw: 0,
    critChance: 0, critDamage: 0, critResistance: 0,
    meleeDamagePercent: 0, rangedDamagePercent: 0, spellDamagePercent: 0, weaponDamagePercent: 0, finalDamagePercent: 0, targetVulnerabilityPercent: 0,
    meleeResistPercent: 0, rangedResistPercent: 0,
    trapDamage: 0, trapPower: 0, pushbackDamage: 0, pushbackResist: 0, reflectedDamage: 0,
    heals: 0, initiative: 0, lock: 0, dodge: 0, prospecting: 100, summons: 1, pods: 0,
    apReduction: 0, mpReduction: 0, apParry: 0, mpParry: 0, mpSteal: 0,
    unknownStats: {},
    pointsBudget: 0,
    pointsSpent: 0,
  }
}

function applyEffect(block: StatBlock, effect: ItemEffect): void {
  const { stat, min, max } = effect
  // "AP Max." and the like are limits, not bonuses: computeStats reads them through effectCaps.
  if (IGNORED_STATS.has(stat) || stat in CAP_KEYS) return

  const value = (max !== 0 && max > min) ? max : min
  const key = STAT_MAP[stat]
  if (key !== undefined) {
    (block as unknown as Record<string, number>)[key] += value
  } else {
    block.unknownStats[stat] = (block.unknownStats[stat] ?? 0) + value
  }
}

function applyEffects(block: StatBlock, effects: ItemEffect[]): void {
  for (const e of effects) applyEffect(block, e)
}

/** Compute the active set bonuses for the given equipped items. */
function computeSetBonuses(items: BuildInput['items'], sets: BuildInput['sets']): ItemEffect[] {
  const bonusEffects: ItemEffect[] = []

  // Distinct items per set: the game counts a set piece once, so the same set
  // ring worn twice does not reach the next bonus tier.
  const equippedBySet = new Map<number, Set<number>>()
  for (const item of items) {
    if (item.set_id !== null) {
      if (!equippedBySet.has(item.set_id)) equippedBySet.set(item.set_id, new Set())
      equippedBySet.get(item.set_id)!.add(item.ankama_id)
    }
  }

  for (const [setId, pieces] of equippedBySet) {
    const count = pieces.size
    const setData = sets.find(s => s.ankama_id === setId)
    if (!setData) continue

    // Only apply the highest reached tier (tiers are not cumulative in Dofus 3)
    const tiers = Object.entries(setData.bonuses)
      .map(([k, v]) => ({ pieces: Number(k), effects: v }))
      .filter(t => t.pieces <= count)
      .sort((a, b) => b.pieces - a.pieces)

    if (tiers.length > 0) bonusEffects.push(...tiers[0].effects)
  }

  return bonusEffects
}

/** An item's effects that count toward the character's stats: a weapon's attack lines are not stat bonuses. */
export function itemStatEffects(item: Pick<EquippedItem, 'slot' | 'effects'>): ItemEffect[] {
  if (item.slot !== 'weapon') return item.effects
  return item.effects.filter(e =>
    e.effect_id != null
      ? !WEAPON_ATTACK_IDS.has(e.effect_id)
      : !WEAPON_ATTACK_STAT_NAMES.has(e.stat)
  )
}

/**
 * Compute the full aggregated StatBlock for a build.
 *
 * Pure function — no side effects, no React imports.
 */
export function computeStats(input: BuildInput): StatBlock {
  // Dofus 3.8+: a primordial set's tier-2 bonus duplicates its linked Dofus's
  // own stat when both are worn — subtract the overlap before aggregating.
  // Byte-identical to `input` before 3.8, since the gate stays closed.
  const effectiveInput = dracoforgeGateOpen() ? primordialStatsInput(input) : input

  const block = emptyStatBlock()

  // 1. Base AP/MP/Pods (+ Dofus 2: +1 AP bonus at level 100)
  block.ap   = BASE_AP + (effectiveInput.level >= 100 ? 1 : 0)
  block.mp   = BASE_MP
  block.pods = BASE_PODS

  // 2. Aggregate item effects (filter weapon attack ranges from weapon-slot items)
  const itemEffects = effectiveInput.items.flatMap(item => itemStatEffects(item))
  applyEffects(block, itemEffects)

  // 3. Aggregate set bonuses
  const setBonuses = computeSetBonuses(effectiveInput.items, effectiveInput.sets)
  applyEffects(block, setBonuses)

  // 3.5. Rune effects (magesmithy bonuses added per item slot)
  if (effectiveInput.runeEffects) {
    applyEffects(block, effectiveInput.runeEffects)
  }

  // 3.6. Generic "Damage" (all elements) adds to every elemental damage total —
  // it isn't its own displayable stat, it's a flat bonus that applies no
  // matter which element you're dealing damage with.
  block.neutralDamage += block.damage
  block.earthDamage   += block.damage
  block.fireDamage    += block.damage
  block.waterDamage   += block.damage
  block.airDamage     += block.damage

  // 4. Characteristic points (allocated + scrolls)
  const { allocated, scrolled } = effectiveInput
  block.vitality     += allocated.vitality     + (scrolled.vitality     ? SCROLL_BONUS : 0)
  block.wisdom       += allocated.wisdom       + (scrolled.wisdom       ? SCROLL_BONUS : 0)
  block.strength     += allocated.strength     + (scrolled.strength     ? SCROLL_BONUS : 0)
  block.intelligence += allocated.intelligence + (scrolled.intelligence ? SCROLL_BONUS : 0)
  block.chance       += allocated.chance       + (scrolled.chance       ? SCROLL_BONUS : 0)
  block.agility      += allocated.agility      + (scrolled.agility      ? SCROLL_BONUS : 0)

  // 5. Derived stats from characteristics (official Dofus 3 formulas)
  block.initiative   += block.strength + block.intelligence + block.chance + block.agility
  block.dodge        += Math.floor(block.agility / 10)
  block.lock         += Math.floor(block.agility / 10)
  block.apParry      += Math.floor(block.wisdom  / 10)
  block.mpParry      += Math.floor(block.wisdom  / 10)
  block.apReduction  += Math.floor(block.wisdom  / 10)
  block.mpReduction  += Math.floor(block.wisdom  / 10)
  block.pods         += block.strength * 5
  block.prospecting  += Math.floor(block.chance  / 10)

  // 6. Point budget accounting

  block.pointsBudget = statBudget(effectiveInput.level)
  block.pointsSpent  =
    pointCost('vitality',     allocated.vitality)     +
    pointCost('wisdom',       allocated.wisdom)       +
    pointCost('strength',     allocated.strength)     +
    pointCost('intelligence', allocated.intelligence) +
    pointCost('chance',       allocated.chance)       +
    pointCost('agility',      allocated.agility)

  // 7. HP (base + all vitality sources already summed in block.vitality)
  block.maxHp = baseHp(effectiveInput.level) + block.vitality

  // 8. Save raw values before caps (used for overcap display in StatsPanel)
  block.apRaw                = block.ap
  block.mpRaw                = block.mp
  block.rangeRaw             = block.range
  block.neutralResPercentRaw = block.neutralResPercent
  block.earthResPercentRaw   = block.earthResPercent
  block.fireResPercentRaw    = block.fireResPercent
  block.waterResPercentRaw   = block.waterResPercent
  block.airResPercentRaw     = block.airResPercent

  // 8b. Official game caps (Dofus 3 hard limits). From 3.8, the game adds
  // per-item/set "X Max." effects that can lower these below the defaults —
  // never summed, the lowest found wins. Identical to today's hardcoded
  // 12/6/6/6 before the gate opens, since no effect is ever read for it.
  const caps = dracoforgeGateOpen() ? effectCaps([...itemEffects, ...setBonuses, ...(effectiveInput.runeEffects ?? [])]) : DEFAULT_CAPS
  block.ap       = Math.min(caps.ap,      block.ap)
  block.mp       = Math.min(caps.mp,      block.mp)
  block.range    = Math.min(caps.range,   block.range)
  block.summons  = Math.min(caps.summons, block.summons)
  if (dracoforgeGateOpen()) block.caps = caps
  block.neutralResPercent = Math.min(50, block.neutralResPercent)
  block.earthResPercent   = Math.min(50, block.earthResPercent)
  block.fireResPercent    = Math.min(50, block.fireResPercent)
  block.waterResPercent   = Math.min(50, block.waterResPercent)
  block.airResPercent     = Math.min(50, block.airResPercent)

  return block
}
