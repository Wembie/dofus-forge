// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { DropModal } from './DropModal.tsx'
import type { CosmeticEvent } from './api.ts'
import { useCosmeticsStore } from './store.ts'
// The claim resolves through the store and the modal's transitions; on a
// loaded machine (the full suite in parallel) that takes longer than the
// default 1 s, as with the other heavy jsdom suites.
vi.setConfig({ testTimeout: 60_000 })
const SLOW = { timeout: 10_000 }
const claim = vi.hoisted(() => vi.fn())
vi.mock('./api.ts', async original => ({ ...await original<typeof import('./api.ts')>(), claimCosmeticEvent: claim }))
const event: CosmeticEvent = {
  slug: 'christmas_2026', title: { es: 'Navidad de la comunidad' }, description: { es: 'Recompensas elegidas por el equipo.' },
  startsAt: '2026-12-24T00:00:00Z', endsAt: '2026-12-25T00:00:00Z', serverNow: '2026-12-24T12:00:00Z', state: 'active', claimedAt: null, choices: {},
  items: [...['kerubim','evangelyne'].flatMap(character => (['avatar','banner'] as const).map(kind => ({ id: `${character}_nowel_2026_${kind}`, kind, name: { es: character === 'kerubim' ? 'Kerubim festivo' : 'Evangelyne de invierno' }, appearanceSlug: `${character}_nowel_2026`, assetPath: `/${kind}s/exclusive/v1/${character}-nowel-2026.webp`, owned: false, selectionMode: 'choice' as const }))),
    { id: 'frame_nowel_2026', kind: 'frame', name: { es: 'Marco de la celebración' }, appearanceSlug: null, assetPath: '/frames/v1/frame-nowel-2026.svg', owned: false, selectionMode: 'included' }],
}
const mixed = { avatar: 'evangelyne_nowel_2026_avatar', banner: 'kerubim_nowel_2026_banner' }
beforeEach(() => {
  claim.mockReset()
  useAuthStore.setState({ session: { user: { id: 'test-user' } } as never })
  useCosmeticsStore.setState({ refresh: vi.fn().mockResolvedValue(undefined) })
})
afterEach(cleanup)
function show(value = event) { render(<MemoryRouter><DropModal event={value} onClose={vi.fn()} /></MemoryRouter>) }
function selectMixed() {
  fireEvent.click(within(screen.getByRole('group', { name: 'cosmetic_choose_avatar' })).getByRole('radio', { name: 'Evangelyne de invierno' }))
  fireEvent.click(within(screen.getByRole('group', { name: 'cosmetic_choose_banner' })).getByRole('radio', { name: 'Kerubim festivo' }))
}
describe('event choices', () => {
  it('shows the database campaign and item names without local event translations', () => {
    show()
    expect(screen.getByRole('dialog', { name: 'Navidad de la comunidad' })).toBeTruthy()
    expect(screen.getByText('Recompensas elegidas por el equipo.')).toBeTruthy()
    expect(screen.getByText('Marco de la celebración')).toBeTruthy()
    expect(screen.getAllByRole('radio', { name: 'Kerubim festivo' })).toHaveLength(2)
  })
  it('requires both independent choices and sends only their IDs; the frame is included', async () => {
    claim.mockResolvedValue({ error: null, choices: mixed })
    show()
    expect((screen.getByRole('button', { name: 'cosmetic_claim' }) as HTMLButtonElement).disabled).toBe(true)
    selectMixed()
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_claim' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('cosmetic_claim_success'), SLOW)
    expect(claim).toHaveBeenCalledExactlyOnceWith('christmas_2026', mixed)
    expect(screen.queryAllByRole('radio')).toHaveLength(2)
    expect(screen.getAllByRole('radio').every(r => r.matches(':disabled'))).toBe(true)
  })
  it('after claiming, takes you to the Appearance section with the received portrait open', async () => {
    claim.mockResolvedValue({ error: null, choices: mixed })
    const onClose = vi.fn()
    const Where = () => { const l = useLocation(); return <p data-testid="where">{l.pathname + l.search + l.hash}</p> }
    render(<MemoryRouter initialEntries={['/events']}><Routes><Route path="*" element={<><DropModal event={event} onClose={onClose} /><Where /></>} /></Routes></MemoryRouter>)
    selectMixed()
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_claim' }))
    fireEvent.click(await screen.findByRole('button', { name: /cosmetic_customize/ }, SLOW))
    expect(onClose).toHaveBeenCalledOnce()
    const avatar = event.items.find(i => i.id === mixed.avatar)!
    expect(screen.getByTestId('where').textContent).toMatch(new RegExp(`/account\\?cosmetic=${avatar.appearanceSlug}#appearance$`))
  })
  it('uses the server receipt if another tab already claimed different choices', async () => {
    const saved = { avatar: 'kerubim_nowel_2026_avatar', banner: 'evangelyne_nowel_2026_banner' }
    claim.mockResolvedValue({ error: null, alreadyClaimed: true, choices: saved })
    show(); selectMixed(); fireEvent.click(screen.getByRole('button', { name: 'cosmetic_claim' }))
    await waitFor(() => expect(screen.getByRole('status')).toBeTruthy(), SLOW)
    expect((screen.getAllByRole('radio') as HTMLInputElement[]).map(r => r.value)).toEqual([saved.avatar, saved.banner])
  })
  it('does not offer a claim outside the event window', () => {
    show({ ...event, state: 'ended' })
    expect(screen.queryByRole('button', { name: 'cosmetic_claim' })).toBeNull()
    expect(claim).not.toHaveBeenCalled()
  })
  it('asks visitors to sign in and disables reward selection', () => {
    useAuthStore.setState({ session: null }); show()
    expect(screen.getByRole('button', { name: 'cosmetic_signin_claim' })).toBeTruthy()
    expect(screen.getAllByRole('radio').every(input => input.matches(':disabled'))).toBe(true)
  })
  it('enlarges artwork without selecting it and restores the same choice on return', async () => {
    show()
    const opener = document.querySelector('img[src="/avatars/exclusive/v1/evangelyne-nowel-2026.webp"]')!.closest('button')!
    fireEvent.click(opener)
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(document.querySelector('.cosmetic-art-view img')?.getAttribute('src')).toBe('/avatars/exclusive/v1/evangelyne-nowel-2026.webp')
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_art_back' }))
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('img[src="/avatars/exclusive/v1/evangelyne-nowel-2026.webp"]')!.closest('button')), SLOW)
    expect(screen.getAllByRole('radio').some(input => (input as HTMLInputElement).checked)).toBe(false)
    expect(claim).not.toHaveBeenCalled()
    selectMixed()
    fireEvent.click(document.querySelector('img[src="/banners/exclusive/v1/kerubim-nowel-2026.webp"]')!.closest('button')!)
    expect(document.querySelector('.cosmetic-art-view img')?.getAttribute('width')).toBe('1920')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(document.querySelector('.cosmetic-art-view')).toBeNull(), SLOW)
    expect((screen.getAllByRole('radio') as HTMLInputElement[]).filter(input => input.checked).map(input => input.value)).toEqual([mixed.avatar, mixed.banner])
  })
})
