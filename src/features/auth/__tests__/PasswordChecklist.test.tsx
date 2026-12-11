// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import '@/test/i18n.ts'
import { PasswordChecklist } from '../PasswordChecklist.tsx'
import { PASSWORD_MIN_LENGTH, PASSWORD_SYMBOLS, passwordGaps } from '../authRules.ts'

afterEach(cleanup)

describe('password policy', () => {
  it('uses the exact symbol set Supabase Auth accepts', () => {
    expect(PASSWORD_SYMBOLS).toBe('!@#$%^&*()_+-=[]{};\'\\:"|<>?,./`~')
  })

  it('names only what is missing, in display order', () => {
    expect(passwordGaps('')).toEqual(['length', 'lower', 'upper', 'digit', 'symbol'])
    // The case that reached the server: letters and digits, no symbol
    expect(passwordGaps('Forge2026')).toEqual(['symbol'])
    expect(passwordGaps('a'.repeat(PASSWORD_MIN_LENGTH - 1))).toEqual(['length', 'upper', 'digit', 'symbol'])
    expect(passwordGaps('Forge2026!')).toEqual([])
  })

  it('counts only the policy symbols: accented letters and spaces are not symbols', () => {
    expect(passwordGaps('Añejo 2026')).toEqual(['symbol'])
    for (const c of PASSWORD_SYMBOLS) expect(passwordGaps(`Forge2026${c}`)).toEqual([])
  })
})

describe('PasswordChecklist', () => {
  function states() {
    return within(screen.getByRole('list', { name: 'auth_password_rules' })).getAllByRole('listitem').map(li => li.classList.contains('is-met'))
  }

  it('ticks each rule off as the password meets it', () => {
    const { rerender } = render(<PasswordChecklist id="rules" password="" />)
    expect(states()).toEqual([false, false, false, false, false])
    rerender(<PasswordChecklist id="rules" password="Forge2026" />)
    expect(states()).toEqual([true, true, true, true, false])
    expect(screen.getAllByText('auth_password_rule_missing')).toHaveLength(1)
    rerender(<PasswordChecklist id="rules" password="Forge2026!" />)
    expect(states()).toEqual([true, true, true, true, true])
  })
})
