import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]',
].map(selector => `${selector}:not([tabindex="-1"])`).join(',')

function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter(el => typeof el.checkVisibility !== 'function' || el.checkVisibility())
}

// Dialogs stack (catalog → set detail on top); only the topmost one may
// react to Tab/Escape, otherwise the layer below yanks focus back out.
const stack: { current: (() => void) | undefined }[] = []

type CloseWatcher = { onclose: (() => void) | null; destroy: () => void }

/**
 * Android's Back gesture asks the page's newest CloseWatcher to close before
 * it navigates (Chromium only; elsewhere this does nothing). No history entry
 * is involved, so links and the build in the URL are untouched. Touch only.
 * The answer always goes to the topmost dialog, and once per gesture: a
 * re-armed watcher can be newer than the one of a dialog opened above it, and
 * the browser closes together the ones opened without a tap in between.
 */
let backAnswered = false
function onBackGesture(): () => void {
  const Watcher = (window as { CloseWatcher?: new () => CloseWatcher }).CloseWatcher
  if (!Watcher || !window.matchMedia('(pointer: coarse)').matches) return () => {}
  let watcher: CloseWatcher
  let rearm: ReturnType<typeof setTimeout>
  const arm = () => {
    watcher = new Watcher()
    // One watcher answers once: a window that stays open needs another.
    watcher.onclose = () => {
      const close = stack[stack.length - 1]?.current
      // Nothing to close on top (the terms): the next Back leaves the page.
      if (!close) return
      rearm = setTimeout(arm)
      if (backAnswered) return
      backAnswered = true
      setTimeout(() => { backAnswered = false })
      close()
    }
  }
  // Escape is a close request too, and may be meant for a menu inside.
  const keepEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') e.preventDefault() }
  window.addEventListener('keydown', keepEscape, true)
  arm()
  return () => {
    clearTimeout(rearm)
    watcher.destroy()
    window.removeEventListener('keydown', keepEscape, true)
  }
}

/**
 * Modal-dialog keyboard contract for any overlay: moves focus inside when
 * it activates (unless an autoFocus child already took it), keeps Tab
 * cycling within it, optionally closes on Escape (and Back on Android), and returns focus to
 * whatever opened it on deactivate.
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active = true,
  onEscape?: () => void,
) {
  const escapeRef = useRef(onEscape)
  useEffect(() => { escapeRef.current = onEscape })

  // Read while rendering: by the time effects run, an autoFocus field inside
  // the dialog has already taken the focus.
  const before = useRef<Element | null>(null)
  const wasActive = useRef(false)
  if (active && !wasActive.current && typeof document !== 'undefined') before.current = document.activeElement
  wasActive.current = active

  useEffect(() => {
    if (!active) return
    stack.push(escapeRef)
    const root = ref.current
    const focused = root?.contains(document.activeElement) ? before.current : document.activeElement
    const opener = focused instanceof HTMLElement ? focused : null

    if (root && !root.contains(document.activeElement)) {
      const target = focusableIn(root)[0] ?? root
      target.focus({ preventScroll: true })
    }

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== escapeRef) return
      if (e.key === 'Escape' && escapeRef.current) { escapeRef.current(); return }
      if (e.key !== 'Tab') return
      const panel = ref.current
      if (!panel) return
      const items = focusableIn(panel)
      if (items.length === 0) { e.preventDefault(); panel.focus(); return }
      const first = items[0]
      const last  = items[items.length - 1]
      const current = document.activeElement
      if (!panel.contains(current)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return }
      if (e.shiftKey && current === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && current === last) { e.preventDefault(); first.focus() }
    }

    document.addEventListener('keydown', onKey)
    const forgetBack = escapeRef.current && onBackGesture()
    return () => {
      forgetBack?.()
      document.removeEventListener('keydown', onKey)
      const i = stack.indexOf(escapeRef)
      if (i !== -1) stack.splice(i, 1)
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [active, ref])
}
