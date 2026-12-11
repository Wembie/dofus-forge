import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye, EyeOff } from 'lucide-react'
import { PASSWORD_MIN_LENGTH } from './authRules.ts'
import { PasswordChecklist, PasswordMatch } from './PasswordChecklist.tsx'

// Apart from AccessParts: the root's ConsentGate imports that file on every page, and this field
// (with the policy checklist) is only needed once the sign-in or reset window opens.

/** Password field with show/hide, and optionally the live policy checklist or, for a confirmation, whether it matches. */
export function AccessPassword({ id, label, value, onChange, rules = false, matches, autoComplete = 'new-password', autoFocus }: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  rules?: boolean
  /** The password this field confirms. */
  matches?: string
  autoComplete?: string
  autoFocus?: boolean
}) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  return (
    <div className="access-field">
      <label htmlFor={id}>{label}</label>
      <div className="access-password">
        <input id={id} type={visible ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} autoComplete={autoComplete}
          autoFocus={autoFocus} required minLength={PASSWORD_MIN_LENGTH} aria-describedby={rules ? `${id}-rules` : matches !== undefined ? `${id}-match` : undefined} />
        <button type="button" aria-label={t(visible ? 'auth_password_hide' : 'auth_password_show')} aria-pressed={visible} onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {rules && <PasswordChecklist id={`${id}-rules`} password={value} />}
      {matches !== undefined && <PasswordMatch id={`${id}-match`} password={matches} confirm={value} />}
    </div>
  )
}
