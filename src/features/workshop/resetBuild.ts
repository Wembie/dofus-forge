import { useBuildStore } from '@/store/buildStore.ts'
import { useHistoryStore } from '@/store/historyStore.ts'
import { useToastStore } from '@/store/toastStore.ts'

type Labels = { done: string; undo: string }

/**
 * Empties the planner (the logo and the "Reset build" command) without losing
 * the build for good: the build only lives in the URL, so a misclick used to
 * wipe unpublished work. The reset build stays one undo away (Ctrl+Z or the
 * toast's button), together with its published link or remix origin.
 */
export function resetBuildWithUndo(labels: Labels) {
  const before = useBuildStore.getState()
  const hadBuild = before.selectedClass !== null
  const history = useHistoryStore.getState()
  history.clearForReset(before)
  before.reset()
  if (hadBuild) {
    useToastStore.getState().addToast(labels.done, '↺', {
      action: { label: labels.undo, onRun: () => useHistoryStore.getState().undo() },
    })
  }
}
