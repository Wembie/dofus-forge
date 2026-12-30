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
  /** `merge` replaces the last entry instead of adding one. */
  push:   (state: BuildState, merge?: boolean) => void
  undo:   () => void
  redo:   () => void
  clear:  () => void
  /** Clears the history before a build reset but keeps the reset build so a
   * single undo brings it back (with its published link or remix origin).
   * The backup is dropped as soon as a new build starts being edited. */
  clearForReset: (state: BuildState) => void
}

// The build wiped by the last reset, if undo can still restore it.
type ResetBackup = Links & { encoded: string }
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
// The text field the last entry comes from: typing on in it stays one step.
let typing: string | null = null

/** Records a build change in the history (called on every build store update). */
export function trackBuildChange(state: BuildState, previous = state) {
  if (applying || !state.selectedClass) return
  const encoded = encodeBuildState(state)
  if (encoded === lastEncoded) return
  lastEncoded = encoded
  const changed = (Object.keys(state) as (keyof BuildState)[]).filter(k => state[k] !== previous[k]).join()
  const field = changed === 'buildName' || changed === 'forjamagoNames' ? changed : null
  // The catalog landing can drop a Dracorune that is no longer allowed: not a step to undo.
  useHistoryStore.getState().push(state, state._equipment !== previous._equipment || (field !== null && field === typing))
  typing = field
}

type Links = Pick<BuildState, 'linkedBuildId' | 'forkOf'> & { opened: OpenedBuild }
const linksOf = ({ linkedBuildId, forkOf }: BuildState): Links => ({ linkedBuildId, forkOf, opened })

// Undo steps that go from one build to another, newest first: each side has its own links.
type Swap = { from: string; to: string; before: Links; after: Links }
let swaps: Swap[] = []

/** Loads another build over the current one as a single undo step. Going back
 * brings the build that was there with its published link or remix origin.
 * Loading what is already on screen keeps that link: it is the same build. */
export function replaceBuild(load: () => void) {
  const state = useBuildStore.getState()
  const from = encodeBuildState(state)
  const before = linksOf(state)
  load()
  const next = useBuildStore.getState()
  const to = encodeBuildState(next)
  if (from === to) {
    useBuildStore.setState({ linkedBuildId: before.linkedBuildId, forkOf: before.forkOf })
    return
  }
  opened = { name: next.buildName }
  swaps.unshift({ from, to, before, after: linksOf(next) })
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
  resetBackup = typing = null
  swaps = []
  opened = { name: state.buildName }
  useHistoryStore.setState({ past: [lastEncoded], future: [], canUndo: false, canRedo: false })
}

// Undoing an edit must not unlink the build from its published row (or its
// remix origin): those aren't part of the snapshot, so carry them over.
function applyFromHistory(snap: BuildSnapshot, links?: Links) {
  const store = useBuildStore.getState()
  const { linkedBuildId, forkOf } = links ?? store
  if (links) opened = links.opened
  applying = true
  typing = null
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

  push: (state, merge) => {
    if (!state.selectedClass) return
    resetBackup = null
    const encoded = encodeBuildState(state)
    set(s => {
      const past = [...(merge ? s.past.slice(0, -1) : s.past), encoded].slice(-MAX_HISTORY)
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
      applyFromHistory(snap, backup)
      set({ past: [backup.encoded], future: [], canUndo: false, canRedo: false })
      return
    }

    const current = past[past.length - 1]
    const prev    = past[past.length - 2]
    const snap    = decodeBuild(prev)
    if (!snap) return

    const swap = swaps.find(s => s.from === prev && s.to === current)
    // Publishing since then linked this side to its own row; coming back needs it.
    if (swap) swap.after = linksOf(useBuildStore.getState())
    applyFromHistory(snap, swap?.before)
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

    const swap = swaps.find(s => s.from === past.at(-1) && s.to === next)
    if (swap) swap.before = linksOf(useBuildStore.getState())
    applyFromHistory(snap, swap?.after)
    set({
      past:    [...past, next].slice(-MAX_HISTORY),
      future:  future.slice(1),
      canUndo: true,
      canRedo: future.length > 1,
    })
  },

  clear: () => {
    lastEncoded = ''
    resetBackup = typing = null
    swaps = []
    set({ past: [], future: [], canUndo: false, canRedo: false })
  },

  clearForReset: (state) => {
    // Nothing to reset: a second click must not drop the first one's backup.
    if (!state.selectedClass) return
    get().clear()
    resetBackup = { encoded: encodeBuildState(state), ...linksOf(state) }
    opened = { name: '' }
    set({ canUndo: true })
  },
}))
