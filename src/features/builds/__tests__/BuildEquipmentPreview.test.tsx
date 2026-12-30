// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import '@/test/i18n.ts'
import type { BuildSnapshot } from '@/store/buildStore.ts'

const still = vi.hoisted(() => vi.fn(async () => ({ url: 'data:image/png;base64,still', ground: 0 })))
vi.mock('../characterStill.ts', () => ({ characterStill: still }))

import { BuildEquipmentPreview } from '../BuildEquipmentPreview.tsx'

const snapshot = { c: 'iop', g: 'm', e: [] } as unknown as BuildSnapshot
let ready: DocumentReadyState = 'loading'

beforeEach(() => {
  still.mockClear()
  ready = 'loading'
  vi.spyOn(document, 'readyState', 'get').mockImplementation(() => ready)
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private cb: IntersectionObserverCallback) {}
    observe() { this.cb([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver) }
    disconnect() {}
  })
  vi.stubGlobal('requestIdleCallback', (fn: () => void) => { fn(); return 1 })
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve() })

describe('BuildEquipmentPreview character still', () => {
  it('draws the dressed character as soon as it is on screen by default', async () => {
    render(<BuildEquipmentPreview snapshot={snapshot} equipment={null} classSlug="iop" />)
    await flush()
    expect(still).toHaveBeenCalledTimes(1)
  })

  it('with deferStill keeps the class portrait until the page has loaded', async () => {
    const { container } = render(<BuildEquipmentPreview snapshot={snapshot} equipment={null} classSlug="iop" deferStill />)
    await flush()
    expect(still).not.toHaveBeenCalled()
    expect(container.querySelector('.sheet-figure.is-portrait')).toBeTruthy()
    ready = 'complete'
    await act(async () => { window.dispatchEvent(new Event('load')) })
    await flush()
    expect(still).toHaveBeenCalledTimes(1)
  })
})
