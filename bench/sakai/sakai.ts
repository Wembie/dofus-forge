// Reads the Sakaï benchmark file and maps its French names onto the site's
// data: classes, spells (ids), items (ids, with slots) and Dracorunes.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SlotId } from '@/engine/slots.ts'
import { CHARACTERISTICS, type AllocatedCharacteristics, type DofusClass, type ScrolledCharacteristics, type StatBlock } from '@/engine/types.ts'
import { buildStats } from '@/engine/buildStats.ts'
import { PRIMORDIAL_DOFUS } from '@/engine/primordial.ts'
import type { Dracorune, DracoruneMap } from '@/engine/dracorunes.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import type { AppSpell } from '@/data/spellLoaders.ts'
import { damageSpells, spellHits, type DamageSpell } from '@/features/optimizer/forgeDamage.ts'

export const SAKAI_DIR = import.meta.dirname
const ROOT = join(SAKAI_DIR, '../..')

export type MinKey = 'actionPoints' | 'movementPoints' | 'range' | 'criticalHit' | 'vitality' | 'tackleBlock' | 'tackleEvade'
  | 'earthElementResistPercent' | 'fireElementResistPercent' | 'waterElementResistPercent' | 'airElementResistPercent'

export type Problem = {
  class: string
  element: string
  level: string
  dracorunes: boolean
  spells: [string, number][]
  range: boolean
  min: Partial<Record<MinKey, number>>
  optimum: number
  gear: ([string] | [string, string])[]
  points: Record<string, number>
  results: Record<string, { optimal: boolean; seconds?: number; percent?: number; own?: boolean }>
}

export function readProblems(): Problem[] {
  return (JSON.parse(readFileSync(join(SAKAI_DIR, 'sakai-benchmark-2026-12-31.json'), 'utf8')) as { problems: Problem[] }).problems
}

export const CLASS_OF: Record<string, DofusClass> = {
  Iop: 'iop', 'Crâ': 'cra', Eniripsa: 'eniripsa', Enutrof: 'enutrof', Sacrieur: 'sacrier', 'Féca': 'feca', Sram: 'sram',
} as Record<string, DofusClass>

const CHAR_OF: Record<string, keyof AllocatedCharacteristics> = {
  Force: 'strength', Intelligence: 'intelligence', Chance: 'chance', 'Agilité': 'agility', 'Vitalité': 'vitality', Sagesse: 'wisdom',
}
const ELEMENT_OF: Record<string, 'earth' | 'fire' | 'water' | 'air'> = { terre: 'earth', feu: 'fire', eau: 'water', air: 'air' }
const RUNE_ELEMENT: Record<string, 'earth' | 'fire' | 'water' | 'air'> = { Ocre: 'earth', Pourpre: 'fire', Turquoise: 'water', 'Émeraude': 'air' }

const json = <T>(path: string) => JSON.parse(readFileSync(join(ROOT, path), 'utf8')) as T

/** The site's current game data (English names, the ids every language shares), and the French names. */
export function loadData() {
  const equipment = json<AppItem[]>('public/data/en/equipment.json')
  const sets = json<AppSet[]>('public/data/en/sets.json')
  const frItems = new Map<string, AppItem[]>()
  for (const it of json<AppItem[]>('public/data/fr/equipment.json')) frItems.set(it.name, [...(frItems.get(it.name) ?? []), it])
  const byId = new Map(equipment.map(i => [i.ankama_id, i]))
  const spells = (cls: DofusClass) => json<{ spells: AppSpell[] }>(`public/data/en/spells/${cls}.json`).spells
  const frSpells = (cls: DofusClass) => json<{ spells: AppSpell[] }>(`public/data/fr/spells/${cls}.json`).spells
  return { equipment, sets, frItems, byId, spells, frSpells }
}
export type Data = ReturnType<typeof loadData>

/** "Dracorune Ivoire, air vers eau" -> the site's Dracorune. */
export function parseRune(text: string): Dracorune {
  const m = /^Dracorune (\S+), (\S+) vers (\S+)$/.exec(text)
  if (!m) throw new Error(`unknown Dracorune: ${text}`)
  const [, colour, from, to] = m
  const f = ELEMENT_OF[from], t = ELEMENT_OF[to]
  if (!f || !t) throw new Error(`unknown elements: ${text}`)
  if (colour === 'Ivoire') return { kind: 'ivory', from: f, to: t } as Dracorune
  if (!RUNE_ELEMENT[colour]) throw new Error(`unknown Dracorune colour: ${text}`)
  return { kind: 'element', from: f, to: t } as Dracorune
}

const SLOT_FOR: Record<string, SlotId[]> = {
  hat: ['hat'], cape: ['cape'], amulet: ['amulet'], ring: ['ring1', 'ring2'], belt: ['belt'], boots: ['boots'],
  weapon: ['weapon'], shield: ['shield'], pet: ['companion'], other: ['companion'],
  dofus: ['dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6'],
}

/** A problem's optimum gear as a build: items in their slots, Dracorunes, characteristics. */
export function optimumBuild(p: Problem, data: Data) {
  const equipped: Partial<Record<SlotId, number>> = {}
  const dracorunes: DracoruneMap = {}
  for (const [name, rune] of p.gear) {
    const found = (data.frItems.get(name) ?? []).filter(i => data.byId.has(i.ankama_id))
    if (!found.length) throw new Error(`item not found: ${name}`)
    const item = found.sort((a, b) => b.level - a.level)[0]
    const slot = (SLOT_FOR[item.slot] ?? []).find(s => equipped[s] == null)
    if (!slot) throw new Error(`no free slot for ${name} (${item.slot})`)
    equipped[slot] = item.ankama_id
    if (rune) dracorunes[slot] = { itemId: item.ankama_id, rune: parseRune(rune) }
  }
  const allocated = Object.fromEntries(CHARACTERISTICS.map(c => [c, 0])) as AllocatedCharacteristics
  for (const [name, value] of Object.entries(p.points)) {
    const c = CHAR_OF[name]
    if (!c) throw new Error(`unknown characteristic: ${name}`)
    allocated[c] = value
  }
  return { equipped, dracorunes, allocated }
}

export const SCROLLED = Object.fromEntries(CHARACTERISTICS.map(c => [c, true])) as ScrolledCharacteristics

/** The benchmark's rules: level 200, every scroll, 1 AP and 1 MP exo (they do not change damage). */
export function optimumStats(p: Problem, data: Data): StatBlock {
  const b = optimumBuild(p, data)
  const stats = buildStats(CLASS_OF[p.class], 200, b.allocated, SCROLLED, b.equipped, data.equipment, data.sets, {}, b.dracorunes)
  if (!stats) throw new Error('no stats')
  return stats
}

/**
 * The combo's spells with their casts, the range the search states (not the
 * spell's own): ranged as a 5-range spell, melee as a 1-range one.
 */
export function comboSpells(p: Problem, data: Data): { spell: DamageSpell; casts: number }[] {
  const cls = CLASS_OF[p.class]
  const all = damageSpells(data.spells(cls), 200)
  const fr = data.frSpells(cls)
  return p.spells.map(([name, casts]) => {
    const ids = fr.filter(s => s.name === name).map(s => s.id)
    const spell = all.find(s => ids.includes(s.spell.id))
    if (!spell) throw new Error(`${p.class}: spell not found: ${name}`)
    return { spell: { ...spell, maxRange: p.range ? 5 : 1 }, casts }
  })
}

/** The combo's expected damage with these stats: the sum of the casts. */
export function comboDamage(combo: { spell: DamageSpell; casts: number }[], stats: StatBlock): number {
  return combo.reduce((t, c) => t + c.casts * spellHits(c.spell, stats, 'expected').average, 0)
}

/**
 * Runs `f` with Sakaï's rule for primordial sets: the set bonus and its linked
 * Dofus both count in full (Dofus Forge subtracts the overlap).
 */
export function sakaiRule<T>(f: () => T): T {
  const links = PRIMORDIAL_DOFUS as Record<number, number>
  const saved = { ...links }
  for (const k of Object.keys(links)) delete links[Number(k)]
  try {
    return f()
  } finally {
    Object.assign(links, saved)
  }
}
