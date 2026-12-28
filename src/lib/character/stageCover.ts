// A modal window over a character stage (The Forger, say) hides it: drawing
// the stage then only takes the main thread from the window on top. Windows
// open as portals at the end of the body, so the last one is on top.
export function coveredByDialog(el: Element): boolean {
  const dialogs = document.querySelectorAll('[aria-modal="true"]')
  const top = dialogs[dialogs.length - 1]
  return top != null && !top.contains(el)
}
