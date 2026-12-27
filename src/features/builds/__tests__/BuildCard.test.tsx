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

describe('BuildCard reading order', () => {
  const owned = () => ({ ...build(), profiles: { username: 'Wembie', display_name: null, avatar_url: null } }) as unknown as BuildRow

  it('puts the build name first, then the author, class and level', () => {
    const { container } = render(<MemoryRouter><BuildCard build={owned()} /></MemoryRouter>)
    const card = container.querySelector('article')!
    const heading = within(card).getByRole('heading', { level: 2, name: 'Uginak 3.8' })
    const text = card.textContent ?? ''
    expect(text.indexOf('Uginak 3.8')).toBe(0)
    expect(text.indexOf('Wembie')).toBeGreaterThan(0)
    expect(text.indexOf('level_short')).toBeGreaterThan(text.indexOf('Wembie'))
    expect(heading.compareDocumentPosition(within(card).getByRole('link', { name: 'lib_open_author' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('opens the build from the title link, which keeps the focus target id', () => {
    render(<MemoryRouter><BuildCard build={build()} /></MemoryRouter>)
    const link = screen.getByRole('link', { name: 'Uginak 3.8' })
    expect(link.id).toBe('card-b1')
    expect(link.getAttribute('href')).toMatch(/\/build\/b1$/)
  })

  it('keeps the preview link out of the tab order and the accessibility tree', () => {
    const { container } = render(<MemoryRouter><BuildCard build={build()} /></MemoryRouter>)
    const preview = container.querySelector('.explore-card-open')!
    expect(preview.getAttribute('tabindex')).toBe('-1')
    expect(preview.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getAllByRole('link').filter(a => a.getAttribute('href')?.endsWith('/build/b1'))).toHaveLength(1)
  })
})

describe('BuildCard language badge', () => {
  it('shows the build language with a spoken label', () => {
    const { container } = render(<MemoryRouter><BuildCard build={{ ...build(), language: 'pt' }} /></MemoryRouter>)
    expect(container.querySelector('.build-language')?.textContent).toBe('PTbuild_lang_badge_pt')
    expect(screen.getByText('build_lang_badge_pt').className).toBe('sr-only')
  })

  it('shows no badge when the language is unknown', () => {
    const { container } = render(<MemoryRouter><BuildCard build={{ ...build(), language: null }} /></MemoryRouter>)
    expect(container.querySelector('.build-language')).toBeNull()
  })
})
