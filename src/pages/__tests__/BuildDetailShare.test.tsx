// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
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
const shareTarget = vi.hoisted(() => ({ fetchShareTarget: vi.fn() }))
vi.mock('@/features/share/shareTarget.ts', () => shareTarget)

const BuildDetailPage = (await import('../BuildDetailPage.tsx')).default

const build = {
  id: '26ba3a5b-43a7-4e5d-ae86-4abb11865e4e', name: 'Fire [Iop] | 12 AP', slug: null, class_slug: 'iop', gender: 'male', level: 200, visibility: 'unlisted',
  like_count: 0, avg_rating: 0, rating_count: 0, view_count: 0, comment_count: 0, created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z', user_id: 'author', fork_of: null, profiles: { username: 'author', display_name: null, avatar_url: null },
  snapshot: { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: [] }, game_version: '3.8.0.0',
}
const CODE = 'aB3dE9xQ'
const shortUrl = `${location.origin}/b/${CODE}`
const fullUrl = `${location.origin}/es/build/${build.id}`
const cardUrl = `${location.origin}/og/es/${build.id}.png`

async function openShare() {
  const Stub = createRoutesStub([{ path: '/build/:id', Component: BuildDetailPage, HydrateFallback: () => null, loader: () => null }])
  render(<Stub initialEntries={[`/build/${build.id}`]} />)
  fireEvent.click(await screen.findByRole('button', { name: 'build_share' }))
  return screen.findByRole('dialog')
}

function setNavigator(key: 'share' | 'clipboard', value: unknown) {
  Object.defineProperty(navigator, key, { value, configurable: true, writable: true })
}

const preview = () => screen.getByLabelText('share_links_preview').textContent

// The share window is a lazy chunk: compiled here, under the hook's own
// timeout, not inside the first test's (a busy full run went over 5 s).
beforeAll(async () => { await import('@/features/share/BuildShareOptions.tsx') })

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.fetchBuildById.mockResolvedValue({ data: build, error: null })
  api.fetchComments.mockResolvedValue({ data: [], error: null })
  api.fetchForks.mockResolvedValue({ data: [], count: 0 })
  api.fetchBuildHistory.mockResolvedValue({ data: [], error: null })
  shareTarget.fetchShareTarget.mockReset()
  shareTarget.fetchShareTarget.mockImplementation(async () => ({ ...build, short_code: CODE }))
  useAuthStore.setState({ session: null, loading: false })
  useToastStore.setState({ toasts: [] })
})
afterEach(() => {
  cleanup()
  setNavigator('share', undefined)
  setNavigator('clipboard', undefined)
})

describe('publication date', () => {
  it.each([['2026-12-20T00:00:00Z', '2026-12-20T00:00:00Z'], [undefined, build.created_at]])('first published %s: the page shows %s', async (first, shown) => {
    api.fetchBuildById.mockResolvedValue({ data: { ...build, first_published_at: first }, error: null })
    const Stub = createRoutesStub([{ path: '/build/:id', Component: BuildDetailPage, HydrateFallback: () => null, loader: () => null }])
    render(<Stub initialEntries={[`/build/${build.id}`]} />)
    expect((await screen.findByText('build_published')).getAttribute('datetime')).toBe(shown)
  })
})

describe('sharing a build from its page', () => {
  it('opens the share menu on the short link, and copies it with a toast and a button confirmation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setNavigator('clipboard', { writeText })
    await openShare()
    await waitFor(() => expect(preview()).toBe(shortUrl))
    expect(screen.getByRole('tab', { name: 'share_links_tab_link' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'share_links_copy_link' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(shortUrl))
    expect(await screen.findByRole('button', { name: 'share_links_copied' })).toBeTruthy()
    expect(useToastStore.getState().toasts.map(t => t.message)).toEqual(['share_links_copied_toast_link'])
    expect(screen.getByRole('status').textContent).toBe('share_links_copied_toast_link')
  })

  it('previews and copies exactly the forum BBCode, with the current card and an escaped name', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    setNavigator('clipboard', { writeText })
    await openShare()
    await waitFor(() => expect(preview()).toBe(shortUrl))
    fireEvent.click(screen.getByRole('tab', { name: 'share_links_tab_bbcode' }))
    const text = preview()!
    expect(text).toContain('[b]Fire (Iop) | 12 AP · ')
    expect(text).toContain(`[url=${shortUrl}][img]${cardUrl}?v=${Date.parse(build.updated_at)}-`)
    fireEvent.click(screen.getByRole('button', { name: 'share_links_copy_bbcode' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(text))
    expect(screen.getByRole('img', { name: 'share_links_card_alt' }).getAttribute('src')).toContain(cardUrl)
  })

  it('moves between formats with the arrow keys', async () => {
    await openShare()
    await waitFor(() => expect(preview()).toBe(shortUrl))
    const link = screen.getByRole('tab', { name: 'share_links_tab_link' })
    link.focus()
    fireEvent.keyDown(link, { key: 'ArrowLeft' })
    const markdown = screen.getByRole('tab', { name: 'share_links_tab_markdown' })
    expect(markdown.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(markdown)
    expect(preview()).toMatch(/^\[Fire \\\[Iop\\\] \\\| 12 AP · .*\]\(http/)
    fireEvent.keyDown(markdown, { key: 'Home' })
    expect(link.getAttribute('aria-selected')).toBe('true')
  })

  it('falls back to the full link when the build has no short code', async () => {
    shareTarget.fetchShareTarget.mockImplementation(async () => ({ ...build, short_code: null }))
    await openShare()
    await waitFor(() => expect(preview()).toBe(fullUrl))
  })

  it('offers the device share sheet inside the menu when there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    setNavigator('share', share)
    await openShare()
    fireEvent.click(await screen.findByRole('button', { name: 'share_links_native' }))
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(share.mock.calls[0][0]).toMatchObject({ url: fullUrl, text: 'build_share_text' })
    expect(share.mock.calls[0][0].title).toContain('Fire [Iop]')
  })

  it('offers no share button to visitors of a private build', async () => {
    api.fetchBuildById.mockResolvedValue({ data: { ...build, visibility: 'private' }, error: null })
    const Stub = createRoutesStub([{ path: '/build/:id', Component: BuildDetailPage, HydrateFallback: () => null, loader: () => null }])
    render(<Stub initialEntries={[`/build/${build.id}`]} />)
    await screen.findByText('Fire [Iop] | 12 AP')
    expect(screen.queryByRole('button', { name: 'build_share' })).toBeNull()
  })

  it('tells the owner of a private build why it has no short link', async () => {
    const privateBuild = { ...build, visibility: 'private' }
    api.fetchBuildById.mockResolvedValue({ data: privateBuild, error: null })
    shareTarget.fetchShareTarget.mockImplementation(async () => ({ ...privateBuild, short_code: CODE }))
    useAuthStore.setState({ session: { user: { id: 'author' } } as never, loading: false })
    const dialog = await openShare()
    expect(await screen.findByText('share_links_private_title')).toBeTruthy()
    expect(dialog.textContent).not.toContain(CODE)
    expect(screen.queryByRole('button', { name: 'share_links_copy_link' })).toBeNull()
  })

  it('selects the text and says so when the clipboard refuses', async () => {
    setNavigator('clipboard', { writeText: vi.fn().mockRejectedValue(new Error('denied')) })
    await openShare()
    await waitFor(() => expect(preview()).toBe(shortUrl))
    fireEvent.click(screen.getByRole('button', { name: 'share_links_copy_link' }))
    await waitFor(() => expect(useToastStore.getState().toasts).toMatchObject([{ message: 'share_links_copy_error', icon: '!' }]))
    expect(window.getSelection()?.toString()).toBe(shortUrl)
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
