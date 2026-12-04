// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useCosmeticsStore } from '@/features/cosmetics/store.ts'
import { useCosmeticAssets } from '@/features/cosmetics/assets.ts'
import AdminCosmeticsPage from '../AdminCosmeticsPage.tsx'
const mocks = vi.hoisted(() => ({ workspace: vi.fn(), save: vi.fn(), grant: vi.fn(), register: vi.fn() }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/features/cosmetics/adminApi.ts', async original => ({ ...await original<typeof import('@/features/cosmetics/adminApi.ts')>(), fetchCosmeticWorkspace: mocks.workspace, saveCosmeticEvent: mocks.save, grantCosmetic: mocks.grant, registerCosmetic: mocks.register, searchCosmeticUsers: async () => [{ id: 'member', username: 'exploradora' }] }))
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
})
