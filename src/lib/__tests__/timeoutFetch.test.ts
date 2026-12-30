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

  it('aborts a response that sends its headers and then stalls', async () => {
    vi.useFakeTimers()
    const stalled = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('['))
        init?.signal?.addEventListener('abort', () => controller.error(init.signal!.reason))
      },
    })))
    const outcome = vi.fn()
    void timeoutFetch('https://x.supabase.co/rest/v1/builds', undefined, stalled as typeof fetch)
      .then(res => res.text()).then(outcome, outcome)
    await vi.advanceTimersByTimeAsync(DB_TIMEOUT_MS - 1)
    expect(outcome).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(outcome).toHaveBeenCalledWith(expect.objectContaining({ name: 'TimeoutError' }))
  })

  it('lets a slow body finish while it keeps arriving', async () => {
    vi.useFakeTimers()
    const slow = async (_input: RequestInfo | URL, init?: RequestInit) => new Response(new ReadableStream({
      start(controller) {
        init?.signal?.addEventListener('abort', () => controller.error(init.signal!.reason))
        for (const [i, piece] of ['[', '1', ']'].entries()) {
          setTimeout(() => {
            controller.enqueue(new TextEncoder().encode(piece))
            if (piece === ']') controller.close()
          }, (i + 1) * (DB_TIMEOUT_MS - 1000))
        }
      },
    }), { status: 206, headers: { 'content-range': '0-0/9' } })
    const outcome = vi.fn()
    void timeoutFetch('https://x.supabase.co/rest/v1/builds', undefined, slow as typeof fetch)
      .then(async res => [res.status, res.headers.get('content-range'), await res.text()]).then(outcome, outcome)
    await vi.advanceTimersByTimeAsync(3 * DB_TIMEOUT_MS)
    expect(outcome).toHaveBeenCalledWith([206, '0-0/9', '[1]'])
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([204, 304])('returns a %i without a body', async status => {
    const res = await timeoutFetch('https://x.supabase.co/rest/v1/likes', { method: 'DELETE' },
      (async () => new Response(null, { status, headers: { 'x-a': '1' } })) as typeof fetch)
    expect(res.status).toBe(status)
    expect(res.headers.get('x-a')).toBe('1')
    expect(await res.text()).toBe('')
  })

  it('passes a database response through and clears its timer', async () => {
    vi.useFakeTimers()
    const ok = vi.fn(async () => new Response('[1]'))
    const res = await timeoutFetch(new URL('https://x.supabase.co/rest/v1/rpc/get_community_stats'), { method: 'POST' }, ok as typeof fetch)
    expect(await res.text()).toBe('[1]')
    expect(vi.getTimerCount()).toBe(0)
  })
})
