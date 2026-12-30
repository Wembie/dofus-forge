import { create } from 'zustand'
import { encodeBuild, decodeBuild } from '@/features/share/codec.ts'
import { useBuildStore, useDracorunes, type BuildState } from './buildStore.ts'
import type { BuildSnapshot } from './buildStore.ts'

const MAX_HISTORY = 40

interface HistoryState {
  past:   string[]   // encoded snapshots, oldest first
  future: string[]   // encoded snapshots for redo, most-recent first
  canUndo: boolean
  canRedo: boolean
  push:   (state: BuildState) => void
  undo:   () => void
  redo:   () => void
  clear:  () => void
  /** Clears the history before a build reset but keeps the reset build so a
   * single undo brings it back (with its published link or remix origin).
   * The backup is dropped as soon as a new build starts being edited. */
  clearForReset: (state: BuildState) => void
}

// The build wiped by the last reset, if undo can still restore it.
type ResetBackup = { encoded: string; linkedBuildId: string | null; forkOf: string | null; opened: OpenedBuild }
let resetBackup: ResetBackup | null = null

export type OpenedBuild = { name: string }
let opened: OpenedBuild = { name: '' }

/** The build in the planner, with the name it had when it was opened or last
 * published. Another object each time another build takes its place. */
export const openedBuild = () => opened

// Every build change is encoded by several subscribers (history, address bar,
// brand link); they share one encoding per state. Staged Dracorunes live in
// their own store and are part of the code, so they are part of the key.
const encodings = new WeakMap<BuildState, { applied: unknown; value: string }>()

/** encodeBuild() of a build state, computed once per state object. */
export function encodeBuildState(state: BuildState): string {
  const applied = useDracorunes.getState().applied
  const hit = encodings.get(state)
  if (hit && hit.applied === applied) return hit.value
  const value = encodeBuild(state)
  encodings.set(state, { applied, value })
  return value
}

// Undo/redo apply a snapshot to the build store, which notifies the history
// tracker like any other change. `applying` keeps that change from being
// recorded as new history (it would wipe the redo stack), and `lastEncoded`
// always reflects what is on screen so the next real edit is recorded.
let applying    = false
let lastEncoded = ''

/** Records a build change in the history (called on every build store update). */
export function trackBuildChange(state: BuildState) {
  if (applying || !state.selectedClass) return
  const encoded = encodeBuildState(state)
  if (encoded === lastEncoded) return
  lastEncoded = encoded
  useHistoryStore.getState().push(state)
}

/** Loads another build into the planner (a link, a saved draft) and starts the
 * history at it. Entries of the build that was there before must not survive:
 * undo keeps the current published link, so it would put the old build under
 * the new one's link and the next Update would overwrite the wrong build.
 * Opening what is already on screen (a language switch) keeps the history. */
export function openBuild(load: () => void) {
  const identity = (s: BuildState) => s.selectedClass && [encodeBuildState(s), s.linkedBuildId, s.forkOf].join('|')
  const before = identity(useBuildStore.getState())
  applying = true
  try {
    load()
  } finally {
    applying = false
  }
  const state = useBuildStore.getState()
  if (!state.selectedClass) return
  lastEncoded = encodeBuildState(state)
  if (identity(state) === before && useHistoryStore.getState().past.length > 0) return
  resetBackup = null
  opened = { name: state.buildName }
  useHistoryStore.setState({ past: [lastEncoded], future: [], canUndo: false, canRedo: false })
}

// Undoing an edit must not unlink the build from its published row (or its
// remix origin): those aren't part of the snapshot, so carry them over.
function applyFromHistory(snap: BuildSnapshot, links?: Pick<ResetBackup, 'linkedBuildId' | 'forkOf'>) {
  const store = useBuildStore.getState()
  const { linkedBuildId, forkOf } = links ?? store
  applying = true
  try {
    store.applySnapshot(snap)
    const after = useBuildStore.getState()
    if (linkedBuildId) after.setLinkedBuildId(linkedBuildId)
    else if (forkOf) after.setForkOf(forkOf)
  } finally {
    applying = false
  }
  lastEncoded = encodeBuildState(useBuildStore.getState())
}

export const useHistoryStore = create<HistoryState>((set, get) => ({
  past:    [],
  future:  [],
  canUndo: false,
  canRedo: false,

  push: (state) => {
    if (!state.selectedClass) return
    resetBackup = null
    const encoded = encodeBuildState(state)
    set(s => {
      const past = [...s.past, encoded].slice(-MAX_HISTORY)
      return { past, future: [], canUndo: past.length > 1, canRedo: false }
    })
  },

  undo: () => {
    const { past, future } = get()
    if (past.length < 2) {
      const backup = resetBackup
      const snap = backup && decodeBuild(backup.encoded)
      if (!backup || !snap) return
      resetBackup = null
      opened = backup.opened
      applyFromHistory(snap, backup)
      set({ past: [backup.encoded], future: [], canUndo: false, canRedo: false })
      return
    }

    const current = past[past.length - 1]
    const prev    = past[past.length - 2]
    const snap    = decodeBuild(prev)
    if (!snap) return

    applyFromHistory(snap)
    set({
      past:    past.slice(0, -1),
      future:  [current, ...future].slice(0, MAX_HISTORY),
      canUndo: past.length > 2,
      canRedo: true,
    })
  },

  redo: () => {
    const { past, future } = get()
    if (future.length === 0) return

    const next = future[0]
    const snap = decodeBuild(next)
    if (!snap) return

    applyFromHistory(snap)
    set({
      past:    [...past, next].slice(-MAX_HISTORY),
      future:  future.slice(1),
      canUndo: true,
      canRedo: future.length > 1,
    })
  },

  clear: () => {
    lastEncoded = ''
    resetBackup = null
    set({ past: [], future: [], canUndo: false, canRedo: false })
  },

  clearForReset: (state) => {
    // Nothing to reset: a second click must not drop the first one's backup.
    if (!state.selectedClass) return
    get().clear()
    resetBackup = { encoded: encodeBuildState(state), linkedBuildId: state.linkedBuildId, forkOf: state.forkOf, opened }
    opened = { name: '' }
    set({ canUndo: true })
  },
}))
