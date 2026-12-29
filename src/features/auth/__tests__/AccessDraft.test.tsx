// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { AuthModal } from '../AuthModal.tsx'

vi.mock('@/components/Turnstile.tsx', () => ({ Turnstile: () => null }))

const originalAuth = useAuthStore.getState()
const originalBuild = useBuildStore.getState()
const services = {
  signIn: vi.fn(), signUp: vi.fn(), requestPasswordReset: vi.fn(),
  signInWithGoogle: vi.fn().mockResolvedValue({ error: null }), signInWithDiscord: vi.fn().mockResolvedValue({ error: null }),
}

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState(services)
  useBuildStore.setState({ selectedClass: 'iop', buildName: 'Iop terre', level: 187 })
})
afterEach(() => {
  cleanup()
  useAuthStore.setState(originalAuth)
  useBuildStore.setState(originalBuild)
})

const draft = () => document.querySelector('.access-draft')

describe('AuthModal open build summary', () => {
  it('names the build above the form and says publishing needs the account', () => {
    render(<AuthModal open onClose={() => {}} reason="publish" />)
    const box = draft()
    expect(box?.textContent).toContain('Iop terre')
    expect(box?.textContent).toContain('level_short')
    expect(box?.textContent).toContain('auth_draft_publish')
    expect(box?.textContent).not.toContain('auth_draft_save')
    expect(document.querySelector('.access-form')?.getAttribute('aria-describedby')).toBe(box?.id)
    expect(document.querySelector('.access-build')).toBeNull()
  })

  it('says saving to the account needs it when opened from the Forge invite', () => {
    render(<AuthModal open onClose={() => {}} initialMode="signup" reason="save" />)
    expect(draft()?.textContent).toContain('auth_draft_save')
    expect(draft()?.textContent).not.toContain('auth_draft_publish')
  })

  it('falls back to the level line when the build has no name', () => {
    useBuildStore.setState({ buildName: '   ' })
    render(<AuthModal open onClose={() => {}} reason="publish" />)
    expect(draft()?.querySelector('b')).toBeTruthy()
    expect(draft()?.querySelector('span:not(.access-dot)')?.textContent).toBe('level_short')
  })

  it('shows nothing new without a build context', () => {
    render(<AuthModal open onClose={() => {}} />)
    expect(draft()).toBeNull()
    expect(document.querySelector('.access-form')?.hasAttribute('aria-describedby')).toBe(false)
    expect(document.querySelector('.access-build')).toBeTruthy()
    cleanup()
    useBuildStore.setState({ selectedClass: null })
    render(<AuthModal open onClose={() => {}} reason="publish" />)
    expect(draft()).toBeNull()
  })

  it('leaves it out of the reset link form', () => {
    render(<AuthModal open onClose={() => {}} reason="publish" />)
    fireEvent.click(screen.getByRole('button', { name: 'auth_forgot_password' }))
    expect(draft()).toBeNull()
  })

  it('keeps Google and Discord next to it', () => {
    render(<AuthModal open onClose={() => {}} reason="publish" />)
    expect(draft()).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'auth_google' }))
    expect(services.signInWithGoogle).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'auth_discord' })).toBeTruthy()
  })

  it('goes back to the same build without sending credentials', () => {
    const onClose = vi.fn()
    const before = useBuildStore.getState()
    render(<AuthModal open onClose={onClose} reason="save" />)
    fireEvent.change(screen.getByLabelText('auth_email'), { target: { value: 'player@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'auth_return' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    for (const fn of Object.values(services)) expect(fn).not.toHaveBeenCalled()
    const after = useBuildStore.getState()
    expect(after.selectedClass).toBe(before.selectedClass)
    expect(after.buildName).toBe(before.buildName)
    expect(after.level).toBe(before.level)
    expect(after.equipped).toBe(before.equipped)
  })
})
