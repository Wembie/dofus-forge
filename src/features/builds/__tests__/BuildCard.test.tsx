// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import type { BuildRow } from '../api.ts'

vi.mock('../BuildEquipmentPreview.tsx', () => ({ BuildEquipmentPreview: () => null }))
vi.mock('../BuildActivity.tsx', () => ({ BuildActivity: () => null }))
vi.mock('../snapshotStats.ts', () => ({ snapshotStats: () => null }))

const { BuildCard } = await import('../BuildCard.tsx')

const TAGS = ['pvp', 'koliseo', 'fire', 'crit', 'tank'].map((name, i) => ({ tags: { id: i + 1, name, category: 'playstyle' } }))
const build = (tags = TAGS) => ({
  id: 'b1', name: 'Uginak 3.8', slug: null, class_slug: 'ouginak', gender: 'male', level: 200, visibility: 'public',
  like_count: 0, avg_rating: 0, rating_count: 0, view_count: 0, comment_count: 0, created_at: '2026-12-01', user_id: 'u1',
  fork_of: null, snapshot: {}, profiles: null, build_tags: tags,
}) as unknown as BuildRow

afterEach(cleanup)

describe('BuildCard tags', () => {
  it('shows every tag the build carries, not just the first three', () => {
    render(<MemoryRouter><BuildCard build={build()} /></MemoryRouter>)
    const group = screen.getByRole('group', { name: 'publish_tags_label' })
    expect(within(group).getAllByText(/^tag_/).map(el => el.textContent)).toEqual(['tag_pvp', 'tag_koliseo', 'tag_fire', 'tag_crit', 'tag_tank'])
  })

  it('makes each tag a filter when the list is filterable', () => {
    const onTag = vi.fn()
    render(<MemoryRouter><BuildCard build={build()} onTag={onTag} activeTag="tank" /></MemoryRouter>)
    const tank = screen.getByRole('button', { name: 'tag_tank' })
    expect(tank.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(tank)
    expect(onTag).toHaveBeenCalledWith('tank')
  })

  it('leaves the tag row out when the build has none', () => {
    render(<MemoryRouter><BuildCard build={build([])} /></MemoryRouter>)
    expect(screen.queryByRole('group', { name: 'publish_tags_label' })).toBeNull()
  })
})
