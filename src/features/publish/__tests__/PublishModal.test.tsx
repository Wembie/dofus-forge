// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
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
vi.mock('@/features/builds/publicBuilds.ts', async importOriginal => ({ ...(await importOriginal<object>()), fetchTags: api.fetchTags }))
const quotaApi = vi.hoisted(() => ({ fetchMyBuildQuota: vi.fn() }))
vi.mock('@/features/profile/buildQuota.ts', async importOriginal => ({ ...(await importOriginal<object>()), ...quotaApi }))

import { PublishModal } from '../PublishModal.tsx'
import { VISUAL_REVISION } from '@/data/visual.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { openBuild } from '@/store/historyStore.ts'

const ME = 'user-me'
const row = (user_id: string, extra: object = {}) => ({
  id: 'b1', name: 'Build', user_id, visibility: 'public', build_tags: [{ tags: { id: 3, name: 'pvp', category: 'playstyle' } }], ...extra,
})

function renderModal() {
  return render(<MemoryRouter><PublishModal open onClose={() => {}} /></MemoryRouter>)
}

beforeEach(() => {
  Object.values(api).forEach(fn => fn.mockClear())
  quotaApi.fetchMyBuildQuota.mockReset()
  quotaApi.fetchMyBuildQuota.mockResolvedValue(null)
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

  it('warms the card of the version it just saved, the one the page will name', async () => {
    api.updateBuild.mockResolvedValueOnce({ error: null, updatedAt: '2026-12-27T10:00:00.123Z' } as never)
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit_update' }))
    await waitFor(() => expect(warm).toHaveBeenCalled())
    expect(warm).toHaveBeenCalledWith(`/og/en/b1.png?v=${Date.parse('2026-12-27T10:00:00.123Z')}-${VISUAL_REVISION}`, expect.anything())
  })

  it('does not warm the share card of a private build', async () => {
    api.fetchBuildById.mockResolvedValue({ data: row(ME, { visibility: 'private' }), error: null })
    await ready()
    useAuthStore.setState({ profile: { id: ME, pinned_build_id: 'b1' } as never })
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit_update' }))
    await waitFor(() => expect(api.updateBuild).toHaveBeenCalled())
    expect(warm).not.toHaveBeenCalled()
    // The server unpins a build that turns private.
    await waitFor(() => expect(useAuthStore.getState().profile?.pinned_build_id).toBeNull())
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

describe('PublishModal build language', () => {
  const select = () => screen.getByLabelText('build_lang_label') as HTMLSelectElement
  beforeEach(() => {
    api.publishBuild.mockReset()
    api.publishBuild.mockResolvedValue({ data: { id: 'b2', slug: null }, error: null } as never)
    vi.stubGlobal('fetch', vi.fn(async () => new Response()))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('starts a new build in the site language and sends the one picked', async () => {
    useBuildStore.getState().setLinkedBuildId(null)
    renderModal()
    expect(select().value).toBe('es')
    expect([...select().options].map(o => o.value)).toEqual(['es', 'en', 'fr', 'pt'])
    fireEvent.change(select(), { target: { value: 'fr' } })
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit' }))
    await waitFor(() => expect(api.publishBuild).toHaveBeenCalledWith(expect.objectContaining({ language: 'fr' })))
  })

  it('keeps the stored language on Update and uses the site language for a copy', async () => {
    api.fetchBuildById.mockResolvedValue({ data: row(ME, { language: 'pt' }), error: null })
    renderModal()
    await waitFor(() => expect(select().value).toBe('pt'))
    fireEvent.click(screen.getByRole('radio', { name: /growth_publish_save_copy/ }))
    expect(select().value).toBe('es')
    fireEvent.click(screen.getByRole('radio', { name: /growth_publish_save_update/ }))
    expect(select().value).toBe('pt')
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit_update' }))
    await waitFor(() => expect(api.updateBuild).toHaveBeenCalledWith('b1', expect.objectContaining({ language: 'pt' })))
  })

  it('offers the site language when an older build has none', async () => {
    api.fetchBuildById.mockResolvedValue({ data: row(ME, { language: null }), error: null })
    renderModal()
    await waitFor(() => expect((screen.getByRole('button', { name: 'publish_submit_update' }) as HTMLButtonElement).disabled).toBe(false))
    expect(select().value).toBe('es')
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit_update' }))
    await waitFor(() => expect(api.updateBuild).toHaveBeenCalledWith('b1', expect.objectContaining({ language: 'es' })))
  })
})

describe('PublishModal build slots', () => {
  const quota = (used: number, limit: number | null) => ({ used, limit, base_limit: limit, active_streak: 0, streak_bonus: 0 })
  beforeEach(() => {
    api.fetchBuildById.mockResolvedValue({ data: row(ME), error: null })
    vi.stubGlobal('fetch', vi.fn(async () => new Response()))
  })
  afterEach(() => vi.unstubAllGlobals())
  const copyRadio = () => screen.getByRole('radio', { name: /growth_publish_save_copy/ }) as HTMLInputElement
  const line = () => screen.getByTestId('publish-quota')
  const editReady = () => waitFor(() => expect((screen.getByRole('button', { name: 'publish_submit_update' }) as HTMLButtonElement).disabled).toBe(false))

  it('keeps the line in the footer, empty while loading', () => {
    quotaApi.fetchMyBuildQuota.mockReturnValue(new Promise(() => {}))
    renderModal()
    expect(line().closest('.publish-actions')).toBeTruthy()
    expect(line().textContent).toBe('')
  })

  it('shows the slots used and left next to Update, and what a copy costs', async () => {
    quotaApi.fetchMyBuildQuota.mockResolvedValue(quota(18, 50))
    renderModal()
    await waitFor(() => expect(line().textContent).toBe('publish_quota_left'))
    expect(quotaApi.fetchMyBuildQuota).toHaveBeenCalledTimes(1)
    await editReady()
    fireEvent.click(copyRadio())
    expect(line().textContent).toBe('publish_quota_left · publish_quota_copy')
    expect(copyRadio().disabled).toBe(false)
  })

  it('shows the same line when publishing a new build', async () => {
    useBuildStore.getState().setLinkedBuildId(null)
    quotaApi.fetchMyBuildQuota.mockResolvedValue(quota(3, 56))
    renderModal()
    await waitFor(() => expect(line().textContent).toBe('publish_quota_left'))
    expect((screen.getByRole('button', { name: 'publish_submit' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('blocks a copy when no slot is left, says why and links to more slots and the library', async () => {
    quotaApi.fetchMyBuildQuota.mockResolvedValue(quota(50, 50))
    renderModal()
    await waitFor(() => expect(copyRadio().disabled).toBe(true))
    expect(copyRadio().getAttribute('aria-describedby')).toBe(line().id)
    expect(line().textContent).toContain('publish_quota_full')
    expect(screen.getByRole('link', { name: 'streaks_guide_slots_link' }).getAttribute('href')).toBe('/es/streaks#slots')
    expect(screen.getByRole('link', { name: 'publish_go_library' }).getAttribute('href')).toBe('/es/my-builds')
    await editReady()
  })

  it('disables Publish on a new build when no slot is left, with the reason attached', async () => {
    useBuildStore.getState().setLinkedBuildId(null)
    quotaApi.fetchMyBuildQuota.mockResolvedValue(quota(52, 52))
    renderModal()
    const submit = screen.getByRole('button', { name: 'publish_submit' }) as HTMLButtonElement
    await waitFor(() => expect(submit.disabled).toBe(true))
    expect(submit.getAttribute('aria-describedby')).toBe(line().id)
    expect(line().textContent).toContain('publish_quota_full')
  })

  it('shows nothing for unlimited accounts', async () => {
    quotaApi.fetchMyBuildQuota.mockResolvedValue(quota(400, null))
    renderModal()
    await waitFor(() => expect(quotaApi.fetchMyBuildQuota).toHaveBeenCalled())
    await editReady()
    expect(line().textContent).toBe('')
    expect(copyRadio().disabled).toBe(false)
  })

  it('stays empty when the slots cannot be read', async () => {
    quotaApi.fetchMyBuildQuota.mockResolvedValue(null)
    renderModal()
    await editReady()
    expect(line().textContent).toBe('')
    expect(copyRadio().disabled).toBe(false)
  })
})

describe('PublishModal when the published build cannot be read', () => {
  const submit = (name = 'publish_submit_update') => screen.getByRole('button', { name }) as HTMLButtonElement
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response())))
  afterEach(() => vi.unstubAllGlobals())

  it('publishes a new build, and says so, when the linked one is gone', async () => {
    api.fetchBuildById.mockResolvedValue({ data: null, error: null })
    renderModal()
    expect(await screen.findByText('publish_link_gone')).toBeTruthy()
    expect(useBuildStore.getState().linkedBuildId).toBeNull()
    expect(submit('publish_submit').disabled).toBe(false)
  })

  it('offers a retry when the request failed, keeping the link', async () => {
    api.fetchBuildById.mockResolvedValueOnce({ data: null, error: 'Failed to fetch' }).mockResolvedValue({ data: row(ME), error: null })
    renderModal()
    expect((await screen.findByRole('alert')).textContent).toContain('publish_prefill_error')
    expect(submit().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    await waitFor(() => expect(submit().disabled).toBe(false))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(useBuildStore.getState().linkedBuildId).toBe('b1')
  })

  it('waits for the session before deciding whose build it is', async () => {
    api.fetchBuildById.mockResolvedValue({ data: row(ME), error: null })
    useAuthStore.setState({ session: null })
    renderModal()
    await act(async () => {})
    expect(useBuildStore.getState().linkedBuildId).toBe('b1')
    act(() => useAuthStore.setState({ session: { user: { id: ME } } as never }))
    await waitFor(() => expect(submit().disabled).toBe(false))
    expect(useBuildStore.getState()).toMatchObject({ linkedBuildId: 'b1', forkOf: null })
  })

  it('ignores the answer of a previous session', async () => {
    let release: (v: unknown) => void = () => {}
    api.fetchBuildById.mockReturnValueOnce(new Promise(r => { release = r })).mockResolvedValue({ data: row(ME), error: null })
    useAuthStore.setState({ session: { user: { id: 'other' } } as never })
    renderModal()
    act(() => useAuthStore.setState({ session: { user: { id: ME } } as never }))
    await waitFor(() => expect(submit().disabled).toBe(false))
    await act(async () => release({ data: row(ME), error: null }))
    expect(useBuildStore.getState()).toMatchObject({ linkedBuildId: 'b1', forkOf: null })
  })
})

describe('PublishModal and the build in the planner', () => {
  const name = () => screen.getByLabelText('build_name_label') as HTMLInputElement
  const open = (buildName: string, link: string | null = 'b1') => openBuild(() => {
    useBuildStore.getState().setClass('iop')
    useBuildStore.getState().setBuildName(buildName)
    useBuildStore.getState().setLinkedBuildId(link)
  })
  beforeEach(() => {
    api.fetchBuildById.mockResolvedValue({ data: row(ME, { name: 'Server name' }), error: null })
    api.publishBuild.mockReset()
    vi.stubGlobal('fetch', vi.fn(async () => new Response()))
    useToastStore.setState({ toasts: [] })
  })
  afterEach(() => vi.unstubAllGlobals())
  const ready = () => waitFor(() => expect((screen.getByRole('button', { name: 'publish_submit_update' }) as HTMLButtonElement).disabled).toBe(false))

  it('keeps the name changed in the planner', async () => {
    open('Server name')
    useBuildStore.getState().setBuildName('My new name')
    renderModal()
    await ready()
    expect(name().value).toBe('My new name')
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit_update' }))
    await waitFor(() => expect(api.updateBuild).toHaveBeenCalledWith('b1', expect.objectContaining({ name: 'My new name' })))
    expect(useBuildStore.getState().buildName).toBe('My new name')
  })

  it('takes the published name when the planner still has the one it opened with', async () => {
    open('Old name')
    renderModal()
    await ready()
    expect(name().value).toBe('Server name')
  })

  it('says so when the build is saved but its tags are not', async () => {
    open('Server name', null)
    api.fetchTags.mockResolvedValue([{ id: 1, name: 'pvp', category: 'playstyle' }] as never)
    api.publishBuild.mockResolvedValue({ data: { id: 'b2', slug: null }, error: null })
    api.setBuildTags.mockResolvedValueOnce({ error: 'Failed to fetch' } as never)
    renderModal()
    fireEvent.click(await screen.findByRole('button', { name: 'tag_pvp' }))
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit' }))
    await waitFor(() => expect(useToastStore.getState().toasts.map(toast => toast.message)).toEqual(['publish_tags_not_saved']))
    expect(useBuildStore.getState().linkedBuildId).toBe('b2')
  })

  it('cannot be cancelled while saving, and never links another build that took its place', async () => {
    let release: (v: unknown) => void = () => {}
    api.publishBuild.mockReturnValue(new Promise(r => { release = r }))
    open('Mine', null)
    const onClose = vi.fn()
    render(<MemoryRouter><PublishModal open onClose={onClose} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'publish_submit' }))
    const cancel = await screen.findByRole('button', { name: 'report_cancel' }) as HTMLButtonElement
    expect(cancel.disabled).toBe(true)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    act(() => open('Other build', null))
    await act(async () => release({ data: { id: 'b9', slug: null }, error: null }))
    expect(onClose).toHaveBeenCalled()
    expect(useBuildStore.getState()).toMatchObject({ buildName: 'Other build', linkedBuildId: null })
  })
})

describe('PublishModal sticky footer', () => {
  // The window body is the scroll container. If the form scrolls too, the
  // sticky footer binds to the form and ends up below the fold, hiding the
  // slot line and the buttons until you scroll to the end.
  it('keeps the form from becoming its own scroll container', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const css = readFileSync(join(__dirname, '..', 'publish.css'), 'utf8')
    const formRules = [...css.matchAll(/\.publish-dialog form\s*\{([^}]*)\}/g)].map(m => m[1])
    expect(formRules.length).toBeGreaterThan(0)
    for (const rule of formRules) expect(rule).not.toMatch(/overflow(-y)?:\s*(auto|scroll|hidden)/)
    expect(css).toMatch(/\.publish-actions\s*\{[^}]*position:\s*sticky/)
  })
})
