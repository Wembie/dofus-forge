// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import EventsPage from '../EventsPage.tsx'
import { useAuthStore } from '@/store/authStore.ts'
import { useCosmeticsStore, OPEN_COSMETIC_EVENT } from '@/features/cosmetics/store.ts'
import type { CosmeticEvent } from '@/features/cosmetics/api.ts'
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
const event = (slug: string, state: CosmeticEvent['state'], claimedAt: string | null = null): CosmeticEvent => ({ slug, title: { es: slug }, startsAt: '2026-12-24Z', endsAt: '2026-12-25Z', state, serverNow: '2026-12-24Z', claimedAt, choices: {}, items: [] })
beforeEach(() => {
  useAuthStore.setState({ session: { user: { id: 'member' } } as never, loading: false })
  useCosmeticsStore.setState({ userId: 'member', events: [event('Available reward', 'active'), event('Upcoming reward', 'scheduled'), event('Owned reward', 'ended', '2026-12-24Z')], loading: false, failed: false, refresh: vi.fn().mockResolvedValue(undefined) })
})
afterEach(cleanup)
describe('public event destination', () => {
  it('keeps permanent invitations available until claimed and then only in the owned collection', () => {
    const permanent = { ...event('Choose your main', 'active'), endsAt: null, popupMode: 'none' as const, hideAfterClaim: true }
    useCosmeticsStore.setState({ events: [permanent] })
    const view = render(<MemoryRouter><EventsPage /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Choose your main' })).toBeTruthy()
    expect(screen.getByText('cosmetic_drop_permanent')).toBeTruthy()
    useCosmeticsStore.setState({ events: [{ ...permanent, claimedAt: '2026-12-24Z' }] })
    view.rerender(<MemoryRouter><EventsPage /></MemoryRouter>)
    expect(screen.queryByRole('heading', { name: 'Choose your main' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /events_filter_owned/ }))
    expect(screen.getByRole('heading', { name: 'Choose your main' })).toBeTruthy()
  })
  it('lists events separately from profile settings and filters the collection', () => {
    render(<MemoryRouter><EventsPage /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Available reward' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /events_filter_upcoming/ }))
    expect(screen.queryByRole('heading', { name: 'Available reward' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Upcoming reward' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /events_filter_owned/ }))
    expect(screen.getByRole('heading', { name: 'Owned reward' })).toBeTruthy()
  })
  it('reopens a campaign through the same global popup action', () => {
    const open = vi.fn()
    window.addEventListener(OPEN_COSMETIC_EVENT, open)
    render(<MemoryRouter initialEntries={['/events?view=available']}><EventsPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_claim_short' }))
    expect(open).toHaveBeenCalledOnce()
    window.removeEventListener(OPEN_COSMETIC_EVENT, open)
  })
  it('hydrates the prerendered page, then applies the view in the URL', () => {
    useAuthStore.setState({ session: null, loading: true }); useCosmeticsStore.setState({ userId: undefined, events: [] })
    const container = document.body.appendChild(document.createElement('div'))
    container.innerHTML = renderToString(<MemoryRouter initialEntries={['/events']}><EventsPage /></MemoryRouter>)
    expect(container.querySelector('h1')?.textContent).toBe('events_page_title')
    expect(container.textContent).toContain('events_loading')
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<MemoryRouter initialEntries={['/events?view=owned']}><EventsPage /></MemoryRouter>, { container, hydrate: true })
    expect(logged).not.toHaveBeenCalled()
    logged.mockRestore()
    expect(container.querySelector('[aria-current="page"]')?.textContent).toContain('events_filter_owned')
  })
  it('lets visitors browse and asks them to sign in for their own rewards', () => {
    useAuthStore.setState({ session: null }); useCosmeticsStore.setState({ userId: null })
    render(<MemoryRouter initialEntries={['/events?view=owned']}><EventsPage /></MemoryRouter>)
    expect(screen.getByText('events_signin_hint')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'auth_signin_btn' })).toBeTruthy()
  })
})
