import { describe, expect, it } from 'vitest'
import { slotTooltipShift } from '../tooltipPlacement.ts'

const box = (left: number, top: number, width = 48, height = 48) => ({ left, top, right: left + width, bottom: top + height })
const size = { width: 288, height: 400 }

describe('slotTooltipShift', () => {
  it('leaves a tooltip that already fits where CSS puts it (desktop)', () => {
    const viewport = { width: 1440, height: 900 }
    expect(slotTooltipShift(box(40, 280, 156, 64), size, 'right', viewport)).toEqual({ x: 0, y: 0 })
    expect(slotTooltipShift(box(500, 280, 156, 64), size, 'left', viewport)).toEqual({ x: 0, y: 0 })
    expect(slotTooltipShift(box(300, 770, 76, 76), { width: 288, height: 600 }, 'top', viewport)).toEqual({ x: 0, y: 0 })
  })

  it('pulls a right-side tooltip back inside a 320 px phone', () => {
    const shift = slotTooltipShift(box(16, 346), size, 'right', { width: 320, height: 740 })
    const left = 16 + 48 + 8 + shift.x
    expect(left).toBe(320 - 8 - 288)
    expect(left + 288).toBeLessThanOrEqual(312)
  })

  it('pushes a left-side tooltip off the left edge back in', () => {
    const shift = slotTooltipShift(box(250, 346), size, 'left', { width: 320, height: 740 })
    expect(250 - 8 - 288 + shift.x).toBe(8)
  })

  it('keeps a top tooltip on the last Dofus slot inside the screen and below the top edge', () => {
    const anchor = box(330, 300, 44, 60)
    const shift = slotTooltipShift(anchor, { width: 288, height: 600 }, 'top', { width: 390, height: 740 })
    const left = 352 + shift.x
    const top = 300 - 8 - 600 + shift.y
    expect(left).toBe(390 - 8 - 288)
    expect(top).toBe(8)
  })

  it('pins a tooltip taller than the screen to the top margin', () => {
    const shift = slotTooltipShift(box(16, 600), { width: 288, height: 900 }, 'right', { width: 320, height: 740 })
    expect(600 + shift.y).toBe(8)
  })

  it('pins a tooltip wider than the screen to the left margin', () => {
    const shift = slotTooltipShift(box(16, 100), { width: 400, height: 200 }, 'right', { width: 320, height: 740 })
    expect(16 + 48 + 8 + shift.x).toBe(8)
  })
})
