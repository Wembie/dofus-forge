import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReadCallback } from 'i18next'
import { fetchBackend, LOCALE_TIMEOUT_MS } from '../fetchBackend.ts'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

const read = () => new Promise<Parameters<ReadCallback>>(resolve => {
  fetchBackend.read!('es', 'translation', ((...args: Parameters<ReadCallback>) => resolve(args)) as ReadCallback)
})

describe('fetchBackend', () => {
  it('hands over the strings it loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"hello":"hola"}')))
    expect(await read()).toEqual([null, { hello: 'hola' }])
  })

  it('asks i18next to retry a missing or failing file instead of showing raw keys', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 404 })))
    const [err, retry] = await read()
    expect(err).toBeInstanceOf(Error)
    expect(retry).toBe(true)
  })

  it('cuts a stalled request short so the page is not held unhydrated', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    })))
    const result = read()
    await vi.advanceTimersByTimeAsync(LOCALE_TIMEOUT_MS)
    const [err, retry] = await result
    expect((err as Error).name).toBe('AbortError')
    expect(retry).toBe(true)
  })
})
