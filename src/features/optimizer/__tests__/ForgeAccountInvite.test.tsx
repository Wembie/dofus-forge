// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Session } from '@supabase/supabase-js'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { SIGN_IN_EVENT } from '@/features/auth/requestSignIn.ts'
import { ForgeAccountInvite, INVITE_DISMISSED_KEY } from '../ForgeAccountInvite.tsx'

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  useAuthStore.setState({ session: null, loading: false })
  vi.unstubAllGlobals()
})

describe('ForgeAccountInvite', () => {
  it('stays hidden while the session check runs and for signed-in players', () => {
    useAuthStore.setState({ session: null, loading: true })
    const { container, rerender } = render(<ForgeAccountInvite onKeep={() => {}} />)
    expect(container.firstChild).toBeNull()
    useAuthStore.setState({ session: { user: { id: 'u1' } } as Session, loading: false })
    rerender(<ForgeAccountInvite onKeep={() => {}} />)
    expect(container.firstChild).toBeNull()
  })

  it('loads the result and opens the window on "Create account"', () => {
    useAuthStore.setState({ session: null, loading: false })
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { cb(0); return 0 })
    const onKeep = vi.fn()
    const opened: unknown[] = []
    const listen = (e: Event) => opened.push((e as CustomEvent).detail)
    window.addEventListener(SIGN_IN_EVENT, listen)
    render(<ForgeAccountInvite onKeep={onKeep} />)
    fireEvent.click(screen.getByRole('button', { name: 'fg_invite_cta' }))
    window.removeEventListener(SIGN_IN_EVENT, listen)
    expect(onKeep).toHaveBeenCalledTimes(1)
    expect(opened).toEqual([{ mode: 'signup', reason: 'save' }])
  })

  it('"Not now" hides it for the rest of the browser session', () => {
    useAuthStore.setState({ session: null, loading: false })
    const { container, unmount } = render(<ForgeAccountInvite onKeep={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'fg_invite_later' }))
    expect(container.firstChild).toBeNull()
    expect(sessionStorage.getItem(INVITE_DISMISSED_KEY)).toBe('1')
    unmount()
    const again = render(<ForgeAccountInvite onKeep={() => {}} />)
    expect(again.container.firstChild).toBeNull()
  })
})
