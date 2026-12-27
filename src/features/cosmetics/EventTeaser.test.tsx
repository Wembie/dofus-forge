// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useLangSuggestionStore } from '@/i18n/langSuggestionStore.ts'
import { SIGN_IN_EVENT } from '@/features/auth/requestSignIn.ts'
import { EventTeaser } from './EventTeaser.tsx'
import { teaserEvent, dismissedTeasers } from './eventTeaserState.ts'
import { fetchPublicCosmeticEvents, type CosmeticEvent } from './api.ts'

const rawEvent = { slug: 'christmas_2026', title_i18n: { es: 'Navidad' }, starts_at: '2026-12-24T00:00:00Z', ends_at: '2026-12-25T00:00:00Z', server_now: '2026-12-24T19:00:00Z', state: 'active', claimed_at: null, choices: {}, items: [{ id: 'frame_nowel_2026', kind: 'frame', asset_path: '/frames/v1/frame-nowel-2026.svg', selection_mode: 'included' }] }
const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset().mockImplementation(() => ok([rawEvent]))
  localStorage.clear()
  sessionStorage.clear()
  useAuthStore.setState({ session: null, loading: false })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

async function show(path = '/') {
  render(<MemoryRouter initialEntries={[path]}><EventTeaser /></MemoryRouter>)
  await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
}

describe('fetchPublicCosmeticEvents', () => {
  it('calls the public RPC with the anon key, without the Supabase client', async () => {
    const events = await fetchPublicCosmeticEvents(fetchMock)
    expect(events.map(e => e.slug)).toEqual(['christmas_2026'])
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://project.supabase.co/rest/v1/rpc/get_cosmetic_events')
    expect(init?.method).toBe('POST')
    expect((init?.headers as Record<string, string>).apikey).toBe('anon-key')
  })

  it('fails on an error response', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response('', { status: 500 })))
    await expect(fetchPublicCosmeticEvents(fetchMock)).rejects.toThrow('COSMETIC_EVENTS_UNAVAILABLE')
  })
})

describe('teaserEvent', () => {
  const event = (over: Partial<CosmeticEvent>) => ({ slug: 'a', state: 'active', popupMode: 'auto', ...over }) as CosmeticEvent
  it('picks the first active event that was not dismissed or set to stay quiet', () => {
    expect(teaserEvent([event({ state: 'scheduled' }), event({ slug: 'b' })], [])?.slug).toBe('b')
    expect(teaserEvent([event({ popupMode: 'none' })], [])).toBeNull()
    expect(teaserEvent([event({})], ['a'])).toBeNull()
  })

  it('skips an event that closed after the list was fetched', () => {
    const closing = event({ serverNow: '2026-12-24T23:50:00Z', endsAt: '2026-12-25T00:00:00Z' })
    expect(teaserEvent([closing], [], 5 * 60_000)?.slug).toBe('a')
    expect(teaserEvent([closing], [], 11 * 60_000)).toBeNull()
  })
})

describe('EventTeaser', () => {
  it('tells a signed-out visitor about the event and opens sign-up', async () => {
    const signUp = vi.fn()
    window.addEventListener(SIGN_IN_EVENT, signUp)
    await show()
    expect(screen.getByRole('complementary', { name: 'event_teaser_label' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'event_teaser_signup' }))
    expect((signUp.mock.calls[0][0] as CustomEvent).detail).toEqual({ mode: 'signup' })
    window.removeEventListener(SIGN_IN_EVENT, signUp)
  })

  it('stays hidden for signed-in players and on the events page', async () => {
    useAuthStore.setState({ session: { user: { id: 'u1' } } as never })
    await show()
    expect(screen.queryByRole('complementary')).toBeNull()
    cleanup()
    useAuthStore.setState({ session: null })
    await show('/es/events')
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('waits while the language suggestion holds the same corner', async () => {
    useLangSuggestionStore.setState({ open: true })
    await show()
    expect(screen.queryByRole('complementary')).toBeNull()
    act(() => useLangSuggestionStore.setState({ open: false }))
    expect(screen.getByRole('complementary', { name: 'event_teaser_label' })).toBeTruthy()
  })

  it('remembers a dismissal for that event', async () => {
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'event_teaser_dismiss' }))
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(dismissedTeasers()).toEqual(['christmas_2026'])
    cleanup()
    await show()
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('reuses the cached events within the same session', async () => {
    await show()
    cleanup()
    await show()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('shows nothing when the request fails', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new Error('offline')))
    await show()
    expect(screen.queryByRole('complementary')).toBeNull()
  })
})
