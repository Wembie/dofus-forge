import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '@/store/authStore.ts'
import { LEGAL_DOCS, type LegalDoc } from './legal.ts'
import { USERNAME_RE, PASSWORD_MIN_LENGTH, passwordGaps } from './authRules.ts'

export type AuthMode = 'signin' | 'signup' | 'forgot'
export type AuthServices = Pick<ReturnType<typeof useAuthStore.getState>, 'signIn' | 'signUp' | 'requestPasswordReset' | 'signInWithGoogle' | 'signInWithDiscord'>

/** Shared access flow. A preview can inject local services without replacing the account store. */
export function useAuthFlow({ onClose, initialMode = 'signin', services }: {
  onClose: () => void
  initialMode?: AuthMode
  services?: AuthServices
}) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [username, setUsername] = useState('')
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null)
  const [signedUp, setSignedUp] = useState(false), [resetSent, setResetSent] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null), [turnstileKey, setTurnstileKey] = useState(0)
  const [accepted, setAccepted] = useState<Partial<Record<LegalDoc, boolean>>>({})
  const request = useRef(0), submitting = useRef(false)
  useEffect(() => () => { request.current++; submitting.current = false }, [])
  const legalOk = mode !== 'signup' || LEGAL_DOCS.every(doc => accepted[doc])

  function refreshChallenge() { setCaptchaToken(null); setTurnstileKey(k => k + 1) }
  function switchMode(next: AuthMode) {
    request.current++; submitting.current = false
    setMode(next); setBusy(false); setError(null); setPassword(''); setSignedUp(false); setResetSent(false)
    refreshChallenge()
  }
  function close() {
    switchMode(initialMode); setEmail(''); setUsername(''); setAccepted({}); onClose()
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (submitting.current || !captchaToken || !legalOk) return
    const normalizedUsername = username.trim().toLowerCase()
    if (mode === 'signup' && !USERNAME_RE.test(normalizedUsername)) { setError(t('auth_username_invalid')); return }
    if (mode === 'signup' && passwordGaps(password).length) { setError(t('auth_password_weak')); return }
    if (mode === 'signin' && password.length < PASSWORD_MIN_LENGTH) { setError(t('auth_password_hint', { count: PASSWORD_MIN_LENGTH })); return }
    const mine = ++request.current
    submitting.current = true; setBusy(true); setError(null)
    try {
      const api = services ?? useAuthStore.getState()
      const result = mode === 'forgot' ? await api.requestPasswordReset(email.trim(), captchaToken)
        : mode === 'signup' ? await api.signUp(email.trim(), password, normalizedUsername, captchaToken)
        : await api.signIn(email.trim(), password, captchaToken)
      if (mine !== request.current) return
      if (result.error) {
        setError(result.error === 'invalid_username' ? t('auth_username_invalid') : result.error === 'username_taken' ? t('auth_username_taken') : result.error === 'weak_password' ? t('auth_password_weak') : result.error)
        refreshChallenge(); return
      }
      setPassword('')
      if (mode === 'signup') { setSignedUp(true); return }
      if (mode === 'forgot') { setResetSent(true); return }
      close()
    } catch {
      if (mine === request.current) { setError(t('auth_connection_error')); refreshChallenge() }
    } finally {
      if (mine === request.current) { submitting.current = false; setBusy(false) }
    }
  }
  /** Hands off to the provider's page. On success the browser leaves, so the form stays busy until then. */
  async function oauth(signInWith: () => Promise<{ error: string | null }>) {
    if (submitting.current) return
    const mine = ++request.current
    submitting.current = true; setBusy(true); setError(null)
    try {
      const { error: err } = await signInWith()
      if (mine !== request.current || !err) return
      setError(err)
    } catch {
      if (mine !== request.current) return
      setError(t('auth_connection_error'))
    }
    submitting.current = false; setBusy(false)
  }
  const google = () => oauth(() => (services ?? useAuthStore.getState()).signInWithGoogle())
  const discord = () => oauth(() => (services ?? useAuthStore.getState()).signInWithDiscord())
  return { mode, email, setEmail, password, setPassword, username, setUsername, busy, error, signedUp, resetSent, captchaToken, setCaptchaToken, turnstileKey, accepted, setAccepted, legalOk, switchMode, close, submit, google, discord }
}
