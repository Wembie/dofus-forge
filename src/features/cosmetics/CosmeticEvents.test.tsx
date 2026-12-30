// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { CosmeticEvents, CosmeticDropEntry } from './CosmeticEvents.tsx'
import { useCosmeticsStore } from './store.ts'
import { useAuthStore } from '@/store/authStore.ts'
import type { CosmeticEvent } from './api.ts'
const fetchEvents = vi.hoisted(() => vi.fn())
vi.mock('./api.ts', async original => ({ ...await original<typeof import('./api.ts')>(), fetchCosmeticEvents: fetchEvents, fetchCosmeticCatalog: async () => [], fetchPublishedCatalog: async () => null, fetchMyCosmetics: async () => [] }))
const event: CosmeticEvent = { slug: 'community_drop', title: { es: 'Evento activo' }, state: 'active', serverNow: '2026-12-24T12:00:00Z', startsAt: '2026-12-24T00:00:00Z', endsAt: '2026-12-25T00:00:00Z', claimedAt: null, choices: {}, items: [{ id: 'frame_gold', kind: 'frame', appearanceSlug: null, assetPath: '/frames/v1/frame-gold.svg', owned: false, selectionMode: 'included' }] }
beforeEach(() => {
  sessionStorage.clear()
  fetchEvents.mockReset()
  fetchEvents.mockResolvedValue([event])
  useAuthStore.setState({ session: { user: { id: 'member' } } as never, loading: false })
  useCosmeticsStore.setState({ userId: undefined, events: [], inventory: [], loading: false, failed: false, loadedAt: 0, checkedAt: 0 })
})
afterEach(cleanup)
function show() { return render(<MemoryRouter initialEntries={['/es/build/any-build']}><CosmeticDropEntry /><CosmeticEvents /></MemoryRouter>) }
describe('site-wide cosmetic announcements', () => {
  it('never announces a permanent collection-only campaign, but opens it on explicit request', async () => {
    fetchEvents.mockResolvedValue([{ ...event, endsAt: null, popupMode: 'none', hideAfterClaim: true }])
    show()
    await waitFor(() => expect(useCosmeticsStore.getState().loadedAt).toBeGreaterThan(0))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'cosmetic_open_drop' })).toBeNull()
    act(() => window.dispatchEvent(new CustomEvent('dofus-forge:open-cosmetic-event', { detail: event.slug })))
    expect(await screen.findByRole('dialog', { name: 'Evento activo' })).toBeTruthy()
    expect(screen.getByText('cosmetic_permanent_edition')).toBeTruthy()
    expect(screen.queryByText('cosmetic_drop_window')).toBeNull()
  })
  it('leaves anonymous visitors alone: no request, popup or header entry', async () => {
    useAuthStore.setState({ session: null, loading: false })
    show()
    await act(async () => { await new Promise(r => setTimeout(r, 20)) })
    expect(fetchEvents).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'cosmetic_open_drop' })).toBeNull()
  })
  it('automatically opens an active event on a build URL without visiting account', async () => {
    show()
    expect(await screen.findByRole('dialog', { name: 'Evento activo' })).toBeTruthy()
  })
  it('keeps future events out of automatic popups', async () => {
    fetchEvents.mockResolvedValue([{ ...event, state: 'scheduled' }]); show()
    await waitFor(() => expect(useCosmeticsStore.getState().loadedAt).toBeGreaterThan(0))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('defers the event until another dialog closes', async () => {
    const blocker = document.createElement('div'); blocker.setAttribute('role', 'dialog'); blocker.setAttribute('aria-label', 'Existing dialog'); document.body.append(blocker)
    show(); await waitFor(() => expect(useCosmeticsStore.getState().loadedAt).toBeGreaterThan(0))
    expect(screen.queryByRole('dialog', { name: 'Evento activo' })).toBeNull()
    act(() => blocker.remove())
    // Checked about once a second, not on every DOM change.
    expect(await screen.findByRole('dialog', { name: 'Evento activo' }, { timeout: 2500 })).toBeTruthy()
  })
  it('waits for another dialog without watching every DOM change on the page', async () => {
    const observe = vi.spyOn(MutationObserver.prototype, 'observe')
    const blocker = document.createElement('div'); blocker.setAttribute('role', 'dialog'); document.body.append(blocker)
    show(); await waitFor(() => expect(useCosmeticsStore.getState().loadedAt).toBeGreaterThan(0))
    await act(async () => { await new Promise(r => setTimeout(r, 20)) })
    expect(observe.mock.calls.some(([target, options]) => target === document.body && options?.subtree)).toBe(false)
    expect(screen.queryByRole('dialog', { name: 'Evento activo' })).toBeNull()
    act(() => blocker.remove())
    expect(await screen.findByRole('dialog', { name: 'Evento activo' }, { timeout: 2500 })).toBeTruthy()
    observe.mockRestore()
  })
  it('allows manual reopening after dismissal in the same session', async () => {
    show(); await screen.findByRole('dialog', { name: 'Evento activo' })
    fireEvent.click(screen.getByRole('button', { name: 'modal_close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_open_drop' }))
    expect(await screen.findByRole('dialog', { name: 'Evento activo' })).toBeTruthy()
  })
})

describe('coming back to the tab', () => {
  const quiet: CosmeticEvent = { ...event, popupMode: 'none' }
  const comeBack = () => act(async () => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
  let now = 0
  beforeEach(async () => {
    now = Date.now()
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    fetchEvents.mockResolvedValue([quiet])
    show()
    await waitFor(() => expect(useCosmeticsStore.getState().checkedAt).toBe(now))
    fetchEvents.mockClear()
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('does not ask again within five minutes, and does after them', async () => {
    now += 5 * 60_000 - 1
    await comeBack(); await comeBack()
    expect(fetchEvents).not.toHaveBeenCalled()
    now += 1
    await comeBack()
    expect(fetchEvents).toHaveBeenCalledTimes(1)
    await comeBack()
    expect(fetchEvents).toHaveBeenCalledTimes(1)
  })
  it('asks at once when an event opened or closed meanwhile', async () => {
    useCosmeticsStore.setState({ events: [{ ...quiet, serverNow: '2026-12-24T23:59:00Z' }] })
    now += 59_000
    await comeBack()
    expect(fetchEvents).not.toHaveBeenCalled()
    now += 1_000
    await comeBack()
    expect(fetchEvents).toHaveBeenCalledTimes(1)
  })
  it('asks at once after a failure or when the clock went back', async () => {
    useCosmeticsStore.setState({ failed: true })
    await comeBack()
    expect(fetchEvents).toHaveBeenCalledTimes(1)
    now -= 60_000
    await comeBack()
    expect(fetchEvents).toHaveBeenCalledTimes(2)
  })
  it('never delays another account or a claim', async () => {
    await act(async () => { await useCosmeticsStore.getState().refreshIfStale('someone-else') })
    expect(fetchEvents).toHaveBeenCalledTimes(1)
    await act(async () => { await useCosmeticsStore.getState().refresh('someone-else', true) })
    expect(fetchEvents).toHaveBeenCalledTimes(2)
  })
})
