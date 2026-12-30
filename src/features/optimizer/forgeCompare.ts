import { ALL_SLOTS, type SlotId } from '@/store/buildStore.ts'
import type { DracoBuildResult } from './dracoCatalog.ts'
import { dracoruneShownKind, type Dracorune } from '@/engine/dracorunes.ts'

// What sets a candidate apart from the masterpiece, piece by piece. The same
// item with another exo, rune or Dracorune is another piece. Rings and Dofus
// slots are interchangeable, so they are matched as sets, not slot by slot.

/** `slot`: where the candidate wears it; `fromSlot`: where the masterpiece wore what it replaces. */
export type PieceSwap = { slot: SlotId; fromSlot: SlotId; from: number | null; to: number | null }
export type CandidateDiff = { slots: ReadonlySet<SlotId>; swaps: PieceSwap[] }

/** How many distinct builds a forge offers as candidates (and a recent forge keeps). */
export const FORGE_CANDIDATES = 20
/** The candidate counts the player can pick. */
export const CANDIDATE_CHOICES = [1, 3, 5, 10, 20] as const

const GROUPS: SlotId[][] = [
  ['ring1', 'ring2'],
  ['dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6'],
]
const GROUPED = new Set(GROUPS.flat())

export function pieceKey(r: DracoBuildResult, slot: SlotId): string | null {
  const id = r.equipped[slot]
  if (id == null) return null
  const rune = r.runes[slot]
  const draco = r.dracorunes?.[slot]?.rune
  return [
    id,
    r.exo[slot] ?? '',
    rune ? `${rune.stat}:${rune.value}${rune.exotic ? 'p' : ''}` : '',
    draco ? JSON.stringify(draco) : '',
  ].join('|')
}

export function diffCandidate(base: DracoBuildResult, candidate: DracoBuildResult): CandidateDiff {
  const slots = new Set<SlotId>()
  const swaps: PieceSwap[] = []
  for (const slot of ALL_SLOTS) {
    if (GROUPED.has(slot)) continue
    if (pieceKey(base, slot) === pieceKey(candidate, slot)) continue
    if (candidate.equipped[slot] != null) slots.add(slot)
    swaps.push({ slot, fromSlot: slot, from: base.equipped[slot] ?? null, to: candidate.equipped[slot] ?? null })
  }
  for (const group of GROUPS) {
    const left = group.flatMap(slot => {
      const key = pieceKey(base, slot)
      return key ? [{ slot, key }] : []
    })
    const added: { slot: SlotId; key: string }[] = []
    for (const slot of group) {
      const key = pieceKey(candidate, slot)
      if (!key) continue
      const match = left.findIndex(b => b.key === key)
      if (match >= 0) left.splice(match, 1)
      else added.push({ slot, key })
    }
    for (let i = 0; i < Math.max(left.length, added.length); i++) {
      const gone = left[i], fresh = added[i]
      if (fresh) slots.add(fresh.slot)
      swaps.push({
        slot: fresh?.slot ?? gone.slot,
        fromSlot: gone?.slot ?? fresh.slot,
        from: gone ? base.equipped[gone.slot] ?? null : null,
        to: fresh ? candidate.equipped[fresh.slot] ?? null : null,
      })
    }
  }
  const order = new Map(ALL_SLOTS.map((s, i) => [s, i]))
  swaps.sort((a, b) => order.get(a.slot)! - order.get(b.slot)!)
  return { slots, swaps }
}

/**
 * How full a candidate's quality bar is against the masterpiece (0-1). With a
 * positive masterpiece the bar is the plain ratio; when every quality is zero
 * or below (goals unmet, or met exactly), the bar spreads the list's own range
 * so the gaps still read, and the last candidate keeps a sliver.
 */
export function qualityShare(score: number, best: number, worst: number): number {
  if (!Number.isFinite(score) || !Number.isFinite(best)) return 0
  if (score >= best) return 1
  if (best > 0) return Math.max(0, Math.min(1, score / best))
  const span = best - worst
  if (!(span > 0)) return 1
  return 0.15 + 0.85 * Math.max(0, Math.min(1, (score - worst) / span))
}

type Translate = (key: string, options?: Record<string, unknown>) => string

/** A Dracorune named with its conversion ("Emerald Dracorune: Earth → Air"), so two candidates with different ones read apart. */
export function dracoruneLabel(t: Translate, rune: Dracorune): string {
  const name = t(`beta_draco_${dracoruneShownKind(rune)}`)
  return rune.kind === 'ebony' ? name : t('fg_swap_draco_convert', { name, from: t(`elem_${rune.from}`), to: t(`elem_${rune.to}`) })
}
