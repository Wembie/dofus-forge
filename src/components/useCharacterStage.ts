import { useEffect, useState } from 'react'
import { safeLazy } from '@/ui/safeLazy.ts'
import { getCharacterMode, MOTION_SETTINGS_EVENT } from '@/lib/motionSettings.ts'

function useCharacterMode() {
  const [mode, setMode] = useState(getCharacterMode)
  useEffect(() => {
    const sync = () => setMode(getCharacterMode())
    window.addEventListener(MOTION_SETTINGS_EVENT, sync)
    return () => window.removeEventListener(MOTION_SETTINGS_EVENT, sync)
  }, [])
  return mode
}

/** Stands in for a stage whose code could not load: reports it, so the host shows its portrait. */
function StageUnavailable({ onError }: { onError?: () => void }) {
  useEffect(() => { onError?.() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

export const LazyCharacterStage = safeLazy(() => import('./CharacterStage.tsx'), m => m.CharacterStage, StageUnavailable)

/** Animated character on/off; drops back to the 2D portrait once it fails to load.
 * Pass the character's identity (e.g. `${breed}-${gender}`) so a failure on one
 * character doesn't permanently stick every character after it to 2D. Choosing
 * 3D again in Settings also retries. */
export function useCharacterStage(identity?: string | number) {
  const mode = useCharacterMode()
  const [failed, setFailed] = useState(false)
  // Reset while rendering, not in an effect: a stage that fails as it mounts
  // reports it before its host's effects run, and they would undo it.
  const attempt = `${mode}:${identity}`
  const [last, setLast] = useState(attempt)
  if (last !== attempt) {
    setLast(attempt)
    setFailed(false)
  }
  return { show: mode === '3d' && !failed, fail: () => setFailed(true) }
}
