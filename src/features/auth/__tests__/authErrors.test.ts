import { describe, it, expect } from 'vitest'
import type { TFunction } from 'i18next'
import { authErrorText } from '../authErrors.ts'
import { authErrorCode } from '../authErrorCode.ts'

const t = ((key: string) => key) as unknown as TFunction

describe('authErrorCode', () => {
  it('returns null when there is no error', () => {
    expect(authErrorCode(null)).toBeNull()
    expect(authErrorCode(undefined)).toBeNull()
  })

  it('prefers the Supabase error code', () => {
    expect(authErrorCode({ code: 'invalid_credentials', message: 'whatever' })).toBe('invalid_credentials')
    expect(authErrorCode({ code: 'email_not_confirmed', message: '' })).toBe('email_not_confirmed')
    expect(authErrorCode({ code: 'user_already_exists', message: '' })).toBe('user_already_exists')
    expect(authErrorCode({ code: 'email_exists', message: '' })).toBe('user_already_exists')
    expect(authErrorCode({ code: 'weak_password', message: 'Password should contain...' })).toBe('weak_password')
    expect(authErrorCode({ code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' })).toBe('rate_limited')
    expect(authErrorCode({ code: 'over_request_rate_limit', message: '' })).toBe('rate_limited')
    expect(authErrorCode({ code: 'captcha_failed', message: '' })).toBe('captcha_failed')
    expect(authErrorCode({ code: 'session_not_found', message: '' })).toBe('not_signed_in')
  })

  it('falls back to the message when there is no known code', () => {
    expect(authErrorCode({ message: 'Invalid login credentials' })).toBe('invalid_credentials')
    expect(authErrorCode({ message: 'Email not confirmed' })).toBe('email_not_confirmed')
    expect(authErrorCode({ message: 'User already registered' })).toBe('user_already_exists')
    expect(authErrorCode({ message: 'Password should be at least 8 characters.' })).toBe('weak_password')
    expect(authErrorCode({ message: 'For security purposes, you can only request this after 42 seconds.' })).toBe('rate_limited')
    expect(authErrorCode({ code: 'unexpected_failure', message: 'TypeError: Failed to fetch' })).toBe('network_error')
    expect(authErrorCode({ message: 'Auth session missing!' })).toBe('not_signed_in')
  })

  it('treats a retryable fetch failure and HTTP 429 by their status', () => {
    expect(authErrorCode({ name: 'AuthRetryableFetchError', message: '{}', status: 0 })).toBe('network_error')
    expect(authErrorCode({ message: 'slow down', status: 429 })).toBe('rate_limited')
  })

  it('uses a generic code for anything it does not recognise', () => {
    expect(authErrorCode({ message: 'Database error saving new user' })).toBe('auth_failed')
  })
})

describe('authErrorText', () => {
  it('translates every stable code the account store returns', () => {
    expect(authErrorText(t, 'invalid_credentials')).toBe('quickfix_auth_err_invalid_credentials')
    expect(authErrorText(t, 'weak_password')).toBe('auth_password_weak')
    expect(authErrorText(t, 'network_error')).toBe('auth_connection_error')
    expect(authErrorText(t, 'username_taken')).toBe('auth_username_taken')
    expect(authErrorText(t, 'not_signed_in')).toBe('quickfix_auth_err_not_signed_in')
    expect(authErrorText(t, 'auth_failed')).toBe('quickfix_auth_err_generic')
  })

  it('never shows raw server text', () => {
    expect(authErrorText(t, 'Invalid login credentials')).toBe('quickfix_auth_err_generic')
    expect(authErrorText(t, 'duplicate key value violates unique constraint')).toBe('quickfix_auth_err_generic')
  })
})
