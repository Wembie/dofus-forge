import { useTranslation } from 'react-i18next'
import { Check, Circle, X } from 'lucide-react'
import { PASSWORD_MIN_LENGTH, PASSWORD_RULES, passwordGaps } from './authRules.ts'
import './passwordChecklist.css'

/** Live list of the password policy: each rule ticks itself off as the user types. */
export function PasswordChecklist({ id, password }: { id: string; password: string }) {
  const { t } = useTranslation()
  const gaps = passwordGaps(password)
  return (
    <ul id={id} className="password-checklist" aria-label={t('auth_password_rules')}>
      {PASSWORD_RULES.map(rule => {
        const met = !gaps.includes(rule)
        return (
          <li key={rule} className={met ? 'is-met' : undefined}>
            {met ? <Check size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />}
            <span>{t(`auth_password_rule_${rule}`, { count: PASSWORD_MIN_LENGTH })}</span>
            <span className="sr-only">{t(met ? 'auth_password_rule_met' : 'auth_password_rule_missing')}</span>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Live check of the confirmation field: silent while it is empty or still a prefix of the
 * password (the user is typing), then says whether both match.
 */
export function PasswordMatch({ id, password, confirm }: { id: string; password: string; confirm: string }) {
  const { t } = useTranslation()
  const state = !confirm ? null : confirm === password ? 'match' : password.startsWith(confirm) ? null : 'mismatch'
  return (
    <p id={id} className={'password-match' + (state ? ` is-${state}` : '')} role="status">
      {state === 'match' && <><Check size={14} aria-hidden="true" />{t('auth_password_match')}</>}
      {state === 'mismatch' && <><X size={14} aria-hidden="true" />{t('auth_password_mismatch')}</>}
    </p>
  )
}
