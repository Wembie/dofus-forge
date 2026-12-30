import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { CLASS_AVATARS } from '@/features/account/classAvatars.ts'
import { PROFILE_BANNERS } from '@/features/account/profileBanners.ts'

const getSupabase = vi.hoisted(() => vi.fn())
const onSupabaseReady = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase.ts', () => ({ getSupabase, onSupabaseReady }))

import { useAuthStore, shrinkAvatar, AUTH_DEADLINE_MS, authReturnUrl, withoutAuthLeftovers, mayHaveSession, authLinkError } from '../authStore.ts'

describe('authStore.init', () => {
  it('stops loading (signed out) when supabase-js fails to load, and allows a retry', async () => {
    getSupabase.mockRejectedValueOnce(new Error('offline'))
    useAuthStore.getState().init()
    await vi.waitFor(() => expect(useAuthStore.getState().loading).toBe(false))
    expect(useAuthStore.getState().session).toBeNull()
    expect(useAuthStore.getState().initialized).toBe(false)

    getSupabase.mockResolvedValueOnce({
      auth: {
        getSession: async () => ({ data: { session: null } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      },
    })
    useAuthStore.getState().init()
    expect(useAuthStore.getState().initialized).toBe(true)
    expect(getSupabase).toHaveBeenCalledTimes(2)
  })
})

describe('authStore auth events', () => {
  type Listener = (event: string, session: unknown) => void
  function fakeClient(opts: { getSession: () => Promise<unknown>; profile: (id: string) => Promise<unknown> }) {
    let listener: Listener = () => {}
    const client = {
      auth: {
        getSession: opts.getSession,
        onAuthStateChange: (cb: Listener) => { listener = cb; return { data: { subscription: { unsubscribe() {} } } } },
      },
      from: () => ({ select: () => ({ eq: (_c: string, id: string) => ({ single: () => opts.profile(id) }) }) }),
    }
    return { client, emit: (event: string, session: unknown) => listener(event, session) }
  }

  function freshInit(client: unknown) {
    useAuthStore.setState({ session: null, profile: null, loading: true, initialized: false, passwordRecovery: false })
    getSupabase.mockResolvedValue(client)
    useAuthStore.getState().init()
  }

  it('catches PASSWORD_RECOVERY even if it fires before getSession resolves', async () => {
    const fake = fakeClient({ getSession: () => new Promise(() => {}), profile: async () => ({ data: null, error: null }) })
    freshInit(fake.client)
    await vi.waitFor(() => expect(getSupabase).toHaveBeenCalled())
    await Promise.resolve()
    fake.emit('PASSWORD_RECOVERY', { user: { id: 'u1' } })
    expect(useAuthStore.getState().passwordRecovery).toBe(true)
  })

  it('a slow profile fetch from before a sign-out does not restore the session', async () => {
    let releaseProfile: (v: unknown) => void = () => {}
    const fake = fakeClient({
      getSession: async () => ({ data: { session: null } }),
      profile: () => new Promise(r => { releaseProfile = r }),
    })
    freshInit(fake.client)
    await vi.waitFor(() => expect(getSupabase).toHaveBeenCalled())
    await Promise.resolve()
    fake.emit('INITIAL_SESSION', null)
    await vi.waitFor(() => expect(useAuthStore.getState().loading).toBe(false))
    fake.emit('SIGNED_IN', { user: { id: 'u1' } })
    fake.emit('SIGNED_OUT', null)
    await vi.waitFor(() => expect(useAuthStore.getState().session).toBeNull())
    releaseProfile({ data: { id: 'u1', username: 'late' }, error: null })
    await new Promise(r => setTimeout(r, 0))
    expect(useAuthStore.getState().session).toBeNull()
    expect(useAuthStore.getState().profile).toBeNull()
  })

  async function signedIn(profile: (id: string) => Promise<unknown>) {
    const fake = fakeClient({ getSession: () => new Promise(() => {}), profile })
    freshInit(fake.client)
    await vi.waitFor(() => expect(getSupabase).toHaveBeenCalled())
    await Promise.resolve()
    fake.emit('INITIAL_SESSION', { user: { id: 'u1' }, access_token: 't1' })
    await vi.waitFor(() => expect(useAuthStore.getState().loading).toBe(false))
    return fake
  }

  it('ignores same-user re-emits (tab refocus, token refresh): no profile refetch, same session object', async () => {
    const profile = vi.fn(async (id: string) => ({ data: { id, username: 'me' }, error: null }))
    const fake = await signedIn(profile)
    const session = useAuthStore.getState().session
    fake.emit('SIGNED_IN', { user: { id: 'u1' }, access_token: 't1' })
    fake.emit('TOKEN_REFRESHED', { user: { id: 'u1' }, access_token: 't2' })
    await new Promise(r => setTimeout(r, 0))
    expect(profile).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState().session).toBe(session)
  })

  it('swaps the session on USER_UPDATED without refetching the profile', async () => {
    const profile = vi.fn(async (id: string) => ({ data: { id, username: 'me' }, error: null }))
    const fake = await signedIn(profile)
    const updated = { user: { id: 'u1', email: 'new@x.y' }, access_token: 't1' }
    fake.emit('USER_UPDATED', updated)
    expect(useAuthStore.getState().session).toBe(updated)
    expect(profile).toHaveBeenCalledTimes(1)
  })

  it('clears what an OAuth return left in the address once auth-js has read it', async () => {
    const replaceState = vi.fn()
    vi.stubGlobal('window', { location: { href: 'https://dofusforge.com/es?error=access_denied&error_description=#access_token=t&refresh_token=r' }, history: { state: { idx: 3 }, replaceState } })
    const fake = fakeClient({ getSession: async () => ({ data: { session: null } }), profile: async () => ({ data: null, error: null }) })
    freshInit(fake.client)
    await vi.waitFor(() => expect(getSupabase).toHaveBeenCalled())
    await Promise.resolve()
    fake.emit('SIGNED_IN', null)
    expect(replaceState).not.toHaveBeenCalled()
    fake.emit('INITIAL_SESSION', null)
    expect(replaceState).toHaveBeenCalledWith({ idx: 3 }, '', 'https://dofusforge.com/es')
    vi.unstubAllGlobals()
  })

  it('remembers an expired email link before clearing it from the address', async () => {
    const replaceState = vi.fn()
    vi.stubGlobal('window', { location: { href: 'https://dofusforge.com/es#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid' }, history: { state: null, replaceState } })
    const fake = fakeClient({ getSession: async () => ({ data: { session: null } }), profile: async () => ({ data: null, error: null }) })
    freshInit(fake.client)
    await vi.waitFor(() => expect(getSupabase).toHaveBeenCalled())
    await Promise.resolve()
    fake.emit('INITIAL_SESSION', null)
    expect(useAuthStore.getState().linkError).toBe('expired')
    expect(replaceState).toHaveBeenCalledWith(null, '', 'https://dofusforge.com/es')
    useAuthStore.setState({ linkError: null })
    vi.unstubAllGlobals()
  })

  it('retries the profile on the next event when the first fetch failed', async () => {
    const profile = vi.fn()
      .mockResolvedValueOnce({ data: null, error: { message: 'boom' } })
      .mockResolvedValueOnce({ data: { id: 'u1', username: 'me' }, error: null })
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fake = await signedIn(profile)
    expect(useAuthStore.getState().profile).toBeNull()
    fake.emit('SIGNED_IN', { user: { id: 'u1' }, access_token: 't1' })
    await vi.waitFor(() => expect(useAuthStore.getState().profile).toEqual({ id: 'u1', username: 'me' }))
    err.mockRestore()
  })
})

describe('authStore.init deadline', () => {
  type Listener = (event: string, session: unknown) => void
  afterEach(() => vi.useRealTimers())

  function start(profile: () => Promise<unknown>) {
    let listener: Listener = () => {}
    getSupabase.mockResolvedValue({
      auth: { onAuthStateChange: (cb: Listener) => { listener = cb; return { data: { subscription: { unsubscribe() {} } } } } },
      from: () => ({ select: () => ({ eq: () => ({ single: profile }) }) }),
    })
    useAuthStore.setState({ session: null, profile: null, loading: true, initialized: false, passwordRecovery: false })
    vi.useFakeTimers()
    useAuthStore.getState().init()
    return (event: string, session: unknown) => listener(event, session)
  }

  it('shows signed out when the stored session never resolves (token refresh hangs)', async () => {
    start(async () => ({ data: null, error: null }))
    await vi.advanceTimersByTimeAsync(AUTH_DEADLINE_MS - 1)
    expect(useAuthStore.getState().loading).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(useAuthStore.getState()).toMatchObject({ loading: false, session: null, profile: null })
  })

  it('shows the session without its profile when the profile fetch hangs, then takes a late profile', async () => {
    let release: (v: unknown) => void = () => {}
    const emit = start(() => new Promise(r => { release = r }))
    await vi.advanceTimersByTimeAsync(0)
    const session = { user: { id: 'u1' } }
    emit('INITIAL_SESSION', session)
    await vi.advanceTimersByTimeAsync(AUTH_DEADLINE_MS)
    expect(useAuthStore.getState()).toMatchObject({ loading: false, session, profile: null })
    release({ data: { id: 'u1', username: 'late' }, error: null })
    await vi.advanceTimersByTimeAsync(0)
    expect(useAuthStore.getState().profile).toMatchObject({ username: 'late' })
  })

  it('a session check that answers in time is not overridden by the deadline', async () => {
    const emit = start(async () => ({ data: { id: 'u1', username: 'ok' }, error: null }))
    await vi.advanceTimersByTimeAsync(0)
    const session = { user: { id: 'u1' } }
    emit('INITIAL_SESSION', session)
    await vi.advanceTimersByTimeAsync(AUTH_DEADLINE_MS * 2)
    expect(useAuthStore.getState()).toMatchObject({ loading: false, session, profile: { username: 'ok' } })
  })
})

describe('authStore.updateProfile avatars', () => {
  const original = useAuthStore.getState()

  beforeEach(() => {
    getSupabase.mockReset()
    useAuthStore.setState({ session: { user: { id: 'avatar-user' } } as Session, profile: null })
  })
  afterEach(() => useAuthStore.setState(original))

  it.each(['https://tracker.example/a.png', '//tracker.example/a.png', '/avatars/classes/v1/unknown-m.webp', '/avatars/classes/v1/iop-m.webp?x=1', '/avatars/exclusive/v1/bakara-drunk-book.webp', ''])('rejects a forged avatar before making a request: %s', async avatar_url => {
    await expect(useAuthStore.getState().updateProfile({ avatar_url })).resolves.toEqual({ error: 'invalid_avatar_url' })
    expect(getSupabase).not.toHaveBeenCalled()
  })

  it('accepts every bundled portrait, the initial and profile edits without an avatar', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn(() => ({ eq }))
    const from = vi.fn(() => ({ update }))
    getSupabase.mockResolvedValue({ from })
    for (const edits of [...CLASS_AVATARS.map(a => ({ avatar_url: a.url })), { avatar_url: null }, { bio: 'hello' }]) {
      await expect(useAuthStore.getState().updateProfile(edits)).resolves.toEqual({ error: null })
      expect(from).toHaveBeenLastCalledWith('profiles')
      expect(update).toHaveBeenLastCalledWith(edits)
      expect(eq).toHaveBeenLastCalledWith('id', 'avatar-user')
    }
  })
})

describe('authStore.updateProfile banners', () => {
  const original = useAuthStore.getState()
  beforeEach(() => {
    getSupabase.mockReset()
    useAuthStore.setState({ session: { user: { id: 'banner-user' } } as Session, profile: null })
  })
  afterEach(() => useAuthStore.setState(original))

  it.each(['https://tracker.example/banner.png', '//tracker.example/banner.png', '/banners/locations/v1/unknown.webp', '/banners/locations/v1/bonta.webp?x=1', ''])('rejects a forged banner before any request: %s', async banner_url => {
    await expect(useAuthStore.getState().updateProfile({ banner_url })).resolves.toEqual({ error: 'invalid_banner_url' })
    expect(getSupabase).not.toHaveBeenCalled()
  })

  it('accepts all approved banners and null to remove the cover', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn(() => ({ eq }))
    getSupabase.mockResolvedValue({ from: () => ({ update }) })
    for (const banner_url of [...PROFILE_BANNERS.map(b => b.url), null]) {
      await expect(useAuthStore.getState().updateProfile({ banner_url })).resolves.toEqual({ error: null })
      expect(update).toHaveBeenLastCalledWith({ banner_url })
      expect(eq).toHaveBeenLastCalledWith('id', 'banner-user')
    }
  })
})

describe('authStore password policy errors', () => {
  const original = useAuthStore.getState()
  const weak = { code: 'weak_password', message: 'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ...' }
  beforeEach(() => getSupabase.mockReset())
  afterEach(() => { useAuthStore.setState(original); vi.unstubAllGlobals() })

  it('turns the weak_password rejection into a code the forms translate, on sign-up and on a password change', async () => {
    const updateUser = vi.fn().mockResolvedValue({ error: weak })
    const signUp = vi.fn().mockResolvedValue({ error: weak })
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null })
    const from = vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }))
    getSupabase.mockResolvedValue({ auth: { updateUser, signUp }, from, rpc: vi.fn().mockResolvedValue({ data: false, error: null }) })
    vi.stubGlobal('window', { location: { origin: 'https://dofusforge.com', pathname: '/', search: '' } })
    useAuthStore.setState({ session: { user: { id: 'pw-user' } } as Session })
    await expect(useAuthStore.getState().updatePassword('Forge2026')).resolves.toEqual({ error: 'weak_password' })
    await expect(useAuthStore.getState().signUp('a@b.co', 'Forge2026', 'brasa', 'token')).resolves.toEqual({ error: 'weak_password' })
  })

  it('maps any other server rejection to a stable code, never its English text', async () => {
    getSupabase.mockResolvedValue({ auth: { updateUser: vi.fn().mockResolvedValue({ error: { code: 'same_password', message: 'New password should be different' } }) } })
    useAuthStore.setState({ session: { user: { id: 'pw-user' } } as Session })
    await expect(useAuthStore.getState().updatePassword('Forge2026!')).resolves.toEqual({ error: 'same_password' })
  })

  it('maps a failed sign-in through the lazily loaded tables, and a success needs no mapping', async () => {
    const signInWithPassword = vi.fn()
      .mockResolvedValueOnce({ error: { message: 'Invalid login credentials', status: 400 } })
      .mockResolvedValueOnce({ error: null })
    getSupabase.mockResolvedValue({ auth: { signInWithPassword } })
    await expect(useAuthStore.getState().signIn('a@b.co', 'wrong', 'token')).resolves.toEqual({ error: 'invalid_credentials' })
    await expect(useAuthStore.getState().signIn('a@b.co', 'right', 'token')).resolves.toEqual({ error: null })
  })
})

describe('authStore.signOut', () => {
  it('ends only this browser\'s session, not the ones on other devices', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null })
    getSupabase.mockResolvedValue({ auth: { signOut } })
    await useAuthStore.getState().signOut()
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})

describe('authStore startup bundle', () => {
  it('imports the Supabase error tables lazily, so every page does not download them', () => {
    const source = readFileSync(resolve(__dirname, '../authStore.ts'), 'utf-8')
    expect(source).not.toMatch(/^import [^\n]*authErrorCode/m)
    expect(source).toContain("await import('@/features/auth/authErrorCode.ts')")
  })
})

describe('shrinkAvatar', () => {
  it('keeps the original file when the browser cannot decode it', async () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    await expect(shrinkAvatar(file)).resolves.toBe(file)
  })
})

describe('authStore Google sign-in', () => {
  const original = useAuthStore.getState()
  beforeEach(() => getSupabase.mockReset())
  afterEach(() => { useAuthStore.setState(original); vi.unstubAllGlobals() })

  it('sends the player to Google and back to the same page, without the hash Supabase fills', async () => {
    const signInWithOAuth = vi.fn().mockResolvedValue({ data: {}, error: null })
    getSupabase.mockResolvedValue({ auth: { signInWithOAuth } })
    vi.stubGlobal('window', { location: { origin: 'https://dofusforge.com', pathname: '/fr/builds', search: '?class=cra', hash: '#top' } })
    await expect(useAuthStore.getState().signInWithGoogle()).resolves.toEqual({ error: null })
    expect(signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: 'https://dofusforge.com/fr/builds?class=cra' } })
  })

  it('drops a previous attempt\'s error from the return address, keeping the page\'s own query', async () => {
    const signInWithOAuth = vi.fn().mockResolvedValue({ data: {}, error: null })
    getSupabase.mockResolvedValue({ auth: { signInWithOAuth } })
    vi.stubGlobal('window', { location: { origin: 'https://dofusforge.com', pathname: '/es', search: '?error=access_denied&error_code=&error_description=&tab=builds', hash: '' } })
    await useAuthStore.getState().signInWithGoogle()
    expect(signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: 'https://dofusforge.com/es?tab=builds' } })
  })

  it('reports a provider error instead of leaving', async () => {
    getSupabase.mockResolvedValue({ auth: { signInWithOAuth: vi.fn().mockResolvedValue({ data: {}, error: { message: 'Unsupported provider' } }) } })
    vi.stubGlobal('window', { location: { origin: 'https://dofusforge.com', pathname: '/', search: '' } })
    await expect(useAuthStore.getState().signInWithGoogle()).resolves.toEqual({ error: 'provider_disabled' })
  })

  it('saves a chosen username on the profile and in the auth metadata', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn(() => ({ eq }))
    const user = { id: 'g-user', user_metadata: { username: 'brasa' } }
    const updateUser = vi.fn().mockResolvedValue({ data: { user }, error: null })
    getSupabase.mockResolvedValue({ auth: { updateUser }, from: () => ({ update }) })
    useAuthStore.setState({ session: { user: { id: 'g-user', user_metadata: {} } } as unknown as Session, profile: null })
    await expect(useAuthStore.getState().chooseUsername('brasa')).resolves.toEqual({ error: null })
    expect(update).toHaveBeenCalledWith({ username: 'brasa' })
    expect(eq).toHaveBeenCalledWith('id', 'g-user')
    expect(updateUser).toHaveBeenCalledWith({ data: { username: 'brasa' } })
    expect(useAuthStore.getState().session?.user).toBe(user)
  })

  it('keeps the account asking when the name is taken', async () => {
    const updateUser = vi.fn()
    getSupabase.mockResolvedValue({ auth: { updateUser }, from: () => ({ update: () => ({ eq: vi.fn().mockResolvedValue({ error: { code: '23505', message: 'duplicate' } }) }) }) })
    useAuthStore.setState({ session: { user: { id: 'g-user', user_metadata: {} } } as unknown as Session })
    await expect(useAuthStore.getState().chooseUsername('taken')).resolves.toEqual({ error: 'username_taken' })
    expect(updateUser).not.toHaveBeenCalled()
  })
})

describe('OAuth return address', () => {
  it('keeps the page and its own query, without an error or the hash', () => {
    expect(authReturnUrl({ origin: 'https://dofusforge.com', pathname: '/fr/builds', search: '' })).toBe('https://dofusforge.com/fr/builds')
    expect(authReturnUrl({ origin: 'https://dofusforge.com', pathname: '/es', search: '?error=access_denied&error_description=' })).toBe('https://dofusforge.com/es')
  })

  it('finds leftovers in the query and the hash, and leaves ordinary addresses alone', () => {
    expect(withoutAuthLeftovers('https://dofusforge.com/es?error=access_denied&error_description=')).toBe('https://dofusforge.com/es')
    expect(withoutAuthLeftovers('https://dofusforge.com/es#access_token=t&refresh_token=r&provider_token=g')).toBe('https://dofusforge.com/es')
    expect(withoutAuthLeftovers('https://dofusforge.com/es#error=access_denied&error_code=otp_expired')).toBe('https://dofusforge.com/es')
    expect(withoutAuthLeftovers('https://dofusforge.com/es/builds?class=cra&error=x#access_token=t')).toBe('https://dofusforge.com/es/builds?class=cra')
    expect(withoutAuthLeftovers('https://dofusforge.com/es/u/brasa#streak')).toBeNull()
    expect(withoutAuthLeftovers('https://dofusforge.com/es/account?tab=cosmetics#appearance')).toBeNull()
    expect(withoutAuthLeftovers('https://dofusforge.com/')).toBeNull()
  })
})

describe('authLinkError', () => {
  it('tells an expired link from an unfinished provider sign-in, and ignores ordinary addresses', () => {
    expect(authLinkError('https://dofusforge.com/es#error=access_denied&error_code=otp_expired')).toBe('expired')
    expect(authLinkError('https://dofusforge.com/es?error=access_denied&error_description=denied')).toBe('failed')
    expect(authLinkError('https://dofusforge.com/es?class=cra#access_token=t&type=recovery')).toBeNull()
    expect(authLinkError('https://dofusforge.com/es/account?tab=cosmetics#appearance')).toBeNull()
  })
})

describe('deferred auth start', () => {
  const at = (search = '', hash = '') => ({ search, hash })

  it('loads the client only when the visit may carry a session', () => {
    expect(mayHaveSession([], at())).toBe(false)
    expect(mayHaveSession(['dofus-forge-lang', 'df:streak-bumped:x'], at('?b=v1:abc'))).toBe(false)
    expect(mayHaveSession(['sb-abcdefgh-auth-token'], at())).toBe(true)
    expect(mayHaveSession([], at('?code=123'))).toBe(true)
    expect(mayHaveSession([], at('?error=access_denied'))).toBe(true)
    expect(mayHaveSession([], at('', '#access_token=t&type=recovery'))).toBe(true)
    expect(mayHaveSession([], at('', '#error_description=expired'))).toBe(true)
    expect(mayHaveSession([], at('', '#streak'))).toBe(false)
  })

  it('shows a signed-out header at once and starts auth when the client loads', () => {
    getSupabase.mockClear()
    onSupabaseReady.mockClear()
    getSupabase.mockReturnValue(new Promise(() => {}))
    useAuthStore.setState({ initialized: false, loading: true, session: null, profile: null })
    useAuthStore.getState().deferInit()
    expect(useAuthStore.getState().loading).toBe(false)
    expect(useAuthStore.getState().initialized).toBe(false)
    expect(getSupabase).not.toHaveBeenCalled()

    const ready = onSupabaseReady.mock.calls[0][0] as () => void
    ready()
    expect(useAuthStore.getState().initialized).toBe(true)
    expect(getSupabase).toHaveBeenCalledTimes(1)
  })
})

describe('authStore sign-in errors', () => {
  const original = useAuthStore.getState()
  beforeEach(() => getSupabase.mockReset())
  afterEach(() => useAuthStore.setState(original))

  it('returns stable codes instead of Supabase\'s English text', async () => {
    const signInWithPassword = vi.fn()
      .mockResolvedValueOnce({ error: { message: 'Invalid login credentials' } })
      .mockResolvedValueOnce({ error: { code: 'email_not_confirmed', message: 'Email not confirmed' } })
      .mockResolvedValueOnce({ error: { name: 'AuthRetryableFetchError', message: '{}', status: 0 } })
      .mockResolvedValueOnce({ error: null })
    getSupabase.mockResolvedValue({ auth: { signInWithPassword } })
    const signIn = () => useAuthStore.getState().signIn('a@b.co', 'Forge2026!', 'token')
    await expect(signIn()).resolves.toEqual({ error: 'invalid_credentials' })
    await expect(signIn()).resolves.toEqual({ error: 'email_not_confirmed' })
    await expect(signIn()).resolves.toEqual({ error: 'network_error' })
    await expect(signIn()).resolves.toEqual({ error: null })
  })

  it('says not_signed_in when an account action runs without a session', async () => {
    useAuthStore.setState({ session: null })
    await expect(useAuthStore.getState().updateProfile({ bio: 'x' } as never)).resolves.toEqual({ error: 'not_signed_in' })
    await expect(useAuthStore.getState().updateUsername('brasa')).resolves.toEqual({ error: 'not_signed_in' })
  })
})

describe('authStore email links return to the page and language', () => {
  const original = useAuthStore.getState()
  beforeEach(() => getSupabase.mockReset())
  afterEach(() => { useAuthStore.setState(original); vi.unstubAllGlobals() })

  it('sends the confirmation email back to the page the player signed up from', async () => {
    const signUp = vi.fn().mockResolvedValue({ error: null })
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null })
    const from = vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }))
    getSupabase.mockResolvedValue({ auth: { signUp }, from })
    vi.stubGlobal('window', { location: { origin: 'https://dofusforge.com', pathname: '/pt/builds', search: '?error=access_denied&class=cra', hash: '#x' } })
    await expect(useAuthStore.getState().signUp('a@b.co', 'Forge2026!', 'brasa', 'token')).resolves.toEqual({ error: null })
    expect(signUp.mock.calls[0][0].options.emailRedirectTo).toBe('https://dofusforge.com/pt/builds?class=cra')
  })

  it('sends the password reset email back to the same page, where the reset window opens', async () => {
    const resetPasswordForEmail = vi.fn().mockResolvedValue({ error: null })
    getSupabase.mockResolvedValue({ auth: { resetPasswordForEmail } })
    vi.stubGlobal('window', { location: { origin: 'https://dofusforge.com', pathname: '/es/b/abc', search: '', hash: '' } })
    await expect(useAuthStore.getState().requestPasswordReset('a@b.co', 'token')).resolves.toEqual({ error: null })
    expect(resetPasswordForEmail).toHaveBeenCalledWith('a@b.co', { redirectTo: 'https://dofusforge.com/es/b/abc', captchaToken: 'token' })
  })
})
