import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Wide reference table wrapper: a named, keyboard-scrollable region. It only
 * stays in the Tab order while the table actually overflows, so a table that
 * fits adds no extra stop; prerendered HTML starts focusable for that reason. */
export function TableScroll({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [overflows, setOverflows] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setOverflows(el.scrollWidth > el.clientWidth + 1)
    measure()
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className="rd-table-scroll" role="region" aria-label={label} tabIndex={overflows ? 0 : undefined}>
      {children}
    </div>
  )
}
