import { useCallback, useState } from 'react'

/** One view shown at a time, but each stays mounted after its first visit, so
 * switching back is a show/hide instead of a full remount. */
export function useKeptViews<V>(initial: V) {
  const [view, setView] = useState(initial)
  const [opened, setOpened] = useState<ReadonlySet<V>>(() => new Set([initial]))
  const show = useCallback((next: V) => {
    setView(next)
    setOpened(prev => prev.has(next) ? prev : new Set(prev).add(next))
  }, [])
  return { view, opened, show }
}
