// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { AuthModal } from '../AuthModal.tsx'

vi.mock('@/components/Turnstile.tsx', () => ({ Turnstile: () => null }))

const original = useAuthStore.getState()
afterEach(() => { cleanup(); useAuthStore.setState(original) })

describe('AuthModal Google button', () => {
  it('offers Google when signing in and signing up, and sends the player there', () => {
    const signInWithGoogle = vi.fn().mockResolvedValue({ error: null })
    useAuthStore.setState({ signInWithGoogle })
    render(<AuthModal open onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'auth_google' }))
    expect(signInWithGoogle).toHaveBeenCalledTimes(1)
    cleanup()
    render(<AuthModal open onClose={() => {}} initialMode="signup" />)
    expect(screen.getByRole('button', { name: 'auth_google' })).toBeTruthy()
  })

  it('leaves it out of the password reset form', () => {
    render(<AuthModal open onClose={() => {}} initialMode="forgot" />)
    expect(screen.queryByRole('button', { name: 'auth_google' })).toBeNull()
  })
})

describe('AuthModal Discord button', () => {
  it('offers Discord when signing in and signing up, and sends the player there', () => {
    const signInWithDiscord = vi.fn().mockResolvedValue({ error: null })
    useAuthStore.setState({ signInWithDiscord })
    render(<AuthModal open onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'auth_discord' }))
    expect(signInWithDiscord).toHaveBeenCalledTimes(1)
    cleanup()
    render(<AuthModal open onClose={() => {}} initialMode="signup" />)
    expect(screen.getByRole('button', { name: 'auth_discord' })).toBeTruthy()
  })

  it('leaves it out of the password reset form', () => {
    render(<AuthModal open onClose={() => {}} initialMode="forgot" />)
    expect(screen.queryByRole('button', { name: 'auth_discord' })).toBeNull()
  })
})
