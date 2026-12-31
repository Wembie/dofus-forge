import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { BuildRow } from '@/features/builds/publicBuilds.ts'
import type { AppItem } from '../loaders.ts'

// These pages load their community builds in the browser, so the list is the
// current one: their prerendered data only holds counts.
const helmet = (JSON.parse(readFileSync('public/data/en/equipment.json', 'utf8')) as AppItem[]).find(i => i.name === 'Gobball Headgear')!
const BUILD = {
  id: '11111111-2222-4333-8444-555555555555', name: 'Sample build', class_slug: 'cra', gender: 'male', level: 200,
  avg_rating: 5, like_count: 3, profiles: { username: 'sampleplayer', display_name: 'Sample player', avatar_url: null },
  snapshot: { v: 1, e: [helmet.ankama_id] },
} as unknown as BuildRow
const fetchPublicBuilds = vi.hoisted(() => vi.fn())
vi.mock('@/features/builds/publicBuilds.ts', async original => ({
  ...await original<typeof import('@/features/builds/publicBuilds.ts')>(),
  fetchPublicBuilds, fetchTags: async () => [], fetchCommunityStats: async () => ({ data: null, error: 'offline' }),
}))
fetchPublicBuilds.mockResolvedValue({ data: [BUILD], error: null, count: 1 })

const expectNoBuild = (data: unknown) => {
  const text = JSON.stringify(data)
  for (const value of [BUILD.id, BUILD.name, 'sampleplayer', 'Sample player']) expect(text).not.toContain(value)
}

describe('prerendered community content', () => {
  it('a set page only counts its builds', async () => {
    const { loadSetPage } = await import('../setPages.server.ts')
    const page = await loadSetPage('en', 'gobball-set')
    expect(page!.buildCount).toBe(1)
    expectNoBuild(page)
  })

  it('a class guide only counts its builds, by element', async () => {
    const { loadClassBuildGuide } = await import('../setPages.server.ts')
    const guide = await loadClassBuildGuide('en', 'cra')
    expect(guide.buildCount).toBe(1)
    expect(Object.values(guide.buildElements).every(n => n === 1)).toBe(true)
    expectNoBuild(guide)
  })

  it('Explore lists none', async () => {
    const { loader } = await import('@/pages/ExplorePage.tsx')
    expectNoBuild(await loader())
  })
})
