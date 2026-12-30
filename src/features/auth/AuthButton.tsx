import { useState, useRef, useEffect, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Flame, LogIn, LogOut, Settings, User } from 'lucide-react'
import { useAuthStore, isSafeImageUrl } from '@/store/authStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { AuthModal } from './AuthModal.tsx'
import type { AuthMode } from './useAuthFlow.ts'
import { ResetPasswordModal } from './ResetPasswordModal.tsx'
import { SIGN_IN_EVENT, type SignInDetail, type SignInReason } from './requestSignIn.ts'
import { effectiveAvatarUrl } from '@/features/profile/exclusiveAppearance.ts'
import { cosmeticFrameOf } from '@/features/cosmetics/frames.ts'
import { useCosmeticAssets } from '@/features/cosmetics/assets.ts'

/** Sign-in button, or the player's menu: public profile, account, sign out. */
export function AuthButton() {
  const { t, i18n } = useTranslation()
  const navigate   = useNavigate()
  const session    = useAuthStore(s => s.session)
  const profile    = useAuthStore(s => s.profile)
  const loading    = useAuthStore(s => s.loading)
  const linkError  = useAuthStore(s => s.linkError)
  const assets = useCosmeticAssets(s => s.items)
  const signOut    = useAuthStore(s => s.signOut)
  const prefix     = langPathPrefix(i18n.language)
  const menuId     = useId()

  const [showAuth, setShowAuth] = useState(false)
  const [authMode, setAuthMode] = useState<AuthMode>('signin')
  const [authReason, setAuthReason] = useState<SignInReason | undefined>()
  const [showMenu, setShowMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showMenu) return
    const onDown = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setShowMenu(false) }
    const onKey  = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowMenu(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [showMenu])

  // The window unmounts without closing when a session arrives by another way
  // (a confirmation link in a new tab): signing out must not bring it back.
  useEffect(() => { if (session) setShowAuth(false) }, [session])

  useEffect(() => {
    if (!linkError || loading) return
    useAuthStore.setState({ linkError: null })
    const expired = linkError === 'expired'
    const action = { label: t(expired ? 'auth_forgot_password' : 'auth_signin_btn'), onRun: () => { setAuthMode(expired ? 'forgot' : 'signin'); setAuthReason(undefined); setShowAuth(true) } }
    useToastStore.getState().addToast(t(expired ? 'auth_link_expired' : 'auth_link_failed'), '!', session ? {} : { action })
  }, [linkError, loading, session, t])

  // Actions that need an account (like, rate, comment) ask for it here.
  useEffect(() => {
    const open = (e: Event) => {
      const detail = (e as CustomEvent<SignInDetail | null>).detail
      setAuthMode(detail?.mode === 'signup' ? 'signup' : 'signin')
      setAuthReason(detail?.reason === 'publish' || detail?.reason === 'save' ? detail.reason : undefined)
      setShowAuth(true)
    }
    window.addEventListener(SIGN_IN_EVENT, open)
    return () => window.removeEventListener(SIGN_IN_EVENT, open)
  }, [])

  if (loading) return null

  if (!session) {
    return (
      <>
        <button type="button" className="site-signin" onClick={() => { setAuthMode('signin'); setAuthReason(undefined); setShowAuth(true) }} title={t('auth_signin_title')}>
          <LogIn size={16} aria-hidden="true" />
          <span>{t('auth_signin_btn')}</span>
        </button>
        <AuthModal key={authMode} open={showAuth} initialMode={authMode} reason={authReason} onClose={() => setShowAuth(false)} />
        <ResetPasswordModal />
      </>
    )
  }

  // Always the username, never display_name — same rule as build/comment
  // attribution (BuildCard.tsx): the nickname is the identity shown
  // everywhere, display_name is just optional flavor text, never primary.
  const label    = profile?.username || session.user.email || ''
  const realName = profile?.display_name
  const resolvedAvatar = effectiveAvatarUrl(profile?.avatar_url ?? null, profile?.exclusive_avatar_slug)
  const avatar = isSafeImageUrl(resolvedAvatar) ? resolvedAvatar : null
  const frame = profile?.frame_mode === 'custom' ? cosmeticFrameOf(profile.cosmetic_frame_id, assets) : undefined

  return (
    <div className="site-account" ref={menuRef}>
      <button
        type="button"
        className="site-avatar"
        onClick={() => setShowMenu(v => !v)}
        aria-label={t('account_menu_label', { name: label })}
        aria-expanded={showMenu}
        aria-controls={menuId}
        title={realName ? `${label} (${realName})` : label}
      >
        {avatar ? <img src={avatar} alt="" width={36} height={36} /> : label.slice(0, 1).toUpperCase()}
        {frame && <img className="site-avatar-frame" src={frame.assetPath} alt="" aria-hidden="true" width={120} height={120} style={{ inset: `${-frame.outset}%`, width: `${100 + frame.outset * 2}%`, height: `${100 + frame.outset * 2}%` }} />}
      </button>

      {showMenu && (
        <div id={menuId} className="site-popover site-account-menu">
          <p>
            <b>{label}</b>
            {realName && <span>{realName}</span>}
            <small>{t('account_signed_in')}</small>
          </p>
          {profile?.username && (
            <Link to={`/${prefix}u/${profile.username}`} onClick={() => setShowMenu(false)}>
              <User size={16} aria-hidden="true" />
              {t('account_public_profile')}
            </Link>
          )}
          <button type="button" onClick={() => { setShowMenu(false); navigate(`/${prefix}account`) }}>
            <Settings size={16} aria-hidden="true" />
            {t('auth_profile_title')}
          </button>
          {profile && <Link className="site-menu-streak" to={`/${prefix}account#streak-rewards`} onClick={() => setShowMenu(false)}><Flame size={16} aria-hidden="true" /><span>{t('streak_title')}</span><strong>{t('streak_day_count', { count: profile.login_streak_current ?? 0 })}</strong></Link>}
          <button type="button" className="is-quiet" onClick={() => { setShowMenu(false); signOut() }}>
            <LogOut size={16} aria-hidden="true" />
            {t('auth_signout')}
          </button>
        </div>
      )}

      <ResetPasswordModal />
    </div>
  )
}
