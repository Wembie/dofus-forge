import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** How long a lazy tool may take before its loading line appears: a warm
 * chunk resolves well within it, so cached opens neither flash nor announce. */
export const LAZY_FALLBACK_DELAY_MS = 180

function useDelayElapsed(delayMs: number) {
  const [elapsed, setElapsed] = useState(delayMs <= 0)
  useEffect(() => {
    if (delayMs <= 0) return
    const id = setTimeout(() => setElapsed(true), delayMs)
    return () => clearTimeout(id)
  }, [delayMs])
  return elapsed
}

/** A small "loading" line for lazy panels and pages: a static ember dot and
 * a label, announced politely once. With `delayMs` it first holds the same
 * box empty and silent, so the panel keeps its height without a flash. */
export function LoadingStatus({ label, className = '', delayMs = 0 }: { label: string; className?: string; delayMs?: number }) {
  const elapsed = useDelayElapsed(delayMs)
  const box = `flex items-center justify-center gap-2 py-6 text-sm ${className}`
  if (!elapsed) return <div aria-hidden="true" className={box}><span className="h-5" /></div>
  return (
    <div role="status" className={box} style={{ color: 'var(--ink-faint)' }}>
      <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: 'var(--gold)' }} />
      <span>{label}</span>
    </div>
  )
}

/** Shown while a window's code downloads after its button was pressed, so
 * the button never seems dead on a slow connection. Silent on warm opens. */
export function WindowLoading({ delayMs = LAZY_FALLBACK_DELAY_MS }: { delayMs?: number }) {
  const { t } = useTranslation()
  const elapsed = useDelayElapsed(delayMs)
  if (!elapsed) return null
  return (
    <div className="fixed inset-x-0 bottom-6 z-50 flex justify-center pointer-events-none">
      <div className="rounded-full px-4" style={{ background: 'var(--surface-panel)', border: '1px solid var(--metal-edge)', boxShadow: 'var(--shadow-frame)' }}>
        <LoadingStatus label={t('loading_panel')} className="py-2" />
      </div>
    </div>
  )
}
