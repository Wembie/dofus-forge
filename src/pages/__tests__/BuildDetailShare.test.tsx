// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createRoutesStub } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useToastStore } from '@/store/toastStore.ts'

const api = vi.hoisted(() => ({
  fetchBuildById: vi.fn(),
  fetchComments: vi.fn(),
  fetchForks: vi.fn(),
  fetchBuildHistory: vi.fn(),
}))
vi.mock('@/features/builds/api.ts', async original => ({ ...await original<typeof import('@/features/builds/api.ts')>(), ...api }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/data/useLoadGameData.ts', () => ({ useLoadGameData: () => {} }))

const BuildDetailPage = (await import('../BuildDetailPage.tsx')).default

const build = {
  id: 'b1', name: 'Fire Iop', slug: null, class_slug: 'iop', gender: 'male', level: 200, visibility: 'unlisted',
  like_count: 0, avg_rating: 0, rating_count: 0, view_count: 0, comment_count: 0, created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z', user_id: 'author', fork_of: null, profiles: { username: 'author', display_name: null, avatar_url: null },
  snapshot: { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: [] }, game_version: '3.8.0.0',
}
const expectedUrl = `${location.origin}/es/build/b1`

async function openShare() {
  const Stub = createRoutesStub([{ path: '/build/:id', Component: BuildDetailPage, HydrateFallback: () => null, loader: () => null }])
  render(<Stub initialEntries={['/build/b1']} />)
  fireEvent.click(await screen.findByRole('button', { name: 'build_share' }))
}

function setTouch(touch: boolean) {
  window.matchMedia = ((query: string) => ({ matches: touch && query === '(pointer: coarse)', media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
}

function setNavigator(key: 'share' | 'clipboard', value: unknown) {
  Object.defineProperty(navigator, key, { value, configurable: true, writable: true })
}

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.fetchBuildById.mockResolvedValue({ data: build, error: null })
  api.fetchComments.mockResolvedValue({ data: [], error: null })
  api.fetchForks.mockResolvedValue({ data: [], count: 0 })
  api.fetchBuildHistory.mockResolvedValue({ data: [], error: null })
  useAuthStore.setState({ session: null, loading: false })
  useToastStore.setState({ toasts: [] })
  setTouch(true)
})
afterEach(() => {
  cleanup()
  setNavigator('share', undefined)
  setNavigator('clipboard', undefined)
})

describe('sharing a build from its page', () => {
  it('opens the native share sheet with the build link on a touch device', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const writeText = vi.fn()
    setNavigator('share', share)
    setNavigator('clipboard', { writeText })
    await openShare()
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(share.mock.calls[0][0]).toMatchObject({ url: expectedUrl, text: 'build_share_text' })
    expect(share.mock.calls[0][0].title).toContain('Fire Iop')
    expect(writeText).not.toHaveBeenCalled()
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it('does nothing more when the player cancels the share sheet', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error('cancelled'), { name: 'AbortError' }))
    const writeText = vi.fn().mockResolvedValue(undefined)
    setNavigator('share', share)
    setNavigator('clipboard', { writeText })
    await openShare()
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    await new Promise(r => setTimeout(r, 0))
    expect(writeText).not.toHaveBeenCalled()
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it('copies the link and confirms it with a toast when there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setNavigator('clipboard', { writeText })
    await openShare()
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expectedUrl))
    await waitFor(() => expect(useToastStore.getState().toasts.map(t => t.message)).toEqual(['build_share_copied']))
  })

  it('copies the link on a computer even when the browser has a share menu', async () => {
    setTouch(false)
    const share = vi.fn().mockResolvedValue(undefined)
    const writeText = vi.fn().mockResolvedValue(undefined)
    setNavigator('share', share)
    setNavigator('clipboard', { writeText })
    await openShare()
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expectedUrl))
    expect(share).not.toHaveBeenCalled()
  })

  it('offers no share button on a private build, whose link nobody else can open', async () => {
    api.fetchBuildById.mockResolvedValue({ data: { ...build, visibility: 'private' }, error: null })
    const Stub = createRoutesStub([{ path: '/build/:id', Component: BuildDetailPage, HydrateFallback: () => null, loader: () => null }])
    render(<Stub initialEntries={['/build/b1']} />)
    await screen.findByText('Fire Iop')
    expect(screen.queryByRole('button', { name: 'build_share' })).toBeNull()
  })

  it('says so when the clipboard refuses', async () => {
    setNavigator('clipboard', { writeText: vi.fn().mockRejectedValue(new Error('denied')) })
    await openShare()
    await waitFor(() => expect(useToastStore.getState().toasts).toMatchObject([{ message: 'build_share_copy_error', icon: '!' }]))
  })
})

describe('pin to profile on the build page', () => {
  const open = () => {
    const Stub = createRoutesStub([{ path: '/build/:id', Component: BuildDetailPage, HydrateFallback: () => null, loader: () => null }])
    render(<Stub initialEntries={['/build/b1']} />)
  }

  it('offers the owner to pin the build and copy the streamer link', async () => {
    useAuthStore.setState({ session: { user: { id: 'author' } } as never, profile: { id: 'author', username: 'author', pinned_build_id: null } as never, loading: false })
    open()
    // The panel is a lazy chunk: give its first import time under a busy suite.
    expect(await screen.findByRole('button', { name: 'pin_pin' }, { timeout: 5000 })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'pin_stream_copy' })).toBeTruthy()
  })

  it('shows visitors no pin controls', async () => {
    useAuthStore.setState({ session: { user: { id: 'visitor' } } as never, profile: { id: 'visitor', username: 'visitor' } as never, loading: false })
    open()
    await screen.findByRole('button', { name: 'build_share' })
    expect(screen.queryByRole('button', { name: 'pin_pin' })).toBeNull()
  })
})
