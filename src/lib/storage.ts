// Values the browser refused to store: they last for this page only.
const unsaved = new Map<string, string>()

/**
 * localStorage read that is safe anywhere: null on the server (pages are
 * prerendered in Node) and when the browser blocks storage (private mode,
 * disabled site data), instead of throwing.
 */
export function readLocal(key: string): string | null {
  const kept = unsaved.get(key)
  if (kept !== undefined) return kept
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** localStorage write that never throws: when storage is full or blocked,
 * readLocal returns the value until the page is reloaded. */
export function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
    unsaved.delete(key)
  } catch {
    unsaved.set(key, value)
  }
}
