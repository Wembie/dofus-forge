// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { RouterProvider, createBrowserRouter } from 'react-router'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { useBuildStore, useDracorunes } from '@/store/buildStore.ts'
import { useHistory } from '@/store/useHistory.ts'
import { useHistoryStore } from '@/store/historyStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { ResumeDraft } from '@/features/workshop/ResumeDraft.tsx'
import { resetBuildWithUndo } from '@/features/workshop/resetBuild.ts'
import { decodeBuild, encodeBuild, encodeSnapshot } from '../codec.ts'
import { DRAFT_SAVE_MS, readDraft, useBuildDraft, writeDraft } from '../buildDraft.ts'
import { BuildUrlSync } from '../useBuildUrl.ts'

// The planner's own wiring: the address is read in a child, history and draft in the page.
function Planner({ preselect }: { preselect?: 'cra' }) {
  const { offer, resume, dismiss } = useBuildDraft()
  useHistory()
  useEffect(() => { if (preselect) useBuildStore.getState().setClass(preselect) }, [preselect])
  return <><BuildUrlSync />{offer && <ResumeDraft offer={offer} onResume={resume} onDismiss={dismiss} />}</>
}

const build = () => useBuildStore.getState()
const history = () => useHistoryStore.getState()
const catalog = [{ ankama_id: 1, name: 'x', level: 1, type: 'Hat', slot: 'hat', effects: [], set_id: null, image_url: null }] as AppItem[]
const settle = () => act(() => { vi.advanceTimersByTime(DRAFT_SAVE_MS + 500) })

function encoded(cls: 'iop' | 'sram', level: number) {
  build().setClass(cls)
  build().setLevel(level)
  const value = encodeBuild(build())
  build().reset()
  return value
}

/** The same build with its keys in another order, as links built from stored data are. */
function reordered(b: string) {
  const value = encodeSnapshot(Object.fromEntries(Object.entries(decodeBuild(b)!).reverse()) as never)
  expect(value).not.toBe(b)
  return value
}

function open(path: string, preselect?: 'cra') {
  window.history.replaceState(null, '', path)
  const router = createBrowserRouter([
    { path: '/', element: <Planner preselect={preselect} /> },
    { path: '/my-builds', element: <p>list</p> },
  ])
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  build().reset()
  history().clear()
  useToastStore.setState({ toasts: [] })
  useBuildStore.setState({ _equipment: catalog })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('opening another build', () => {
  // The router's navigations never settle on fake timers.
  beforeEach(() => { vi.useRealTimers() })

  it('undo never brings the previous build back under the new one\'s link', async () => {
    const b = encoded('sram', 90)
    const router = open('/')
    act(() => { build().setClass('iop'); build().setLevel(150) })
    await waitFor(() => expect(window.location.search).toContain('b='))
    await act(() => router.navigate('/my-builds'))
    await act(() => router.navigate(`/?b=${b}&edit=cloud-b`))
    expect(build().selectedClass).toBe('sram')
    expect(history().canUndo).toBe(false)
    act(() => history().undo())
    expect(build().selectedClass).toBe('sram')
    expect(build().linkedBuildId).toBe('cloud-b')
  })

  it('the first change to an opened build can be undone', () => {
    open(`/?b=${encoded('sram', 90)}&edit=cloud-b`)
    act(() => build().setLevel(120))
    expect(history().canUndo).toBe(true)
    act(() => history().undo())
    expect(build().level).toBe(90)
    expect(build().linkedBuildId).toBe('cloud-b')
  })

  it('reopening the build already on screen keeps its history', async () => {
    const router = open('/')
    act(() => { build().setClass('iop'); build().setLevel(150) })
    await waitFor(() => expect(window.location.search).toContain('b='))
    const search = window.location.search
    await act(() => router.navigate('/my-builds'))
    await act(() => router.navigate(`/${search}`))
    expect(history().canUndo).toBe(true)
  })
})

describe('opening the planner before the catalog is in', () => {
  it('shows the build at once, so an edit never replaces it with an empty one', async () => {
    vi.useRealTimers()
    build().setClass('sram')
    build().equipItem('hat', 1)
    const b = encodeBuild(build())
    build().reset()
    useBuildStore.setState({ _equipment: [] })
    open(`/?b=${b}&edit=cloud-b`)
    expect(build().selectedClass).toBe('sram')
    expect(build().linkedBuildId).toBe('cloud-b')
    act(() => build().setClass('cra'))
    await waitFor(() => expect(readDraft()).not.toBeNull())
    for (const code of [new URLSearchParams(window.location.search).get('b')!, readDraft()!.b]) {
      expect(decodeBuild(code)).toMatchObject({ c: 'cra', e: expect.arrayContaining([1]) })
    }
  })

  it('the catalog landing is not a change: nothing to undo, no draft, same address', () => {
    const b = encoded('sram', 90)
    useBuildStore.setState({ _equipment: [] })
    open(`/?b=${b}`)
    act(() => build().setEquipment(catalog))
    settle()
    expect(build().stats).not.toBeNull()
    expect(history().canUndo).toBe(false)
    expect(readDraft()).toBeNull()
    expect(new URLSearchParams(window.location.search).get('b')).toBe(b)
  })

  it('a Dracorune the catalog rejects in someone\'s link does not replace the player\'s draft', () => {
    const own = encoded('iop', 160)
    writeDraft({ b: own, savedAt: Date.now() })
    const b = encodeSnapshot({ v: 1, c: 'sram', l: 90, a: [], s: 0, e: [1], dr: { hat: { i: 1, k: 'ebony' } } })
    useBuildStore.setState({ _equipment: [] })
    open(`/?b=${b}`)
    expect(useDracorunes.getState().applied.hat).toBeTruthy()
    act(() => build().setEquipment([{ ...catalog[0], effects: [{ effect_id: 539, stat: 'Dracorune impossible' }] }] as AppItem[]))
    settle()
    expect(useDracorunes.getState().applied.hat).toBeUndefined()
    expect(readDraft()!.b).toBe(own)
    expect(history().canUndo).toBe(false)
    act(() => build().setLevel(120))
    settle()
    expect(decodeBuild(readDraft()!.b)).toMatchObject({ c: 'sram', l: 120 })
  })
})

describe('the player\'s draft', () => {
  it('survives opening someone\'s link and pressing the logo', () => {
    const own = encoded('iop', 160)
    writeDraft({ b: own, savedAt: Date.now() })
    open(`/?b=${encoded('sram', 90)}`)
    settle()
    act(() => resetBuildWithUndo({ done: 'done', undo: 'undo' }))
    expect(readDraft()?.b).toBe(own)
    act(() => history().undo())
    settle()
    expect(build().selectedClass).toBe('sram')
    expect(readDraft()?.b).toBe(own)
  })

  it('survives a tap while a link encoded differently is still loading', () => {
    const own = encoded('iop', 160)
    const shared = reordered(encoded('sram', 90))
    writeDraft({ b: own, savedAt: Date.now() })
    useBuildStore.setState({ _equipment: [] })
    open(`/?b=${shared}`)
    fireEvent.pointerDown(window)
    act(() => useBuildStore.setState({ _equipment: catalog }))
    expect(build().selectedClass).toBe('sram')
    settle()
    expect(readDraft()?.b).toBe(own)
  })

  it('survives a class link, and is offered there', () => {
    const own = encoded('iop', 160)
    writeDraft({ b: own, savedAt: Date.now() })
    open('/?class=cra', 'cra')
    settle()
    expect(build().selectedClass).toBe('cra')
    expect(readDraft()?.b).toBe(own)
    fireEvent.click(screen.getByText('workshop_resume_action'))
    expect(build().selectedClass).toBe('iop')
    expect(build().level).toBe(160)
  })

  it('is not replaced by a change to an opened build that was undone at once', () => {
    const own = encoded('iop', 160)
    writeDraft({ b: own, savedAt: Date.now() })
    open(`/?b=${encoded('sram', 90)}`)
    act(() => build().setLevel(120))
    act(() => history().undo())
    settle()
    expect(readDraft()?.b).toBe(own)
  })

  it('is dropped by a reset of that same build, and saved again by its undo', () => {
    const own = encoded('iop', 160)
    writeDraft({ b: own, savedAt: Date.now() })
    open(`/?b=${own}`)
    settle()
    act(() => resetBuildWithUndo({ done: 'done', undo: 'undo' }))
    expect(readDraft()).toBeNull()
    act(() => history().undo())
    settle()
    expect(readDraft()?.b).toBe(own)
  })
})
