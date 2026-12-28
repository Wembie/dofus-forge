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
