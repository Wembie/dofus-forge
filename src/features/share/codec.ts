import { CHARACTERISTICS } from '@/engine/types.ts'
import { ALL_SLOTS, useDracorunes, type BuildSnapshot, type SlotId } from '@/store/buildStore.ts'
import { sanitizeSnapshot } from '@/engine/snapshot.ts'
import type { BuildState } from '@/store/buildStore.ts'
import type { Dracorune } from '@/engine/dracorunes.ts'

const PREFIX = 'v1:'

/** Build the compact BuildSnapshot object from live store state (schema v1). */
export function buildSnapshotFromState(state: Pick<BuildState, 'selectedClass' | 'buildName' | 'level' | 'gender' | 'allocated' | 'scrolled' | 'equipped' | 'runes' | 'forjamagoNames' | 'weaponTransforms'> & Partial<Pick<BuildState, 'passives' | 'legendaryBonus'>>): BuildSnapshot {
  // Compact runes: only slots with at least one non-zero value
  const runeMap: Record<string, Record<string, number>> = {}
  for (const [slot, slotRunes] of Object.entries(state.runes ?? {})) {
    if (!slotRunes) continue
    const nonZero = Object.fromEntries(Object.entries(slotRunes).filter(([, v]) => v > 0))
    if (Object.keys(nonZero).length > 0) runeMap[slot] = nonZero
  }

  // Compact forjamagoNames: only slots with non-empty name AND runes
  const fnMap: Record<string, string> = {}
  for (const [slot, name] of Object.entries(state.forjamagoNames ?? {})) {
    if (name && runeMap[slot]) fnMap[slot] = name
  }

  // Compact weaponTransforms: only slots with an active transform
  const wtMap: Record<string, { el: string, r: number }> = {}
  for (const [slot, transform] of Object.entries(state.weaponTransforms ?? {})) {
    if (transform) wtMap[slot] = { el: transform.element, r: transform.ratio }
  }

  // Dracorunas (3.8): only slots whose conversion still matches this build's
  // equipped item — avoids carrying a stale pick into an unrelated snapshot.
  const drMap: Record<string, { i: number; k: Dracorune['kind']; f?: string; t?: string }> = {}
  for (const [slot, applied] of Object.entries(useDracorunes.getState().applied)) {
    if (applied.itemId !== state.equipped[slot as SlotId]) continue
    const rune = applied.rune
    drMap[slot] = { i: applied.itemId, k: rune.kind, f: 'from' in rune ? rune.from : undefined, t: 'to' in rune ? rune.to : undefined }
  }

  return {
    v: 1,
    c: state.selectedClass ?? '',
    n: state.buildName || undefined,
    l: state.level,
    g: state.gender === 'female' ? 'f' : 'm',
    a: CHARACTERISTICS.map(c => state.allocated[c]),
    s: CHARACTERISTICS.reduce((mask, c, i) => mask | (state.scrolled[c] ? 1 << i : 0), 0),
    e: ALL_SLOTS.map(slot => state.equipped[slot] ?? null),
    r: Object.keys(runeMap).length > 0 ? runeMap : undefined,
    fn: Object.keys(fnMap).length > 0 ? fnMap : undefined,
    wt: Object.keys(wtMap).length > 0 ? wtMap : undefined,
    p: state.passives && Object.keys(state.passives).length > 0 ? state.passives : undefined,
    lb: state.legendaryBonus ?? undefined,
    dr: Object.keys(drMap).length > 0 ? drMap : undefined,
  }
}

/** Encode build state to a URL-safe string (schema v1). */
export function encodeBuild(state: Pick<BuildState, 'selectedClass' | 'buildName' | 'level' | 'gender' | 'allocated' | 'scrolled' | 'equipped' | 'runes' | 'forjamagoNames' | 'weaponTransforms'> & Partial<Pick<BuildState, 'passives' | 'legendaryBonus'>>): string {
  return encodeSnapshot(buildSnapshotFromState(state))
}

/** Encode an already-built BuildSnapshot back to a URL-safe string. */
export function encodeSnapshot(snap: BuildSnapshot): string {
  const json    = JSON.stringify(snap)
  const b64     = btoa(unescape(encodeURIComponent(json)))
  const urlSafe = b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
  return PREFIX + urlSafe
}

/** Decode a URL-safe string back to a BuildSnapshot, or null on failure. */
export function decodeBuild(encoded: string): BuildSnapshot | null {
  try {
    if (!encoded.startsWith(PREFIX)) return null
    const urlSafe = encoded.slice(PREFIX.length)
    const b64     = urlSafe.replace(/-/g, '+').replace(/_/g, '/')
    const json    = decodeURIComponent(escape(atob(b64)))
    // Untrusted input: unknown schema → null; malformed fields → safe defaults.
    return sanitizeSnapshot(JSON.parse(json))
  } catch {
    return null
  }
}
