import { describe, it, expect, vi, afterEach } from 'vitest'
import { fetchBuildMeta, fetchBuildPageMeta, fetchPinnedBuildId, fetchProfileMeta, resolveShortCode, SUPABASE_TIMEOUT_MS } from '../supabase.ts'

afterEach(() => vi.unstubAllGlobals())

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }
const ID = '26ba3a5b-43a7-4e5d-ae86-4abb11865e4e'

describe('fetchBuildMeta', () => {
  it('requests the build through its link header, so an unlisted build gets a preview', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([{ name: 'B', visibility: 'unlisted' }]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchBuildMeta(env, ID)).resolves.toMatchObject({ name: 'B' })
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect((init.headers as Record<string, string>)['x-build-id']).toBe(ID)
  })

  it('skips the edge cache when asked for a fresh row', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([{ name: 'B', visibility: 'public' }]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchBuildMeta(env, ID, { fresh: true })
    await fetchBuildMeta(env, ID)
    const [fresh, cached] = (fetchMock.mock.calls as unknown as [string, RequestInit & { cf?: { cacheTtl?: number } }][]).map(([, init]) => init)
    expect(fresh.cache).toBe('no-store')
    expect(fresh.cf).toBeUndefined()
    expect(cached.cache).toBeUndefined()
    expect(cached.cf?.cacheTtl).toBe(60)
  })

  it('never queries for something that is not a build id', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchBuildMeta(env, 'x,visibility.eq.unlisted')).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('the page meta asks only for the fields the meta tags use, cached at the edge', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([{ name: 'B', visibility: 'public' }]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchBuildPageMeta(env, ID)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit & { cf?: { cacheTtl?: number } }]
    expect(url).toContain('select=name,class_slug,level,visibility,updated_at')
    expect(url).not.toContain('snapshot')
    expect(init.cf?.cacheTtl).toBe(60)
  })
})

describe('fetchProfileMeta', () => {
  const row = { id: 'u1', username: 'someone', display_name: null, bio: null, followers_count: 2, login_streak_best: 8 }
  const respond = (profile: unknown, summary: Response | (() => never)) => vi.fn(async (url: string) => {
    if (url.includes('/profiles?')) return new Response(JSON.stringify(profile))
    return typeof summary === 'function' ? summary() : summary
  })

  it('reads the public columns, then the counts from the profile page\'s own RPC, both cached at the edge', async () => {
    const fetchMock = respond([row], new Response(JSON.stringify({ build_count: 5, like_count: 9, ranks: [{ rank_name: 'Owner', rank_color: '#FF0000' }] })))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchProfileMeta(env, 'someone')).resolves.toMatchObject({ username: 'someone', followers_count: 2, build_count: 5, like_count: 9, rank: { name: 'Owner', color: '#FF0000' } })
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit & { cf?: { cacheTtl?: number } }][]
    expect(calls[0][0]).toContain('profiles?username=eq.someone&select=id,username,display_name,bio,')
    expect(calls[1][0]).toBe('https://x.supabase.co/rest/v1/rpc/get_public_profile_summary?p_user_id=u1')
    expect(calls.every(([, init]) => init.cf?.cacheTtl === 60 && !init.method)).toBe(true)
  })

  it('still answers with zero counts when only the RPC fails', async () => {
    vi.stubGlobal('fetch', respond([row], () => { throw new Error('network') }))
    await expect(fetchProfileMeta(env, 'someone')).resolves.toMatchObject({ build_count: 0, like_count: 0, rank: null })
    vi.stubGlobal('fetch', respond([row], new Response('no', { status: 404 })))
    await expect(fetchProfileMeta(env, 'someone')).resolves.toMatchObject({ build_count: 0 })
  })

  it('reads the picture of a chosen frame from the catalog, and only then', async () => {
    const frame = { ...row, frame_mode: 'custom', cosmetic_frame_id: 'main_cra_frame' }
    const withFrame = (profile: unknown, item: () => Response) => vi.fn(async (url: string) => {
      if (url.includes('/profiles?')) return new Response(JSON.stringify([profile]))
      return url.includes('/cosmetic_items?') ? item() : new Response('{"build_count":5}')
    })
    const fetchMock = withFrame(frame, () => new Response('[{"asset_path":"/frames/v1/frame-main-cra.svg"}]'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchProfileMeta(env, 'someone')).resolves.toMatchObject({ cosmetic_frame_path: '/frames/v1/frame-main-cra.svg', build_count: 5 })
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain('https://x.supabase.co/rest/v1/cosmetic_items?id=eq.main_cra_frame&kind=eq.frame&select=asset_path')

    vi.stubGlobal('fetch', withFrame(frame, () => new Response('down', { status: 503 })))
    await expect(fetchProfileMeta(env, 'someone')).resolves.toMatchObject({ cosmetic_frame_path: null, build_count: 5 })

    const auto = withFrame({ ...frame, frame_mode: 'auto' }, () => new Response('[]'))
    vi.stubGlobal('fetch', auto)
    await expect(fetchProfileMeta(env, 'someone')).resolves.toMatchObject({ cosmetic_frame_path: null })
    expect(auto).toHaveBeenCalledTimes(2)
  })

  it('is null for an unknown username, and throws when the lookup itself fails', async () => {
    vi.stubGlobal('fetch', respond([], new Response('{}')))
    await expect(fetchProfileMeta(env, 'nobody')).resolves.toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })))
    await expect(fetchProfileMeta(env, 'someone')).rejects.toThrow('503')
  })

  it('never queries for something that cannot be a username', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchProfileMeta(env, 'a,b)or(x')).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('fetchPinnedBuildId', () => {
  const respond = (profile: unknown, build: unknown, profileStatus = 200) => vi.fn(async (url: string) => {
    if (url.includes('/profiles?')) return new Response(JSON.stringify(profile), { status: profileStatus })
    return new Response(JSON.stringify(build))
  })

  it('reads the pin, then the build through its link header, both cached at the edge', async () => {
    const fetchMock = respond([{ id: 'u1', pinned_build_id: ID }], [{ id: ID, user_id: 'u1', visibility: 'unlisted', moderation_hidden: false }])
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchPinnedBuildId(env, 'someone')).resolves.toBe(ID)
    const [profileCall, buildCall] = fetchMock.mock.calls as unknown as [string, RequestInit & { cf?: { cacheTtl?: number } }][]
    expect(profileCall[0]).toContain('profiles?username=eq.someone&select=id,pinned_build_id')
    expect(buildCall[0]).toContain(`builds?id=eq.${ID}`)
    expect((buildCall[1].headers as Record<string, string>)['x-build-id']).toBe(ID)
    expect(profileCall[1].cf?.cacheTtl).toBe(60)
    expect(buildCall[1].cf?.cacheTtl).toBe(60)
  })

  it('is null when nothing visible is pinned, undefined for an unknown player', async () => {
    vi.stubGlobal('fetch', respond([{ id: 'u1', pinned_build_id: null }], []))
    await expect(fetchPinnedBuildId(env, 'someone')).resolves.toBeNull()
    vi.stubGlobal('fetch', respond([{ id: 'u1', pinned_build_id: ID }], [{ id: ID, user_id: 'u1', visibility: 'private' }]))
    await expect(fetchPinnedBuildId(env, 'someone')).resolves.toBeNull()
    vi.stubGlobal('fetch', respond([{ id: 'u1', pinned_build_id: ID }], [{ id: ID, user_id: 'u1', visibility: 'public', moderation_hidden: true }]))
    await expect(fetchPinnedBuildId(env, 'someone')).resolves.toBeNull()
    vi.stubGlobal('fetch', respond([], []))
    await expect(fetchPinnedBuildId(env, 'nobody')).resolves.toBeUndefined()
  })

  it('throws when the profile lookup fails, and never queries an impossible username', async () => {
    vi.stubGlobal('fetch', respond([], [], 500))
    await expect(fetchPinnedBuildId(env, 'someone')).rejects.toThrow('profiles lookup failed')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchPinnedBuildId(env, 'a&select=*')).resolves.toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('resolveShortCode', () => {
  it('asks the resolver RPC, cached at the edge for a minute, and lowercases the id', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(ID.toUpperCase()), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(resolveShortCode(env, 'aB3dE9xQ')).resolves.toBe(ID)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit & { cf?: { cacheTtl?: number } }]
    expect(url).toBe('https://x.supabase.co/rest/v1/rpc/resolve_build_short_code?p_code=aB3dE9xQ')
    expect(init.cf?.cacheTtl).toBe(60)
  })

  it.each(['', 'aB3dE9x', 'aB3dE9xQZ', 'aB3dE9x-', 'aB3dE9x&', '../evil', 'aB3dE9x%'])('never queries for a malformed code: %s', async code => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(resolveShortCode(env, code)).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers null for no build, and for anything that is not a uuid', async () => {
    for (const body of ['null', '"https://evil.example"', '42', '{"id":"x"}']) {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status: 200 })))
      await expect(resolveShortCode(env, 'aB3dE9xQ')).resolves.toBeNull()
    }
  })

  it('throws on a failed lookup instead of answering "no build"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })))
    await expect(resolveShortCode(env, 'aB3dE9xQ')).rejects.toThrow()
  })
})

describe('Supabase timeouts', () => {
  it('every read carries an abort signal, so a hung Supabase falls into the callers\' fallback', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('pinned_build_id')) return new Response(JSON.stringify([{ id: 'u1', pinned_build_id: ID }]))
      if (url.includes('/builds?') && url.includes('moderation_hidden')) return new Response(JSON.stringify([{ id: ID, user_id: 'u1', visibility: 'public' }]))
      if (url.includes('/builds?')) return new Response(JSON.stringify([{ name: 'B', visibility: 'public' }]))
      if (url.includes('/profiles?')) return new Response(JSON.stringify([{ id: 'u1', username: 'someone' }]))
      if (url.includes('resolve_build_short_code')) return new Response(JSON.stringify(ID))
      return new Response('{}')
    })
    vi.stubGlobal('fetch', fetchMock)
    await fetchBuildMeta(env, ID)
    await fetchBuildMeta(env, ID, { fresh: true })
    await fetchBuildPageMeta(env, ID)
    await fetchProfileMeta(env, 'someone')
    await fetchPinnedBuildId(env, 'someone')
    await resolveShortCode(env, 'aB3dE9xQ')
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][]
    expect(calls.length).toBe(8)
    expect(calls.every(([, init]) => init.signal instanceof AbortSignal)).toBe(true)
    expect(timeout).toHaveBeenCalledWith(SUPABASE_TIMEOUT_MS)
    expect(SUPABASE_TIMEOUT_MS).toBe(4000)
    timeout.mockRestore()
  })

  it('a timed-out lookup rejects instead of hanging', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('The operation was aborted due to timeout', 'TimeoutError') }))
    await expect(fetchBuildPageMeta(env, ID)).rejects.toThrow('timeout')
  })
})
