import type { TFunction } from 'i18next'

export type { AuthErrorCode } from './authErrorCode.ts'

const KEYS: Record<string, string> = {
  invalid_credentials: 'quickfix_auth_err_invalid_credentials',
  email_not_confirmed: 'quickfix_auth_err_email_not_confirmed',
  user_already_exists: 'quickfix_auth_err_user_exists',
  weak_password: 'auth_password_weak',
  same_password: 'quickfix_auth_err_same_password',
  invalid_email: 'quickfix_auth_err_invalid_email',
  rate_limited: 'quickfix_auth_err_rate_limited',
  captcha_failed: 'quickfix_auth_err_captcha',
  signup_disabled: 'quickfix_auth_err_signup_disabled',
  provider_disabled: 'quickfix_auth_err_provider_disabled',
  network_error: 'auth_connection_error',
  not_signed_in: 'quickfix_auth_err_not_signed_in',
  invalid_username: 'auth_username_invalid',
  username_taken: 'auth_username_taken',
}

/** The translated line for any error the account store returns. Unknown text
 * (a raw server message) falls back to a generic line and is never shown. */
export function authErrorText(t: TFunction, error: string): string {
  return t(KEYS[error] ?? 'quickfix_auth_err_generic')
}
