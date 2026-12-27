// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'

const api = vi.hoisted(() => ({
  fetchBuildById:    vi.fn(),
  fetchBuildSummary: vi.fn(async () => null),
  publishBuild:      vi.fn(),
  updateBuild:       vi.fn(async () => ({ error: null })),
  setBuildTags:      vi.fn(async () => ({ error: null })),
  fetchTags:         vi.fn(async () => []),
}))
vi.mock('@/features/builds/api.ts', async importOriginal => ({ ...(await importOriginal<object>()), ...api }))

import { PublishModal } from '../PublishModal.tsx'
import { useBuildStore } from '@/store/buildStore.ts'
import { useAuthStore } from '@/store/authStore.ts'

const ME = 'user-me'
const row = (user_id: string, extra: object = {}) => ({
  id: 'b1', name: 'Build', user_id, visibility: 'public', build_tags: [{ tags: { id: 3, name: 'pvp', category: 'playstyle' } }], ...extra,
})

function renderModal() {
  return render(<MemoryRouter><PublishModal open onClose={() => {}} /></MemoryRouter>)
}

beforeEach(() => {
  Object.values(api).forEach(fn => fn.mockClear())
  useAuthStore.setState({ session: { user: { id: ME } } as never, loading: false })
  useBuildStore.getState().reset()
  useBuildStore.getState().setClass('iop')
  useBuildStore.getState().setLinkedBuildId('b1')
})
afterEach(cleanup)

describe('PublishModal', () => {
  it('turns someone else\'s linked build into a remix instead of updating it', async () => {
    api.fetchBuildById.mockResolvedValue({ data: row('another-user'), error: null })
    renderModal()
    await waitFor(() => expect(useBuildStore.getState().linkedBuildId).toBeNull())
    expect(useBuildStore.getState().forkOf).toBe('b1')
  })

  it('waits for the published build\'s tags before allowing Update', async () => {
    let resolve: (v: unknown) => void = () => {}
    api.fetchBuildById.mockReturnValue(new Promise(r => { resolve = r }))
    renderModal()
    const submit = screen.getByRole('button', { name: 'publish_submit_update' })
    expect((submit as HTMLButtonElement).disabled).toBe(true)
    resolve({ data: row(ME), error: null })
    await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false))
  })

  it('does not rewrite tags on Update when they did not change', async () => {
    api.fetchBuildById.mockResolvedValue({ data: row(ME), error: null })
    renderModal()
    const submit = screen.getByRole('button', { name: 'publish_submit_update' })
    await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(submit)
    await waitFor(() => expect(api.updateBuild).toHaveBeenCalled())
    expect(api.setBuildTags).not.toHaveBeenCalled()
  })
})

describe('PublishModal (editing your own build)', () => {
  const warm = vi.fn(async () => new Response())
  beforeEach(() => {
    api.fetchBuildById.mockResolvedValue({ data: row(ME, { fork_of: 'someone-else' }), error: null })
    api.publishBuild.mockReset()
    warm.mockClear()
    vi.stubGlobal('fetch', warm)
  })
  afterEach(() => vi.unstubAllGlobals())

  async function ready() {
    renderModal()
    await waitFor(() => expect((screen.getByRole('button', { name: 'publish_submit_update' }) as HTMLButtonElement).disabled).toBe(false))
  }

  it('offers updating this build or saving a new one, with Update chosen', async () => {
    await ready()
    expect((screen.getByRole('radio', { name: /growth_publish_save_update/ }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('radio', { name: /growth_publish_save_copy/ }) as HTMLInputElement).checked).toBe(false)
  })

  it('updates the same build by default', async () => {
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit_update' }))
    await waitFor(() => expect(api.updateBuild).toHaveBeenCalledWith('b1', expect.objectContaining({ name: 'Build' })))
    expect(api.publishBuild).not.toHaveBeenCalled()
    expect(useBuildStore.getState().linkedBuildId).toBe('b1')
    expect(warm).toHaveBeenCalledWith('/og/en/b1.png', expect.anything())
  })

  it('saves a copy as a new build of yours, with its tags and no remix link', async () => {
    api.publishBuild.mockResolvedValue({ data: { id: 'b2', slug: null }, error: null } as never)
    await ready()
    fireEvent.click(screen.getByRole('radio', { name: /growth_publish_save_copy/ }))
    fireEvent.click(screen.getByRole('button', { name: 'growth_publish_submit_copy' }))
    await waitFor(() => expect(api.publishBuild).toHaveBeenCalledWith(expect.objectContaining({ name: 'Build', visibility: 'public', forkOf: null })))
    expect(api.updateBuild).not.toHaveBeenCalled()
    await waitFor(() => expect(api.setBuildTags).toHaveBeenCalledWith('b2', [3]))
    expect(useBuildStore.getState().linkedBuildId).toBe('b2')
    expect(warm).toHaveBeenCalledWith('/og/en/b2.png', expect.anything())
  })

  it('shows the build limit when the copy goes over it, and keeps editing the original', async () => {
    api.publishBuild.mockResolvedValue({ data: null, error: 'BUILD_LIMIT_REACHED' } as never)
    await ready()
    fireEvent.click(screen.getByRole('radio', { name: /growth_publish_save_copy/ }))
    fireEvent.click(screen.getByRole('button', { name: 'growth_publish_submit_copy' }))
    expect(await screen.findByText('publish_limit_reached')).toBeTruthy()
    expect(api.updateBuild).not.toHaveBeenCalled()
    expect(useBuildStore.getState().linkedBuildId).toBe('b1')
  })

  it('does not warm the share card of a private build', async () => {
    api.fetchBuildById.mockResolvedValue({ data: row(ME, { visibility: 'private' }), error: null })
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit_update' }))
    await waitFor(() => expect(api.updateBuild).toHaveBeenCalled())
    expect(warm).not.toHaveBeenCalled()
  })
})

describe('PublishModal (new build)', () => {
  const TAGS = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, name: 'tag' + i, category: 'playstyle' as const }))
  beforeEach(() => {
    useBuildStore.getState().setLinkedBuildId(null)
    api.fetchTags.mockResolvedValue(TAGS as never)
  })

  it('takes up to five tags, then the rest wait until one is removed', async () => {
    renderModal()
    const buttons = await screen.findAllByRole('button', { name: /^tag_tag/ })
    buttons.slice(0, 5).forEach(b => fireEvent.click(b))
    expect(buttons.slice(0, 5).every(b => b.getAttribute('aria-pressed') === 'true')).toBe(true)
    expect((buttons[5] as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(buttons[0])
    expect((buttons[5] as HTMLButtonElement).disabled).toBe(false)
  })

  it('explains the build limit and points to the library', async () => {
    api.publishBuild.mockResolvedValue({ data: null, error: 'BUILD_LIMIT_REACHED' } as never)
    renderModal()
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('publish_limit_reached')).toBeTruthy()
    expect(screen.getByRole('button', { name: /publish_go_library/ })).toBeTruthy()
  })
})
