// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { AuthButton } from '../AuthButton.tsx'
import { requestSignIn, requestSignUp } from '../requestSignIn.ts'

vi.mock('../AuthModal.tsx', () => ({
  AuthModal: ({ open, initialMode }: { open: boolean; initialMode?: string }) =>
    open ? <div role="dialog">{initialMode}</div> : null,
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
})
