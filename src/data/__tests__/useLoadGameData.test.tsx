// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, cleanup } from '@testing-library/react'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { useDataStore } from '@/store/dataStore.ts'

const idle = vi.hoisted(() => ({ run: null as null | (() => void) }))
vi.mock('@/lib/yieldToMain.ts', () => ({
  whenIdle: (run: () => void) => { idle.run = run; return () => { idle.run = null } },
  yieldToMain: async () => {},
}))
const { useLoadGameData } = await import('../useLoadGameData.ts')

const load = vi.fn(async () => {})
afterEach(() => { cleanup(); load.mockClear(); idle.run = null })

describe('useLoadGameData', () => {
  it('loads at once by default', () => {
    useDataStore.setState({ load, equipment: null })
    renderHook(() => useLoadGameData())
    expect(load).toHaveBeenCalledOnce()
  })

  it('with idle, waits for the browser to be idle before parsing the catalog', () => {
    useDataStore.setState({ load, equipment: null })
    renderHook(() => useLoadGameData({ idle: true }))
    expect(load).not.toHaveBeenCalled()
    idle.run!()
    expect(load).toHaveBeenCalledOnce()
  })

  it('with idle, does not wait when the catalog is already loaded', () => {
    useDataStore.setState({ load, equipment: [] as AppItem[] })
    renderHook(() => useLoadGameData({ idle: true }))
    expect(load).toHaveBeenCalledOnce()
    expect(idle.run).toBeNull()
  })
})
