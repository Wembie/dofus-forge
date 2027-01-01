import type { ItemEffect } from './types.ts'

// An item takes one transcendence rune, on top of its normal runes. It lives
// in the slot's rune map under this prefix, so builds saved and shared
// before keep working unchanged.
export const EXOTIC_PREFIX = 'exo:'

export type RuneMapLike = Record<string, number> | undefined

export const isExoticKey = (key: string) => key.startsWith(EXOTIC_PREFIX)
export const runeStat = (key: string) => (isExoticKey(key) ? key.slice(EXOTIC_PREFIX.length) : key)
export const exoticKey = (stat: string) => EXOTIC_PREFIX + stat

export type Exotic = { key: string; stat: string; value: number }

const EXO_RUNE_STAT = { ap: 'AP', mp: 'MP', range: 'Range', summons: 'Summons' } as const

/**
 * The rune map a Forge result puts on one slot: its exo (one AP, MP, Range or Summons
 * rune) and its rune choice. A pro exo is made with regular runes, so it joins
 * the item's normal forgemagie; anything else is the transcendence rune.
 */
export function forgeSlotRunes(
  exo: keyof typeof EXO_RUNE_STAT | undefined,
  rune: { stat: string; value: number; exotic?: boolean } | undefined,
): Record<string, number> {
  const runes: Record<string, number> = {}
  if (exo) runes[EXO_RUNE_STAT[exo]] = 1
  if (rune) runes[rune.exotic ? rune.stat : exoticKey(rune.stat)] = rune.value
  return runes
}

/** The slot's transcendence rune, if any. */
export function exoticOf(runes: RuneMapLike): Exotic | null {
  for (const [key, value] of Object.entries(runes ?? {})) {
    if (value > 0 && isExoticKey(key)) return { key, stat: runeStat(key), value }
  }
  return null
}

/** Rune map without its transcendence rune. */
export function withoutExotic(runes: RuneMapLike): Record<string, number> {
  return Object.fromEntries(Object.entries(runes ?? {}).filter(([k]) => !isExoticKey(k)))
}

/** Plain stat → value: a transcendence and a normal rune on one stat add up. */
export function flattenRunes(runes: RuneMapLike): Record<string, number> {
  const out = new Map<string, number>()
  for (const [key, value] of Object.entries(runes ?? {})) {
    if (value > 0) { const stat = runeStat(key); out.set(stat, (out.get(stat) ?? 0) + value) }
  }
  return Object.fromEntries(out)
}

// Client 3.8.4.9: "It is not possible to accumulate bonuses obtained by
// smithmagic of higher than 1 AP, 1 MP and 1 Range".
const ONE_PER_CHARACTER = new Set(['AP', 'MP', 'Range'])

type SlotRunes = Record<string, RuneMapLike>

/**
 * The runes that count on a character, by slot: a second AP, MP or Range one
 * adds nothing in the game. The player's own runes are never touched; pass
 * the result on before anything folds a slot's runes into its item. Slots
 * without an item are left out.
 */
export function countedRunes(runes: SlotRunes | undefined, hasItem: (slot: string) => boolean): Record<string, Record<string, number>> {
  const taken = new Set<string>()
  const out: Record<string, Record<string, number>> = {}
  for (const [slot, map] of Object.entries(runes ?? {})) {
    if (!map || !hasItem(slot)) continue
    out[slot] = {}
    for (const [key, value] of Object.entries(map)) {
      const stat = runeStat(key)
      if (value <= 0 || !ONE_PER_CHARACTER.has(stat)) out[slot][key] = value
      else if (!taken.has(stat)) { taken.add(stat); out[slot][key] = 1 }
    }
  }
  return out
}

/** Another worn piece whose AP, MP or Range rune makes one on `slot` useless; null when there is none. */
export function sameExoSlot(runes: SlotRunes, slot: string, stat: string, hasItem: (slot: string) => boolean): string | null {
  if (!ONE_PER_CHARACTER.has(stat)) return null
  return Object.keys(runes).find(other => other !== slot && hasItem(other) && (flattenRunes(runes[other])[stat] ?? 0) > 0) ?? null
}

/** Rune effects of the slots that actually hold an item: runes left on an
 * empty slot (item missing after a data update, crafted link) add nothing. */
export function runeEffectsForSlots(runes: Record<string, RuneMapLike> | undefined, hasItem: (slot: string) => boolean): ItemEffect[] {
  return runeEffectsFrom(Object.entries(runes ?? {}).filter(([slot]) => hasItem(slot)).map(([, map]) => map))
}

export function runeEffectsFrom(maps: Iterable<RuneMapLike>): ItemEffect[] {
  const effects: ItemEffect[] = []
  for (const map of maps) {
    for (const [stat, value] of Object.entries(flattenRunes(map))) effects.push({ stat, min: value, max: value })
  }
  return effects
}
