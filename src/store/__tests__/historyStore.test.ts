import { describe, it, expect, beforeEach } from 'vitest'
import { useBuildStore } from '../buildStore.ts'
import { useHistoryStore, trackBuildChange } from '../historyStore.ts'

// Wire the tracker the way useHistory() does in the app.
useBuildStore.subscribe(trackBuildChange)

const build = () => useBuildStore.getState()
const history = () => useHistoryStore.getState()

beforeEach(() => {
  build().reset()
  history().clear()
  build().setClass('iop')
})

describe('history: undo / redo', () => {
  it('redo works after undo (undo is not recorded as a new change)', () => {
    build().setLevel(150)
    build().setLevel(120)
    history().undo()
    expect(build().level).toBe(150)
    expect(history().canRedo).toBe(true)
    history().redo()
    expect(build().level).toBe(120)
  })

  it('records the next real edit after an undo, even if it repeats the undone one', () => {
    build().setLevel(150)
    history().undo()
    expect(build().level).toBe(200)
    build().setLevel(150)
    expect(history().canUndo).toBe(true)
    history().undo()
    expect(build().level).toBe(200)
  })

  it('keeps the link to the published build when undoing / redoing', () => {
    build().setLinkedBuildId('cloud-1')
    build().setLevel(150)
    history().undo()
    expect(build().linkedBuildId).toBe('cloud-1')
    history().redo()
    expect(build().linkedBuildId).toBe('cloud-1')
  })

  it('keeps the remix origin when undoing', () => {
    build().setForkOf('orig-1')
    build().setLevel(150)
    history().undo()
    expect(build().forkOf).toBe('orig-1')
  })

  it('clear() forgets the last recorded state', () => {
    build().setLevel(150)
    history().clear()
    build().reset()
    build().setClass('iop')
    build().setLevel(150)
    expect(history().past.length).toBeGreaterThan(0)
  })
})

describe('history: undoing a build reset', () => {
  function resetLikeThePlanner() {
    history().clearForReset(build())
    build().reset()
  }

  it('brings the reset build back with one undo', () => {
    build().setLevel(150)
    resetLikeThePlanner()
    expect(build().selectedClass).toBeNull()
    expect(history().canUndo).toBe(true)
    history().undo()
    expect(build().selectedClass).toBe('iop')
    expect(build().level).toBe(150)
    expect(history().canUndo).toBe(false)
    expect(history().canRedo).toBe(false)
  })

  it('restores the published link and the remix origin of the reset build', () => {
    build().setLinkedBuildId('cloud-9')
    resetLikeThePlanner()
    history().undo()
    expect(build().linkedBuildId).toBe('cloud-9')

    build().setLinkedBuildId(null)
    build().setForkOf('orig-9')
    resetLikeThePlanner()
    history().undo()
    expect(build().forkOf).toBe('orig-9')
    expect(build().linkedBuildId).toBeNull()
  })

  it('drops the backup once a new build is started', () => {
    build().setLevel(150)
    resetLikeThePlanner()
    build().setClass('cra')
    expect(history().canUndo).toBe(false)
    history().undo()
    expect(build().selectedClass).toBe('cra')
  })

  it('records edits normally after restoring', () => {
    build().setLevel(150)
    resetLikeThePlanner()
    history().undo()
    build().setLevel(120)
    history().undo()
    expect(build().level).toBe(150)
  })

  it('does nothing extra when the planner was already empty', () => {
    build().reset()
    history().clear()
    resetLikeThePlanner()
    expect(history().canUndo).toBe(false)
    history().undo()
    expect(build().selectedClass).toBeNull()
  })

  it('clear() forgets the reset backup', () => {
    resetLikeThePlanner()
    history().clear()
    history().undo()
    expect(build().selectedClass).toBeNull()
  })
})
