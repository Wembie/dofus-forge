import type { AppEffect, AppItem } from '@/data/loaders.ts'
import type { AppSpell, AppSpellLevel } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { WEAPON_ATTACK_STAT, type AttackTransform } from '@/engine/statMap.ts'
import { castLevel } from '@/features/spells/itemSpellModifiers.ts'
import { spellMods, weaponMods } from '@/features/spells/spellCalc.ts'
import { attackElement, calcDamage, type DamageMods, type ElemKey, type TargetResistances } from '@/features/spells/spellDamage.ts'
import { isDamageLine, weaponAttackEffects } from '@/features/spells/weaponRows.ts'
import { spellHits, type DamageSpell, type Line } from './forgeDamage.ts'
import type { DamageHit } from './types.ts'

// A combo is one turn's casts in order. What a cast leaves for the later ones:
// - a spell whose damage rises after each cast of its own (Frozen Arrow) stacks
//   its base-damage bonus on its later casts, up to the game's limit;
// - a charge the game builds over turns or from outside triggers (Punitive Arrow's
//   turns, Tumult's enemies, Pitfall's traps) is not reached by casting: the caller
//   states the charges held with `charges`;
// - Weapon Skill adds its Power to every later weapon hit;
// - `grants` lets the caller add a buff only described in text (Iop's Power).

/** Stat changes a cast leaves on the caster for the rest of the combo. */
export type ComboGrants = {
  power?: number
  /** Power on weapon hits only (Weapon Skill). */
  weaponPower?: number
  /** Flat Damage on every element. */
  damage?: number
  spellDamagePercent?: number
  weaponDamagePercent?: number
  finalDamagePercent?: number
  meleeDamagePercent?: number
  rangedDamagePercent?: number
  critChance?: number
}

/** A spell or weapon hit the combo can cast, with what the combo reads from it. */
export type ComboSpell = DamageSpell & {
  /** Set on a weapon hit: its crit lines already hold the weapon's crit bonus. */
  weapon?: { itemId: number; critBonus: number }
  /** Power this cast adds to the later weapon hits. */
  weaponPower?: number
  /** What this cast leaves on the caster for the later casts (a class buff read from its text). */
  grants?: ComboGrants
}

export type ComboCast = {
  spell: DamageSpell
  times: number
  /** Charges held before the first of these casts (a charge built over turns or by triggers). */
  charges?: number
  /** A buff the caller knows this cast gives, applied once from the next cast on. */
  grants?: ComboGrants
}
/** Something the simulator could not count: an i18n key and its values. */
export type ComboNote = { key: string; values: Record<string, string | number> }
export type ComboResult = { total: number; perCast: { spellId: number; damage: number }[]; notes: ComboNote[] }

// Spells whose damage rises after each of their own casts, whatever the target: read
// from their descriptions, which the spell data does not hold as a trigger.
const STACKS_PER_CAST = new Set([
  13146, // Pygmachia
  13156, // Fit of Rage
  23263, // Fire Lance
  32435, // Frozen Arrow
  32436, // Immobilising Arrow
])
export const WEAPON_SKILL_ID = 3506
const WEAPON_SKILL = WEAPON_SKILL_ID

/** The grade a damage spell was read from: the one matching its cast cost and range. */
function levelOf(s: DamageSpell): AppSpellLevel | undefined {
  const same = s.spell.levels.filter(l => l.ap === s.ap && l.maxRange === s.maxRange)
  return same.at(-1) ?? s.spell.levels.at(-1)
}

/** `explicit`: the game lists each charge level's bonus (Punitive Arrow), else one bonus per charge. */
type Charge = { tiers: number[]; explicit: boolean; perCast: boolean; per: number; cap: number }

function chargeOf(s: DamageSpell): Charge | null {
  const charged = s.extras.find(x => x.kind === 'charged')
  if (!charged || charged.kind !== 'charged' || !charged.bonuses.length) return null
  const own = (levelOf(s)?.effects ?? []).filter(e => e.kind === 'spell_buff' && e.spellId === s.spell.id)
  const explicit = own.some(e => (e.stack ?? 0) >= 1)
  const maxStack = own.find(e => e.maxStack != null)?.maxStack
  const perCast = !explicit && STACKS_PER_CAST.has(s.spell.id)
  // Within one turn a per-cast stack is bounded by the game's limit, else by the casts allowed.
  const cap = explicit ? charged.bonuses.length : maxStack ?? (perCast && s.maxPerTurn > 0 ? s.maxPerTurn - 1 : Infinity)
  return { tiers: charged.bonuses, explicit, perCast, per: charged.bonuses[0], cap }
}

function chargeBonus(c: Charge, charges: number): number {
  const n = Math.min(Math.max(0, charges), c.cap)
  if (n <= 0) return 0
  return c.explicit ? c.tiers[n - 1] : c.per * n
}

const isWeapon = (s: DamageSpell): s is ComboSpell & { weapon: NonNullable<ComboSpell['weapon']> } => (s as ComboSpell).weapon != null

/** A cast's average hit: spellHits' own sums, with a charge bonus on every line's base and extra power. */
function castAverage(s: DamageSpell, stats: StatBlock, hit: DamageHit, bonus: number, power: number, resistances?: TargetResistances): number {
  const weapon = isWeapon(s)
  if (!weapon && bonus === 0 && power === 0) return spellHits(s, stats, hit, resistances).average
  const mods: DamageMods = { ...(weapon ? weaponMods(stats, s.maxRange) : spellMods(stats, s.maxRange)), power, resistances }
  const sum = (lines: Line[], flat: number): [number, number] => [
    Math.round(lines.reduce((t, l) => t + l.share * calcDamage(l.min + bonus, attackElement(l, stats), stats, mods, flat), 0)),
    Math.round(lines.reduce((t, l) => t + l.share * calcDamage(l.max + bonus, attackElement(l, stats), stats, mods, flat), 0)),
  ]
  const normal = sum(s.normal, 0)
  const crit = s.crit.length ? sum(s.crit, stats.critDamage) : null
  const critPct = crit ? Math.max(0, Math.min(100, s.critChance + stats.critChance)) : 0
  const mid = (r: [number, number]) => (r[0] + r[1]) / 2
  const p = hit === 'normal' || !crit ? 0 : hit === 'crit' ? 1 : critPct / 100
  return mid(normal) * (1 - p) + (crit ? mid(crit) : 0) * p
}

function applyGrants(stats: StatBlock, g: ComboGrants): StatBlock {
  const flat = g.damage ?? 0
  return {
    ...stats,
    power: stats.power + (g.power ?? 0),
    neutralDamage: stats.neutralDamage + flat,
    earthDamage: stats.earthDamage + flat,
    fireDamage: stats.fireDamage + flat,
    waterDamage: stats.waterDamage + flat,
    airDamage: stats.airDamage + flat,
    spellDamagePercent: stats.spellDamagePercent + (g.spellDamagePercent ?? 0),
    weaponDamagePercent: stats.weaponDamagePercent + (g.weaponDamagePercent ?? 0),
    finalDamagePercent: (stats.finalDamagePercent ?? 0) + (g.finalDamagePercent ?? 0),
    meleeDamagePercent: stats.meleeDamagePercent + (g.meleeDamagePercent ?? 0),
    rangedDamagePercent: stats.rangedDamagePercent + (g.rangedDamagePercent ?? 0),
    critChance: stats.critChance + (g.critChance ?? 0),
  }
}

const TEXT_BUFF = /power|damage|critical|potencia|daño|dano|poder|puissance|dommage|crít|critique/i

/** Total damage of casts in this order, with what each cast changes for the later ones. */
export function comboDamage(casts: ComboCast[], stats: StatBlock, hit: DamageHit, rules: { buffs?: boolean; resistances?: TargetResistances } = {}): ComboResult {
  if (rules.buffs === false) {
    const perCast = casts.map(({ spell, times }) => ({
      spellId: spell.spell.id, damage: times * castAverage(spell, stats, hit, 0, 0, rules.resistances),
    }))
    return { total: perCast.reduce((sum, c) => sum + c.damage, 0), perCast, notes: [] }
  }
  const notes = new Map<string, ComboNote>()
  const note = (key: string, values: ComboNote['values']) => notes.set(key + JSON.stringify(values), { key, values })
  const castCount = new Map<number, number>()
  let current = stats
  let weaponPower = 0
  let total = 0
  const perCast: ComboResult['perCast'] = []

  for (const cast of casts) {
    const s = cast.spell
    const id = s.spell.id
    const weapon = isWeapon(s)
    const charge = weapon ? null : chargeOf(s)
    if (charge && !charge.perCast && cast.charges == null) note('fg_combo_note_uncharged', { spell: s.spell.name })
    if (!weapon) {
      for (const e of levelOf(s)?.effects ?? []) {
        if (e.kind === 'spell_buff' && e.spellId !== id) note('fg_combo_note_trigger', { spell: s.spell.name })
      }
    }
    const granted = (s as ComboSpell).weaponPower ?? 0
    const grants = cast.grants ?? (s as ComboSpell).grants
    if (!weapon && !granted && !grants) {
      for (const b of levelOf(s)?.buffs ?? []) if (TEXT_BUFF.test(b)) note('fg_combo_note_text_buff', { spell: s.spell.name, buff: b })
    }

    let damage = 0
    const before = castCount.get(id) ?? 0
    for (let i = 0; i < cast.times; i++) {
      const stacks = (cast.charges ?? 0) + (charge?.perCast ? before + i : 0)
      const bonus = charge ? chargeBonus(charge, stacks) : 0
      damage += castAverage(s, current, hit, bonus, weapon ? weaponPower : 0, rules.resistances)
      if (i === 0) {
        if (granted) weaponPower = Math.max(weaponPower, granted)
        if (grants) {
          current = applyGrants(current, grants)
          weaponPower += grants.weaponPower ?? 0
        }
      }
    }
    const count = before + cast.times
    castCount.set(id, count)
    if (s.maxPerTurn > 0 && count > s.maxPerTurn) note('fg_combo_note_over_turn', { spell: s.spell.name, count, max: s.maxPerTurn })
    if (granted && id === WEAPON_SKILL) note('fg_combo_note_weapon_skill_crit', { spell: s.spell.name, power: granted })
    perCast.push({ spellId: id, damage })
    total += damage
  }
  return { total, perCast, notes: [...notes.values()] }
}

/** A spell that deals no damage itself but buffs the later casts (Weapon Skill); null when locked or it buffs nothing the combo reads. */
export function buffSpell(spell: AppSpell, level: number, itemEffects: AppEffect[] = []): ComboSpell | null {
  const lvl = castLevel(spell, level, itemEffects)
  if (!lvl) return null
  const line = (lvl.buffs ?? []).find(b => /power \(weapons\)/i.test(b)) ?? (spell.id === WEAPON_SKILL ? lvl.buffs?.[0] : undefined)
  const weaponPower = Number(line?.match(/\d+/)?.[0] ?? 0)
  if (!weaponPower) return null
  return {
    spell, elements: [], ap: lvl.ap, maxPerTurn: lvl.maxPerTurn, critChance: 0, minRange: lvl.minRange, maxRange: lvl.maxRange,
    normal: [], crit: [], source: 'direct', extras: [], weaponPower,
  }
}

/** A weapon hit as a castable spell: its damage lines, crit lines with the crit bonus on the base, % Weapon Damage. */
export function weaponDamageSpell(item: AppItem, transform: AttackTransform | null = null): ComboSpell | null {
  const lines = weaponAttackEffects(item, transform).filter(isDamageLine).map((e): Line => {
    const best = e.stat.startsWith('best-element')
    return { element: best ? 'neutral' : WEAPON_ATTACK_STAT[e.stat], ...(best ? { best: 'best' as const } : {}), min: e.min, max: e.max > 0 ? e.max : e.min, share: 1 }
  })
  if (!lines.length) return null
  const critBonus = item.crit_bonus ?? 0
  const critChance = item.crit_chance ?? 0
  const spell: AppSpell = { id: item.ankama_id, name: item.name, element: 'neutral', is_variant: false, image_url: item.image_url, levels: [] }
  return {
    spell,
    elements: [...new Set(lines.flatMap((l): ElemKey[] => (l.best ? ['earth', 'fire', 'water', 'air'] : [l.element])))],
    ap: item.ap_cost ?? 0,
    maxPerTurn: item.max_per_turn ?? 0,
    critChance,
    minRange: item.min_range ?? 0,
    maxRange: item.max_range ?? 0,
    normal: lines,
    crit: critChance > 0 ? lines.map(l => ({ ...l, min: l.min + critBonus, max: l.max + critBonus })) : [],
    source: 'direct',
    extras: [],
    weapon: { itemId: item.ankama_id, critBonus },
  }
}
