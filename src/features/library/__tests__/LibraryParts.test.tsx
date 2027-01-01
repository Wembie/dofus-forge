// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import '@/test/i18n.ts'

const api = vi.hoisted(() => ({
  updateBuildVisibility:     vi.fn(async () => ({ error: null })),
  deleteBuild:               vi.fn(async () => ({ error: null })),
  fetchUserCollections:      vi.fn(async () => ({ data: [{ id: 'c1', user_id: 'me', name: 'PvP', description: null, is_public: false, updated_at: '', build_count: 2 }], error: null })),
  fetchCollectionsWithBuild: vi.fn(async () => ({ data: new Set<string>(), error: null as string | null })),
  setBuildInCollection:      vi.fn(async () => ({ error: null })),
  createCollection:          vi.fn(async () => ({ data: { id: 'c2', user_id: 'me', name: 'Nueva', description: null, is_public: false, updated_at: '', build_count: 0 }, error: null })),
  renameBuild:               vi.fn(async (_id: string, _name: string) => ({ error: null as string | null })),
  fetchBuildById:            vi.fn(async (_id: string) => ({ data: storedBuild() as never, error: null })),
  publishBuild:              vi.fn(async (_opts: Record<string, unknown>) => ({ data: { id: 'b2', slug: null } as { id: string; slug: string | null } | null, error: null as string | null })),
  setBuildTags:              vi.fn(async () => ({ error: null })),
}))
vi.mock('@/features/builds/api.ts', async importOriginal => ({ ...(await importOriginal<object>()), ...api }))
const quota = vi.hoisted(() => ({ fetchMyBuildQuota: vi.fn(async () => ({ used: 18, limit: 50, base_limit: 50, active_streak: 0, streak_bonus: 0 }) as { used: number; limit: number | null } | null) }))
vi.mock('@/features/profile/buildQuota.ts', () => quota)

function storedBuild() {
  return {
    id: 'b1', name: 'Mi Yopuka', class_slug: 'iop', gender: 'male', level: 200, visibility: 'private', game_version: '3.4.1',
    language: 'es', snapshot: { full: true }, build_tags: [{ tags: { id: 7, name: 'pvp', category: 'playstyle' } }],
  }
}

import { LibraryCard, type LibraryItem } from '../LibraryParts.tsx'
import { duplicateName } from '@/features/builds/defaultName.ts'
import { CollectionPicker } from '@/features/collections/Collections.tsx'
import { useAuthStore } from '@/store/authStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { ALL_SLOTS, useBuildStore } from '@/store/buildStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { decodeBuild } from '@/features/share/codec.ts'

const build: LibraryItem = {
  id: 'b1', name: 'Mi Yopuka', class_slug: 'iop', gender: 'male', level: 200, visibility: 'private',
  like_count: 3, view_count: 10, avg_rating: 4, comment_count: 1, created_at: '2026-11-01T00:00:00Z',
  snapshot: { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: ALL_SLOTS.map(() => null) },
}

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} })
  Object.values(api).forEach(fn => fn.mockClear())
  quota.fetchMyBuildQuota.mockClear()
  useAuthStore.setState({ session: { user: { id: 'me' } } as never, loading: false })
})
afterEach(cleanup)

function card(extra: Partial<Parameters<typeof LibraryCard>[0]> = {}) {
  const onChanged = vi.fn(), onDeleted = vi.fn()
  render(<MemoryRouter><LibraryCard build={build} owner onChanged={onChanged} onDeleted={onDeleted} {...extra} /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'lib_actions' }))
  return { onChanged, onDeleted }
}

describe('LibraryCard', () => {
  it('writes the rating with the decimal mark of the language', () => {
    render(<MemoryRouter><LibraryCard build={{ ...build, avg_rating: 4.5 }} owner onChanged={vi.fn()} onDeleted={vi.fn()} /></MemoryRouter>)
    expect(document.querySelector('.library-social')!.textContent).toContain('4,5')
  })

  it('changes visibility in a dialog, only once the choice differs', async () => {
    const { onChanged } = card()
    fireEvent.click(screen.getByRole('button', { name: 'publish_visibility_label' }))
    const dialog = screen.getByRole('dialog')
    const save = within(dialog).getByRole('button', { name: /collection_save/ }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    fireEvent.click(within(dialog).getByRole('radio', { name: /publish_visibility_public/ }))
    expect(save.disabled).toBe(false)
    fireEvent.click(save)
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ visibility: 'public' })))
    expect(api.updateBuildVisibility).toHaveBeenCalledWith('b1', 'public')
  })

  it('asks before deleting a build, in a dialog', async () => {
    const { onDeleted } = card()
    fireEvent.click(screen.getByRole('button', { name: 'my_builds_delete' }))
    const dialog = screen.getByRole('dialog')
    expect(api.deleteBuild).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'my_builds_delete' }))
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith('b1'))
  })

  it('offers no owner actions on someone else\'s build, and unbookmarks a bookmark', () => {
    const onUnbookmark = vi.fn()
    card({ owner: false, onUnbookmark })
    expect(screen.queryByRole('button', { name: 'my_builds_delete' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'lib_unbookmark' }))
    expect(onUnbookmark).toHaveBeenCalledWith('b1')
  })
})

describe('LibraryCard edit', () => {
  it('opens your own build whole, even from a list that carries a light snapshot', async () => {
    const full = { ...build.snapshot!, lb: 'crit', fn: { hat: 'Tinta' } }
    api.fetchBuildById.mockResolvedValueOnce({ data: { ...storedBuild(), snapshot: full } as never, error: null })
    const seen = { search: '' }
    const Where = () => { seen.search = useLocation().search; return null }
    render(<MemoryRouter><LibraryCard build={build} owner /><Where /></MemoryRouter>)
    fireEvent.click(screen.getByText('my_builds_edit'))
    await waitFor(() => expect(seen.search).toContain('b='))
    const params = new URLSearchParams(seen.search)
    expect(params.get('edit')).toBe('b1')
    expect(params.has('fork')).toBe(false)
    expect(decodeBuild(params.get('b')!)).toMatchObject({ n: 'Mi Yopuka', fn: { hat: 'Tinta' } })
  })
})

describe('LibraryCard bookmark of your own build', () => {
  it('opens it to update it, not as a remix of itself', async () => {
    api.fetchBuildById.mockResolvedValueOnce({ data: { ...storedBuild(), visibility: 'public', user_id: 'me', snapshot: build.snapshot } as never, error: null })
    const seen = { search: '' }
    const Where = () => { seen.search = useLocation().search; return null }
    render(<MemoryRouter><LibraryCard build={build} owner={false} /><Where /></MemoryRouter>)
    fireEvent.click(screen.getByText('lib_open_workshop'))
    await waitFor(() => expect(seen.search).toContain('b='))
    expect(seen.search).toContain('&edit=b1')
    expect(seen.search).not.toContain('fork=')
  })
})

describe('LibraryCard and the rest of the session', () => {
  const pinned = () => useAuthStore.getState().profile?.pinned_build_id
  beforeEach(() => useAuthStore.setState({ profile: { id: 'me', username: 'tinta', pinned_build_id: 'b1' } as never }))

  it('forgets the pin of a build made private, as the server does', async () => {
    card({ build: { ...build, visibility: 'public' } })
    fireEvent.click(screen.getByRole('button', { name: 'publish_visibility_label' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('radio', { name: /publish_visibility_unlisted/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: /collection_save/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(pinned()).toBe('b1')
    fireEvent.click(screen.getByRole('button', { name: 'lib_actions' }))
    fireEvent.click(screen.getByRole('button', { name: 'publish_visibility_label' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name: /publish_visibility_private/ }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /collection_save/ }))
    await waitFor(() => expect(pinned()).toBeNull())
  })

  it('unlinks a deleted build from the planner', async () => {
    useBuildStore.getState().setLinkedBuildId('b1')
    card()
    fireEvent.click(screen.getByRole('button', { name: 'my_builds_delete' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'my_builds_delete' }))
    await waitFor(() => expect(useBuildStore.getState().linkedBuildId).toBeNull())
    expect(pinned()).toBeNull()
  })

  it('says so when a copy is saved without its tags', async () => {
    useToastStore.setState({ toasts: [] })
    api.setBuildTags.mockResolvedValueOnce({ error: 'Failed to fetch' } as never)
    card()
    fireEvent.click(screen.getByRole('button', { name: 'lib_duplicate' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /lib_duplicate_save/ }))
    await waitFor(() => expect(useToastStore.getState().toasts.map(toast => toast.message)).toEqual(['publish_tags_not_saved']))
  })
})

describe('LibraryCard privacy note', () => {
  it.each([
    ['private', true, 'collection_private_build_hint'],
    ['unlisted', true, 'collection_unlisted_own_hint'],
    ['unlisted', false, 'collection_unlisted_build_hint'],
  ] as const)('explains a %s build (yours: %s)', (visibility, owner, hint) => {
    render(<MemoryRouter><LibraryCard build={{ ...build, visibility }} owner={owner} privacyNote /></MemoryRouter>)
    expect(screen.getByText(hint)).toBeTruthy()
  })
})

describe('LibraryCard rename', () => {
  it('renames with a trimmed name, only once it changes, and shows it at once', async () => {
    const { onChanged } = card()
    fireEvent.click(screen.getByRole('button', { name: 'lib_rename' }))
    const dialog = screen.getByRole('dialog')
    const input = within(dialog).getByLabelText('build_name_label') as HTMLInputElement
    expect(input.maxLength).toBe(60)
    const save = within(dialog).getByRole('button', { name: /collection_save/ }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    fireEvent.change(input, { target: { value: '   ' } })
    expect(save.disabled).toBe(true)
    fireEvent.change(input, { target: { value: '  Iop Tierra  ' } })
    fireEvent.click(save)
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1', name: 'Iop Tierra' })))
    expect(api.renameBuild).toHaveBeenCalledWith('b1', 'Iop Tierra')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Iop Tierra' })).toBeTruthy()
  })

  it('keeps the dialog open with an error when the rename fails', async () => {
    api.renameBuild.mockResolvedValueOnce({ error: 'not_updated' })
    const { onChanged } = card()
    fireEvent.click(screen.getByRole('button', { name: 'lib_rename' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('build_name_label'), { target: { value: 'Otro' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /collection_save/ }))
    expect(await within(dialog).findByRole('alert')).toBeTruthy()
    expect(onChanged).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Mi Yopuka' })).toBeTruthy()
  })

  it('offers neither rename nor duplicate on someone else\'s build', () => {
    card({ owner: false })
    expect(screen.queryByRole('button', { name: 'lib_rename' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'lib_duplicate' })).toBeNull()
  })
})

describe('LibraryCard duplicate', () => {
  it('saves a copy of the stored build as a new build of yours, without a remix link', async () => {
    const onDuplicated = vi.fn()
    card({ onDuplicated })
    fireEvent.click(screen.getByRole('button', { name: 'lib_duplicate' }))
    const dialog = screen.getByRole('dialog')
    expect((within(dialog).getByLabelText('build_name_label') as HTMLInputElement).value).toBe('lib_duplicate_name')
    expect((await within(dialog).findByTestId('library-quota')).textContent).toContain('publish_quota_left')
    fireEvent.change(within(dialog).getByLabelText('build_name_label'), { target: { value: ' Mi Yopuka 2 ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /lib_duplicate_save/ }))
    await waitFor(() => expect(onDuplicated).toHaveBeenCalled())
    expect(api.fetchBuildById).toHaveBeenCalledWith('b1')
    expect(api.publishBuild).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Mi Yopuka 2', visibility: 'private', classSlug: 'iop', level: 200, gameVersion: '3.4.1',
      snapshot: { full: true }, forkOf: null, language: 'es',
    }))
    expect(api.setBuildTags).toHaveBeenCalledWith('b2', [7])
    expect(onDuplicated).toHaveBeenCalledWith(expect.objectContaining({ id: 'b2', name: 'Mi Yopuka 2', like_count: 0, view_count: 0 }))
    expect(await screen.findByText('lib_duplicated')).toBeTruthy()
  })

  it('blocks a duplicate when no build slot is left, pointing to how to earn more', async () => {
    quota.fetchMyBuildQuota.mockResolvedValueOnce({ used: 50, limit: 50 })
    card()
    fireEvent.click(screen.getByRole('button', { name: 'lib_duplicate' }))
    const dialog = screen.getByRole('dialog')
    const line = await within(dialog).findByText(/publish_quota_full/)
    expect(line.closest('[data-testid="library-quota"]')?.querySelector('a')?.getAttribute('href')).toMatch(/\/streaks#slots$/)
    expect((within(dialog).getByRole('button', { name: /lib_duplicate_save/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(api.publishBuild).not.toHaveBeenCalled()
  })

  it('explains the full account when the server refuses the copy', async () => {
    api.publishBuild.mockResolvedValueOnce({ data: null, error: 'BUILD_LIMIT_REACHED' })
    const onDuplicated = vi.fn()
    card({ onDuplicated })
    fireEvent.click(screen.getByRole('button', { name: 'lib_duplicate' }))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByText(/publish_quota_left/)
    fireEvent.click(within(dialog).getByRole('button', { name: /lib_duplicate_save/ }))
    expect(await within(dialog).findByText('publish_limit_reached')).toBeTruthy()
    expect(within(dialog).getByText(/publish_quota_full/)).toBeTruthy()
    expect(onDuplicated).not.toHaveBeenCalled()
  })

  it('shortens a long name so the copy suffix still fits in 60 characters', () => {
    const long = 'x'.repeat(58)
    expect(duplicateName(long, n => `${n} (copy)`)).toBe(`${'x'.repeat(53)} (copy)`)
    expect(duplicateName('Iop', n => `${n} (copy)`)).toBe('Iop (copy)')
  })
})

describe('LibraryCard activity numbers', () => {
  it('gives each number a spoken label and hides the bare number from screen readers', () => {
    render(<MemoryRouter><LibraryCard build={build} owner /></MemoryRouter>)
    const social = document.querySelector('.library-social') as HTMLElement
    const spoken = [...social.querySelectorAll('.sr-only')].map(n => n.textContent)
    expect(spoken).toEqual(['build_activity_rating', 'lib_likes_count', 'lib_views_count', 'lib_comments_count'])
    social.querySelectorAll(':scope > span > span:not(.sr-only)').forEach(n => expect(n.getAttribute('aria-hidden')).toBe('true'))
  })
})

describe('LibraryCard vitals', () => {
  it('reserves each stat icon\'s size and loads it lazily', async () => {
    useDataStore.setState({ equipment: [], sets: [] } as never)
    render(<MemoryRouter><LibraryCard build={build} owner /></MemoryRouter>)
    await waitFor(() => expect(document.querySelectorAll('.library-vitals img').length).toBe(6))
    for (const img of document.querySelectorAll('.library-vitals img')) {
      expect(img.getAttribute('width')).toBe('14')
      expect(img.getAttribute('height')).toBe('14')
      expect(img.getAttribute('loading')).toBe('lazy')
      expect(img.getAttribute('decoding')).toBe('async')
    }
    useDataStore.setState({ equipment: null, sets: null } as never)
  })
})

describe('CollectionPicker', () => {
  it('adds the build to a collection, and creates one with it', async () => {
    render(<MemoryRouter><CollectionPicker open onClose={() => {}} userId="me" buildId="b1" buildName="Mi Yopuka" /></MemoryRouter>)
    const row = await screen.findByRole('button', { name: /PvP/ })
    fireEvent.click(row)
    await waitFor(() => expect(api.setBuildInCollection).toHaveBeenCalledWith('c1', 'b1', true))
    expect(row.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'lib_new_collection' }))
    fireEvent.change(screen.getByLabelText('lib_collection_name'), { target: { value: 'Nueva' } })
    fireEvent.click(screen.getByRole('button', { name: /collections_create/ }))
    await waitFor(() => expect(api.setBuildInCollection).toHaveBeenCalledWith('c2', 'b1', true))
    expect(await screen.findByText('lib_added')).toBeTruthy()
  })

  it('tells the page when a collection changed', async () => {
    const onChanged = vi.fn()
    render(<MemoryRouter><CollectionPicker open onClose={() => {}} userId="me" buildId="b1" onChanged={onChanged} /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /PvP/ }))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
  })

  it.each(['lists', 'marks'])('shows a retry, not "no collections", when the %s fail to load', async which => {
    if (which === 'lists') api.fetchUserCollections.mockResolvedValueOnce({ data: [], error: 'Failed to fetch' } as never)
    else api.fetchCollectionsWithBuild.mockResolvedValueOnce({ data: new Set(), error: 'Failed to fetch' })
    render(<MemoryRouter><CollectionPicker open onClose={() => {}} userId="me" buildId="b1" /></MemoryRouter>)
    expect((await screen.findByRole('alert')).textContent).toContain('lib_load_error')
    expect(screen.queryByText('collections_empty')).toBeNull()
    expect(screen.queryByRole('button', { name: /PvP/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    expect(await screen.findByRole('button', { name: /PvP/ })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
