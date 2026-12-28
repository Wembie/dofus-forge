import { beforeEach, describe, expect, it, vi } from 'vitest'
import upstream from './fixtures/dofusdude-almanax-en.json'
import { normalizeAlmanax } from '../almanax.ts'
import { fetchAlmanax, resetAlmanaxCache } from '../api.ts'

const NOW = Date.parse('2026-12-28T09:00:00Z')
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const edgeBody = { lang: 'en', from: '2026-12-28', nextChange: 0, days: normalizeAlmanax(upstream) }

beforeEach(() => resetAlmanaxCache())

describe('fetchAlmanax', () => {
  it('reads the Worker endpoint, 30 days, and re-checks what it gets', async () => {
    const fetcher = vi.fn(async () => json(edgeBody))
    const payload = await fetchAlmanax('fr', fetcher as never, NOW)
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toBe('/api/almanax?lang=fr&days=30')
    expect(payload.days).toHaveLength(10)
    expect(payload.nextChange).toBe(Date.parse('2026-12-28T23:00:00Z'))
    expect(payload.stale).toBeUndefined()
  })

  it('passes the stale flag on', async () => {
    const payload = await fetchAlmanax('en', vi.fn(async () => json({ ...edgeBody, stale: true })) as never, NOW)
    expect(payload.stale).toBe(true)
  })

  it('falls back to DofusDude directly when the Worker is not there (dev: HTML) or fails', async () => {
    const fetcher = vi.fn(async (url: string) => (url.startsWith('/api/') ? new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } }) : json(upstream)))
    const payload = await fetchAlmanax('es', fetcher as never, NOW)
    const direct = new URL(String((fetcher.mock.calls[1] as unknown[])[0]))
    expect(direct.origin + direct.pathname).toBe('https://api.dofusdu.de/dofus3/v1/es/almanax')
    expect(direct.searchParams.get('range[from]')).toBe('2026-12-28')
    expect(payload.days[0].item.icon).toBe('/img/item/164737-128.png')
  })

  it('shares one request per language and day, and forgets a failure so a retry asks again', async () => {
    const ok = vi.fn(async () => json(edgeBody))
    await Promise.all([fetchAlmanax('en', ok as never, NOW), fetchAlmanax('en', ok as never, NOW + 1000)])
    expect(ok).toHaveBeenCalledTimes(1)

    const down = vi.fn(async () => json({}, 503))
    await expect(fetchAlmanax('pt', down as never, NOW)).rejects.toThrow('ALMANAX_UNAVAILABLE')
    await expect(fetchAlmanax('pt', down as never, NOW)).rejects.toThrow()
    expect(down).toHaveBeenCalledTimes(4) // edge + direct, twice
  })
})
