// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore, type Profile } from '@/store/authStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { PinnedBuildControls } from '../PinnedBuildControls.tsx'
import type { BuildVisibility } from '@/features/builds/api.ts'

const updateProfile = vi.fn()
const profile = (pinned: string | null) => ({ id: 'u1', username: 'tinta', pinned_build_id: pinned }) as Profile

function show(visibility: BuildVisibility = 'public', pinned: string | null = null) {
  useAuthStore.setState({ profile: profile(pinned), updateProfile })
  return render(<MemoryRouter><PinnedBuildControls buildId="b1" visibility={visibility} /></MemoryRouter>)
}
const toasts = () => useToastStore.getState().toasts.map(t => t.message)

beforeEach(() => {
  updateProfile.mockReset()
  updateProfile.mockImplementation(async (edits: Partial<Profile>) => {
    useAuthStore.setState(s => ({ profile: s.profile ? { ...s.profile, ...edits } : s.profile }))
    return { error: null }
  })
  useToastStore.setState({ toasts: [] })
})
afterEach(() => {
  cleanup()
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true, writable: true })
})

describe('pinning a build to the profile', () => {
  it('pins the owner\'s public build, then offers to unpin it', async () => {
    show('public')
    fireEvent.click(screen.getByRole('button', { name: 'pin_pin' }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ pinned_build_id: 'b1' }))
    const unpin = await screen.findByRole('button', { name: 'pin_unpin' })
    expect(unpin.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('heading', { name: 'pin_title_on' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'pin_view_profile' }).getAttribute('href')).toBe('/es/u/tinta')
    expect(toasts()).toContain('pin_done')
  })

  it('unpins a pinned build', async () => {
    show('unlisted', 'b1')
    fireEvent.click(screen.getByRole('button', { name: 'pin_unpin' }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ pinned_build_id: null }))
    expect(await screen.findByRole('button', { name: 'pin_pin' })).toBeTruthy()
    expect(toasts()).toContain('pin_removed')
  })

  it('says pinning replaces another pinned build', () => {
    show('public', 'other')
    expect(screen.getByRole('button', { name: 'pin_replace' })).toBeTruthy()
    expect(screen.getByText('pin_replace_hint')).toBeTruthy()
  })

  it('warns that an unlisted build becomes reachable from the profile', () => {
    show('unlisted')
    expect(screen.getByText(/pin_unlisted_hint/)).toBeTruthy()
  })

  it('explains why a private build cannot be pinned, with no pin button', () => {
    show('private')
    expect(screen.getByText('pin_private_hint')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'pin_pin' })).toBeNull()
  })

  it('tells the owner when the server refuses the pin', async () => {
    updateProfile.mockResolvedValueOnce({ error: 'new row violates PINNED_BUILD_NOT_ALLOWED' })
    show('public')
    fireEvent.click(screen.getByRole('button', { name: 'pin_pin' }))
    await waitFor(() => expect(toasts()).toContain('pin_error_not_allowed'))
    expect(screen.getByRole('button', { name: 'pin_pin' })).toBeTruthy()
  })

  it('reports any other failure generically', async () => {
    updateProfile.mockResolvedValueOnce({ error: 'offline' })
    show('public')
    fireEvent.click(screen.getByRole('button', { name: 'pin_pin' }))
    await waitFor(() => expect(toasts()).toContain('pin_error'))
  })

  it('copies the streamer link in the page language', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true })
    show('private')
    expect(screen.getByText(`${location.host}/es/u/tinta/stuff`)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'pin_stream_copy' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${location.origin}/es/u/tinta/stuff`))
    expect(toasts()).toContain('pin_stream_copied')
  })

  it('renders nothing before the profile has loaded', () => {
    useAuthStore.setState({ profile: null })
    const { container } = render(<MemoryRouter><PinnedBuildControls buildId="b1" visibility="public" /></MemoryRouter>)
    expect(container.innerHTML).toBe('')
  })
})
