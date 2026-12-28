// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createRoutesStub, useLocation } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { decodeBuild } from '@/features/share/codec.ts'
import { DRAFT_KEY } from '@/features/share/buildDraft.ts'

const api = vi.hoisted(() => ({
  fetchBuildById: vi.fn(),
  fetchComments: vi.fn(),
  fetchForks: vi.fn(),
  fetchBuildHistory: vi.fn(),
  fetchViewerState: vi.fn(),
  recordBuildView: vi.fn(),
  deleteComment: vi.fn(),
}))
vi.mock('@/features/builds/api.ts', async original => ({ ...await original<typeof import('@/features/builds/api.ts')>(), ...api }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/data/useLoadGameData.ts', () => ({ useLoadGameData: () => {} }))

const BuildDetailPage = (await import('../BuildDetailPage.tsx')).default

const build = {
  id: 'b1', name: 'Fire Iop', slug: null, class_slug: 'iop', gender: 'male', level: 200, visibility: 'public',
  like_count: 0, avg_rating: 0, rating_count: 0, view_count: 0, comment_count: 4, created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z', user_id: 'author', fork_of: null, profiles: { username: 'author', display_name: null, avatar_url: null },
  snapshot: { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: [] }, game_version: '3.8.0.0',
}
const comment = (id: string, user: string, content: string, parent: string | null = null) => ({
  id, user_id: user, content, parent_id: parent, like_count: 0, created_at: '2026-12-02T00:00:00Z',
  profiles: { username: user, display_name: null, avatar_url: null },
})

function Planner() {
  const { pathname, search } = useLocation()
  return <p data-testid="planner">{pathname + search}</p>
}

function renderPage() {
  const Stub = createRoutesStub([
    { path: '/build/:id', Component: BuildDetailPage, HydrateFallback: () => null, loader: () => null },
    { path: '/es', Component: Planner },
  ])
  render(<Stub initialEntries={['/build/b1']} />)
}

const signIn = (id: string) => useAuthStore.setState({ session: { user: { id } } as never, loading: false })

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.fetchBuildById.mockResolvedValue({ data: build, error: null })
  api.fetchComments.mockResolvedValue({ data: [comment('c1', 'me', 'My take'), comment('c2', 'other', 'Their take')], error: null })
  api.fetchForks.mockResolvedValue({ data: [], count: 0 })
  api.fetchBuildHistory.mockResolvedValue({ data: [], error: null })
  api.fetchViewerState.mockResolvedValue({ liked: false, bookmarked: false, rating: null, commentLikes: new Set() })
  useAuthStore.setState({ session: null, loading: false })
  useToastStore.setState({ toasts: [] })
  useBuildStore.getState().reset()
  localStorage.clear()
})
afterEach(cleanup)

const commentItem = (text: string) => screen.getByText(text).closest('li') as HTMLElement

describe('deleting your own comment', () => {
  it('offers delete only on the signed-in author\'s comments', async () => {
    signIn('me')
    renderPage()
    await screen.findByText('My take')
    expect(within(commentItem('My take')).getByRole('button', { name: 'comment_delete_yours' })).toBeTruthy()
    expect(within(commentItem('Their take')).queryByRole('button', { name: 'comment_delete_yours' })).toBeNull()
  })

  it('offers no delete to a signed-out visitor', async () => {
    renderPage()
    await screen.findByText('My take')
    expect(screen.queryByRole('button', { name: 'comment_delete_yours' })).toBeNull()
  })

  it('asks first, then removes the comment and confirms with a toast', async () => {
    signIn('me')
    api.deleteComment.mockResolvedValue({ error: null })
    renderPage()
    await screen.findByText('My take')
    fireEvent.click(screen.getByRole('button', { name: 'comment_delete_yours' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByText(/comment_delete_replies/)).toBeNull()
    expect(api.deleteComment).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'comment_delete' }))
    await waitFor(() => expect(screen.queryByText('My take')).toBeNull())
    expect(api.deleteComment).toHaveBeenCalledWith('c1', 'me')
    expect(screen.getByText('Their take')).toBeTruthy()
    expect(useToastStore.getState().toasts.map(t => t.message)).toEqual(['comment_deleted'])
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('cancelling keeps the comment and deletes nothing', async () => {
    signIn('me')
    renderPage()
    await screen.findByText('My take')
    fireEvent.click(screen.getByRole('button', { name: 'comment_delete_yours' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'report_cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.deleteComment).not.toHaveBeenCalled()
    expect(screen.getByText('My take')).toBeTruthy()
  })

  it('warns that replies go too, and removes them with the comment', async () => {
    signIn('me')
    api.fetchComments.mockResolvedValue({ data: [
      comment('c1', 'me', 'My take'), comment('r1', 'other', 'A reply', 'c1'), comment('r2', 'third', 'A reply to the reply', 'r1'),
      comment('c2', 'other', 'Their take'),
    ], error: null })
    api.deleteComment.mockResolvedValue({ error: null })
    renderPage()
    await screen.findByText('My take')
    fireEvent.click(screen.getByRole('button', { name: 'comment_delete_yours' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/comment_delete_replies/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'comment_delete' }))
    await waitFor(() => expect(screen.queryByText('My take')).toBeNull())
    expect(screen.queryByText('A reply')).toBeNull()
    expect(screen.queryByText('A reply to the reply')).toBeNull()
    expect(screen.getByText('Their take')).toBeTruthy()
  })

  it('keeps the comment and says so when the delete fails', async () => {
    signIn('me')
    api.deleteComment.mockResolvedValue({ error: 'not_deleted' })
    renderPage()
    await screen.findByText('My take')
    fireEvent.click(screen.getByRole('button', { name: 'comment_delete_yours' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'comment_delete' }))
    await waitFor(() => expect(useToastStore.getState().toasts).toMatchObject([{ message: 'comment_delete_error', icon: '!' }]))
    // Still in the list, and the dialog stays open (it quotes the comment) for a retry.
    expect(screen.getAllByText('My take')).toHaveLength(2)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

describe('comparing a build with your own', () => {
  it('opens the planner with your current build as A and this build as B', async () => {
    useBuildStore.getState().setClass('cra')
    useBuildStore.getState().setLinkedBuildId('mine-1')
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'build_compare_mine' }))
    const url = new URL((await screen.findByTestId('planner')).textContent!, 'https://x.test')
    expect(url.pathname).toBe('/es')
    expect(decodeBuild(url.searchParams.get('b')!)?.c).toBe('cra')
    expect(url.searchParams.get('edit')).toBe('mine-1')
    expect(decodeBuild(url.searchParams.get('c')!)).toMatchObject({ c: 'iop', n: 'Fire Iop' })
  })

  it('opens compare with only this build when the planner and the draft are empty', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'build_compare_mine' }))
    const url = new URL((await screen.findByTestId('planner')).textContent!, 'https://x.test')
    expect(url.searchParams.has('b')).toBe(false)
    expect(decodeBuild(url.searchParams.get('c')!)?.c).toBe('iop')
  })

  it('is offered on a private build too: the link carries the snapshot, not the build id', async () => {
    api.fetchBuildById.mockResolvedValue({ data: { ...build, visibility: 'private', user_id: 'me' }, error: null })
    signIn('me')
    localStorage.setItem(DRAFT_KEY, 'not json')
    renderPage()
    expect(await screen.findByRole('button', { name: 'build_compare_mine' })).toBeTruthy()
  })
})
