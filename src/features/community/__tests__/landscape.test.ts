import { describe, expect, it } from 'vitest'
import { PROFILE_BANNERS } from '@/features/account/profileBanners.ts'
import { landscapeStyle, pickPodiumLandscape } from '../landscape.ts'

describe('podium landscape', () => {
  it('picks any of the banner locations, edges included', () => {
    expect(pickPodiumLandscape(() => 0)).toBe(PROFILE_BANNERS[0].url)
    expect(pickPodiumLandscape(() => 0.999999)).toBe(PROFILE_BANNERS.at(-1)?.url)
    expect(pickPodiumLandscape(() => 1)).toBe(PROFILE_BANNERS.at(-1)?.url)
    const seen = new Set(Array.from({ length: PROFILE_BANNERS.length }, (_, i) => pickPodiumLandscape(() => (i + 0.5) / PROFILE_BANNERS.length)))
    expect(seen.size).toBe(PROFILE_BANNERS.length)
  })
  it('only ever returns a known location image', () => {
    const known = new Set(PROFILE_BANNERS.map(b => b.url))
    for (let i = 0; i < 50; i++) expect(known.has(pickPodiumLandscape())).toBe(true)
  })
  it('sets the CSS variable the stage reads', () => {
    expect(landscapeStyle('/banners/locations/v1/frigost.webp')).toEqual({ '--podium-landscape': "url('/banners/locations/v1/frigost.webp')" })
  })
})
