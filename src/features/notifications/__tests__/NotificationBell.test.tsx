// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, act, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { readFileSync } from 'node:fs'
import i18next from '@/test/i18n.ts'

type Sub = { onInsert: () => void; onLive: (live: boolean) => void; stop: ReturnType<typeof vi.fn> }
const subs: Sub[] = []
const api = vi.hoisted(() => ({
  fetchUnreadNotificationCount: vi.fn(() => new Promise<number | null>(() => {})),
  fetchNotifications:           vi.fn(async () => [] as object[]),
  markNotificationsRead:        vi.fn(async () => ({ error: null })),
  subscribeToNotifications:     vi.fn(),
}))
vi.mock('@/features/builds/api.ts', async importOriginal => ({ ...(await importOriginal<object>()), ...api }))

import { NotificationBell } from '../NotificationBell.tsx'
import { useAuthStore } from '@/store/authStore.ts'

let visibility: DocumentVisibilityState = 'visible'
function setVisibility(v: DocumentVisibilityState) {
  visibility = v
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
}
const lastSub = () => subs[subs.length - 1]
const countCalls = () => api.fetchUnreadNotificationCount.mock.calls.length

beforeEach(() => {
  vi.useFakeTimers()
  subs.length = 0
  visibility = 'visible'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
  Object.values(api).forEach(fn => fn.mockClear())
  api.subscribeToNotifications.mockImplementation((_u: string, onInsert: () => void, onLive: (live: boolean) => void) => {
    const stop = vi.fn()
    subs.push({ onInsert, onLive, stop })
    return stop
  })
  useAuthStore.setState({ session: { user: { id: 'me' } } as never, loading: false })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const renderBell = () => render(<MemoryRouter><NotificationBell /></MemoryRouter>)

describe('NotificationBell', () => {
  it.each(['es', 'en', 'fr', 'pt'])('names no build when the reader cannot see it, instead of empty quotes (%s)', async lang => {
    i18next.addResourceBundle(lang, 'translation', JSON.parse(readFileSync(`public/locales/${lang}/translation.json`, 'utf8')))
    await i18next.changeLanguage(lang)
    try {
      const row = { read: false, created_at: '2026-12-01T00:00:00Z', actor: { username: 'brasa', avatar_url: null }, build: null, build_id: 'b1' }
      api.fetchNotifications.mockResolvedValueOnce([
        ...['build_forked', 'comment_liked', 'comment_replied'].map(type => ({ ...row, id: type, type })),
        { ...row, id: 'named', type: 'build_forked', build: { id: 'b1', name: 'Iop de fuego' } },
        { ...row, id: 'follow', type: 'new_follower', build_id: null },
      ])
      renderBell()
      await act(async () => { fireEvent.click(screen.getByRole('button')) })
      const texts = screen.getAllByRole('listitem').map(li => li.querySelector('span:not([class]) > span')!.textContent!)
      expect(texts).toHaveLength(5)
      for (const text of texts) {
        expect(text).toContain('brasa')
        expect(text).not.toMatch(/notif_|[“«]\s*[”»]/)
      }
      expect(texts[0]).not.toMatch(/[“«]/)
      expect(texts[3]).toContain('Iop de fuego')
    } finally {
      i18next.removeResourceBundle(lang, 'translation')
      await i18next.changeLanguage('es')
    }
  })

  it('fetches the count once on join and never polls while live', () => {
    renderBell()
    expect(api.subscribeToNotifications).toHaveBeenCalledWith('me', expect.any(Function), expect.any(Function))
    act(() => lastSub().onLive(true))
    expect(countCalls()).toBe(1)
    act(() => { vi.advanceTimersByTime(10 * 60_000) })
    expect(countCalls()).toBe(1)
  })

  it('keeps the number and tries again when the count fails on a rejoin', async () => {
    api.fetchUnreadNotificationCount.mockResolvedValueOnce(4).mockResolvedValueOnce(null).mockResolvedValueOnce(5)
    const { container } = renderBell()
    const badge = () => container.querySelector('.site-badge')?.textContent
    await act(async () => lastSub().onLive(true))
    expect(badge()).toBe('4')
    await act(async () => { lastSub().onLive(false); lastSub().onLive(true) })
    expect(countCalls()).toBe(2)
    expect(badge()).toBe('4')
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(badge()).toBe('5')
    await act(async () => { await vi.advanceTimersByTimeAsync(10 * 60_000) })
    expect(countCalls()).toBe(3)
  })

  it('still tries again when the first retry lands on a hidden tab', async () => {
    api.fetchUnreadNotificationCount.mockResolvedValueOnce(null).mockResolvedValueOnce(5)
    const { container } = renderBell()
    await act(async () => lastSub().onLive(true))
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000) })
    setVisibility('hidden')
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000) })
    setVisibility('visible')
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(container.querySelector('.site-badge')?.textContent).toBe('5')
  })

  it('never shows one account the number of another when its own count fails', async () => {
    api.fetchUnreadNotificationCount.mockResolvedValueOnce(4).mockResolvedValue(null)
    const { container } = renderBell()
    await act(async () => lastSub().onLive(true))
    expect(container.querySelector('.site-badge')?.textContent).toBe('4')
    await act(async () => useAuthStore.setState({ session: { user: { id: 'other' } } as never }))
    await act(async () => lastSub().onLive(true))
    api.fetchUnreadNotificationCount.mockReset().mockImplementation(() => new Promise<number | null>(() => {}))
    expect(container.querySelector('.site-badge')).toBeNull()
  })

  it('falls back to polling while the channel is not joined', () => {
    renderBell()
    act(() => lastSub().onLive(false))
    act(() => { vi.advanceTimersByTime(3_000) })
    expect(countCalls()).toBe(1)
    act(() => { vi.advanceTimersByTime(120_000) })
    expect(countCalls()).toBe(2)
  })

  it('keeps the channel through a quick tab switch, drops it when hidden for long and rejoins on return', () => {
    renderBell()
    act(() => lastSub().onLive(true))
    setVisibility('hidden')
    act(() => { vi.advanceTimersByTime(30_000) })
    setVisibility('visible')
    expect(lastSub().stop).not.toHaveBeenCalled()
    expect(subs).toHaveLength(1)

    setVisibility('hidden')
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(lastSub().stop).toHaveBeenCalledTimes(1)
    act(() => { vi.advanceTimersByTime(10 * 60_000) })
    expect(countCalls()).toBe(1)

    setVisibility('visible')
    expect(subs).toHaveLength(2)
    act(() => lastSub().onLive(true))
    expect(countCalls()).toBe(2)
  })
})
