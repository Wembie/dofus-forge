// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { scrollerOf, useInfiniteList } from '../useInfiniteList.ts'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function box(overflowY: string, parent?: HTMLElement) {
  const el = document.createElement('div')
  el.style.overflowY = overflowY
  ;(parent ?? document.body).appendChild(el)
  return el
}

describe('scrollerOf', () => {
  it('is the element itself when it scrolls', () => {
    const el = box('auto')
    expect(scrollerOf(el)).toBe(el)
  })

  it('climbs to the nearest scrolling ancestor when a layout lets the element grow', () => {
    const outer = box('auto'), mid = box('visible', outer), el = box('visible', mid)
    expect(scrollerOf(el)).toBe(outer)
  })

  it('is null (the viewport) when nothing scrolls', () => {
    expect(scrollerOf(box('visible'))).toBeNull()
    expect(scrollerOf(null)).toBeNull()
  })
})

describe('useInfiniteList', () => {
  it('observes against the element that actually scrolls and resets it when the list changes', () => {
    const roots: (Element | Document | null | undefined)[] = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(_cb: IntersectionObserverCallback, opts?: IntersectionObserverInit) { roots.push(opts?.root) }
      observe() {}
      disconnect() {}
    })
    function List({ items }: { items: number[] }) {
      const root = useRef<HTMLDivElement>(null)
      const { visible, sentinel, more } = useInfiniteList(items, root, 2)
      // The phone catalogue: the list itself does not scroll, its window does
      return (
        <div data-testid="window" style={{ overflowY: 'auto' }}>
          <div ref={root} style={{ overflowY: 'visible' }}>
            {visible.map(i => <p key={i}>{i}</p>)}
            {more && <div ref={sentinel} />}
          </div>
        </div>
      )
    }
    const scrollTo = vi.fn()
    const original = HTMLElement.prototype.scrollTo
    HTMLElement.prototype.scrollTo = scrollTo
    try {
      const { getByTestId, rerender } = render(<List items={[1, 2, 3, 4, 5]} />)
      const win = getByTestId('window')
      expect(roots.at(-1)).toBe(win)
      scrollTo.mockClear()
      rerender(<List items={[6, 7, 8]} />)
      expect(scrollTo).toHaveBeenCalledWith({ top: 0 })
      expect(scrollTo.mock.contexts[0]).toBe(win)
    } finally {
      HTMLElement.prototype.scrollTo = original
    }
  })
})
