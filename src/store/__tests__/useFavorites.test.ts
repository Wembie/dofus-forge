// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

const KEY = 'dofus-forge-favorites-v1'
const saved = () => JSON.parse(localStorage.getItem(KEY) ?? '[]')

/** A fresh copy of the module, as a browser tab would load it. */
async function openTab() {
  vi.resetModules()
  const { useFavorites } = await import('../useFavorites.ts')
  return renderHook(() => useFavorites()).result
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('useFavorites', () => {
  it('keeps the items starred in another tab', async () => {
    const a = await openTab()
    const b = await openTab()
    act(() => a.current.toggle(111))
    act(() => b.current.toggle(222))
    expect(saved()).toEqual([111, 222])
  })

  it('shows what another tab changed', async () => {
    const tab = await openTab()
    localStorage.setItem(KEY, '[7]')
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: KEY })) })
    expect(tab.current.isFav(7)).toBe(true)
  })

  it('still stars items for this page when storage is full', async () => {
    const tab = await openTab()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
    act(() => tab.current.toggle(7))
    act(() => tab.current.toggle(8))
    expect(tab.current.favCount).toBe(2)
    act(() => tab.current.toggle(7))
    expect(tab.current.isFav(7)).toBe(false)
  })
})
