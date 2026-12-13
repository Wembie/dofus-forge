import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { Modal } from '@/ui'
import { useAuthStore } from '@/store/authStore.ts'
import { isLegalPage, needsUsername, pendingLegalDocs, type LegalDoc } from './legal.ts'
import { USERNAME_PATTERN, USERNAME_RE } from './authRules.ts'
import { AccessLayout, AccessLegalChecks } from './AccessParts.tsx'

const noop = () => {}

/** Blocks a signed-in account until it has accepted the current Terms and
 * Privacy Policy: accounts created before the sign-up checkboxes existed,
 * and everyone after a document's version changes. An account made with
 * Google also chooses its public username here, since it skipped the form.
 * Browsing signed out is never blocked. */
export function ConsentGate() {
  const { t } = useTranslation()
  const session          = useAuthStore(s => s.session)
  const recovering       = useAuthStore(s => s.passwordRecovery)
  const acceptLegal      = useAuthStore(s => s.acceptLegal)
  const chooseUsername   = useAuthStore(s => s.chooseUsername)
  const signOut          = useAuthStore(s => s.signOut)
  const [checked, setChecked] = useState<Partial<Record<LegalDoc, boolean>>>({})
  const [username, setUsername] = useState('')
  const [busy, setBusy]       = useState(false)
  const [error, setError]     = useState<string | null>(null)
  const id = useId()
  const titleId = `${id}-title`

  const { pathname } = useLocation()
  const pending = pendingLegalDocs(session?.user)
  const askName = needsUsername(session?.user)
  const name = username.trim().toLowerCase()
  const open = (pending.length > 0 || askName) && !recovering && !isLegalPage(pathname)
  const ready = pending.every(doc => checked[doc]) && (!askName || USERNAME_RE.test(name))

  async function accept(e: React.FormEvent) {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    if (askName) {
      const { error: err } = await chooseUsername(name)
      if (err) {
        setBusy(false)
        setError(err === 'username_taken' ? t('auth_username_taken') : err === 'invalid_username' ? t('auth_username_invalid') : err)
        return
      }
    }
    const { error: err } = pending.length ? await acceptLegal(pending) : { error: null }
    setBusy(false)
    if (err) { setError(err); return }
    setChecked({})
    setUsername('')
  }

  return (
    <Modal open={open} onClose={noop} size="4xl" labelledBy={titleId} className="auth-dialog">
      <AccessLayout>
        <h2 id={titleId}>{t(askName ? 'consent_gate_welcome_title' : 'consent_gate_title')}</h2>
        <form className="access-form" onSubmit={accept} aria-busy={busy}>
          <p className="access-intro">{t(askName ? 'consent_gate_welcome_body' : 'consent_gate_body')}</p>
          {askName && (
            <div className="access-field">
              <label htmlFor={`${id}-username`}>{t('auth_username')}</label>
              <input id={`${id}-username`} required minLength={3} maxLength={30} pattern={USERNAME_PATTERN} autoComplete="username"
                autoCapitalize="none" spellCheck={false} value={username} onChange={e => setUsername(e.target.value)}
                aria-describedby={`${id}-username-hint`} />
              <small id={`${id}-username-hint`}>{t('auth_username_hint')}</small>
            </div>
          )}
          {pending.length > 0 && (
            <>
              <AccessLegalChecks docs={pending} accepted={checked} onChange={(doc, value) => setChecked(c => ({ ...c, [doc]: value }))} />
              <p className="access-hint">{t('auth_consent_note')}</p>
            </>
          )}
          {error && <p className="access-error" role="alert">{error}</p>}
          <button type="submit" className="site-primary access-submit" disabled={busy || !ready}>
            {t(busy ? 'auth_loading' : 'consent_gate_accept')}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          <button type="button" className="access-text-button" onClick={() => signOut()}>{t('auth_signout')}</button>
          <p className="access-hint">{t('consent_gate_decline')}</p>
        </form>
      </AccessLayout>
    </Modal>
  )
}
