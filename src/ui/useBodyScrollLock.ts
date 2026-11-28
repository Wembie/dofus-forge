import { useEffect } from 'react'

// Shared across every caller: a count, not a snapshot, so overlapping modals
// (an item picker open underneath La Forjadora, say) can't leave the body
// locked after both close in an order the naive save/restore didn't expect.
let lockCount = 0

function lock() {
  if (lockCount === 0) document.body.style.overflow = 'hidden'
  lockCount++
}

function unlock() {
  lockCount = Math.max(0, lockCount - 1)
  if (lockCount === 0) document.body.style.overflow = ''
}

export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    lock()
    return unlock
  }, [active])
}
