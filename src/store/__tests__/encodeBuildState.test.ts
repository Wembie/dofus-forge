import { beforeEach, describe, expect, it, vi } from 'vitest'

const encodeCalls = vi.hoisted(() => ({ count: 0 }))
vi.mock('@/features/share/codec.ts', async importOriginal => {
  const codec = await importOriginal<typeof import('@/features/share/codec.ts')>()
  return { ...codec, encodeBuild: (...args: Parameters<typeof codec.encodeBuild>) => { encodeCalls.count++; return codec.encodeBuild(...args) } }
})

import { useBuildStore, useDracorunes } from '../buildStore.ts'
import { encodeBuildState, trackBuildChange, useHistoryStore } from '../historyStore.ts'

const build = () => useBuildStore.getState()

beforeEach(() => {
  build().reset()
  useHistoryStore.getState().clear()
  useDracorunes.setState({ applied: {} })
  build().setClass('iop')
  encodeCalls.count = 0
})

describe('encodeBuildState', () => {
  it('encodes a build state once however many subscribers ask for it', () => {
    build().setLevel(150)
    const state = build()
    trackBuildChange(state)          // history tracker, which also pushes
    const url = encodeBuildState(state) // address bar
    encodeBuildState(state)             // brand link
    expect(encodeCalls.count).toBe(1)
    expect(useHistoryStore.getState().past.at(-1)).toBe(url)
  })

  it('a new state, or other staged Dracorunes, is encoded again', () => {
    const first = encodeBuildState(build())
    build().setLevel(120)
    const second = encodeBuildState(build())
    expect(second).not.toBe(first)
    expect(encodeCalls.count).toBe(2)
    useDracorunes.setState({ applied: {} })
    encodeBuildState(build())
    expect(encodeCalls.count).toBe(3)
  })
})
