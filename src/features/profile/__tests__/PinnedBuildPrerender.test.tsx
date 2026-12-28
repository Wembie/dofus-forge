// @vitest-environment node
// Prerendering runs without a browser: a pinned build on a prerendered
// profile (/u/<name>) once broke the production build with
// "location is not defined".
import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import type { BuildRow } from '@/features/builds/publicBuilds.ts'

vi.mock('@/features/builds/BuildEquipmentPreview.tsx', () => ({ BuildEquipmentPreview: () => null }))
vi.mock('@/features/builds/snapshotStats.ts', () => ({ snapshotStats: () => null }))

import { PinnedBuildFeature } from '../PinnedBuildFeature.tsx'
import { streamerLinkUrl } from '../streamerLink.ts'

describe('pinned build without a browser', () => {
  it('builds the streamer link from the site origin', () => {
    expect(typeof location).toBe('undefined')
    expect(streamerLinkUrl('wembie', 'es')).toBe('https://dofusforge.com/es/u/wembie/stuff')
  })

  it('renders on the server', () => {
    const build = {
      id: 'b9', name: 'Stream Cra', class_slug: 'cra', visibility: 'public', level: 200,
      created_at: '2026-12-01T00:00:00Z', avg_rating: 0, build_tags: [], snapshot: { c: 'cra', e: [] },
    } as unknown as BuildRow
    const html = renderToString(<MemoryRouter><PinnedBuildFeature build={build} username="wembie" isOwner onUnpinned={() => {}} /></MemoryRouter>)
    expect(html).toContain('Stream Cra')
  })
})
