import { useCosmeticAssets, type CosmeticAsset, type LocalizedText } from './assets.ts'

export type FrameMode = 'auto' | 'none' | 'custom'
export type FrameSelection = { frameMode?: FrameMode; frameCosmeticId?: string | null }
export type FrameDefinition = { id: string; nameKey: string; name?: LocalizedText; assetPath: string; outset: number; threshold?: number; eventSlug?: string }

const BASE = import.meta.env.BASE_URL
export const COSMETIC_FRAMES: readonly FrameDefinition[] = [
  { id: 'frame_bronze', nameKey: 'streak_frame_bronze', assetPath: `${BASE}frames/v1/frame-bronze.svg`, outset: 10, threshold: 7 },
  { id: 'frame_silver', nameKey: 'streak_frame_silver', assetPath: `${BASE}frames/v1/frame-silver.svg`, outset: 10, threshold: 30 },
  { id: 'frame_gold', nameKey: 'streak_frame_gold', assetPath: `${BASE}frames/v1/frame-gold.svg`, outset: 10, threshold: 100 },
  { id: 'frame_ancestral', nameKey: 'streak_frame_molten', assetPath: `${BASE}frames/v1/frame-ancestral.svg`, outset: 10, threshold: 365 },
]
export function cosmeticFrames(items: readonly CosmeticAsset[] = useCosmeticAssets.getState().items): readonly FrameDefinition[] {
  const frames = new Map(COSMETIC_FRAMES.map(frame => [frame.id, frame]))
  for (const item of items) if (item.kind === 'frame') frames.set(item.id, { id: item.id, nameKey: frames.get(item.id)?.nameKey ?? '', name: item.name, assetPath: item.assetPath, outset: item.outset, threshold: item.threshold ?? undefined, eventSlug: item.unlockSource === 'event' ? 'event' : undefined })
  return [...frames.values()]
}
export function cosmeticFrameOf(id: string | null | undefined, items?: readonly CosmeticAsset[]): FrameDefinition | undefined {
  return cosmeticFrames(items).find(frame => frame.id === id)
}
