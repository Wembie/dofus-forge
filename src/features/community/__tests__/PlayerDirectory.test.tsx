// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'

const listCommunityProfiles = vi.hoisted(() => vi.fn())
vi.mock('../api.ts', async original => ({ ...await original<typeof import('../api.ts')>(), listCommunityProfiles }))
const { PlayerDirectory } = await import('../PlayerDirectory.tsx')

afterEach(cleanup)
const players = (from: number, count: number) => Array.from({ length: count }, (_, i) => ({
  username: `player${from + i}`, avatarUrl: null, exclusiveAvatarSlug: null, frameMode: 'auto', frameCosmeticId: null,
  bestStreak: 0, streak: 0, publicBuilds: 1, likes: 0, joined: null, ranks: [],
}))

it('lists each player once when someone signs up between two pages, and still reaches the last page', async () => {
  // One sign-up after the first page pushes every later player down by one.
  listCommunityProfiles.mockImplementation(async (_sort: string, page: number) => ({
    total: page === 0 ? 50 : 51, players: page === 0 ? players(0, 24) : page === 1 ? players(23, 24) : players(47, 3),
  }))
  render(<MemoryRouter><PlayerDirectory prefix="" /></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: 'explore_load_more' }))
  await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(47))
  fireEvent.click(screen.getByRole('button', { name: 'explore_load_more' }))
  await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(50))
  expect(new Set(screen.getAllByRole('link').map(a => a.getAttribute('href'))).size).toBe(50)
  expect(screen.queryByRole('button', { name: 'explore_load_more' })).toBeNull()
})
