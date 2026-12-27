import { useEffect, useRef, useState } from 'react'
import { useBuildStore, type BuildSnapshot, type BuildState } from '@/store/buildStore.ts'
import { decodeBuild, encodeBuild } from './codec.ts'

export const DRAFT_KEY = 'dofus-forge-draft-v1'
export const DRAFT_SAVE_MS = 600
const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
/** Params that bring their own build or start one: the resume offer stays away from them. */
const OWN_BUILD_PARAMS = ['b', 'set', 'forge', 'class', 'c']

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
    b: encodeBuild(state),
    ...(state.linkedBuildId ? { edit: state.linkedBuildId } : state.forkOf ? { fork: state.forkOf } : {}),
    savedAt: Date.now(),
  }
}

export type DraftOffer = { draft: BuildDraft; snap: BuildSnapshot }

/**
 * Keeps the planner's build on this device so closing the tab does not lose
 * unpublished work, and offers it back on a clean visit to the planner.
 *
 * The build saved is the same snapshot as `?b=`. A build that arrived from
 * a shared link is not saved until it is changed, so opening someone's link
 * never replaces the player's own draft. Emptying the planner drops the draft
 * (an undo of that reset saves it again).
 *
 * Call before the effects that strip `?set=`/`?forge=` from the address: the
 * offer reads the address on mount, and effects run in declaration order.
 */
export function useBuildDraft() {
  const [offer, setOffer] = useState<DraftOffer | null>(null)
  // Kept across StrictMode's effect replay, by which time ?set=/?forge= are gone.
  const arrival = useRef<string | null>(null)

  useEffect(() => {
    arrival.current ??= window.location.search
    const params = new URLSearchParams(arrival.current)
    const sharedB = params.get('b')
    const eligible = !OWN_BUILD_PARAMS.some(p => params.has(p)) && useBuildStore.getState().selectedClass === null
    if (eligible) {
      const draft = readDraft()
      const snap = draft && decodeBuild(draft.b)
      if (draft && snap?.c) setOffer({ draft, snap })
    }

    let timer: ReturnType<typeof setTimeout> | null = null
    let pending: BuildState | null = null
    // A shared ?b= is not always byte-equal to encodeBuild of the state it
    // loads (snapshots from the database or older links order or omit fields
    // differently), so the build it loaded becomes the baseline: the first
    // save before the player touches anything records it instead of writing.
    let baseline: string | null = null
    let touched = false
    const markTouched = () => { touched = true }
    const flush = () => {
      if (timer) clearTimeout(timer)
      timer = null
      if (!pending) return
      const draft = draftFromState(pending)
      pending = null
      if (sharedB !== null) {
        if (draft.b === sharedB) { baseline ??= draft.b; return }
        if (baseline === null && !touched) {
          baseline = draft.b
          return
        }
        if (draft.b === baseline) return
      }
      writeDraft(draft)
    }
    const unsubscribe = useBuildStore.subscribe((state, previous) => {
      if (state.selectedClass) {
        setOffer(null)
        pending = state
        if (timer) clearTimeout(timer)
        timer = setTimeout(flush, DRAFT_SAVE_MS)
      } else if (previous.selectedClass) {
        if (timer) clearTimeout(timer)
        timer = null
        pending = null
        clearDraft()
      }
    })
    window.addEventListener('pagehide', flush)
    window.addEventListener('pointerdown', markTouched, true)
    window.addEventListener('keydown', markTouched, true)
    return () => {
      flush()
      unsubscribe()
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('pointerdown', markTouched, true)
      window.removeEventListener('keydown', markTouched, true)
    }
  }, [])

  const resume = () => {
    if (!offer) return
    const store = useBuildStore.getState()
    store.applySnapshot(offer.snap)
    if (offer.draft.edit) store.setLinkedBuildId(offer.draft.edit)
    else if (offer.draft.fork) store.setForkOf(offer.draft.fork)
    setOffer(null)
  }

  const dismiss = () => {
    clearDraft()
    setOffer(null)
  }

  return { offer, resume, dismiss }
}
