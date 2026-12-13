// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { Session } from '@supabase/supabase-js'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { LEGAL_DOCS, legalAcceptance } from '../legal.ts'
import { ConsentGate } from '../ConsentGate.tsx'

const original = useAuthStore.getState()
afterEach(() => { cleanup(); useAuthStore.setState(original) })

function signedIn(meta: Record<string, unknown>, app: Record<string, unknown>) {
  const chooseUsername = vi.fn().mockResolvedValue({ error: null })
  const acceptLegal = vi.fn().mockResolvedValue({ error: null })
  useAuthStore.setState({
    session: { user: { id: 'u1', user_metadata: meta, app_metadata: app } } as unknown as Session,
    passwordRecovery: false, chooseUsername, acceptLegal,
  })
  render(<MemoryRouter><ConsentGate /></MemoryRouter>)
  return { chooseUsername, acceptLegal }
}

const google = { provider: 'google', providers: ['google'] }

describe('ConsentGate', () => {
  it('asks a new Google account for its username and the documents, then saves both', async () => {
    const { chooseUsername, acceptLegal } = signedIn({ full_name: 'Jane' }, google)
    expect(screen.getByRole('heading', { name: 'consent_gate_welcome_title' })).toBeTruthy()
    const accept = screen.getByRole('button', { name: /consent_gate_accept/ }) as HTMLButtonElement
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    expect(accept.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('auth_username'), { target: { value: 'brasa' } })
    expect(accept.disabled).toBe(false)
    fireEvent.click(accept)
    await waitFor(() => expect(acceptLegal).toHaveBeenCalledWith(LEGAL_DOCS))
    expect(chooseUsername).toHaveBeenCalledWith('brasa')
  })

  it('keeps the window open and says so when the name is taken', async () => {
    const { chooseUsername, acceptLegal } = signedIn(legalAcceptance(LEGAL_DOCS), google)
    chooseUsername.mockResolvedValueOnce({ error: 'username_taken' })
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    fireEvent.change(screen.getByLabelText('auth_username'), { target: { value: 'taken' } })
    fireEvent.click(screen.getByRole('button', { name: /consent_gate_accept/ }))
    expect((await screen.findByRole('alert')).textContent).toBe('auth_username_taken')
    expect(acceptLegal).not.toHaveBeenCalled()
  })

  it('never asks an email account for a username', () => {
    signedIn({ username: 'old' }, { provider: 'email', providers: ['email'] })
    expect(screen.getByRole('heading', { name: 'consent_gate_title' })).toBeTruthy()
    expect(screen.queryByLabelText('auth_username')).toBeNull()
  })

  it('stays closed once a Google account has its name and the current documents', () => {
    signedIn({ username: 'brasa', ...legalAcceptance(LEGAL_DOCS) }, google)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
