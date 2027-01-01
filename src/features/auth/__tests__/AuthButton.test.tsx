// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { AuthButton } from '../AuthButton.tsx'
import { requestAccessFor, requestSignIn, requestSignUp } from '../requestSignIn.ts'

vi.mock('../AuthModal.tsx', () => ({
  AuthModal: ({ open, initialMode, reason }: { open: boolean; initialMode?: string; reason?: string }) =>
    open ? <div role="dialog" data-reason={reason ?? ''}>{initialMode}</div> : null,
}))
vi.mock('../ResetPasswordModal.tsx', () => ({ ResetPasswordModal: () => null }))

afterEach(() => {
  cleanup()
  useAuthStore.setState({ session: null, loading: false })
})

function renderButton() {
  useAuthStore.setState({ session: null, loading: false })
  render(<MemoryRouter><AuthButton /></MemoryRouter>)
}

describe('AuthButton', () => {
  it('opens on "Create account" when asked to sign up', () => {
    renderButton()
    act(() => requestSignUp())
    expect(screen.getByRole('dialog').textContent).toBe('signup')
  })

  it('opens on "Sign in" from requestSignIn and from the header button', () => {
    renderButton()
    act(() => requestSignIn())
    expect(screen.getByRole('dialog').textContent).toBe('signin')
    cleanup()
    renderButton()
    act(() => requestSignUp())
    fireEvent.click(screen.getByRole('button', { name: /auth_signin_btn/ }))
    expect(screen.getByRole('dialog').textContent).toBe('signin')
  })

  it('stays closed after signing out when the session had arrived from another tab', () => {
    renderButton()
    act(() => requestSignUp())
    act(() => useAuthStore.setState({ session: { user: { id: 'me', email: 'me@example.com' } } as never }))
    act(() => useAuthStore.setState({ session: null }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says when an email link expired and opens the reset form from there', () => {
    const addToast = vi.spyOn(useToastStore.getState(), 'addToast')
    renderButton()
    act(() => useAuthStore.setState({ linkError: 'expired' }))
    expect(addToast).toHaveBeenCalledTimes(1)
    const [message, , options] = addToast.mock.calls[0]
    expect(message).toBe('auth_link_expired')
    expect(useAuthStore.getState().linkError).toBeNull()
    act(() => options!.action!.onRun())
    expect(screen.getByRole('dialog').textContent).toBe('forgot')
    addToast.mockRestore()
  })

  it('says when Google or Discord sent the player back without a session, with a way to try again', () => {
    const addToast = vi.spyOn(useToastStore.getState(), 'addToast')
    renderButton()
    act(() => useAuthStore.setState({ linkError: 'failed' }))
    const [message, , options] = addToast.mock.calls[0]
    expect(message).toBe('auth_link_failed')
    act(() => options!.action!.onRun())
    expect(screen.getByRole('dialog').textContent).toBe('signin')
    addToast.mockRestore()
  })

  it('passes the build reason through, and drops it for a plain sign in', () => {
    renderButton()
    act(() => requestAccessFor('publish'))
    expect(screen.getByRole('dialog').textContent).toBe('signin')
    expect(screen.getByRole('dialog').getAttribute('data-reason')).toBe('publish')
    act(() => requestAccessFor('save', 'signup'))
    expect(screen.getByRole('dialog').textContent).toBe('signup')
    expect(screen.getByRole('dialog').getAttribute('data-reason')).toBe('save')
    act(() => requestSignIn())
    expect(screen.getByRole('dialog').getAttribute('data-reason')).toBe('')
    act(() => requestAccessFor('publish'))
    fireEvent.click(screen.getByRole('button', { name: /auth_signin_btn/ }))
    expect(screen.getByRole('dialog').getAttribute('data-reason')).toBe('')
  })
})
