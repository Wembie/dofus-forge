export type TooltipSide = 'right' | 'left' | 'top'

type Box = { left: number; right: number; top: number; bottom: number }

export const TOOLTIP_GAP = 8
export const VIEWPORT_MARGIN = 8

const fitInViewport = (start: number, size: number, viewport: number) =>
  size > viewport - 2 * VIEWPORT_MARGIN
    ? VIEWPORT_MARGIN
    : Math.min(Math.max(start, VIEWPORT_MARGIN), viewport - VIEWPORT_MARGIN - size)

/**
 * Where the slot tooltip lands with its CSS placement (beside the slot, or
 * above it starting at its centre), and the shift that keeps it on screen.
 * A tooltip that already fits gets { x: 0, y: 0 }, so desktop stays as it was.
 */
export function slotTooltipShift(
  anchor: Box,
  size: { width: number; height: number },
  side: TooltipSide,
  viewport: { width: number; height: number },
): { x: number; y: number } {
  const left = side === 'right' ? anchor.right + TOOLTIP_GAP
    : side === 'left' ? anchor.left - TOOLTIP_GAP - size.width
    : (anchor.left + anchor.right) / 2
  const top = side === 'top' ? anchor.top - TOOLTIP_GAP - size.height : anchor.top
  return {
    x: Math.round(fitInViewport(left, size.width, viewport.width) - left),
    y: Math.round(fitInViewport(top, size.height, viewport.height) - top),
  }
}
