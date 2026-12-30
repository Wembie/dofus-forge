// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useCosmeticsStore } from '@/features/cosmetics/store.ts'
import { useCosmeticAssets } from '@/features/cosmetics/assets.ts'
import AdminCosmeticsPage from '../AdminCosmeticsPage.tsx'
const mocks = vi.hoisted(() => ({ workspace: vi.fn(), save: vi.fn(), grant: vi.fn(), register: vi.fn(), report: vi.fn() }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/features/cosmetics/adminApi.ts', async original => ({ ...await original<typeof import('@/features/cosmetics/adminApi.ts')>(), fetchCosmeticWorkspace: mocks.workspace, saveCosmeticEvent: mocks.save, grantCosmetic: mocks.grant, registerCosmetic: mocks.register, fetchEventReport: mocks.report, searchCosmeticUsers: async () => [{ id: 'member', username: 'exploradora' }] }))
const item = { id: 'custom_portrait', kind: 'avatar' as const, appearanceSlug: 'custom_portrait', assetPath: '/avatars/exclusive/v1/custom-portrait.webp', name: { es: 'Retrato de la comunidad' }, unlockSource: 'event' as const, threshold: null, outset: 10 }
beforeEach(() => {
  vi.clearAllMocks()
  mocks.workspace.mockResolvedValue({ events: [], items: [item], history: [] }); mocks.save.mockResolvedValue(undefined)
  useAuthStore.setState({ session: { user: { id: 'admin' } } as never, profile: { id: 'admin', role: 'admin' } as never, loading: false })
  useCosmeticsStore.setState({ refresh: vi.fn().mockResolvedValue(undefined) })
})
afterEach(() => { cleanup(); useCosmeticAssets.setState({ items: [] }) })
const show = () => render(<MemoryRouter><AdminCosmeticsPage /></MemoryRouter>)
describe('cosmetic administration', () => {
  it('creates a permanent collection-only campaign with complete and standby options', async () => {
    show(); fireEvent.click(await screen.findByRole('button', { name: 'cosmetic_admin_new_event' }))
    fireEvent.change(screen.getByLabelText('cosmetic_admin_slug'), { target: { value: 'main_collection' } })
    fireEvent.change(screen.getByLabelText('cosmetic_admin_title_field'), { target: { value: 'Una devoción' } })
    fireEvent.click(screen.getByLabelText('cosmetic_admin_permanent'))
    fireEvent.click(screen.getByLabelText('cosmetic_admin_hide_claimed'))
    expect(screen.queryByLabelText('cosmetic_admin_ends')).toBeNull()
    fireEvent.change(screen.getByLabelText('cosmetic_admin_popup'), { target: { value: 'none' } })
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_add_group' }))
    fireEvent.change(screen.getByLabelText('cosmetic_admin_group_mode'), { target: { value: 'bundle' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Retrato de la comunidad/ }))
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_add_bundle' }))
    fireEvent.change(screen.getByLabelText('cosmetic_admin_bundle_title'), { target: { value: 'Disponible' } })
    fireEvent.click(screen.getAllByRole('checkbox', { name: /Retrato de la comunidad/ })[1])
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_add_bundle' }))
    fireEvent.change(screen.getAllByLabelText('cosmetic_admin_bundle_title')[1], { target: { value: 'En espera' } })
    fireEvent.click(screen.getAllByLabelText('cosmetic_admin_bundle_standby')[1])
    fireEvent.change(screen.getAllByLabelText('cosmetic_admin_bundle_description')[1], { target: { value: 'Sin representación por ahora.' } })
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_save' }))
    await waitFor(() => expect(mocks.save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ ends_at: null, hide_after_claim: true, popup_mode: 'none', groups: [expect.objectContaining({ mode: 'bundle', bundles: [expect.objectContaining({ items: ['custom_portrait'] }), expect.objectContaining({ available: false, items: [], description: { es: 'Sin representación por ahora.' } })] })] })))
  })
  it('redirects members without loading the admin workspace', () => {
    useAuthStore.setState({ profile: { role: 'user' } as never }); show()
    expect(mocks.workspace).not.toHaveBeenCalled()
    expect(screen.queryByRole('heading', { name: 'cosmetic_admin_heading' })).toBeNull()
  })
  it('authors a new event and configurable reward group without a hardcoded campaign', async () => {
    show(); fireEvent.click(await screen.findByRole('button', { name: 'cosmetic_admin_new_event' }))
    fireEvent.change(screen.getByLabelText('cosmetic_admin_slug'), { target: { value: 'community_party' } })
    fireEvent.change(screen.getByLabelText('cosmetic_admin_title_field'), { target: { value: 'Fiesta de la comunidad' } })
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_add_group' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Retrato de la comunidad/ }))
    fireEvent.change(screen.getByLabelText('cosmetic_admin_status'), { target: { value: 'published' } })
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_save_publish' }))
    await waitFor(() => expect(mocks.save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ slug: 'community_party', title: { es: 'Fiesta de la comunidad' }, status: 'published', groups: [expect.objectContaining({ slug: 'group_1', mode: 'one', items: ['custom_portrait'] })] })))
  })
  it('previews the actual modal without saving or claiming rewards', async () => {
    show(); fireEvent.click(await screen.findByRole('button', { name: 'cosmetic_admin_new_event' }))
    fireEvent.change(screen.getByLabelText('cosmetic_admin_title_field'), { target: { value: 'Vista de prueba' } })
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_add_group' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Retrato de la comunidad/ }))
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_preview' }))
    expect(await screen.findByRole('dialog', { name: 'Vista de prueba' })).toBeTruthy()
    expect(screen.getByText('cosmetic_admin_preview_hint')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'cosmetic_claim' })).toBeNull()
    expect(mocks.save).not.toHaveBeenCalled()
  })
  it('assigns an individual cosmetic with a private reason', async () => {
    mocks.grant.mockResolvedValue(false)
    show(); await screen.findByRole('button', { name: 'cosmetic_admin_new_event' })
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_tab_grants' }))
    fireEvent.change(screen.getByLabelText('cosmetic_admin_search_users'), { target: { value: 'ex' } })
    fireEvent.click(await screen.findByRole('button', { name: '@exploradora' }))
    fireEvent.change(screen.getByLabelText('cosmetic_admin_item'), { target: { value: item.id } })
    fireEvent.change(screen.getByLabelText('cosmetic_admin_note'), { target: { value: 'Ganadora del concurso' } })
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_grant' }))
    await waitFor(() => expect(mocks.grant).toHaveBeenCalledExactlyOnceWith('member', item.id, 'Ganadora del concurso'))
  })
  describe('when someone else saved the same event', () => {
    const group = { slug: 'group_1', title: { es: 'Premios' }, mode: 'one', items: ['custom_portrait'], bundles: [] }
    const old = { slug: 'party', revision: 1, title: { es: 'Título viejo' }, description: { es: 'Descripción vieja' }, starts_at: '2026-12-24T00:00:00.000Z', ends_at: '2026-12-26T00:00:00.000Z',
      status: 'draft', popup_mode: 'auto', audience: 'everyone', recipients: [], recipientNames: {}, groups: [group], claimCount: 0, updatedAt: '2026-12-24T00:00:00Z' }
    const live = { ...old, revision: 2, title: { es: 'Título viejo', fr: 'Titre' }, description: { es: 'Descripción de otra persona' } }
    const open = async () => {
      mocks.workspace.mockResolvedValue({ events: [old], items: [item], history: [] })
      show(); fireEvent.click(await screen.findByRole('button', { name: 'cosmetic_admin_edit' }))
      fireEvent.change(screen.getByLabelText('cosmetic_admin_title_field'), { target: { value: 'Mi título nuevo' } })
    }
    const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value
    it('keeps what was typed on top of the live version, so the next save goes through', async () => {
      await open()
      mocks.save.mockRejectedValueOnce(new Error('COSMETIC_EVENT_CONFLICT'))
      mocks.workspace.mockResolvedValue({ events: [live], items: [item], history: [] })
      fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_save' }))
      expect(await screen.findByText('cosmetic_admin_conflict_merged')).toBeTruthy()
      await waitFor(() => expect(value('cosmetic_admin_description')).toBe('Descripción de otra persona'))
      expect(value('cosmetic_admin_title_field')).toBe('Mi título nuevo')
      fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_save' }))
      await waitFor(() => expect(mocks.save).toHaveBeenLastCalledWith(expect.objectContaining({ revision: 2, title: { es: 'Mi título nuevo', fr: 'Titre' }, description: { es: 'Descripción de otra persona' } })))
    })
    it('takes the live rewards when players already claimed the event', async () => {
      await open()
      fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_remove_group' }))
      mocks.save.mockRejectedValueOnce(new Error('COSMETIC_EVENT_CONFLICT'))
      mocks.workspace.mockResolvedValue({ events: [{ ...live, claimCount: 3 }], items: [item], history: [] })
      fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_save' }))
      expect(await screen.findByText('cosmetic_admin_conflict_claims')).toBeTruthy()
      expect(value('cosmetic_admin_group_title')).toBe('Premios')
      expect(value('cosmetic_admin_title_field')).toBe('Mi título nuevo')
      expect((screen.getByRole('button', { name: 'cosmetic_admin_add_group' }) as HTMLButtonElement).disabled).toBe(true)
    })
    it('keeps the editor as it was when the live version cannot be loaded', async () => {
      await open()
      mocks.save.mockRejectedValueOnce(new Error('COSMETIC_EVENT_CONFLICT'))
      mocks.workspace.mockRejectedValue(new Error('offline'))
      fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_save' }))
      expect(await screen.findByText('cosmetic_admin_conflict')).toBeTruthy()
      expect(value('cosmetic_admin_title_field')).toBe('Mi título nuevo')
    })
    it('blocks Refresh while an event is being edited', async () => {
      await open()
      expect((screen.getByRole('button', { name: 'cosmetic_admin_refresh' }) as HTMLButtonElement).disabled).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: 'report_cancel' }))
      expect((screen.getByRole('button', { name: 'cosmetic_admin_refresh' }) as HTMLButtonElement).disabled).toBe(false)
    })
    it('keeps the editor open until the save answers, so a conflict cannot drop the edits', async () => {
      await open()
      let fail = (_error: Error) => {}
      mocks.save.mockReturnValueOnce(new Promise((_resolve, reject) => { fail = reject }))
      mocks.workspace.mockResolvedValue({ events: [live], items: [item], history: [] })
      fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_save' }))
      const tab = screen.getByRole('button', { name: /cosmetic_admin_tab_items/ }) as HTMLButtonElement
      fireEvent.click(tab)
      expect(value('cosmetic_admin_title_field')).toBe('Mi título nuevo')
      await waitFor(() => expect(mocks.save).toHaveBeenCalledOnce())
      fail(new Error('COSMETIC_EVENT_CONFLICT'))
      expect(await screen.findByText('cosmetic_admin_conflict_merged')).toBeTruthy()
      expect(value('cosmetic_admin_title_field')).toBe('Mi título nuevo')
      expect(tab.disabled).toBe(false)
    })
    it('says the identifier is taken when a new event reuses one', async () => {
      mocks.save.mockRejectedValueOnce(new Error('COSMETIC_EVENT_CONFLICT'))
      show(); fireEvent.click(await screen.findByRole('button', { name: 'cosmetic_admin_new_event' }))
      fireEvent.change(screen.getByLabelText('cosmetic_admin_slug'), { target: { value: 'party' } })
      fireEvent.change(screen.getByLabelText('cosmetic_admin_title_field'), { target: { value: 'Otra fiesta' } })
      fireEvent.click(screen.getByRole('button', { name: 'cosmetic_admin_save' }))
      expect(await screen.findByText('admin_ranks_slug_taken')).toBeTruthy()
      expect(value('cosmetic_admin_title_field')).toBe('Otra fiesta')
    })
  })
  it('opens an event\'s analytics and comes back to the list', async () => {
    const event = { slug: 'christmas_2026', revision: 1, title: { es: 'Navidad de la comunidad' }, description: { es: '' }, starts_at: '2026-12-24T00:00:00Z', ends_at: '2026-12-26T00:00:00Z',
      status: 'published', popup_mode: 'auto', audience: 'everyone', recipients: [], groups: [], claimCount: 4, updatedAt: '2026-12-24T00:00:00Z' }
    mocks.workspace.mockResolvedValue({ events: [event], items: [item], history: [] })
    mocks.report.mockResolvedValue({ eligible: 9, claimed: 4, pending: 5, firstClaim: null, lastClaim: null, choices: [], days: [], list: 'claimed', rowTotal: 0, rows: [] })
    show(); fireEvent.click(await screen.findByRole('button', { name: /cosmetic_report_open/ }))
    expect(await screen.findByRole('heading', { name: 'Navidad de la comunidad', level: 2 })).toBeTruthy()
    await waitFor(() => expect(mocks.report).toHaveBeenCalledWith('christmas_2026', 'claimed', 0, ''))
    expect((await screen.findByText('cosmetic_report_pending')).parentElement?.querySelector('dd')?.textContent).toBe('5')
    fireEvent.click(screen.getByRole('button', { name: /cosmetic_report_back/ }))
    expect(await screen.findByRole('button', { name: 'cosmetic_admin_new_event' })).toBeTruthy()
  })
})
