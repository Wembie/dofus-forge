import { GAME_CLASSES } from '../data/classes.generated.ts'

export const DOFUS_CLASSES = GAME_CLASSES.map(row => row.id)

export type DofusClass = (typeof DOFUS_CLASSES)[number]
const CLASS_IDS: ReadonlySet<string> = new Set(DOFUS_CLASSES)

export function isDofusClass(value: unknown): value is DofusClass {
  return typeof value === 'string' && CLASS_IDS.has(value)
}

export const CHARACTERISTICS = [
  'vitality', 'wisdom', 'strength', 'intelligence', 'chance', 'agility',
] as const
export type Characteristic = (typeof CHARACTERISTICS)[number]

export type AllocatedCharacteristics = Record<Characteristic, number>
export type ScrolledCharacteristics  = Record<Characteristic, boolean>

export type ItemEffect = {
  stat:       string
  min:        number
  max:        number
  effect_id?: number
}

export type EquippedItem = {
  ankama_id: number
  effects:   ItemEffect[]
  set_id:    number | null
  slot:      string
}

export type SetData = {
  ankama_id: number
  items:     number[]
  bonuses:   Record<number, ItemEffect[]>
}

export type BuildInput = {
  class:        DofusClass
  level:        number
  allocated:    AllocatedCharacteristics
  scrolled:     ScrolledCharacteristics
  items:        EquippedItem[]
  sets:         SetData[]
  runeEffects?: ItemEffect[]
}

/** PA/PM/Alcance/Invocaciones hard caps — the lowest found across equipment and active set bonuses. */
export type StatCaps = { ap: number; mp: number; range: number; summons: number }

export type StatBlock = {
  // AP/MP/Range
  ap:    number
  mp:    number
  range: number

  // Characteristics (total: gear + alloc + scrolls)
  vitality:     number
  wisdom:       number
  strength:     number
  intelligence: number
  chance:       number
  agility:      number

  // HP
  maxHp: number

  // Power (% bonus to all elemental dmg — tracked separately from elemental dmg)
  power: number

  // Elemental damage (flat bonus)
  damage:        number  // generic (all elements)
  neutralDamage: number
  earthDamage:   number
  fireDamage:    number
  waterDamage:   number
  airDamage:     number

  // Steal (dmg + heal) by element
  neutralSteal: number
  earthSteal:   number
  fireSteal:    number
  waterSteal:   number
  airSteal:     number
  bestElemSteal: number
  bestElemDamage: number

  // Resistances (flat)
  neutralResFixed: number
  earthResFixed:   number
  fireResFixed:    number
  waterResFixed:   number
  airResFixed:     number

  // Resistances (%)
  neutralResPercent: number
  earthResPercent:   number
  fireResPercent:    number
  waterResPercent:   number
  airResPercent:     number

  // Pre-cap raw values — for overcap display (actual game caps applied to the fields above)
  apRaw:                number
  mpRaw:                number
  rangeRaw:             number
  neutralResPercentRaw: number
  earthResPercentRaw:   number
  fireResPercentRaw:    number
  waterResPercentRaw:   number
  airResPercentRaw:     number

  // Crit
  critChance:     number
  critDamage:     number
  critResistance: number

  // Damage modifiers (%)
  meleeDamagePercent:  number
  rangedDamagePercent: number
  spellDamagePercent:  number
  weaponDamagePercent: number
  /** % final damage — only from combat passives (Dofus, legendaries…), never from gear stats. */
  finalDamagePercent:  number
  /** % more damage the targets suffer (Thanatena, Scissors of Destiny) — its own multiplier, after final damage. */
  targetVulnerabilityPercent: number
  meleeResistPercent:  number
  rangedResistPercent: number

  // Special damage
  trapDamage:       number
  trapPower:        number
  pushbackDamage:   number
  pushbackResist:   number
  reflectedDamage:  number

  // Utility
  heals:       number
  initiative:  number
  lock:        number
  dodge:       number
  prospecting: number
  summons:     number
  pods:        number

  // AP/MP mechanics
  apReduction: number
  mpReduction: number
  apParry:     number
  mpParry:     number
  mpSteal:     number

  // Misc
  unknownStats: Record<string, number>

  // Budget info (read-only, derived)
  pointsBudget: number
  pointsSpent:  number

  /** PA/PM/Alcance/Invocaciones caps applied to this build (Dofus 3.8+ only — absent before). */
  caps?: StatCaps
}
