import { useSyncExternalStore, useCallback } from 'react'
import { readLocal, writeLocal } from '@/lib/storage.ts'

const LS_KEY = 'dofus-forge-favorites-v1'

function loadSet(): Set<number> {
  try {
    const arr = JSON.parse(readLocal(LS_KEY) ?? '[]') as number[]
    return new Set(arr)
  } catch {
    return new Set()
  }
}

let _favs = loadSet()
const _listeners = new Set<() => void>()

function notify() { _listeners.forEach(fn => fn()) }

function subscribe(fn: () => void) {
  _listeners.add(fn)
  return () => _listeners.delete(fn)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (e.key !== LS_KEY && e.key !== null) return
    _favs = loadSet()
    notify()
  })
}

function getSnapshot() { return _favs }

// Prerendered pages have no saved favorites; the real set applies after hydration.
const NO_FAVORITES = new Set<number>()
function getServerSnapshot() { return NO_FAVORITES }

export function useFavorites() {
  const favs = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  const isFav = useCallback((id: number) => favs.has(id), [favs])

  const toggle = useCallback((id: number) => {
    // From storage, not from memory: another tab may have changed it since.
    const next = loadSet()
    if (next.has(id)) next.delete(id)
    else next.add(id)
    _favs = next
    writeLocal(LS_KEY, JSON.stringify([...next]))
    notify()
  }, [])

  return { isFav, toggle, favCount: favs.size }
}
