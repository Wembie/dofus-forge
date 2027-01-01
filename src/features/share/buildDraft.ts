import { useEffect, useRef, useState } from 'react'
import { useBuildStore, type BuildSnapshot, type BuildState } from '@/store/buildStore.ts'
import { encodeBuildState, openBuild } from '@/store/historyStore.ts'
import { decodeBuild } from './codec.ts'

export const DRAFT_KEY = 'dofus-forge-draft-v1'
export const DRAFT_SAVE_MS = 600
const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
/** Params that bring their own build or start one: the resume offer stays away from them. */
const OWN_BUILD_PARAMS = ['b', 'set', 'forge', 'c']

export type BuildDraft = {
  b:       string
  edit?:   string
  fork?:   string
  savedAt: number
}

export function readDraft(now = Date.now()): BuildDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as BuildDraft
    if (typeof draft?.b !== 'string' || typeof draft.savedAt !== 'number') return null
    if (now - draft.savedAt > DRAFT_MAX_AGE_MS) return null
    return draft
  } catch {
    return null
  }
}

export function writeDraft(draft: BuildDraft) {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)) } catch { /* storage full or blocked */ }
}

export function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY) } catch { /* storage blocked */ }
}

function draftFromState(state: BuildState): BuildDraft {
  return {
    b: encodeBuildState(state),
    ...(state.linkedBuildId ? { edit: state.linkedBuildId } : state.forkOf ? { fork: state.forkOf } : {}),
    savedAt: Date.now(),
  }
}

// The build the address brought, as the planner encodes it (a shared ?b= is not
// always byte-equal). It is not the player's work until it changes.
let openedBuild: string | null = null

/** Call right after a build from the address is loaded into the planner. */
export function noteOpenedBuild() {
  openedBuild = encodeBuildState(useBuildStore.getState())
}

export type DraftOffer = { draft: BuildDraft; snap: BuildSnapshot }

/**
 * Keeps the planner's build on this device so closing the tab does not lose
 * unpublished work, and offers it back on a clean visit to the planner.
 *
 * The build saved is the same snapshot as `?b=`. A build that arrived from
 * a shared link, or a class preselected with `?class=`, is not saved until it is
 * changed, so opening a link never replaces the player's own draft. Emptying
 * the planner drops the draft of the build it held (an undo of that reset saves
 * it again), never the draft of another build.
 *
 * Call before the effects that strip `?set=`/`?forge=` from the address: the
 * offer reads the address on mount, and effects run in declaration order.
 */
export function useBuildDraft() {
  const [offer, setOffer] = useState<DraftOffer | null>(null)
  // Kept across StrictMode's effect replay, by which time ?set=/?forge= are gone.
  const arrival = useRef<string | null>(null)
  // The planner's build may replace the stored draft: this visit saved or resumed it.
  const owned = useRef(false)

  useEffect(() => {
    arrival.current ??= window.location.search
    const params = new URLSearchParams(arrival.current)
    const sharedB = params.get('b')
    const start = useBuildStore.getState()
    let preselected = start.selectedClass === null && sharedB === null ? params.get('class') : null
    if (start.selectedClass && readDraft()?.b === encodeBuildState(start)) owned.current = true
    const eligible = !OWN_BUILD_PARAMS.some(p => params.has(p)) && useBuildStore.getState().selectedClass === null
    if (eligible) {
      const draft = readDraft()
      const snap = draft && decodeBuild(draft.b)
      if (draft && snap?.c) setOffer({ draft, snap })
    }

    let timer: ReturnType<typeof setTimeout> | null = null
    let pending: BuildState | null = null
    const flush = () => {
      if (timer) clearTimeout(timer)
      timer = null
      if (!pending) return
      const draft = draftFromState(pending)
      pending = null
      if (!owned.current && (draft.b === sharedB || draft.b === openedBuild)) return
      writeDraft(draft)
      owned.current = true
    }
    const unsubscribe = useBuildStore.subscribe((state, previous) => {
      if (state.selectedClass) {
        if (preselected) {
          const byLink = state.selectedClass === preselected
          preselected = null
          // The class from the address is not an edit: the draft is still on offer.
          if (byLink) { noteOpenedBuild(); return }
        }
        // Not edited yet, and the catalog just landed: it can drop a Dracorune
        // that is no longer allowed, which is not the player's change either.
        if (!owned.current && !pending && state._equipment !== previous._equipment) noteOpenedBuild()
        if (timer) clearTimeout(timer)
        timer = null
        pending = null
        // Unchanged since it was opened (the catalog loading also updates the store).
        if (!owned.current && encodeBuildState(state) === openedBuild) return
        setOffer(null)
        pending = state
        timer = setTimeout(flush, DRAFT_SAVE_MS)
      } else if (previous.selectedClass) {
        if (timer) clearTimeout(timer)
        timer = null
        pending = null
        // Stays owned once dropped: no other draft is left to protect.
        owned.current ||= readDraft()?.b === encodeBuildState(previous)
        if (owned.current) clearDraft()
      }
    })
    window.addEventListener('pagehide', flush)
    return () => {
      flush()
      unsubscribe()
      window.removeEventListener('pagehide', flush)
    }
  }, [])

  const resume = () => {
    if (!offer) return
    const store = useBuildStore.getState()
    owned.current = true
    openBuild(() => {
      store.applySnapshot(offer.snap)
      if (offer.draft.edit) store.setLinkedBuildId(offer.draft.edit)
      else if (offer.draft.fork) store.setForkOf(offer.draft.fork)
    })
    setOffer(null)
  }

  const dismiss = () => {
    clearDraft()
    setOffer(null)
  }

  return { offer, resume, dismiss }
}
