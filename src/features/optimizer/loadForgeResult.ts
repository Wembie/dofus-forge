import { useBuildStore, type SlotId } from '@/store/buildStore.ts'
import type { PassiveState } from '@/engine/passives.ts'
import type { DracoBuildResult } from './dracoCatalog.ts'

// One store update, so loading a piece is a single undo step. `passives`:
// the passive settings the Forge counted for the piece's items, so the
// planner's combat view shows the same numbers.
export function loadForgeResult(result: DracoBuildResult, lockedSlots: ReadonlySet<SlotId>, passives?: PassiveState) {
  useBuildStore.getState().applyForgeResult({ ...result, passives }, lockedSlots)
}
