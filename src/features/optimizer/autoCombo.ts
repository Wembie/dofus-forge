import type { StatBlock } from '@/engine/types.ts'
import { rangeKind } from '@/features/spells/spellCalc.ts'
import { attackElement, type ElemKey } from '@/features/spells/spellDamage.ts'
import type { ComboGrants, ComboSpell } from './comboSim.ts'
import { petFinalDamage } from './forgePassives.ts'
import type { DamageSpell, WireEntry } from './forgeDamage.ts'
import type { Rotation } from './rotation.ts'
import type { BuildResult } from './types.ts'

// Automatic combo: the Forger forges with the spells the build plays, works out the
// turn's best rotation (boosts included) with the best piece's stats and AP, forges
// again scoring that rotation, and repeats until the rotation stops changing or
// AUTO_PASSES passes ran. The pass whose rotation deals the most is kept.

export const AUTO_PASSES = 3

/** A forged piece's stats with its pet bonus's % final damage, which the engine's sheet leaves out. */
export function forgedSheet(result: BuildResult): StatBlock {
  const extra = petFinalDamage(result.petBonus)
  return extra ? { ...result.stats, finalDamagePercent: (result.stats.finalDamagePercent ?? 0) + extra } : result.stats
}

/** The casts of a rotation in order, as one key: the loop stops when it repeats. */
export const rotationKey = (r: Rotation) => r.casts.map(c => `${c.spell.spell.id}x${c.times}`).join('-')

const CHAR_OF: Record<ElemKey, 'strength' | 'intelligence' | 'chance' | 'agility'> = {
  neutral: 'strength', earth: 'strength', fire: 'intelligence', water: 'chance', air: 'agility',
}

type Held = Required<Omit<ComboGrants, 'weaponPower'>>
const NONE: Held = {
  power: 0, damage: 0, spellDamagePercent: 0, weaponDamagePercent: 0, finalDamagePercent: 0,
  meleeDamagePercent: 0, rangedDamagePercent: 0, critChance: 0,
}

/** (100 + characteristic + power) of a hit's lines, averaged by their share. */
function scaling(s: DamageSpell, stats: StatBlock, power: number): number {
  const shares = s.normal.reduce((t, l) => t + l.share, 0)
  if (shares <= 0) return 100
  return s.normal.reduce((t, l) => t + l.share * (100 + Math.max(0, stats[CHAR_OF[attackElement(l, stats)]]) + stats.power + power), 0) / shares
}

const ratio = (had: number, added: number) => (100 + had + added) / (100 + had)

/**
 * A % damage buff has no wire field: it is sent as the Power that raises the hit by as
 * much with these stats (exact for the base, close enough to rank pieces).
 */
function percentAsPower(s: DamageSpell, stats: StatBlock, held: Held, scale: number): number {
  const weapon = (s as ComboSpell).weapon != null
  let m = weapon ? ratio(stats.weaponDamagePercent, held.weaponDamagePercent) : ratio(stats.spellDamagePercent, held.spellDamagePercent)
  m *= ratio(stats.finalDamagePercent ?? 0, held.finalDamagePercent)
  const range = rangeKind(s.maxRange)
  if (range === 'melee') m *= ratio(stats.meleeDamagePercent, held.meleeDamagePercent)
  else if (range === 'ranged') m *= ratio(stats.rangedDamagePercent, held.rangedDamagePercent)
  return (m - 1) * scale
}

/**
 * A rotation as the engine's weighted entries: each hit weighs its casts and carries
 * what the buffs cast before it add (as comboDamage applies them, from the cast after
 * the buff on). Power → `power`; flat Damage → `flat`, brought back to base damage with
 * these stats; % damage → its Power equivalent; critical chance → `critChance`; Weapon
 * Skill's Power → `power` on the weapon hits after it. Buffs that deal nothing send no
 * entry of their own.
 */
export function rotationEntries(rotation: Rotation, stats: StatBlock, buffs = true): WireEntry[] {
  const entries: WireEntry[] = []
  const held: Held = { ...NONE }
  let weaponPower = 0
  for (const cast of rotation.casts) {
    const s = cast.spell as ComboSpell
    if (!buffs) {
      if (s.normal.length) entries.push({ spell: s, weight: cast.times, ...(s.weapon ? { weapon: true } : {}) })
      continue
    }
    const grants = s.grants
    const gives = grants != null || (s.weaponPower ?? 0) > 0
    const emit = (times: number) => {
      if (times <= 0 || !s.normal.length) return
      const weapon = s.weapon != null
      const power = held.power + (weapon ? weaponPower : 0)
      const scale = scaling(s, stats, power)
      const boost = Math.round(power + percentAsPower(s, stats, held, scale))
      const flat = held.damage ? Math.round((held.damage / (scale / 100)) * 100) / 100 : 0
      entries.push({
        spell: s,
        weight: times,
        ...(weapon ? { weapon: true } : {}),
        ...(boost ? { power: boost } : {}),
        ...(flat ? { flat } : {}),
        ...(held.critChance ? { critChance: held.critChance } : {}),
      })
    }
    // The buff counts from its next cast: a hit that also buffs hits once without it.
    emit(gives ? 1 : cast.times)
    if (grants) for (const k of Object.keys(NONE) as (keyof Held)[]) held[k] += grants[k] ?? 0
    if (grants?.weaponPower) weaponPower += grants.weaponPower
    if (s.weaponPower) weaponPower = Math.max(weaponPower, s.weaponPower)
    if (gives) emit(cast.times - 1)
  }
  return entries
}

export type AutoPass = { results: BuildResult[]; rotation: Rotation | null }
/** `pass`: the pass that just ran (1-based); `passes`: every pass so far, in order. */
export type AutoRun = { pass: number; passes: AutoPass[] }
export type AutoStep =
  | { done: false; run: AutoRun; rotation: Rotation }
  | { done: true; run: AutoRun; best: AutoPass }

/** The pass to keep: its best piece meets the minimums, then its rotation deals the most; the earlier on a tie. */
export function bestPass(passes: AutoPass[]): AutoPass {
  const rank = (p: AutoPass) => [p.results[0]?.meetsRequired ? 1 : 0, p.rotation?.total ?? -Infinity]
  return passes.reduce((best, p) => {
    const [a, b] = [rank(p), rank(best)]
    return a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]) ? p : best
  })
}

/**
 * After a pass: the rotation its best piece plays, and whether to forge again with it.
 * Stops when the rotation is the one this pass was forged with, when there is none,
 * or after `max` passes.
 */
export function autoStep(run: AutoRun, results: BuildResult[], rotate: (best: BuildResult) => Rotation | null, max = AUTO_PASSES): AutoStep {
  const rotation = results[0] ? rotate(results[0]) : null
  const forgedWith = run.passes.at(-1)?.rotation ?? null
  const passes = [...run.passes, { results, rotation }]
  const stable = rotation == null || (forgedWith != null && rotationKey(forgedWith) === rotationKey(rotation))
  if (stable || run.pass >= max) return { done: true, run: { pass: run.pass, passes }, best: bestPass(passes) }
  return { done: false, run: { pass: run.pass + 1, passes }, rotation }
}
