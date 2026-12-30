import { useCallback, useEffect, useId, useRef, useSyncExternalStore, type RefObject } from 'react'

// One open breakdown across the whole page: a hover preview or a pinned
// (click, tap, Enter/Space) detail. Each consumer only re-renders when its own
// state changes, so long spell lists stay cheap.
type Active = { id: string; pinned: boolean } | null
let active: Active = null
const listeners = new Set<() => void>()
function setActive(next: Active) {
  active = next
  listeners.forEach(l => l())
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

/** Test helper: forget the open breakdown between renders. */
export function resetBreakdownToggle() {
  active = null
}

type Options = { closeOnScroll?: boolean }

export type BreakdownToggle<T extends HTMLElement> = {
  open:       boolean
  pinned:     boolean
  panelId:    string
  triggerRef: RefObject<T | null>
  panelRef:   RefObject<HTMLElement | null>
  close:      () => void
  triggerProps: {
    onMouseEnter:       () => void
    onMouseLeave:       () => void
    onClick:            () => void
    'aria-expanded':    boolean
    'aria-describedby': string | undefined
  }
}

export function useBreakdownToggle<T extends HTMLElement>({ closeOnScroll = false }: Options = {}): BreakdownToggle<T> {
  const id = useId()
  const state = useSyncExternalStore(
    subscribe,
    () => (active?.id === id ? (active.pinned ? 2 : 1) : 0),
    () => 0,
  )
  const open = state > 0
  const pinned = state === 2
  const triggerRef = useRef<T>(null)
  const panelRef = useRef<HTMLElement>(null)
  const panelId = `${id}-breakdown`

  const close = useCallback(() => {
    if (active?.id === id) setActive(null)
  }, [id])

  useEffect(() => {
    if (!open) return
    const inside = (n: EventTarget | null) =>
      n instanceof Node && !!(triggerRef.current?.contains(n) || panelRef.current?.contains(n))
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Close only the detail, not a modal that hosts it.
      e.stopPropagation()
      const refocus = active?.pinned
      close()
      if (refocus) triggerRef.current?.focus()
    }
    const onPointer = (e: Event) => { if (!inside(e.target)) close() }
    const onScroll = (e: Event) => { if (!inside(e.target)) close() }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onPointer, true)
    if (closeOnScroll) window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, close, closeOnScroll])

  useEffect(() => close, [close])

  return {
    open, pinned, panelId, triggerRef, panelRef, close,
    triggerProps: {
      onMouseEnter: () => { if (active?.id !== id) setActive({ id, pinned: false }) },
      onMouseLeave: () => { if (active?.id === id && !active.pinned) setActive(null) },
      // A tap fires mouseenter right before click: an unpinned preview gets pinned, not closed.
      onClick: () => setActive(active?.id === id && active.pinned ? null : { id, pinned: true }),
      'aria-expanded':    open,
      'aria-describedby': open ? panelId : undefined,
    },
  }
}
