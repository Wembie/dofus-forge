import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, ArrowLeft, ArrowRight, LoaderCircle, MailCheck } from 'lucide-react'
import { Modal } from '@/ui'
import { useAuthFlow, type AuthMode } from './useAuthFlow.ts'
import { USERNAME_PATTERN } from './authRules.ts'
import { Turnstile } from '@/components/Turnstile.tsx'
import { LEGAL_DOCS } from './legal.ts'
import { AccessDraft, AccessLayout, AccessLegalChecks } from './AccessParts.tsx'
import type { SignInReason } from './requestSignIn.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { AccessPassword } from './AccessPassword.tsx'

/** Google's four-colour "G", as its sign-in branding asks for. */
export function GoogleMark() {
  return (
    <svg className="access-google-mark" viewBox="0 0 48 48" width="18" height="18" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

/** Discord's "Clyde" blurple mark, as its brand guidelines ask for. */
export function DiscordMark() {
  return (
    <svg className="access-discord-mark" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path fill="#5865F2" d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.45.86-.61 1.25a18.3 18.3 0 0 0-5.48 0 12.6 12.6 0 0 0-.63-1.25.08.08 0 0 0-.08-.04 19.7 19.7 0 0 0-4.88 1.52.07.07 0 0 0-.04.03C1.08 8.55.37 12.6.72 16.6a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 6 3.04.08.08 0 0 0 .08-.03c.46-.64.88-1.31 1.23-2.02a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1 0-.13c.13-.09.25-.19.37-.29a.07.07 0 0 1 .08 0c3.93 1.8 8.18 1.8 12.06 0a.07.07 0 0 1 .08 0c.12.1.25.2.37.29a.08.08 0 0 1 0 .13 12.3 12.3 0 0 1-1.87.9.08.08 0 0 0-.04.11c.36.71.78 1.38 1.23 2.02a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6.01-3.04.08.08 0 0 0 .03-.06c.42-4.62-.7-8.63-2.97-12.2a.06.06 0 0 0-.03-.03ZM8.68 14.16c-1.18 0-2.15-1.08-2.15-2.42s.95-2.42 2.15-2.42c1.21 0 2.17 1.09 2.15 2.42 0 1.34-.95 2.42-2.15 2.42Zm7.65 0c-1.18 0-2.15-1.08-2.15-2.42s.95-2.42 2.15-2.42c1.21 0 2.17 1.09 2.15 2.42 0 1.34-.94 2.42-2.15 2.42Z" />
    </svg>
  )
}

/** Sign in, sign up or ask for a reset link, in one window that switches between them.
 * With a `reason`, the open build and what needs the account lead the form. */
export function AuthModal({ open, onClose, initialMode = 'signin', reason }: { open: boolean; onClose: () => void; initialMode?: AuthMode; reason?: SignInReason }) {
  const { t } = useTranslation()
  const flow = useAuthFlow({ onClose, initialMode })
  const { mode, busy, error } = flow
  const id = useId()
  const titleId = `${id}-title`
  const [changedEmail, setChangedEmail] = useState(false)
  const sent = flow.signedUp || flow.resetSent
  const hasBuild = useBuildStore(s => s.selectedClass !== null)
  const draftId = `${id}-draft`
  const showDraft = !!reason && hasBuild && !sent && mode !== 'forgot'

  function switchMode(next: AuthMode) {
    setChangedEmail(false)
    flow.switchMode(next)
  }

  return (
    <Modal open={open} onClose={flow.close} size="4xl" labelledBy={titleId} className="auth-dialog">
      <AccessLayout onClose={flow.close} hideBuild={showDraft}>
        {sent ? (
          <div className="access-result">
            <span className="access-result-icon"><MailCheck size={30} aria-hidden="true" /></span>
            <h2 id={titleId}>{t('auth_check_email_title')}</h2>
            <p role="status">{t(flow.resetSent ? 'auth_reset_sent' : 'auth_signup_email')}</p>
            <p className="access-recipient">{t('auth_sent_to', { email: flow.email })}</p>
            <p>{t('auth_check_spam')}</p>
            <button type="button" className="site-primary" onClick={flow.close}>
              {t('auth_continue')}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button type="button" className="access-text-button" onClick={() => { switchMode(mode); setChangedEmail(true) }}>
              {t('auth_change_email')}
            </button>
          </div>
        ) : (
          <>
            <h2 id={titleId}>{t(mode === 'signin' ? 'auth_signin_title' : mode === 'signup' ? 'auth_signup_title' : 'auth_forgot_title')}</h2>
            {showDraft && reason && <AccessDraft id={draftId} reason={reason} />}
            <p className="access-intro">{t(mode === 'signin' ? 'auth_signin_subtitle' : mode === 'signup' ? 'auth_signup_note' : 'auth_forgot_subtitle')}</p>
            {mode !== 'forgot' && (
              <div className="access-mode" role="group" aria-label={t('auth_eyebrow')}>
                <button type="button" aria-pressed={mode === 'signin'} onClick={() => switchMode('signin')}>{t('auth_signin_title')}</button>
                <button type="button" aria-pressed={mode === 'signup'} onClick={() => switchMode('signup')}>{t('auth_signup_title')}</button>
              </div>
            )}
            {mode !== 'forgot' && (
              <>
                <button type="button" className="access-google" onClick={flow.google} disabled={busy}>
                  <GoogleMark />
                  {t('auth_google')}
                </button>
                <button type="button" className="access-discord" onClick={flow.discord} disabled={busy}>
                  <DiscordMark />
                  {t('auth_discord')}
                </button>
                <p className="access-divider"><span>{t('auth_or_email')}</span></p>
              </>
            )}
            <form onSubmit={flow.submit} className="access-form" aria-busy={busy} aria-describedby={showDraft ? draftId : undefined}>
              <div className="access-field">
                <label htmlFor={`${id}-email`}>{t('auth_email')}</label>
                <input id={`${id}-email`} type="email" required autoComplete="email" autoCapitalize="none" spellCheck={false}
                  autoFocus={!changedEmail} value={flow.email} onChange={e => flow.setEmail(e.target.value)}
                  aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} />
              </div>
              {mode === 'signup' && (
                <div className="access-field">
                  <label htmlFor={`${id}-username`}>{t('auth_username')}</label>
                  <input id={`${id}-username`} required minLength={3} maxLength={30} pattern={USERNAME_PATTERN} autoComplete="username"
                    autoCapitalize="none" spellCheck={false} value={flow.username} onChange={e => flow.setUsername(e.target.value)}
                    aria-describedby={`${id}-username-hint`} />
                  <small id={`${id}-username-hint`}>{t('auth_username_hint')}</small>
                </div>
              )}
              {mode !== 'forgot' && (
                <AccessPassword key={mode} id={`${id}-password`} label={t('auth_password')} value={flow.password} onChange={flow.setPassword}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  rules={mode === 'signup'} />
              )}
              {mode === 'signin' && (
                <button className="access-forgot" type="button" onClick={() => switchMode('forgot')}>{t('auth_forgot_password')}</button>
              )}
              {mode === 'signup' && (
                <AccessLegalChecks docs={LEGAL_DOCS} accepted={flow.accepted} onChange={(doc, value) => flow.setAccepted(a => ({ ...a, [doc]: value }))} />
              )}
              {error && (
                <div className="access-error" role="alert" id={`${id}-error`}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <p>{error}</p>
                </div>
              )}
              <div className="access-turnstile">
                <Turnstile key={flow.turnstileKey} onVerify={flow.setCaptchaToken} onExpire={() => flow.setCaptchaToken(null)} />
              </div>
              <button className="site-primary access-submit" type="submit" disabled={busy || !flow.captchaToken || !flow.legalOk}>
                {busy ? (
                  <><LoaderCircle size={17} aria-hidden="true" />{t('auth_loading')}</>
                ) : (
                  <>
                    {t(mode === 'signin' ? 'auth_signin_btn' : mode === 'signup' ? 'auth_signup_btn' : 'auth_forgot_btn')}
                    <ArrowRight size={17} aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
            <div className="access-footer">
              <button type="button" onClick={mode === 'forgot' ? () => switchMode('signin') : flow.close}>
                <ArrowLeft size={15} aria-hidden="true" />
                {t(mode === 'forgot' ? 'auth_back_to_signin' : 'auth_return')}
              </button>
              <span>{t('auth_signin_note')}</span>
            </div>
          </>
        )}
      </AccessLayout>
    </Modal>
  )
}
