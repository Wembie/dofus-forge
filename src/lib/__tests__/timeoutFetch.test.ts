import { afterEach, describe, expect, it, vi } from 'vitest'
import { DB_TIMEOUT_MS, timeoutFetch } from '../timeoutFetch.ts'

afterEach(() => vi.useRealTimers())

// A fetch that only settles when aborted, like a request to a hung server.
const hanging = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_, reject) => {
  init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))
}))

describe('timeoutFetch', () => {
  it('aborts a database request that hangs, so the page can show its error state', async () => {
    vi.useFakeTimers()
    const pending = timeoutFetch('https://x.supabase.co/rest/v1/builds?select=*', undefined, hanging as typeof fetch)
    const settled = expect(pending).rejects.toMatchObject({ name: 'TimeoutError' })
    vi.advanceTimersByTime(DB_TIMEOUT_MS)
    await settled
  })

  it('leaves auth, storage and calls with their own signal alone', async () => {
    const ok = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('{}'))
    await timeoutFetch('https://x.supabase.co/auth/v1/token', undefined, ok as typeof fetch)
    await timeoutFetch('https://x.supabase.co/storage/v1/object/avatars/a.png', { method: 'POST' }, ok as typeof fetch)
    const own = new AbortController()
    await timeoutFetch('https://x.supabase.co/rest/v1/builds', { signal: own.signal }, ok as typeof fetch)
    expect(ok.mock.calls.map(c => (c[1] as RequestInit | undefined)?.signal)).toEqual([undefined, undefined, own.signal])
  })

  it('passes a database response through and clears its timer', async () => {
    vi.useFakeTimers()
    const ok = vi.fn(async () => new Response('[1]'))
    const res = await timeoutFetch(new URL('https://x.supabase.co/rest/v1/rpc/get_community_stats'), { method: 'POST' }, ok as typeof fetch)
    expect(await res.text()).toBe('[1]')
    expect(vi.getTimerCount()).toBe(0)
  })
})
