import type { TFunction } from 'i18next'

/** Stable error codes the account store returns instead of Supabase's own
 * (English, server-worded) text, so the UI can always show a translated line. */
export type AuthErrorCode =
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'user_already_exists'
  | 'weak_password'
  | 'same_password'
  | 'invalid_email'
  | 'rate_limited'
  | 'captcha_failed'
  | 'signup_disabled'
  | 'provider_disabled'
  | 'network_error'
  | 'not_signed_in'
  | 'auth_failed'

type SupabaseLikeError = { code?: string | null; message?: string | null; status?: number | null; name?: string | null }

const BY_CODE: Record<string, AuthErrorCode> = {
  invalid_credentials: 'invalid_credentials',
  email_not_confirmed: 'email_not_confirmed',
  user_already_exists: 'user_already_exists',
  email_exists: 'user_already_exists',
  weak_password: 'weak_password',
  same_password: 'same_password',
  email_address_invalid: 'invalid_email',
  over_email_send_rate_limit: 'rate_limited',
  over_request_rate_limit: 'rate_limited',
  over_sms_send_rate_limit: 'rate_limited',
  captcha_failed: 'captcha_failed',
  signup_disabled: 'signup_disabled',
  email_provider_disabled: 'signup_disabled',
  provider_disabled: 'provider_disabled',
  session_not_found: 'not_signed_in',
  session_expired: 'not_signed_in',
  no_authorization: 'not_signed_in',
}

// Older GoTrue versions and fetch failures carry no code, only these messages.
const BY_MESSAGE: [RegExp, AuthErrorCode][] = [
  [/invalid login credentials/i, 'invalid_credentials'],
  [/email not confirmed/i, 'email_not_confirmed'],
  [/already (registered|been registered|exists)/i, 'user_already_exists'],
  [/password should (be|contain)|weak password/i, 'weak_password'],
  [/should be different from the old password|new password should be different/i, 'same_password'],
  [/rate limit|too many requests|for security purposes, you can only request/i, 'rate_limited'],
  [/captcha/i, 'captcha_failed'],
  [/signups? not allowed|signup.*disabled/i, 'signup_disabled'],
  [/provider is not enabled|unsupported provider/i, 'provider_disabled'],
  [/invalid.*email|email.*invalid|unable to validate email/i, 'invalid_email'],
  [/failed to fetch|networkerror|network request failed|load failed|fetch failed/i, 'network_error'],
  [/not signed in|auth session missing/i, 'not_signed_in'],
]

/** Maps a Supabase auth error to a stable code: its `code` first, then its message. */
export function authErrorCode(error: SupabaseLikeError | null | undefined): AuthErrorCode | null {
  if (!error) return null
  const byCode = error.code ? BY_CODE[error.code] : undefined
  if (byCode) return byCode
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) return 'network_error'
  if (error.status === 429) return 'rate_limited'
  const message = error.message ?? ''
  return BY_MESSAGE.find(([re]) => re.test(message))?.[1] ?? 'auth_failed'
}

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
