import { useBuildStore, type PieceSetup, type SlotId } from '@/store/buildStore.ts'
import type { PassiveState } from '@/engine/passives.ts'
import type { DracoBuildResult } from './dracoCatalog.ts'

// One store update, so loading a piece is a single undo step. `passives`:
// the passive settings the Forge counted for the piece's items, so the
// planner's combat view shows the same numbers. `reopened`: the level and the
// kept pieces of a recent forge, which the planner may no longer have.
export function loadForgeResult(
  result: Omit<DracoBuildResult, 'petBonus'> & { petBonus?: DracoBuildResult['petBonus'] | null }, lockedSlots: ReadonlySet<SlotId>, passives?: PassiveState,
  reopened?: { level: number; kept: Partial<Record<SlotId, PieceSetup>> } | null,
) {
  useBuildStore.getState().applyForgeResult({ ...result, passives, level: reopened?.level, kept: reopened?.kept }, lockedSlots)
}
