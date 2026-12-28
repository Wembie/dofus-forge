import { useBuildStore, type BuildSnapshot } from '@/store/buildStore.ts'
import { decodeBuild, encodeBuild, encodeSnapshot } from '@/features/share/codec.ts'
import { readDraft } from '@/features/share/buildDraft.ts'
import { langPathRootSegment } from '@/i18n/langPath.ts'

/**
 * Planner path that compares `reference` (as Build B, through `?c=`) with
 * the player's own build: the one open in the planner, else the draft kept
 * on this device. The own build travels as `?b=` with its edit/remix link,
 * so a refresh keeps both and publishing still updates the right build.
 * With no own build the planner opens with only the reference loaded, and
 * the compare panel asks for a class first.
 */
export function compareWithMyBuildPath(reference: BuildSnapshot, lang: string): { path: string; hasOwn: boolean } {
  const query = new URLSearchParams()
  const state = useBuildStore.getState()
  const saved = state.selectedClass ? null : readDraft()
  const draft = saved && decodeBuild(saved.b)?.c ? saved : null
  if (state.selectedClass) {
    query.set('b', encodeBuild(state))
    if (state.linkedBuildId) query.set('edit', state.linkedBuildId)
    else if (state.forkOf) query.set('fork', state.forkOf)
  } else if (draft) {
    query.set('b', draft.b)
    if (draft.edit) query.set('edit', draft.edit)
    else if (draft.fork) query.set('fork', draft.fork)
  }
  query.set('c', encodeSnapshot(reference))
  return { path: `/${langPathRootSegment(lang)}?${query.toString()}`, hasOwn: query.has('b') }
}
