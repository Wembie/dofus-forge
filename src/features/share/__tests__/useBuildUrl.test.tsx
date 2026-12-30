// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { memo } from 'react'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { RouterProvider, createBrowserRouter } from 'react-router'
import { useBuildStore } from '@/store/buildStore.ts'
import { encodeBuildState } from '@/store/historyStore.ts'
import { decodeBuild } from '../codec.ts'
import { BuildUrlSync, ROUTER_SYNC_DELAY } from '../useBuildUrl.ts'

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
})
