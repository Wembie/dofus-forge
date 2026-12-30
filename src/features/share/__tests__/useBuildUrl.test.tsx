// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { memo } from 'react'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { RouterProvider, createBrowserRouter } from 'react-router'
import { useBuildStore } from '@/store/buildStore.ts'
import { encodeBuildState } from '@/store/historyStore.ts'
import { useCompareStore } from '@/store/compareStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { decodeBuild, encodeSnapshot } from '../codec.ts'
import { BuildUrlSync, ROUTER_SYNC_DELAY } from '../useBuildUrl.ts'
import { useCompareUrl } from '../useCompareUrl.ts'

const renders = { page: 0, child: 0 }

const Child = memo(function Child() {
  renders.child++
  return <p>workshop</p>
})

function Page() {
  renders.page++
  return <><BuildUrlSync /><Child /></>
}

let releaseBuildPage: () => void = () => {}

function setup(path = '/es') {
  window.history.replaceState(null, '', path)
  const router = createBrowserRouter([
    { path: '/es', Component: Page },
    { path: '/es/about', Component: () => <p>about</p> },
    { path: '/es/build/:id', lazy: () => new Promise(r => { releaseBuildPage = () => r({ Component: () => <p>build</p> }) }) },
  ])
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  renders.page = 0
  renders.child = 0
  useBuildStore.getState().reset()
})

afterEach(() => {
  cleanup()
  useBuildStore.getState().reset()
})

describe('useBuildUrl', () => {
  it('writes ?b= without a router navigation re-rendering the page', async () => {
    const router = setup()
    const page = renders.page, child = renders.child

    act(() => useBuildStore.getState().setClass('iop'))
    act(() => useBuildStore.getState().setLevel(150))
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('b')).toBe(encodeBuildState(useBuildStore.getState())))

    expect(window.location.pathname).toBe('/es')
    expect(renders.page).toBe(page)
    expect(renders.child).toBe(child)
    expect(decodeBuild(new URLSearchParams(window.location.search).get('b')!)?.l).toBe(150)

    // The router catches up once the build settles, still without re-rendering the workshop.
    await waitFor(() => expect(router.state.location.search).toBe(window.location.search))
    expect(renders.child).toBe(child)
  })

  it('keeps the router entry, so navigating away and back returns to the current build', async () => {
    const router = setup()
    act(() => useBuildStore.getState().setClass('iop'))
    act(() => useBuildStore.getState().setLevel(120))
    await waitFor(() => expect(window.location.search).toContain('b='))
    const search = window.location.search

    await act(() => router.navigate('/es/about'))
    expect(window.location.pathname).toBe('/es/about')
    await act(async () => {
      window.history.back()
      await waitFor(() => expect(router.state.location.pathname).toBe('/es'))
    })
    expect(router.state.location.search).toBe(search)
    expect(window.location.search).toBe(search)
  })

  it('leaves the address alone while there is no class to encode', async () => {
    setup('/es?changelog=1')
    act(() => useBuildStore.getState().setLevel(120))
    await new Promise(resolve => requestAnimationFrame(resolve))
    expect(window.location.search).toBe('?changelog=1')
  })

  it('does not cancel a navigation that is still loading its page', async () => {
    const router = setup()
    act(() => useBuildStore.getState().setClass('iop'))
    await waitFor(() => expect(router.state.location.search).toContain('b='))

    // What publishing does: link the build, then open its page.
    act(() => {
      useBuildStore.getState().setLinkedBuildId('b1')
      void router.navigate('/es/build/b1')
    })
    await act(() => new Promise(r => setTimeout(r, ROUTER_SYNC_DELAY + 150)))
    expect(router.state.navigation.location?.pathname).toBe('/es/build/b1')
    await act(async () => releaseBuildPage())
    await waitFor(() => expect(router.state.location.pathname).toBe('/es/build/b1'))
  })

  describe('the compared build', () => {
    const other = { ...decodeBuild(encodeSnapshot({ v: 1, c: 'cra', l: 90, a: [], s: 0, e: [] }))!, n: 'Other' }
    const compared = () => decodeBuild(new URLSearchParams(window.location.search).get('c') ?? '')?.n
    const level = () => decodeBuild(new URLSearchParams(window.location.search).get('b') ?? '')?.l
    const change = async (l: number) => {
      act(() => useBuildStore.getState().setLevel(l))
      await waitFor(() => expect(level()).toBe(l))
    }
    afterEach(() => { useCompareStore.setState({ active: false, snapshotB: null }) })

    it('stays in the address through a change, loaded or still loading', async () => {
      useBuildStore.getState().setClass('iop')
      setup(`/es?b=${encodeBuildState(useBuildStore.getState())}&c=${encodeSnapshot(other)}`)
      await change(150)
      expect(compared()).toBe('Other')
      act(() => useCompareStore.getState().loadBuild(other, 'Other', [], []))
      await change(140)
      expect(compared()).toBe('Other')
    })

    it('keeps its name when the planner opens again on the same comparison', () => {
      const Sync = () => { useCompareUrl(); return null }
      const visit = (snap = other) => {
        cleanup()
        window.history.replaceState(null, '', `/es?c=${encodeSnapshot(snap)}`)
        render(<RouterProvider router={createBrowserRouter([{ path: '/es', element: <Sync /> }])} />)
      }
      useDataStore.setState({ equipment: [{ ankama_id: 1 }], sets: [{ ankama_id: 1 }] } as never)
      useCompareStore.getState().loadBuild(other, 'Published name', [], [])
      visit()
      expect(useCompareStore.getState().nameB).toBe('Published name')
      visit({ ...other, n: 'Third' })
      expect(useCompareStore.getState().nameB).toBe('Third')
      useCompareStore.getState().toggle()
      visit({ ...other, n: 'Third' })
      expect(useCompareStore.getState().active).toBe(true)
      useDataStore.setState({ equipment: null, sets: null })
    })

    it('follows the comparison on screen: another build, closed, none', async () => {
      setup(`/es?c=${encodeSnapshot(other)}`)
      act(() => useBuildStore.getState().setClass('iop'))
      act(() => useCompareStore.getState().loadBuild({ ...other, n: 'Third' }, 'Third', [], []))
      await waitFor(() => expect(compared()).toBe('Third'))
      act(() => useCompareStore.getState().toggle())
      await waitFor(() => expect(compared()).toBeUndefined())
      act(() => useCompareStore.getState().toggle())
      await waitFor(() => expect(compared()).toBe('Third'))
      act(() => useCompareStore.getState().clearB())
      await waitFor(() => expect(compared()).toBeUndefined())
      await change(120)
      expect(compared()).toBeUndefined()
    })
  })
})
