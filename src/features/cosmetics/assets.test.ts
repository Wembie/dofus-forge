import { afterEach, describe, expect, it } from 'vitest'
import { isLocalCosmeticPath, localizedText, parseCosmeticAsset, useCosmeticAssets } from './assets.ts'
import { cosmeticFrameOf } from './frames.ts'
import { appearanceRewards } from '@/features/profile/exclusiveRewards.ts'
afterEach(() => useCosmeticAssets.setState({ items: [] }))
describe('database cosmetic catalog', () => {
  it('resolves new registered frames with their own names and geometry', () => {
    const frame = parseCosmeticAsset({ id: 'new_community_frame', kind: 'frame', asset_path: '/frames/v1/community.webp', frame_outset: 7.5, name_i18n: { es: 'Marco de la comunidad' } })!
    useCosmeticAssets.setState({ items: [frame] })
    expect(cosmeticFrameOf(frame.id)).toMatchObject({ assetPath: '/frames/v1/community.webp', outset: 7.5, name: { es: 'Marco de la comunidad' } })
  })
  it('adds newly registered appearances only to their registered kinds', () => {
    const portrait = parseCosmeticAsset({ id: 'new_hero_avatar', kind: 'avatar', appearance_slug: 'new_hero', asset_path: '/avatars/exclusive/v1/new-hero.webp', name_i18n: { es: 'Una nueva heroína' } })!
    expect(appearanceRewards([portrait]).find(r => r.slug === 'new_hero')).toMatchObject({ kinds: ['avatar'], name: portrait.name })
  })
  it('allows local catalog paths while refusing URL injection and path traversal', () => {
    for (const path of ['https://example.invalid/frame.webp', '//example.invalid/image.webp', '/frames/v1/../bad.svg', '/frames/v1/ok.svg?external=1', '/frames/v1/a.svg#fragment']) expect(isLocalCosmeticPath('frame', null, path)).toBe(false)
    expect(isLocalCosmeticPath('avatar', 'another_hero', '/avatars/exclusive/v1/another-hero.webp')).toBe(true)
    expect(isLocalCosmeticPath('avatar', '../hero', '/avatars/exclusive/v1/../hero.webp')).toBe(false)
  })
  it('uses the current language, then English or Spanish for missing translations', () => {
    expect(localizedText({ es: 'Nombre', en: 'Name' }, 'fr-CA')).toBe('Name')
    expect(localizedText({ es: 'Nombre', fr: 'Nom' }, 'fr-CA')).toBe('Nom')
    expect(localizedText({ es: 'Nombre' }, 'pt')).toBe('Nombre')
  })
})
