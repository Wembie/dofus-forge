// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createRoutesStub } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'

const api = vi.hoisted(() => ({
  fetchBuildById: vi.fn(),
  fetchComments: vi.fn(),
  fetchForks: vi.fn(),
  fetchBuildHistory: vi.fn(),
  fetchViewerState: vi.fn(),
  recordBuildView: vi.fn(),
  postComment: vi.fn(),
  toggleBuildLike: vi.fn(),
  toggleBuildBookmark: vi.fn(),
  toggleCommentLike: vi.fn(),
}))
const loadGameData = vi.hoisted(() => vi.fn())
const characterViewRenders = vi.hoisted(() => ({ count: 0 }))
vi.mock('@/features/builds/api.ts', async original => ({ ...await original<typeof import('@/features/builds/api.ts')>(), ...api }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/data/useLoadGameData.ts', () => ({ useLoadGameData: loadGameData }))
vi.mock('@/features/builds/BuildCharacterView.tsx', () => ({
  BuildCharacterView: () => { characterViewRenders.count += 1; return <p>character view</p> },
}))

const BuildDetailPage = (await import('../BuildDetailPage.tsx')).default

const build = {
  id: 'b1', name: 'Fire Iop', slug: null, class_slug: 'iop', gender: 'male', level: 200, visibility: 'public',
  like_count: 0, avg_rating: 0, rating_count: 0, view_count: 0, comment_count: 2, created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z', user_id: 'author', fork_of: null, profiles: { username: 'author', display_name: null, avatar_url: null },
  snapshot: { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: [] }, game_version: '3.8.0.0',
}
const comment = (id: string, content: string) => ({
  id, user_id: 'other', content, parent_id: null, like_count: 0, created_at: '2026-12-02T00:00:00Z',
  profiles: { username: 'other', display_name: null, avatar_url: null },
})

function renderPage(loader: () => unknown = () => null) {
  const Stub = createRoutesStub([{ path: '/build/:id', Component: BuildDetailPage, HydrateFallback: () => null, loader }])
  render(<Stub initialEntries={['/build/b1']} />)
}

const signIn = () => useAuthStore.setState({ session: { user: { id: 'me' } } as never, loading: false })

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  loadGameData.mockReset()
  characterViewRenders.count = 0
  api.fetchBuildById.mockResolvedValue({ data: build, error: null })
  api.fetchComments.mockResolvedValue({ data: [comment('c1', 'First take')], error: null })
  api.fetchForks.mockResolvedValue({ data: [], count: 0, error: null })
  api.fetchBuildHistory.mockResolvedValue({ data: [], error: null })
  api.fetchViewerState.mockResolvedValue({ liked: false, bookmarked: false, rating: null, commentLikes: new Set() })
  useAuthStore.setState({ session: null, loading: false })
})
afterEach(cleanup)

describe('catalog load', () => {
  it('waits for idle time when the prerendered build carries its own catalog', async () => {
    renderPage(() => ({ build, comments: [], catalog: { items: [], sets: [] } }))
    await screen.findByText('Fire Iop')
    expect(loadGameData).toHaveBeenCalledWith({ idle: true })
    expect(loadGameData).not.toHaveBeenCalledWith({ idle: false })
  })

  it('loads right away without a seeded catalog', async () => {
    renderPage()
    await screen.findByText('Fire Iop')
    expect(loadGameData).toHaveBeenCalledWith({ idle: false })
  })
})

describe('comment box', () => {
  it('typing re-renders only the form, not the character view', async () => {
    signIn()
    renderPage()
    const box = await screen.findByPlaceholderText('build_comment_placeholder')
    await screen.findByText('First take')
    const before = characterViewRenders.count
    expect(before).toBeGreaterThan(0)
    for (const text of ['H', 'He', 'Hel', 'Hello']) fireEvent.change(box, { target: { value: text } })
    expect((box as HTMLTextAreaElement).value).toBe('Hello')
    expect(characterViewRenders.count).toBe(before)
  })

  it('keeps the comments when the refresh after posting fails, and offers a retry', async () => {
    signIn()
    api.postComment.mockResolvedValue({ error: null })
    renderPage()
    const box = await screen.findByPlaceholderText('build_comment_placeholder')
    await screen.findByText('First take')
    api.fetchComments.mockResolvedValueOnce({ data: [], error: 'offline' })
    fireEvent.change(box, { target: { value: 'New one' } })
    fireEvent.click(screen.getByRole('button', { name: 'build_detail_comment_submit' }))
    await screen.findByText('build_comments_load_error')
    expect(api.postComment).toHaveBeenCalledWith('b1', 'me', 'New one')
    expect(screen.getByText('First take')).toBeTruthy()
    expect((box as HTMLTextAreaElement).value).toBe('')
  })
})

describe('like and save state', () => {
  const pressed = (name: string | RegExp) => screen.getByRole('button', { name }).getAttribute('aria-pressed')
  const none = { liked: false, bookmarked: false, rating: null, commentLikes: new Set<string>() }

  it('keeps what the player pressed when their saved state answers late', async () => {
    let answer: (v: unknown) => void = () => {}
    api.fetchViewerState.mockReturnValue(new Promise(r => { answer = r }))
    for (const fn of [api.toggleBuildLike, api.toggleBuildBookmark, api.toggleCommentLike]) fn.mockResolvedValue({ error: null, already: false })
    signIn()
    renderPage()
    await screen.findByText('First take')
    fireEvent.click(screen.getByRole('button', { name: 'a11y_like_build' }))
    fireEvent.click(screen.getByRole('button', { name: 'build_detail_bookmark' }))
    fireEvent.click(screen.getByRole('button', { name: 'comment_like' }))
    await act(async () => { answer({ ...none, rating: 4 }) })
    expect(pressed('a11y_like_build')).toBe('true')
    expect(pressed('build_bookmarked_label')).toBe('true')
    expect(pressed(/^comment_like/)).toBe('true')
  })

  it('shows a like that was already saved as liked, without counting it twice', async () => {
    api.fetchBuildById.mockResolvedValue({ data: { ...build, like_count: 7 }, error: null })
    api.fetchViewerState.mockReturnValue(new Promise(() => {}))
    api.toggleBuildLike.mockResolvedValue({ error: null, already: true })
    signIn()
    renderPage()
    await screen.findByText('First take')
    const like = screen.getByRole('button', { name: 'a11y_like_build' })
    fireEvent.click(like)
    await waitFor(() => expect(like.textContent).toContain('7'))
    expect(pressed('a11y_like_build')).toBe('true')
  })

  it('asks again when the saved state could not be read', async () => {
    api.fetchViewerState.mockResolvedValueOnce(null).mockResolvedValue({ ...none, liked: true })
    signIn()
    renderPage()
    await screen.findByText('First take')
    expect(pressed('a11y_like_build')).toBe('false')
    await waitFor(() => expect(pressed('a11y_like_build')).toBe('true'), { timeout: 6_000 })
    expect(api.fetchViewerState).toHaveBeenCalledTimes(2)
  })
})

describe('a press that fails while the saved state is unknown', () => {
  it('ends on what is saved, not on what the page guessed', async () => {
    let answer: (v: unknown) => void = () => {}
    const saved = { liked: true, bookmarked: true, rating: 4, commentLikes: new Set(['c1']) }
    api.fetchViewerState.mockReturnValueOnce(new Promise(r => { answer = r })).mockResolvedValue(saved)
    for (const fn of [api.toggleBuildLike, api.toggleBuildBookmark, api.toggleCommentLike]) fn.mockResolvedValue({ error: 'offline', already: false })
    signIn()
    renderPage()
    await screen.findByText('First take')
    fireEvent.click(screen.getByRole('button', { name: 'a11y_like_build' }))
    fireEvent.click(screen.getByRole('button', { name: 'build_detail_bookmark' }))
    fireEvent.click(screen.getByRole('button', { name: 'comment_like' }))
    await act(async () => { answer(null) })
    const pressed = (name: string | RegExp) => screen.getByRole('button', { name }).getAttribute('aria-pressed')
    await waitFor(() => expect(pressed('a11y_like_build')).toBe('true'))
    expect(pressed('build_bookmarked_label')).toBe('true')
    expect(pressed(/^comment_like/)).toBe('true')
  })
})

describe('comments that fail to load', () => {
  it('say so with a retry instead of "no comments", and the retry refetches', async () => {
    api.fetchComments.mockResolvedValueOnce({ data: [], error: 'offline' })
    renderPage()
    const alert = (await screen.findByText('build_comments_load_error')).closest('[role="alert"]') as HTMLElement
    expect(screen.queryByText('build_detail_no_comments')).toBeNull()
    api.fetchComments.mockResolvedValueOnce({ data: [comment('c1', 'First take'), comment('c2', 'Second take')], error: null })
    fireEvent.click(within(alert).getByRole('button', { name: 'explore_retry' }))
    await screen.findByText('Second take')
    expect(api.fetchComments).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(screen.queryByText('build_comments_load_error')).toBeNull())
  })

  it('keep the prerendered comments when their refresh fails', async () => {
    api.fetchComments.mockResolvedValue({ data: [], error: 'offline' })
    renderPage(() => ({ build, comments: [comment('c9', 'Seeded take')], catalog: null }))
    await screen.findByText('build_comments_load_error')
    expect(screen.getByText('Seeded take')).toBeTruthy()
  })
})
