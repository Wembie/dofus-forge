import { useTranslation } from 'react-i18next'

/** A small "loading" line for lazy panels and pages: a pulsing ember dot
 * and a label, announced politely. The pulse stops under reduced motion. */
export function LoadingStatus({ label, className = '' }: { label: string; className?: string }) {
  return (
    <div role="status" className={`flex items-center justify-center gap-2 py-6 text-sm ${className}`} style={{ color: 'var(--ink-faint)' }}>
      <span aria-hidden="true" className="h-2 w-2 rounded-full animate-pulse motion-reduce:animate-none" style={{ background: 'var(--gold)' }} />
      <span>{label}</span>
    </div>
  )
}

/** Shown while a window's code downloads after its button was pressed, so
 * the button never seems dead on a slow connection. */
export function WindowLoading() {
  const { t } = useTranslation()
  return (
    <div className="fixed inset-x-0 bottom-6 z-50 flex justify-center pointer-events-none">
      <div className="rounded-full px-4" style={{ background: 'var(--surface-panel)', border: '1px solid var(--metal-edge)', boxShadow: 'var(--shadow-frame)' }}>
        <LoadingStatus label={t('loading_panel')} className="py-2" />
      </div>
    </div>
  )
}
