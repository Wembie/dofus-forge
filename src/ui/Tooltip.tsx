import type { ReactNode } from 'react'
import { cn } from './cn'
import { useBreakdownToggle } from './useBreakdownToggle.ts'

type TooltipSide = 'top' | 'bottom' | 'left' | 'right'

type TooltipProps = {
  content:    ReactNode
  children:   ReactNode
  side?:      TooltipSide
  className?: string
  /** Read before the value by screen readers, e.g. the stat it belongs to. */
  label?:     string
}

const positionCls: Record<TooltipSide, string> = {
  top:    'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left:   'right-full top-1/2 -translate-y-1/2 mr-2',
  right:  'left-full top-1/2 -translate-y-1/2 ml-2',
}

/** Detail shown on hover, or pinned with a click, a tap or Enter/Space; Esc or a tap elsewhere closes it. */
export function Tooltip({ content, children, side = 'top', className, label }: TooltipProps) {
  const { open, panelId, triggerRef, panelRef, triggerProps } = useBreakdownToggle<HTMLButtonElement>()
  return (
    <div className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        className="inline-flex items-baseline cursor-help rounded-[3px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{ margin: 0, padding: 0, border: 0, background: 'none', color: 'inherit', font: 'inherit', outlineColor: 'var(--accent)' }}
        {...triggerProps}
      >
        {label && <span className="sr-only">{label}: </span>}
        {children}
      </button>
      {open && (
        <div
          ref={node => { panelRef.current = node }}
          id={panelId}
          role="tooltip"
          className={cn(
            'absolute z-50 whitespace-nowrap text-left',
            'rounded-[5px] border text-[12px] px-2.5 py-2',
            positionCls[side],
            className,
          )}
          style={{
            background:  'var(--surface)',
            borderColor: 'var(--line)',
            color:       'var(--text)',
            boxShadow:   '0 8px 24px rgb(0 0 0 / 0.3)',
          }}
        >
          {content}
        </div>
      )}
    </div>
  )
}
