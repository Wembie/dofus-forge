// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

const fetchIsFollowing = vi.hoisted(() => vi.fn())
vi.mock('../api.ts', () => ({ fetchIsFollowing }))

import { useIsFollowing } from '../useIsFollowing.ts'

beforeEach(() => fetchIsFollowing.mockReset())

describe('useIsFollowing', () => {
  it('checks again when the session arrives after the profile (page refresh)', async () => {
    fetchIsFollowing.mockResolvedValue({ following: true, error: null })
    const { result, rerender } = renderHook(({ viewer }) => useIsFollowing(viewer, 'profile-1'), { initialProps: { viewer: null as string | null } })
    expect(result.current[0]).toBeNull()
    expect(fetchIsFollowing).not.toHaveBeenCalled()
    rerender({ viewer: 'me' })
    await waitFor(() => expect(result.current[0]).toBe(true))
    expect(fetchIsFollowing).toHaveBeenCalledWith('me', 'profile-1')
  })

  it('never checks your own profile', () => {
    renderHook(() => useIsFollowing('me', 'me'))
    expect(fetchIsFollowing).not.toHaveBeenCalled()
  })

  it('ignores a late answer for a profile you already left', async () => {
    let resolveFirst: (v: unknown) => void = () => {}
    fetchIsFollowing.mockReturnValueOnce(new Promise(r => { resolveFirst = r })).mockResolvedValueOnce({ following: false, error: null })
    const { result, rerender } = renderHook(({ profile }) => useIsFollowing('me', profile), { initialProps: { profile: 'a' } })
    rerender({ profile: 'b' })
    resolveFirst({ following: true, error: null })
    await waitFor(() => expect(result.current[0]).toBe(false))
    await new Promise(r => setTimeout(r, 0))
    expect(result.current[0]).toBe(false)
  })

  it('is unknown (null) while the check is in flight, never a premature false', async () => {
    let resolve: (v: unknown) => void = () => {}
    fetchIsFollowing.mockReturnValueOnce(new Promise(r => { resolve = r }))
    const { result } = renderHook(() => useIsFollowing('me', 'profile-1'))
    expect(result.current[0]).toBeNull()
    resolve({ following: true, error: null })
    await waitFor(() => expect(result.current[0]).toBe(true))
  })

  it('stays unknown when the check fails and asks again until it is answered', async () => {
    vi.useFakeTimers()
    try {
      fetchIsFollowing.mockResolvedValueOnce({ following: false, error: 'offline' })
        .mockResolvedValueOnce({ following: false, error: 'offline' })
        .mockResolvedValue({ following: true, error: null })
      const { result, unmount } = renderHook(() => useIsFollowing('me', 'profile-1'))
      await act(async () => { await vi.advanceTimersByTimeAsync(2_000) })
      expect(fetchIsFollowing).toHaveBeenCalledTimes(2)
      expect(result.current[0]).toBeNull()
      await act(async () => { await vi.advanceTimersByTimeAsync(4_000) })
      expect(result.current[0]).toBe(true)
      unmount()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(fetchIsFollowing).toHaveBeenCalledTimes(3)
    } finally {
      vi.useRealTimers()
    }
  })
})
