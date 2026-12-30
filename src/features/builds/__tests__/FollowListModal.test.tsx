// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'

const api = vi.hoisted(() => ({ fetchFollowers: vi.fn(), fetchFollowing: vi.fn() }))
vi.mock('../api.ts', async original => ({ ...await original<typeof import('../api.ts')>(), ...api }))

import { AccountAvatar, FollowListModal } from '../FollowListModal.tsx'
import { CLASS_AVATARS } from '@/features/account/classAvatars.ts'

const person = (id: string) => ({ id, username: `user_${id}`, display_name: null, avatar_url: null })
const show = (type: 'followers' | 'following' = 'followers') =>
  render(<MemoryRouter><FollowListModal userId="u1" type={type} onClose={() => {}} /></MemoryRouter>)

beforeEach(() => { api.fetchFollowers.mockReset(); api.fetchFollowing.mockReset() })
afterEach(cleanup)

describe('FollowListModal', () => {
  it('tells a failed request apart from an empty list, and retries', async () => {
    api.fetchFollowers.mockResolvedValueOnce({ data: [], hasMore: false, error: 'offline' })
      .mockResolvedValueOnce({ data: [person('a')], hasMore: false, error: null })
    show()
    expect(await screen.findByText('people_load_error')).toBeTruthy()
    expect(screen.queryByText('account_no_followers')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    expect(await screen.findByText('user_a')).toBeTruthy()
    expect(api.fetchFollowers).toHaveBeenNthCalledWith(2, 'u1', 0)
  })

  it('loads the list one page at a time', async () => {
    api.fetchFollowing.mockResolvedValueOnce({ data: [person('a'), person('b')], hasMore: true, error: null })
      .mockResolvedValueOnce({ data: [person('c')], hasMore: false, error: null })
    show('following')
    expect(await screen.findByText('user_b')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'explore_load_more' }))
    expect(await screen.findByText('user_c')).toBeTruthy()
    expect(screen.getByText('user_a')).toBeTruthy()
    expect(api.fetchFollowing).toHaveBeenLastCalledWith('u1', 1)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'explore_load_more' })).toBeNull())
  })

  it('keeps the loaded page when the next one fails, with a retry for it', async () => {
    api.fetchFollowers.mockResolvedValueOnce({ data: [person('a')], hasMore: true, error: null })
      .mockResolvedValueOnce({ data: [], hasMore: false, error: 'offline' })
      .mockResolvedValueOnce({ data: [person('b')], hasMore: false, error: null })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'explore_load_more' }))
    expect(await screen.findByText('people_load_error')).toBeTruthy()
    expect(screen.getByText('user_a')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    expect(await screen.findByText('user_b')).toBeTruthy()
    expect(api.fetchFollowers).toHaveBeenLastCalledWith('u1', 1)
  })
})

describe('AccountAvatar', () => {
  it('reserves its size and loads the picture lazily', () => {
    const { container } = render(<AccountAvatar username="tinta" url={CLASS_AVATARS[0].url} />)
    const img = container.querySelector('img')!
    expect(img.getAttribute('width')).toBe('70')
    expect(img.getAttribute('height')).toBe('70')
    expect(img.getAttribute('loading')).toBe('lazy')
    expect(img.getAttribute('decoding')).toBe('async')
  })
})
