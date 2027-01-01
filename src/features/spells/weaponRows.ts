// Weapon attack-line selection and damage rows, shared by WeaponCard
// (SpellsPanel.tsx) and the PvP arena (pvp/simulate.ts).
import type { AppEffect, AppItem } from '@/data/loaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { IS_STEAL, WEAPON_ATTACK_IDS, WEAPON_ATTACK_STAT, transformAttackLine, type AttackTransform } from '@/engine/statMap.ts'
import { bestElement, calcDamage, type DamageMods } from './spellDamage.ts'

export type WeaponElem = (typeof WEAPON_ATTACK_STAT)[string]

const BEST_ELEMENT_STATS = new Set(['best-element damage', 'best-element steal'])

export type WeaponRow = {
  elem:  WeaponElem | null  // null = best-element line without stats to resolve it
  best:  boolean
  steal: boolean
  /** Weapon roll before any bonus (the crit roll adds the weapon's crit bonus). */
  baseLow: number; baseHigh: number
  low: number; high: number; critLow: number; critHigh: number
}

const MOVE_IDS = new Set([225, 255, 258])

/** Attack lines of a weapon (push, pull and advance excluded), with an optional Neutral → element transform applied. */
export function weaponAttackEffects(
  weapon:    AppItem,
  transform: AttackTransform | null,
): AppEffect[] {
  // Use effect_id when available (same as tooltip) to exclude passive +AirDmg bonuses
  // that share the same stat name as weapon attack effects (e.g. id=47 passive vs id=189 attack).
  const base = weapon.effects.filter(e =>
    e.effect_id != null
      ? WEAPON_ATTACK_IDS.has(e.effect_id) && !MOVE_IDS.has(e.effect_id)
      : Object.prototype.hasOwnProperty.call(WEAPON_ATTACK_STAT, e.stat),
  )
  return base.map(e => transformAttackLine(e, transform))
}

/** True for attack lines that deal elemental damage (AP and MP removal, heals, etc. are not). */
export function isDamageLine(e: AppEffect): boolean {
  return Object.prototype.hasOwnProperty.call(WEAPON_ATTACK_STAT, e.stat) || BEST_ELEMENT_STATS.has(e.stat)
}

export function weaponDamageRows(
  effects:  AppEffect[],
  stats:    StatBlock | null,
  critBon:  number,
  normalMods: DamageMods,
  critMods:   DamageMods,
): WeaponRow[] {
  return effects.filter(isDamageLine).map(e => {
    const best = BEST_ELEMENT_STATS.has(e.stat)
    const elem = best ? (stats ? bestElement(stats) : null) : WEAPON_ATTACK_STAT[e.stat]!
    const baseMax = e.max > 0 ? e.max : e.min
    if (!stats || !elem) {
      return { elem, best, steal: IS_STEAL(e.stat), baseLow: e.min, baseHigh: baseMax, low: e.min, high: baseMax, critLow: e.min, critHigh: baseMax }
    }
    return {
      elem, best, steal: IS_STEAL(e.stat), baseLow: e.min, baseHigh: baseMax,
      low:  calcDamage(e.min,   elem, stats, normalMods),
      high: calcDamage(baseMax, elem, stats, normalMods),
      // crit_bonus is an additional base damage amplified by the mastery formula (not flat)
      critLow:  calcDamage(e.min   + critBon, elem, stats, critMods, stats.critDamage),
      critHigh: calcDamage(baseMax + critBon, elem, stats, critMods, stats.critDamage),
    }
  })
}
