// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { DropModal } from './DropModal.tsx'
import { useAuthStore } from '@/store/authStore.ts'
import { useCosmeticsStore } from './store.ts'
import type { CosmeticEvent } from './api.ts'
const claim = vi.hoisted(() => vi.fn())
vi.mock('./api.ts', async original => ({ ...await original<typeof import('./api.ts')>(), claimCosmeticEvent: claim }))
const event: CosmeticEvent = {
  slug: 'choose_your_main', title: { es: 'Escoge tu main' }, startsAt: '2026-01-01T00:00:00Z', endsAt: null, state: 'active', serverNow: '2026-12-14T00:00:00Z', claimedAt: null, choices: {}, popupMode: 'none', hideAfterClaim: true,
  groups: [{ slug: 'main', title: { es: 'Elige una clase' }, mode: 'bundle', bundles: ['cra', 'feca'].map(slug => ({ slug, title: { es: slug === 'cra' ? 'Ocra' : 'Feca' }, items: ['avatar', 'banner', 'frame'].map(kind => 'main_' + slug + '_' + kind) })) }],
  items: ['cra', 'feca'].flatMap(slug => (['avatar', 'banner', 'frame'] as const).map(kind => ({ id: 'main_' + slug + '_' + kind, kind, appearanceSlug: kind === 'frame' ? null : 'main_' + slug, assetPath: kind === 'frame' ? '/frames/v1/frame-main-' + slug + '.svg' : '/' + kind + 's/exclusive/v1/main-' + slug + '.webp', groupSlug: 'main', name: { es: slug + ' ' + kind }, owned: false, selectionMode: 'choice' }))),
}
beforeEach(() => {
  claim.mockReset()
  useAuthStore.setState({ session: { user: { id: 'member' } } as never })
  useCosmeticsStore.setState({ refresh: vi.fn().mockResolvedValue(undefined) })
})
afterEach(cleanup)
const show = (value = event) => render(<MemoryRouter><DropModal event={value} onClose={vi.fn()} /></MemoryRouter>)
describe('complete cosmetic set choices', () => {
  it('shows standby as information with no selection, artwork or claim action', () => {
    const pending = { ...event, groups: event.groups!.map(group => ({ ...group, bundles: [...group.bundles!, { slug: 'huppermage', title: { es: 'Hipermago' }, description: { es: 'Sin dios propio; en espera.' }, available: false, items: [] }] })) }
    show(pending)
    fireEvent.click(screen.getByRole('radio', { name: 'Ocra' }))
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_bundle_standby' }))
    expect(screen.getByText('Hipermago')).toBeTruthy()
    expect(screen.getByText('Sin dios propio; en espera.')).toBeTruthy()
    expect(screen.queryByRole('radio')).toBeNull()
    expect(document.querySelector('.is-standby img')).toBeNull()
    expect(screen.queryByRole('button', { name: 'cosmetic_bundle_claim' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_bundle_available' }))
    expect((screen.getByRole('radio', { name: 'Ocra' }) as HTMLInputElement).checked).toBe(true)
    expect(claim).not.toHaveBeenCalled()
  })
  it('restores the search and focus after viewing a filtered portrait', async () => {
    show()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Feca' } })
    fireEvent.click(document.querySelector<HTMLButtonElement>('.cosmetic-bundle-avatar')!)
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_art_back' }))
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('.cosmetic-bundle-avatar')))
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('Feca')
    expect(screen.queryByRole('radio', { name: 'Ocra' })).toBeNull()
  })
  it('inspects a portrait without choosing or claiming its set', () => {
    show()
    const option = screen.getByRole('radio', { name: 'Ocra' })
    const card = option.closest('article')!
    fireEvent.click(card.querySelector<HTMLButtonElement>('.cosmetic-bundle-avatar')!)
    expect(document.querySelector('.cosmetic-art-view img')?.getAttribute('src')).toBe('/avatars/exclusive/v1/main-cra.webp')
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_art_back' }))
    expect((screen.getByRole('radio', { name: 'Ocra' }) as HTMLInputElement).checked).toBe(false)
    expect(claim).not.toHaveBeenCalled()
  })
  it('reviews a single complete choice, lets users change it, then sends only the final bundle key', async () => {
    claim.mockResolvedValue({ error: null, choices: { main: 'feca' } })
    show()
    expect((screen.getByRole('button', { name: 'cosmetic_bundle_claim' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: 'Ocra' }))
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_bundle_claim' }))
    expect(claim).not.toHaveBeenCalled()
    expect(screen.getByText('cosmetic_bundle_confirm_hint')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Feca' }))
    expect(screen.queryByText('cosmetic_bundle_confirm_hint')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_bundle_claim' }))
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_bundle_confirm' }))
    await waitFor(() => expect(claim).toHaveBeenCalledExactlyOnceWith('choose_your_main', { main: 'feca' }))
    expect(await screen.findByText('cosmetic_claim_success')).toBeTruthy()
    expect(screen.queryByRole('radio', { name: 'Ocra' })).toBeNull()
    expect((screen.getByRole('radio', { name: 'Feca' }) as HTMLInputElement).disabled).toBe(true)
  })
  it('uses the original server receipt if another tab claimed a different set', async () => {
    claim.mockResolvedValue({ error: null, alreadyClaimed: true, choices: { main: 'cra' } })
    show()
    fireEvent.click(screen.getByRole('radio', { name: 'Feca' }))
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_bundle_claim' }))
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_bundle_confirm' }))
    await screen.findByText('cosmetic_claim_success')
    expect(screen.queryByRole('radio', { name: 'Feca' })).toBeNull()
    expect((screen.getByRole('radio', { name: 'Ocra' }) as HTMLInputElement).checked).toBe(true)
    const card = screen.getByRole('radio', { name: 'Ocra' }).closest('article')!
    expect(within(card).getByRole('button', { name: 'cosmetic_bundle_view_frame' })).toBeTruthy()
    expect(card.querySelector('.cosmetic-bundle-banner img')?.getAttribute('src')).toBe('/banners/exclusive/v1/main-cra.webp')
  })
  it('filters the class choices without selecting an unseen default', () => {
    show()
    fireEvent.change(screen.getByRole('searchbox', { name: 'cosmetic_bundle_search' }), { target: { value: 'feca' } })
    expect(screen.queryByRole('radio', { name: 'Ocra' })).toBeNull()
    expect((screen.getByRole('radio', { name: 'Feca' }) as HTMLInputElement).checked).toBe(false)
    expect(claim).not.toHaveBeenCalled()
  })
})
