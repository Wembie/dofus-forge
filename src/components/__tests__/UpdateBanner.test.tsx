// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'
import { ChunkError } from '@/ui/ChunkError.tsx'
import { UpdateBanner } from '../UpdateBanner.tsx'

let visibility: DocumentVisibilityState = 'visible'
const fetchMock = vi.fn(async () => new Response(JSON.stringify({ version: __APP_VERSION__, data: __DATA_REV__ })))

function setVisibility(v: DocumentVisibilityState) {
  visibility = v
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
}

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

describe('UpdateBanner', () => {
  it('checks at most once a minute across quick tab switches', () => {
    render(<UpdateBanner />)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    for (let i = 0; i < 5; i++) { setVisibility('hidden'); act(() => { vi.advanceTimersByTime(5_000) }); setVisibility('visible') }
    expect(fetchMock).toHaveBeenCalledTimes(1)
    act(() => { vi.advanceTimersByTime(60_000) })
    setVisibility('hidden')
    setVisibility('visible')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not poll while the tab is hidden', () => {
    render(<UpdateBanner />)
    setVisibility('hidden')
    act(() => { vi.advanceTimersByTime(60 * 60_000) })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['new game data under the same app version', { version: __APP_VERSION__, data: 'other' }, true],
    ['the same version and data (none)', { version: __APP_VERSION__, data: __DATA_REV__ }, false],
    ['a deploy that does not name its data (none)', { version: __APP_VERSION__ }, false],
  ])('notice for %s', async (_, deployed, shown) => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(deployed)))
    render(<UpdateBanner />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.queryByRole('status') !== null).toBe(shown)
  })

  it('stops checking once a newer version was found', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ version: '999.0.0' })))
    render(<UpdateBanner />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    act(() => { vi.advanceTimersByTime(60 * 60_000) })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('stays under an open window, while a failed window shows its notice above', async () => {
    const css = document.createElement('style')
    css.textContent = ['ui/shell.css', 'ui/langSuggestion.css', 'features/cosmetics/eventTeaser.css']
      .map(file => readFileSync(join(__dirname, '../..', file), 'utf8')).join('\n')
    document.head.append(css)
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ version: '999.0.0' })))
    const { container } = render(<><UpdateBanner /><ChunkError /><i className="lang-suggest" /><i className="event-teaser" /></>)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    const layer = (selector: string) => Number(getComputedStyle(container.querySelector(selector)!).zIndex)
    const DIALOG = 50, MOBILE_BAR = 40
    for (const notice of ['[role="status"]', '.lang-suggest', '.event-teaser']) {
      expect(layer(notice)).toBeLessThan(DIALOG)
      expect(layer(notice)).toBeGreaterThan(MOBILE_BAR)
    }
    expect(layer('[role="alert"]')).toBeGreaterThan(DIALOG)
    css.remove()
  })
})
