export const CHUNK_RECOVERY_KEY = 'vite-preload-recovery'
/** A recovery reload is allowed again after this long, so a later deploy in
 * the same tab is still recovered but a chunk that stays missing never loops. */
export const CHUNK_RECOVERY_GAP_MS = 5 * 60_000

/**
 * Whether a failed chunk should reload the page now; records the reload when
 * it should. No reload while offline, within the gap since the last one, or
 * when session storage is unusable (the loop guard could not be kept).
 */
export function shouldRecoverChunk(online: boolean, storage: Pick<Storage, 'getItem' | 'setItem'>, now = Date.now()): boolean {
  if (!online) return false
  try {
    const last = Number(storage.getItem(CHUNK_RECOVERY_KEY)) || 0
    if (now - last < CHUNK_RECOVERY_GAP_MS) return false
    storage.setItem(CHUNK_RECOVERY_KEY, String(now))
    return true
  } catch {
    return false
  }
}
