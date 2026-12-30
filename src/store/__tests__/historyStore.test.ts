import { describe, it, expect, beforeEach } from 'vitest'
import { decodeBuild, encodeBuild } from '@/features/share/codec.ts'
import { useBuildStore } from '../buildStore.ts'
import { openBuild, openedBuild, replaceBuild, useHistoryStore, trackBuildChange } from '../historyStore.ts'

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

describe('history: typing', () => {
  const type = (text: string) => { for (let i = 1; i <= text.length; i++) build().setBuildName(text.slice(0, i)) }

  it('a name typed letter by letter is one step, so the gear changes stay in reach', () => {
    build().setLevel(150)
    type('A build name longer than the forty steps the history keeps')
    history().undo()
    expect(build().buildName).toBe('')
    expect(build().level).toBe(150)
    history().undo()
    expect(build().level).toBe(200)
  })

  it('the signature of a forged piece is one step, apart from the name', () => {
    build().equipItem('hat', 1)
    build().setRune('hat', 'Vitality', 5)
    type('Mine')
    for (const s of ['W', 'We', 'Web']) build().setForjamagoName('hat', s)
    history().undo()
    expect(build().forjamagoNames.hat ?? '').toBe('')
    expect(build().buildName).toBe('Mine')
    history().undo()
    expect(build().buildName).toBe('')
    expect(build().runes.hat).toEqual({ Vitality: 5 })
  })

  it('typing after another change or an undo starts a new step', () => {
    type('Ab')
    build().setLevel(150)
    type('Cd')
    history().undo()
    expect(build().buildName).toBe('Ab')
    type('Ef')
    history().undo()
    expect(build().buildName).toBe('Ab')
    history().undo()
    expect(build().level).toBe(200)
    expect(build().buildName).toBe('Ab')
  })
})

describe('history: another build loaded over this one', () => {
  function loadFriend() {
    replaceBuild(() => build().applySnapshot({ v: 1, c: 'cra', l: 90, a: [0, 0, 0, 0, 0, 0], s: 0, e: [] }))
  }

  it('undo returns to the build with its published link, redo leaves it behind', () => {
    build().setLinkedBuildId('cloud-1')
    loadFriend()
    expect(build().linkedBuildId).toBeNull()
    build().setLevel(80)
    history().undo()
    expect(build().linkedBuildId).toBeNull()
    history().undo()
    expect(build().selectedClass).toBe('iop')
    expect(build().linkedBuildId).toBe('cloud-1')
    history().redo()
    expect(build().selectedClass).toBe('cra')
    expect(build().linkedBuildId).toBeNull()
  })

  it('keeps the link the loaded build got when it was published', () => {
    build().setForkOf('orig-1')
    loadFriend()
    build().setLinkedBuildId('cloud-2')
    history().undo()
    expect(build().forkOf).toBe('orig-1')
    expect(build().linkedBuildId).toBeNull()
    history().redo()
    expect(build().linkedBuildId).toBe('cloud-2')
  })

  it('keeps the link the first build got when it was published after going back to it', () => {
    loadFriend()
    history().undo()
    build().setLinkedBuildId('cloud-1')
    history().redo()
    expect(build().linkedBuildId).toBeNull()
    history().undo()
    expect(build().selectedClass).toBe('iop')
    expect(build().linkedBuildId).toBe('cloud-1')
  })

  it('loading the very build on screen keeps its published link', () => {
    build().setLinkedBuildId('cloud-1')
    const same = decodeBuild(encodeBuild(build()))!
    replaceBuild(() => build().applySnapshot(same))
    expect(build().linkedBuildId).toBe('cloud-1')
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

  it('gives each side of an import the name it was opened with', () => {
    const named = (n: string, c: string) => ({ v: 1, c, l: 90, a: [0, 0, 0, 0, 0, 0], s: 0, e: [], n }) as never
    openBuild(() => build().applySnapshot(named('Published', 'cra')))
    const mine = openedBuild()
    replaceBuild(() => build().applySnapshot(named('Imported', 'iop')))
    expect(openedBuild()).toEqual({ name: 'Imported' })
    useHistoryStore.getState().undo()
    expect(openedBuild()).toBe(mine)
    useHistoryStore.getState().redo()
    expect(openedBuild()).toEqual({ name: 'Imported' })
  })
})
