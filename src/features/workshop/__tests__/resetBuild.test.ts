import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useBuildStore } from '@/store/buildStore.ts'
import { useHistoryStore, trackBuildChange } from '@/store/historyStore.ts'
import { useToastStore, ACTION_TOAST_MS } from '@/store/toastStore.ts'
import { resetBuildWithUndo } from '../resetBuild.ts'

useBuildStore.subscribe(trackBuildChange)

const labels = { done: 'Build reset', undo: 'Undo' }
const build = () => useBuildStore.getState()
const toasts = () => useToastStore.getState().toasts

beforeEach(() => {
  vi.useFakeTimers()
  build().reset()
  useHistoryStore.getState().clear()
  useToastStore.setState({ toasts: [] })
})
afterEach(() => vi.useRealTimers())

describe('resetBuildWithUndo', () => {
  it('empties the planner and offers an undo toast that restores the build', () => {
    build().setClass('iop')
    build().setLevel(140)
    build().setLinkedBuildId('cloud-1')

    resetBuildWithUndo(labels)

    expect(build().selectedClass).toBeNull()
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0].message).toBe('Build reset')
    expect(toasts()[0].action?.label).toBe('Undo')

    toasts()[0].action!.onRun()
    expect(build().selectedClass).toBe('iop')
    expect(build().level).toBe(140)
    expect(build().linkedBuildId).toBe('cloud-1')
  })

  it('keeps the undo toast on screen long enough to reach its button', () => {
    build().setClass('iop')
    resetBuildWithUndo(labels)
    vi.advanceTimersByTime(ACTION_TOAST_MS - 1)
    expect(toasts()).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(toasts()).toHaveLength(0)
  })

  it('shows no toast when there was nothing to reset', () => {
    resetBuildWithUndo(labels)
    expect(toasts()).toHaveLength(0)
    expect(useHistoryStore.getState().canUndo).toBe(false)
  })

  it('a second reset in a row keeps the build one undo away', () => {
    build().setClass('iop')
    build().setLevel(140)
    resetBuildWithUndo(labels)
    resetBuildWithUndo(labels)
    expect(useHistoryStore.getState().canUndo).toBe(true)
    toasts()[0].action!.onRun()
    expect(build().selectedClass).toBe('iop')
    expect(build().level).toBe(140)
  })

  it('the toast leaves once a new build is started, so its button never undoes that one', () => {
    build().setClass('iop')
    resetBuildWithUndo(labels)
    build().setClass('cra')
    expect(toasts()).toHaveLength(0)
    expect(build().selectedClass).toBe('cra')
  })

  it('the toast leaves when Ctrl+Z already brought the build back', () => {
    build().setClass('iop')
    resetBuildWithUndo(labels)
    useHistoryStore.getState().undo()
    expect(build().selectedClass).toBe('iop')
    expect(toasts()).toHaveLength(0)
  })
})
