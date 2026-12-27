// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LONG_PRESS_MS, pieceGestures } from '../pieceGestures.ts'

function Piece({ pin, veto }: { pin: () => void; veto: () => void }) {
  return <button type="button" {...pieceGestures(pin, veto)}>piece</button>
}

// jsdom has no PointerEvent, so fireEvent would drop pointerType.
if (typeof window.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends MouseEvent {
    pointerType: string
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init)
      this.pointerType = init.pointerType ?? ''
    }
  }
  window.PointerEvent = PointerEventPolyfill as unknown as typeof PointerEvent
}

let pin: ReturnType<typeof vi.fn<() => void>>, veto: ReturnType<typeof vi.fn<() => void>>
beforeEach(() => {
  vi.useFakeTimers()
  pin = vi.fn<() => void>(); veto = vi.fn<() => void>()
  render(<Piece pin={pin} veto={veto} />)
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const piece = () => screen.getByRole('button', { name: 'piece' })

describe('pin and veto gestures on a Forger piece', () => {
  it('pins on click and vetoes on right click with a mouse', () => {
    fireEvent.pointerDown(piece(), { pointerType: 'mouse' })
    fireEvent.click(piece())
    expect(pin).toHaveBeenCalledTimes(1)
    fireEvent.pointerDown(piece(), { pointerType: 'mouse', button: 2 })
    fireEvent.contextMenu(piece())
    expect(veto).toHaveBeenCalledTimes(1)
    expect(pin).toHaveBeenCalledTimes(1)
  })

  it('pins on a short tap', () => {
    fireEvent.pointerDown(piece(), { pointerType: 'touch' })
    act(() => { vi.advanceTimersByTime(LONG_PRESS_MS - 100) })
    fireEvent.pointerUp(piece(), { pointerType: 'touch' })
    fireEvent.click(piece())
    expect(pin).toHaveBeenCalledTimes(1)
    expect(veto).not.toHaveBeenCalled()
  })

  it('vetoes on a long press without also pinning (iOS: no contextmenu)', () => {
    fireEvent.pointerDown(piece(), { pointerType: 'touch' })
    act(() => { vi.advanceTimersByTime(LONG_PRESS_MS) })
    fireEvent.pointerUp(piece(), { pointerType: 'touch' })
    fireEvent.click(piece())
    expect(veto).toHaveBeenCalledTimes(1)
    expect(pin).not.toHaveBeenCalled()
  })

  it('vetoes once when Android also fires contextmenu, before or after the timer', () => {
    fireEvent.pointerDown(piece(), { pointerType: 'touch' })
    act(() => { vi.advanceTimersByTime(LONG_PRESS_MS) })
    fireEvent.contextMenu(piece())
    expect(veto).toHaveBeenCalledTimes(1)

    fireEvent.pointerDown(piece(), { pointerType: 'touch' })
    fireEvent.contextMenu(piece())
    act(() => { vi.advanceTimersByTime(LONG_PRESS_MS) })
    expect(veto).toHaveBeenCalledTimes(2)
    expect(pin).not.toHaveBeenCalled()
  })

  it('does not veto when the finger slides off the piece', () => {
    fireEvent.pointerDown(piece(), { pointerType: 'touch' })
    fireEvent.pointerLeave(piece(), { pointerType: 'touch' })
    act(() => { vi.advanceTimersByTime(LONG_PRESS_MS * 2) })
    expect(veto).not.toHaveBeenCalled()
  })
})
