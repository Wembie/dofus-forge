import { useEffect, useState } from 'react'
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

/** Animated character on/off; drops back to the 2D portrait once it fails to load.
 * Pass the character's identity (e.g. `${breed}-${gender}`) so a failure on one
 * character doesn't permanently stick every character after it to 2D. */
export function useCharacterStage(identity?: string | number) {
  const mode = useCharacterMode()
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [identity])
  return { show: mode === '3d' && !failed, fail: () => setFailed(true) }
}
