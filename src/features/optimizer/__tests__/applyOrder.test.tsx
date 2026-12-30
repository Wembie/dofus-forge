// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import '@/test/i18n.ts'
import { useBuildStore, type BuildSnapshot } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { trackBuildChange, useHistoryStore } from '@/store/historyStore.ts'
import { makeDefaultConfig } from '../forgeConfig.ts'
import { useForge } from '../useForge.ts'

useBuildStore.subscribe(trackBuildChange)
const build = () => useBuildStore.getState()
const friend: BuildSnapshot = { v: 1, c: 'cra', n: 'Friend', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: [] }

function importOrder() {
  const { result } = renderHook(() => useForge({ open: true, onClose: () => {} }))
  let undo = () => {}
  act(() => { undo = result.current.applyOrder({ config: makeDefaultConfig(), picks: { required: [], banned: [] }, build: friend }) })
  expect(build().buildName).toBe('Friend')
  expect(build().linkedBuildId).toBeNull()
  return () => act(undo)
}

beforeEach(() => {
  build().reset()
  useHistoryStore.getState().clear()
  useDataStore.setState({ equipment: [], sets: [] })
  build().setClass('iop')
  build().setBuildName('Mine')
})
afterEach(cleanup)

describe('undoing an imported order with gear', () => {
  it('the notice\'s button brings the published link back, and Ctrl+Z after it drops it again', () => {
    build().setLinkedBuildId('cloud-1')
    importOrder()()
    expect(build().buildName).toBe('Mine')
    expect(build().linkedBuildId).toBe('cloud-1')
    act(() => useHistoryStore.getState().undo())
    expect(build().buildName).toBe('Friend')
    expect(build().linkedBuildId).toBeNull()
  })

  it('Ctrl+Z brings the remix origin back', () => {
    build().setForkOf('orig-1')
    importOrder()
    act(() => useHistoryStore.getState().undo())
    expect(build().buildName).toBe('Mine')
    expect(build().forkOf).toBe('orig-1')
  })
})
