import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCosmeticAsset } from './assets.ts'
import { eventGroups, eventTitle, parseCosmeticEvents } from './api.ts'
import type { EventDraft } from './adminApi.ts'
import { appearanceRewards } from '@/features/profile/exclusiveRewards.ts'

const directory = 'docs/brand/event-cosmetics'
const collections = readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isDirectory() && existsSync(join(directory, entry.name, 'event.json'))).map(entry => ({
  name: entry.name,
  folder: join(directory, entry.name),
  ...JSON.parse(readFileSync(join(directory, entry.name, 'event.json'), 'utf8')) as { campaign: EventDraft; items: Record<string, unknown>[] },
}))

describe.each(collections)('published artwork collection $name', ({ campaign, items, folder }) => {
  it('can be consumed by the generic event, admin and appearance catalogs', () => {
    const parsedItems = items.map(parseCosmeticAsset)
    expect(parsedItems.every(Boolean)).toBe(true)
    expect(new Set(items.map(item => item.id)).size).toBe(items.length)
    const choices = campaign.groups.flatMap(group => group.items)
    expect(choices.sort()).toEqual(items.map(item => item.id).sort())
    expect(new Set(choices).size).toBe(items.length)
    for (const lang of ['es', 'en', 'fr', 'pt'] as const) {
      expect(campaign.title[lang]?.trim()).toBeTruthy()
      expect(campaign.description[lang]?.trim()).toBeTruthy()
      for (const group of campaign.groups) expect(group.title[lang]?.trim()).toBeTruthy()
      for (const item of parsedItems) expect(item?.name[lang]?.trim()).toBeTruthy()
    }
    const events = parseCosmeticEvents([{
      slug: campaign.slug, title_i18n: campaign.title, description_i18n: campaign.description,
      starts_at: campaign.starts_at, ends_at: campaign.ends_at, server_now: campaign.starts_at,
      state: 'active', popup_mode: campaign.popup_mode, claimed_at: null, choices: {},
      groups: campaign.groups.map(group => ({ ...group, title_i18n: group.title, bundles: group.bundles?.map(bundle => ({ ...bundle, title_i18n: bundle.title, description_i18n: bundle.description })) })),
      items: items.map(item => {
        const group = campaign.groups.find(group => group.items.includes(String(item.id)))!
        return { ...item, owned: false, group_slug: group.slug, selection_mode: group.mode === 'all' ? 'included' : 'choice' }
      }),
    }])
    expect(events).toHaveLength(1)
    expect(eventTitle(events[0], 'es')).toBe(campaign.title.es)
    expect(eventGroups(events[0]).map(group => group.mode)).toEqual(campaign.groups.map(group => group.mode))
    for (const item of parsedItems) if (item?.appearanceSlug) {
      expect(appearanceRewards(parsedItems.filter(item => item !== null)).find(reward => reward.slug === item.appearanceSlug)?.kinds).toContain(item.kind)
    }
  })

  it('ships each registered file and preserves its exact prompt, first generation and review', () => {
    const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as {
      artwork: { asset: string; sha256: string; prompt: string; generationNumber: number; visualReview: { nativeInspected: boolean; circularCropInspected: boolean; desktopCropInspected: boolean; mobileCropInspected: boolean } }[]
      frame?: { asset: string; sha256: string }
      assets?: { kind: string; asset: string; sha256: string; prompt?: string; generationAttempt?: number; anatomyReview?: { fullSizeInspected: boolean; circularCropInspected: boolean; wideCropInspected?: boolean; mobileCropInspected?: boolean } }[]
    }
    const artwork = manifest.artwork ?? manifest.assets!.filter(record => record.kind !== 'frame').map(record => ({ ...record, prompt: record.prompt!, generationNumber: record.generationAttempt!, visualReview: { nativeInspected: record.anatomyReview!.fullSizeInspected, circularCropInspected: record.anatomyReview!.circularCropInspected, desktopCropInspected: record.anatomyReview!.wideCropInspected ?? false, mobileCropInspected: record.anatomyReview!.mobileCropInspected ?? false } }))
    for (const item of items) {
      const file = `public${item.asset_path}`
      expect(existsSync(file), file).toBe(true)
      const record = item.kind === 'frame' ? manifest.assets?.find(record => record.kind === 'frame' && record.asset === file) ?? manifest.frame : artwork.find(record => record.asset === file)
      expect(record?.asset).toBe(file)
      expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(record?.sha256)
    }
    expect(new Set(artwork.map(record => record.sha256)).size).toBe(artwork.length)
    for (const record of artwork) {
      expect(record.prompt.length).toBeGreaterThan(400)
      expect(Number.isInteger(record.generationNumber) && record.generationNumber >= 1).toBe(true)
      expect(record.visualReview.nativeInspected).toBe(true)
      expect(record.visualReview.circularCropInspected || record.visualReview.desktopCropInspected && record.visualReview.mobileCropInspected).toBe(true)
    }
  })
})

describe('Choose your main promoted artwork', () => {
  it('registers twenty complete sets and serves the selected alternatives at the real event paths', () => {
    const collection = collections.find(collection => collection.name === 'choose-your-main')!
    const bundles = collection.campaign.groups.flatMap(group => group.bundles ?? [])
    expect(bundles).toHaveLength(20)
    expect(bundles.every(bundle => bundle.available && bundle.items.length === 3)).toBe(true)
    expect(collection.items).toHaveLength(60)
    const manifest = JSON.parse(readFileSync(join(collection.folder, 'manifest.json'), 'utf8')) as {
      assets: { kind: string; asset: string; sha256: string; generationAttempt?: number; promotedFrom?: string; userRequestedCorrection?: boolean; firstGenerationAsset?: string; firstGenerationSha256?: string }[]
    }
    for (const record of manifest.assets) {
      if (record.promotedFrom) expect(readFileSync(record.asset).equals(readFileSync(record.promotedFrom))).toBe(true)
      if ((record.generationAttempt ?? 1) > 1) expect(record.userRequestedCorrection).toBe(true)
      if (record.userRequestedCorrection) {
        expect(record.firstGenerationAsset).toBeTruthy()
        expect(createHash('sha256').update(readFileSync(record.firstGenerationAsset!)).digest('hex')).toBe(record.firstGenerationSha256)
      }
    }
    expect(manifest.assets.filter(record => record.kind === 'avatar' && record.promotedFrom)).toHaveLength(20)
    expect(manifest.assets.filter(record => record.kind === 'frame' && record.promotedFrom)).toHaveLength(20)
    const archive = JSON.parse(readFileSync(join(collection.folder, 'archive/before-v2-promotion/manifest.json'), 'utf8')) as {
      archivedReplacedAssets: { asset: string; sha256: string }[]
    }
    expect(archive.archivedReplacedAssets).toHaveLength(36)
    for (const record of archive.archivedReplacedAssets) {
      expect(createHash('sha256').update(readFileSync(record.asset)).digest('hex')).toBe(record.sha256)
    }
  })
})
