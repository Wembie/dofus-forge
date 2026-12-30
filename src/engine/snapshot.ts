import type { BuildSnapshot } from '../store/buildStore.ts'
import { sanitizePassiveState } from './passives.ts'
import { validDracorune, type Dracorune } from './dracorunes.ts'

// Relative imports only: the Cloudflare Worker bundles this file too.

/** Slot ids in the order of a snapshot's `e` array (= ALL_SLOTS in slots.ts). */
export const SNAPSHOT_SLOT_IDS: readonly string[] = [
  'hat', 'cape', 'amulet', 'ring1', 'ring2',
  'belt', 'boots', 'weapon', 'shield', 'companion',
  'sidekick',
  'dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6',
]
export const SNAPSHOT_SLOTS = SNAPSHOT_SLOT_IDS.length
const SLOT_ID_SET = new Set(SNAPSHOT_SLOT_IDS)
const CHARACTERISTIC_COUNT = 6
// Far above any real allocation (the level-200 budget is ~1000 points), low
// enough that the point-cost loop stays instant on a crafted value.
const MAX_ALLOCATED = 5000

function int(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : fallback
}

const isRecord = (v: unknown): v is Record<string, unknown> => v != null && typeof v === 'object' && !Array.isArray(v)

// Per-slot maps keep only real slot ids (never `__proto__` or other junk keys)
// and are built with Object.fromEntries, so no key from the input is assigned.
function slotEntries<T>(raw: Record<string, unknown>, pick: (v: unknown) => T | null): Record<string, T> {
  return Object.fromEntries(Object.entries(raw).flatMap(([slot, v]) => {
    if (!SLOT_ID_SET.has(slot)) return []
    const picked = pick(v)
    return picked == null ? [] : [[slot, picked] as const]
  }))
}

// `e` of the share links made before 2026-08-08 23:08, still v1: 16 slots with
// no sidekick, then for a few minutes 19 with pet, petsmount and mount apart.
function currentSlots(e: unknown[]): unknown[] {
  if (e.length === 16) return [...e.slice(0, 10), null, ...e.slice(10)]
  if (e.length === 19) return [...e.slice(0, 9), e[9] ?? e[10] ?? e[11], ...e.slice(12)]
  return e
}

/**
 * Normalizes a snapshot from an untrusted source (share link, database row):
 * missing or malformed fields get safe defaults instead of crashing the page
 * (`snap.a[i]` on a missing array, negative points in pointCost…). Returns
 * null only when it isn't a v1 snapshot at all.
 */
export function sanitizeSnapshot(raw: unknown): BuildSnapshot | null {
  if (!isRecord(raw) || raw.v !== 1) return null
  const a = Array.isArray(raw.a) ? raw.a : []
  const e = Array.isArray(raw.e) ? currentSlots(raw.e) : []
  const snap: BuildSnapshot = {
    v: 1,
    c: typeof raw.c === 'string' ? raw.c : '',
    l: int(raw.l, 1, 200, 200),
    a: Array.from({ length: CHARACTERISTIC_COUNT }, (_, i) => int(a[i], 0, MAX_ALLOCATED, 0)),
    s: int(raw.s, 0, (1 << CHARACTERISTIC_COUNT) - 1, 0),
    e: Array.from({ length: SNAPSHOT_SLOTS }, (_, i) => {
      const id = e[i]
      return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null
    }),
  }
  if (typeof raw.n === 'string' && raw.n) snap.n = raw.n
  if (raw.g === 'm' || raw.g === 'f') snap.g = raw.g
  if (isRecord(raw.r)) {
    const runes = slotEntries(raw.r, map => {
      if (!isRecord(map)) return null
      const clean = Object.fromEntries(Object.entries(map).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0)) as Record<string, number>
      return Object.keys(clean).length > 0 ? clean : null
    })
    if (Object.keys(runes).length > 0) snap.r = runes
  }
  if (isRecord(raw.fn)) {
    const names = slotEntries(raw.fn, v => (typeof v === 'string' && v ? v : null))
    if (Object.keys(names).length > 0) snap.fn = names
  }
  if (isRecord(raw.wt)) {
    const transforms = slotEntries(raw.wt, v => (isRecord(v) && typeof v.el === 'string' && typeof v.r === 'number' ? { el: v.el, r: v.r } : null))
    if (Object.keys(transforms).length > 0) snap.wt = transforms
  }
  if (isRecord(raw.dr)) {
    const dracorunes = slotEntries(raw.dr, v => {
      if (!isRecord(v) || typeof v.i !== 'number' || !Number.isInteger(v.i) || v.i <= 0) return null
      const rune = (v.k === 'ebony' ? { kind: 'ebony' } : { kind: v.k, from: v.f, to: v.t }) as Dracorune
      return validDracorune(rune) ? { i: v.i, k: rune.kind, f: 'from' in rune ? rune.from : undefined, t: 'to' in rune ? rune.to : undefined } : null
    })
    if (Object.keys(dracorunes).length > 0) snap.dr = dracorunes
  }
  const passives = sanitizePassiveState(raw.p)
  if (Object.keys(passives).length > 0) snap.p = passives
  const legendary = sanitizeLegendaryShape(raw.lb)
  if (legendary) snap.lb = legendary
  return snap
}

/**
 * A companion legendary pick's shape only (an id and a whole value), with no
 * game data: the store and the share-link codec load on every page, and the
 * 32 bonuses would ride along. Whatever reads a pick checks it against the
 * data (petLegendary.ts: an unknown id counts nothing, a value is clamped).
 */
export function sanitizeLegendaryShape(raw: unknown): { id: string; value: number } | null {
  if (!isRecord(raw)) return null
  const { id, value } = raw
  if (typeof id !== 'string' || id.length === 0 || id.length > 64) return null
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : 1
  return { id, value: Math.max(0, Math.min(99, n)) }
}
