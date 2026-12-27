import { useEffect, useSyncExternalStore } from 'react'

export const CHANGELOG_SEEN_KEY = 'dofus-forge-changelog-seen'
const SEEN_EVENT = 'dofus-forge:changelog-seen'

/** Compares dotted versions part by part ("0.4.10" is newer than "0.4.9"). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0)
  const pb = b.split('.').map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return Math.sign(diff)
  }
  return 0
}

export function readChangelogSeen(): string | null {
  try { return localStorage.getItem(CHANGELOG_SEEN_KEY) } catch { return null }
}

export function markChangelogSeen(version: string) {
  const seen = readChangelogSeen()
  if (seen && compareVersions(seen, version) >= 0) return
  try { localStorage.setItem(CHANGELOG_SEEN_KEY, version) } catch { return }
  window.dispatchEvent(new Event(SEEN_EVENT))
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === CHANGELOG_SEEN_KEY) onChange() }
  window.addEventListener(SEEN_EVENT, onChange)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(SEEN_EVENT, onChange)
    window.removeEventListener('storage', onStorage)
  }
}

/**
 * True when `latest` is newer than the last version whose What's New the
 * player opened. A first visit has nothing stored: it records `latest`
 * without a dot, so only releases that come after it count as news.
 * False on the server and while hydrating.
 */
export function useChangelogUnread(latest: string): boolean {
  const seen = useSyncExternalStore(subscribe, readChangelogSeen, () => undefined)
  useEffect(() => {
    if (readChangelogSeen() === null) markChangelogSeen(latest)
  }, [latest])
  return typeof seen === 'string' && compareVersions(latest, seen) > 0
}
