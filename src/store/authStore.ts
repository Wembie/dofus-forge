import { create } from 'zustand'
import type { Session } from '@supabase/supabase-js'
import { getSupabase, onSupabaseReady } from '@/lib/supabase.ts'
import { legalAcceptance, LEGAL_DOCS, type LegalDoc } from '@/features/auth/legal.ts'
import { USERNAME_RE } from '@/features/auth/authRules.ts'
import { isClassAvatarUrl } from '@/features/account/classAvatars.ts'
import { isExclusiveAvatarUrl } from '@/features/profile/exclusiveAppearance.ts'
import { cosmeticFrameOf, type FrameMode } from '@/features/cosmetics/frames.ts'

// The error mapping loads with the first auth error, off the startup bundle.
async function authErrorCode(error: Parameters<typeof import('@/features/auth/authErrorCode.ts').authErrorCode>[0]) {
  if (!error) return null
  try {
    const { authErrorCode: map } = await import('@/features/auth/authErrorCode.ts')
    return map(error)
  } catch {
    // The chunk itself didn't load: the connection is the problem.
    return 'network_error' as const
  }
}

export type Profile = {
  id:               string
  username:         string
  role:             'user' | 'moderator' | 'admin'
  display_name:     string | null
  bio:              string | null
  avatar_url:       string | null
  banner_url:       string | null
  followers_count:  number
  following_count:  number
  builds_count:     number
  // M188 — daily login streak + lifetime activity rank; `_best` never decreases.
  login_streak_current: number
  login_streak_best:    number
  exclusive_avatar_slug: string | null
  exclusive_banner_slug: string | null
  frame_mode?: FrameMode
  cosmetic_frame_id?: string | null
  /** The build shown at the top of the public profile and opened by /u/<name>/stuff. */
  pinned_build_id?: string | null
}

export type ProfileEdits = {
  display_name?: string | null
  bio?:          string | null
  avatar_url?:   string | null
  banner_url?:   string | null
  exclusive_avatar_slug?: string | null
  exclusive_banner_slug?: string | null
  frame_mode?: FrameMode
  cosmetic_frame_id?: string | null
  pinned_build_id?: string | null
}

type AuthState = {
  session:     Session | null
  profile:     Profile | null
  loading:     boolean   // true until the initial session check resolves
  initialized: boolean
  // True from the moment Supabase reports a PASSWORD_RECOVERY auth event
  // (user followed the email link) until updatePassword() succeeds — lets
  // the UI force the "set a new password" modal open regardless of what
  // page the recovery link landed on.
  passwordRecovery: boolean
  /** What an email link or a provider sent the player back with instead of a session. */
  linkError: 'expired' | 'failed' | null

  init:                 () => void
  /** Signed out until something loads the Supabase client (signing in, a
   * page reading cloud data), then the same as init(). */
  deferInit:            () => void
  signUp:               (email: string, password: string, username: string, captchaToken: string) => Promise<{ error: string | null }>
  /** Records the signed-in user's acceptance of the current version of each document. */
  acceptLegal:          (docs: LegalDoc[]) => Promise<{ error: string | null }>
  signIn:               (email: string, password: string, captchaToken: string) => Promise<{ error: string | null }>
  /** Leaves for Google's sign-in page; the session arrives when it sends the player back to this page. */
  signInWithGoogle:     () => Promise<{ error: string | null }>
  /** Same as signInWithGoogle, through Discord's OAuth page instead. */
  signInWithDiscord:    () => Promise<{ error: string | null }>
  signOut:              () => Promise<void>
  updateUsername:       (username: string) => Promise<{ error: string | null }>
  /** First choice of username for an account made with Google or Discord: saves it on the profile and in the auth metadata. */
  chooseUsername:       (username: string) => Promise<{ error: string | null }>
  updateProfile:        (edits: ProfileEdits) => Promise<{ error: string | null }>
  uploadAvatar:         (file: File) => Promise<{ url: string | null; error: string | null }>
  requestPasswordReset: (email: string, captchaToken: string) => Promise<{ error: string | null }>
  updatePassword:       (newPassword: string) => Promise<{ error: string | null }>
  clearPasswordRecovery: () => void
}

// SVG excluded deliberately — it can carry embedded <script>/event handlers.
const AVATAR_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
export const AVATAR_ACCEPT = Object.keys(AVATAR_TYPES).join(',')
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
export function isAcceptedAvatarType(type: string): boolean {
  return type in AVATAR_TYPES
}

// Avatars render at 14–72px, yet the original upload (up to 2 MB) was what
// every list of cards and comments downloaded. Downscaled so the short side
// is AVATAR_SIDE (sharp at 3x DPR) and re-encoded as webp; the original is
// kept when the browser can't decode/encode it or the result isn't smaller.
const AVATAR_SIDE = 256
const AVATAR_LONG_MAX = 1024
export async function shrinkAvatar(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, AVATAR_SIDE / Math.min(bitmap.width, bitmap.height), AVATAR_LONG_MAX / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * scale))
    const h = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) { bitmap.close(); return file }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.85))
    return blob && blob.type === 'image/webp' && blob.size < file.size ? blob : file
  } catch {
    return file
  }
}
// Public profiles load avatars for every viewer. Only bundled portraits may
// render, so a forged or legacy URL cannot send visitors to an external tracker.
export function isSafeImageUrl(url: string | null | undefined): url is string {
  return !!url && (isClassAvatarUrl(url) || isExclusiveAvatarUrl(url))
}

async function fetchProfile(userId: string): Promise<Profile | null> {
  const supabase = await getSupabase()
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, role, display_name, bio, avatar_url, banner_url, followers_count, following_count, builds_count, login_streak_current, login_streak_best, exclusive_avatar_slug, exclusive_banner_slug, frame_mode, cosmetic_frame_id, pinned_build_id')
    .eq('id', userId)
    .single()
  if (error) {
    // Swallowed everywhere else in this store (session still works without a
    // profile), but silent failures here are what made a missing/blocked
    // profiles row look like "the app just shows my email" with no clue why.
    console.error('fetchProfile failed:', error)
    return null
  }
  return data
}

// bump_login_streak() is a no-op when the server already counted this UTC day,
// so it runs once per page load instead of trusting a day stored by the device
// clock. A tab left open asks again when the date changes, and at most hourly
// otherwise: a clock a few minutes off can put the first call on the wrong day.
const STREAK_RECHECK_MS = 3_600_000
let streakBump: { userId: string; at: number } | null = null
const utcDay = (ms: number) => Math.floor(ms / 86_400_000)

async function bumpLoginStreak(userId: string): Promise<{ current: number; best: number } | null> {
  const now = Date.now()
  if (streakBump?.userId === userId && utcDay(streakBump.at) === utcDay(now) && Math.abs(now - streakBump.at) < STREAK_RECHECK_MS) return null
  const mine = streakBump = { userId, at: now }
  try {
    const supabase = await getSupabase()
    const { data, error } = await supabase.rpc('bump_login_streak')
    if (!error && data && typeof data.current === 'number' && typeof data.best === 'number') return data
  } catch { /* retried below */ }
  // Best-effort: a failed call stays eligible for the next auth event or load.
  if (streakBump === mine) streakBump = null
  return null
}

// What an OAuth return leaves in the address bar: an error in the query, or
// the session itself in the hash. Supabase reads the query too and puts an
// error ahead of any tokens, so a failed attempt's ?error=... carried into the
// next attempt's return URL discarded a good sign-in and left its tokens showing.
const AUTH_ERROR_PARAMS = ['error', 'error_code', 'error_description']
const AUTH_HASH_PARAMS = [...AUTH_ERROR_PARAMS, 'access_token', 'refresh_token', 'provider_token', 'provider_refresh_token', 'expires_at', 'expires_in', 'token_type', 'type', 'sb']

/** True when this visit may have a session: one stored by auth-js
 * (sb-<project>-auth-token), or an OAuth, confirmation or recovery link
 * returning to the page. Without either, the ~230 kB client can wait. */
export function mayHaveSession(storageKeys: string[], { search, hash }: Pick<Location, 'search' | 'hash'>): boolean {
  if (storageKeys.some(key => /^sb-.+-auth-token$/.test(key))) return true
  const query = new URLSearchParams(search)
  const fragment = new URLSearchParams(hash.slice(1))
  return query.has('code') || AUTH_ERROR_PARAMS.some(key => query.has(key) || fragment.has(key)) || fragment.has('access_token')
}

/** Where Google, Discord and the confirmation and reset emails send the player back:
 * this page (language prefix included), without a previous attempt's error or the hash. */
export function authReturnUrl({ origin, pathname, search }: Pick<Location, 'origin' | 'pathname' | 'search'>): string {
  const params = new URLSearchParams(search)
  for (const key of AUTH_ERROR_PARAMS) params.delete(key)
  const query = params.toString()
  return `${origin}${pathname}${query ? `?${query}` : ''}`
}

/** The address without what an OAuth return left in it, or null when there is nothing to remove. */
export function withoutAuthLeftovers(href: string): string | null {
  const url = new URL(href)
  const hash = new URLSearchParams(url.hash.slice(1))
  const inQuery = AUTH_ERROR_PARAMS.some(key => url.searchParams.has(key))
  const inHash = url.hash.length > 1 && AUTH_HASH_PARAMS.some(key => hash.has(key)) && (hash.has('access_token') || hash.has('error'))
  if (!inQuery && !inHash) return null
  for (const key of AUTH_ERROR_PARAMS) url.searchParams.delete(key)
  if (inHash) url.hash = ''
  return url.toString()
}

/** The error an email link or a provider's page came back with, if any. */
export function authLinkError(href: string): 'expired' | 'failed' | null {
  const { search, hash } = new URL(href)
  const params = new URLSearchParams(`${search}&${hash.slice(1)}`)
  if (params.get('error_code') === 'otp_expired') return 'expired'
  return AUTH_ERROR_PARAMS.some(key => params.get(key)) ? 'failed' : null
}

/** How long the header waits on the first session check before giving up on it. */
export const AUTH_DEADLINE_MS = 8000

export const useAuthStore = create<AuthState>((set, get) => ({
  session:     null,
  profile:     null,
  loading:     true,
  initialized: false,
  passwordRecovery: false,
  linkError: null,

  init: () => {
    if (get().initialized) return
    set({ initialized: true })

    // With a stored session, auth-js refreshes the token and we fetch the
    // profile before `loading` drops; if either request hangs, the header
    // never shows a sign-in or account button. Past the deadline, show what
    // is known (the session without its profile, or signed out). A late
    // answer still lands through apply() below.
    let latest: Session | null = null
    const deadline = setTimeout(() => {
      if (get().loading) set({ session: latest, profile: null, loading: false })
    }, AUTH_DEADLINE_MS)

    getSupabase().then(supabase => {
      // Every auth change bumps `seq`; a profile fetch that finishes after a
      // newer change (e.g. a sign-out) is dropped instead of restoring a
      // stale session.
      //
      // auth-js re-emits SIGNED_IN for the same user on every tab refocus
      // and TOKEN_REFRESHED hourly. Nothing reads the token from this store
      // (supabase-js keeps its own), so for the same user the profile isn't
      // refetched and `session` keeps its identity — every page effect keyed
      // on it would otherwise refetch its data on each tab switch.
      let seq = 0
      let profileUser: string | null = null
      const bump = (userId: string) => {
        const mine = seq
        void bumpLoginStreak(userId).then(streak => {
          const active = get().profile
          if (!streak || mine !== seq || active?.id !== userId) return
          if (active.login_streak_current === streak.current && active.login_streak_best === streak.best) return
          set({ profile: { ...active, login_streak_current: streak.current, login_streak_best: streak.best } })
        })
      }
      const apply = async (event: string, session: Session | null) => {
        latest = session
        if (session && session.user.id === profileUser) {
          if (event === 'USER_UPDATED' && !get().loading) set({ session })
          // A tab left open across UTC midnight still counts the new day.
          if (get().profile?.id === profileUser) bump(profileUser)
          return
        }
        const mine = ++seq
        profileUser = session?.user.id ?? null
        const profile = session ? await fetchProfile(session.user.id) : null
        if (mine !== seq) return
        if (session && !profile) profileUser = null
        clearTimeout(deadline)
        set({ session: latest, profile, loading: false })
        if (session && profile) bump(profile.id)
      }
      // Subscribe before anything async: auth-js emits PASSWORD_RECOVERY
      // right after it detects the reset link, so listening only after the
      // session / profile round trips missed it (no "set new password" form).
      // INITIAL_SESSION always follows the subscription (null on failure),
      // so no separate getSession() round is needed.
      supabase.auth.onAuthStateChange((event, newSession) => {
        if (event === 'PASSWORD_RECOVERY') set({ passwordRecovery: true })
        // By INITIAL_SESSION auth-js has read the address; whatever it left
        // (a failed attempt's error, tokens it refused) goes.
        if (event === 'INITIAL_SESSION' && typeof window !== 'undefined') {
          const clean = withoutAuthLeftovers(window.location.href)
          const linkError = authLinkError(window.location.href)
          if (linkError) set({ linkError })
          if (clean) window.history.replaceState(window.history.state, '', clean)
        }
        void apply(event, newSession)
      })
    }).catch(() => {
      // Signed-out fallback so the auth button stops spinning; a later
      // init() call (next mount) can try again.
      clearTimeout(deadline)
      set({ session: null, profile: null, loading: false, initialized: false })
    })
  },

  deferInit: () => {
    if (get().initialized) return
    set({ session: null, profile: null, loading: false })
    onSupabaseReady(() => get().init())
  },

  signUp: async (email, password, username, captchaToken) => {
    if (!USERNAME_RE.test(username)) return { error: 'invalid_username' }

    const supabase = await getSupabase()
    // Pre-check before hitting the auth server — handle_new_user's trigger would
    // also reject a taken username (unique constraint), but only after creating
    // the auth.users row, surfacing as an opaque 500 instead of a clean message.
    const { data: existing } = await supabase.from('profiles').select('id').eq('username', username).maybeSingle()
    if (existing) return { error: 'username_taken' }

    // Without emailRedirectTo, Supabase falls back to the dashboard's "Site URL"
    // (defaults to http://localhost:3000 on a fresh project) for the confirmation
    // email's link — always explicit here so it works regardless of that setting.
    // The link returns to the page (and language) the player signed up from.
    const redirectTo = authReturnUrl(window.location)
    const { error } = await supabase.auth.signUp({
      email, password,
      // The form only submits with both legal boxes ticked; the acceptance is
      // kept with the account as the record of consent.
      options: { emailRedirectTo: redirectTo, data: { username, ...legalAcceptance(LEGAL_DOCS) }, captchaToken },
    })
    return { error: await authErrorCode(error) }
  },

  acceptLegal: async (docs) => {
    const supabase = await getSupabase()
    const { data, error } = await supabase.auth.updateUser({ data: legalAcceptance(docs) })
    if (error) return { error: await authErrorCode(error) }
    set(s => ({ session: s.session ? { ...s.session, user: data.user } : s.session }))
    return { error: null }
  },

  signIn: async (email, password, captchaToken) => {
    const supabase = await getSupabase()
    const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })
    return { error: await authErrorCode(error) }
  },

  signInWithGoogle: async () => {
    const supabase = await getSupabase()
    // Back to the page the player started from. The URL must match the
    // Redirect URLs allow list in the Supabase dashboard (https://dofusforge.com/**).
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: authReturnUrl(window.location) } })
    return { error: await authErrorCode(error) }
  },

  signInWithDiscord: async () => {
    const supabase = await getSupabase()
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: authReturnUrl(window.location) } })
    return { error: await authErrorCode(error) }
  },

  signOut: async () => {
    const supabase = await getSupabase()
    await supabase.auth.signOut({ scope: 'local' })
  },

  updateUsername: async (username) => {
    const session = get().session
    if (!session) return { error: 'not_signed_in' }
    // Mirrors the DB CHECK constraint (profiles.username_format) so the
    // error shows up before round-tripping to Postgres.
    if (!USERNAME_RE.test(username)) return { error: 'invalid_username' }

    const supabase = await getSupabase()
    const { error } = await supabase.from('profiles').update({ username }).eq('id', session.user.id)
    if (error) {
      // Postgres unique_violation
      return { error: error.code === '23505' ? 'username_taken' : error.message }
    }
    set(s => ({ profile: s.profile ? { ...s.profile, username } : s.profile }))
    return { error: null }
  },

  chooseUsername: async (username) => {
    const { error } = await get().updateUsername(username)
    if (error) return { error }
    const supabase = await getSupabase()
    const { data, error: metaError } = await supabase.auth.updateUser({ data: { username } })
    if (metaError) return { error: await authErrorCode(metaError) }
    set(s => ({ session: s.session ? { ...s.session, user: data.user } : s.session }))
    return { error: null }
  },

  updateProfile: async (edits) => {
    const session = get().session
    if (!session) return { error: 'not_signed_in' }
    if (edits.avatar_url != null && !isClassAvatarUrl(edits.avatar_url)) return { error: 'invalid_avatar_url' }
    if (edits.cosmetic_frame_id != null && !cosmeticFrameOf(edits.cosmetic_frame_id)) return { error: 'invalid_cosmetic_frame' }
    if (edits.banner_url != null) {
      const { isProfileBannerUrl } = await import('@/features/account/profileBannerValidation.ts')
      if (!isProfileBannerUrl(edits.banner_url)) return { error: 'invalid_banner_url' }
    }

    const supabase = await getSupabase()
    const { error } = await supabase.from('profiles').update(edits).eq('id', session.user.id)
    if (error) return { error: error.message }
    set(s => ({ profile: s.profile ? { ...s.profile, ...edits } : s.profile }))
    return { error: null }
  },

  uploadAvatar: async (file) => {
    const session = get().session
    if (!session) return { url: null, error: 'not_signed_in' }

    const ext = AVATAR_TYPES[file.type]
    if (!ext) return { url: null, error: 'invalid_avatar_type' }
    if (file.size > AVATAR_MAX_BYTES) return { url: null, error: 'avatar_too_large' }

    const [supabase, image] = await Promise.all([getSupabase(), shrinkAvatar(file)])
    const finalExt = AVATAR_TYPES[image.type] ?? ext
    const path = `${session.user.id}/avatar.${finalExt}`
    // A year of caching is safe: every upload gets a new ?t= in its URL.
    const { error } = await supabase.storage.from('avatars').upload(path, image, { upsert: true, cacheControl: '31536000', contentType: image.type || file.type })
    if (error) return { url: null, error: error.message }
    const stale = [...new Set(Object.values(AVATAR_TYPES))].filter(e => e !== finalExt).map(e => `${session.user.id}/avatar.${e}`)
    void supabase.storage.from('avatars').remove(stale).catch(() => {})

    // Cache-bust: same path on every re-upload (upsert), so the URL alone
    // wouldn't change and <img> would keep showing the stale cached image.
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    return { url: `${data.publicUrl}?t=${Date.now()}`, error: null }
  },

  requestPasswordReset: async (email, captchaToken) => {
    const supabase = await getSupabase()
    // Lands back on the page (and language) the request came from —
    // onAuthStateChange there picks up the PASSWORD_RECOVERY event from the
    // link's token and flips passwordRecovery, which is what actually opens
    // the "set a new password" modal; every page mounts the auth store.
    const redirectTo = authReturnUrl(window.location)
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo, captchaToken })
    // Supabase intentionally returns no error for "email not found" (so a
    // sign-in form can't be used to enumerate registered emails) — only
    // real failures (rate limit, captcha) surface here.
    return { error: await authErrorCode(error) }
  },

  updatePassword: async (newPassword) => {
    const supabase = await getSupabase()
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) return { error: await authErrorCode(error) }
    set({ passwordRecovery: false })
    return { error: null }
  },

  clearPasswordRecovery: () => set({ passwordRecovery: false }),
}))
