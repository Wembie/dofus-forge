// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { waitFor } from '@testing-library/react'
const mock = vi.hoisted(() => ({ rpc: vi.fn(), single: vi.fn(), listener: undefined as undefined | ((event: string, session: unknown) => void) }))
vi.mock('@/lib/supabase.ts', () => ({ getSupabase: async () => ({
  rpc: mock.rpc,
  from: () => ({ select: () => ({ eq: () => ({ single: mock.single }) }) }),
  auth: { onAuthStateChange: (listener: typeof mock.listener) => { mock.listener = listener } },
}) }))
let useAuthStore: typeof import('./authStore.ts')['useAuthStore']
const session = { user: { id: 'streak-user' } }
// A fresh module is a fresh page load; localStorage survives it.
async function loadPage() {
  vi.resetModules()
  mock.listener = undefined
  ;({ useAuthStore } = await import('./authStore.ts'))
}
beforeEach(async () => {
  localStorage.clear()
  mock.rpc.mockReset().mockResolvedValue({ data: { current: 5, best: 10 }, error: null })
  mock.single.mockResolvedValue({ data: { id: 'streak-user', login_streak_current: 4, login_streak_best: 10 }, error: null })
  await loadPage()
})
afterEach(() => vi.restoreAllMocks())
async function signIn() {
  useAuthStore.getState().init()
  await waitFor(() => expect(mock.listener).toBeTruthy())
  mock.listener!('INITIAL_SESSION', session)
  await waitFor(() => expect(mock.rpc).toHaveBeenCalled())
}
const settle = () => new Promise(r => setTimeout(r, 0))
describe('daily streak response', () => {
  it('refreshes active streak and record immediately after a successful bump', async () => {
    await signIn()
    await waitFor(() => expect(useAuthStore.getState().profile?.login_streak_current).toBe(5))
    expect(useAuthStore.getState().profile?.login_streak_best).toBe(10)
  })
  it('retries a failed bump on the next auth event', async () => {
    mock.rpc.mockResolvedValueOnce({ data: null, error: { message: 'network' } })
    await signIn()
    await settle()
    expect(useAuthStore.getState().profile?.login_streak_current).toBe(4)
    mock.listener!('SIGNED_IN', session)
    await waitFor(() => expect(useAuthStore.getState().profile?.login_streak_current).toBe(5))
    expect(mock.rpc).toHaveBeenCalledTimes(2)
  })
  it('never restores a signed-out account when an earlier bump finishes late', async () => {
    let finish!: (value: unknown) => void
    mock.rpc.mockReturnValue(new Promise(resolve => { finish = resolve }))
    await signIn()
    mock.listener!('SIGNED_OUT', null)
    finish({ data: { current: 5, best: 10 }, error: null })
    await waitFor(() => expect(useAuthStore.getState().profile).toBeNull())
    expect(useAuthStore.getState().session).toBeNull()
  })
  it('counts the new day in a tab left open, without repeating the call on every refocus', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 28, 23, 50))
    await signIn()
    mock.listener!('SIGNED_IN', session)
    await settle()
    expect(mock.rpc).toHaveBeenCalledTimes(1)
    mock.rpc.mockResolvedValue({ data: { current: 6, best: 10 }, error: null })
    clock.mockReturnValue(Date.UTC(2026, 11, 29, 0, 10))
    mock.listener!('SIGNED_IN', session)
    await waitFor(() => expect(useAuthStore.getState().profile?.login_streak_current).toBe(6))
    expect(mock.rpc).toHaveBeenCalledTimes(2)
  })
  it('asks the server on every page load, whatever day the device clock says', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 29, 0, 2))
    await signIn()
    await settle()
    await loadPage()
    await signIn()
    expect(mock.rpc).toHaveBeenCalledTimes(2)
  })
  it('asks again later the same day when a fast clock put the first call on the wrong day', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 29, 0, 2))
    await signIn()
    await settle()
    clock.mockReturnValue(Date.UTC(2026, 11, 29, 20, 0))
    mock.listener!('SIGNED_IN', session)
    await waitFor(() => expect(mock.rpc).toHaveBeenCalledTimes(2))
  })
})
