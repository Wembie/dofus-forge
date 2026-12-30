// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import type { BuildRow } from '../api.ts'
import type { AppItem } from '@/data/loaders.ts'
import { useDataStore } from '@/store/dataStore.ts'

vi.mock('../BuildEquipmentPreview.tsx', () => ({ BuildEquipmentPreview: () => null }))
vi.mock('../BuildActivity.tsx', () => ({ BuildActivity: () => null }))
const snapshotStats = vi.hoisted(() => vi.fn((..._args: unknown[]) => null))
vi.mock('../snapshotStats.ts', () => ({ snapshotStats }))

const { BuildCard } = await import('../BuildCard.tsx')

const build = {
  id: 'b1', name: 'Iop', slug: null, class_slug: 'iop', gender: 'male', level: 200, visibility: 'public',
  like_count: 0, avg_rating: 0, rating_count: 0, view_count: 0, comment_count: 0, created_at: '2026-12-01', user_id: 'u1',
  fork_of: null, snapshot: {}, profiles: null, build_tags: [],
} as unknown as BuildRow

afterEach(() => { cleanup(); snapshotStats.mockClear() })

describe('BuildCard and a catalog that arrives later', () => {
  it('works out its stats once the catalog lands', async () => {
    useDataStore.setState({ equipment: null, sets: null })
    render(<MemoryRouter><BuildCard build={build} /></MemoryRouter>)
    expect(snapshotStats).toHaveBeenLastCalledWith(build.snapshot, null, null)

    const items = [{ ankama_id: 1 }] as unknown as AppItem[]
    act(() => { useDataStore.setState({ equipment: items, sets: [] }) })
    await waitFor(() => expect(snapshotStats).toHaveBeenLastCalledWith(build.snapshot, items, []))
  })
})
