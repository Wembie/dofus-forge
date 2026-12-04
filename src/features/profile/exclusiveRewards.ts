import { EXCLUSIVE_SLUGS, exclusiveAssetPaths, type ExclusiveSlug, type AppearanceSlug } from './exclusiveAppearance.ts'
import { useCosmeticAssets, type CosmeticAsset, type LocalizedText } from '@/features/cosmetics/assets.ts'
export { effectiveAvatarUrl, effectiveBannerUrl } from './exclusiveAppearance.ts'

// Display catalog mirrors exclusive_rewards; entitlement remains server-owned.
export const EXCLUSIVE_CHAPTERS = [
  { id: 'first_steps', nameKey: 'streak_chapter_first_steps' },
  { id: 'feats', nameKey: 'streak_chapter_feats' },
  { id: 'legends', nameKey: 'streak_chapter_legends' },
] as const
export type ExclusiveChapter = (typeof EXCLUSIVE_CHAPTERS)[number]['id']

export type AppearanceReward = {
  slug:       AppearanceSlug
  threshold?: number
  eventSlug?: string
  nameKey:    string
  name?: LocalizedText
  kinds?: ('avatar' | 'banner')[]
  avatarPath: string
  bannerPath: string
}
export type ExclusiveReward = AppearanceReward & {
  slug: ExclusiveSlug
  threshold: number
  chapter:    ExclusiveChapter
  family?:    'bakara'
  nameKey:    string
  avatarPath: string
  bannerPath: string
}

const details: Record<ExclusiveSlug, Pick<ExclusiveReward, 'threshold' | 'chapter' | 'family'>> = {
  kerubim: { threshold: 7, chapter: 'first_steps' },
  joris: { threshold: 14, chapter: 'first_steps' },
  atcham: { threshold: 21, chapter: 'first_steps' },
  julith: { threshold: 30, chapter: 'first_steps' },
  bakara: { threshold: 45, chapter: 'feats', family: 'bakara' },
  jahash: { threshold: 60, chapter: 'feats' },
  otomai: { threshold: 90, chapter: 'feats' },
  bakara_tipsy: { threshold: 90, chapter: 'feats', family: 'bakara' },
  goultard: { threshold: 100, chapter: 'feats' },
  bakara_drunk_book: { threshold: 120, chapter: 'legends', family: 'bakara' },
  dathura: { threshold: 150, chapter: 'legends' },
  bakara_drunk_lecture: { threshold: 180, chapter: 'legends', family: 'bakara' },
  djaul: { threshold: 200, chapter: 'legends' },
  bakara_drunk_toast: { threshold: 240, chapter: 'legends', family: 'bakara' },
  jiva: { threshold: 270, chapter: 'legends' },
  ogrest: { threshold: 365, chapter: 'legends' },
}

export const EXCLUSIVE_REWARDS: readonly ExclusiveReward[] = EXCLUSIVE_SLUGS.map(slug => ({
  slug, ...details[slug], nameKey: `exclusive_${slug}_name`, ...exclusiveAssetPaths(slug),
}))

export function appearanceRewards(items: readonly CosmeticAsset[] = useCosmeticAssets.getState().items): readonly AppearanceReward[] {
  const rewards = new Map<string, AppearanceReward>(EXCLUSIVE_REWARDS.map(r => [r.slug, r]))
  for (const item of items) if (item.appearanceSlug && item.kind !== 'frame') {
    const existing = rewards.get(item.appearanceSlug)
    rewards.set(item.appearanceSlug, { ...existing, slug: item.appearanceSlug, nameKey: existing?.nameKey ?? '', name: item.name,
      kinds: [...new Set([...(existing?.kinds ?? []), item.kind])], ...exclusiveAssetPaths(item.appearanceSlug),
      threshold: item.threshold ?? undefined, eventSlug: item.unlockSource === 'event' ? 'event' : undefined })
  }
  return [...rewards.values()]
}

export function exclusiveRewardOf(slug: string | null | undefined): AppearanceReward | undefined {
  return slug ? appearanceRewards().find(reward => reward.slug === slug) : undefined
}

export function nextExclusiveRewards(best: number): readonly ExclusiveReward[] {
  const next = EXCLUSIVE_REWARDS.find(r => r.threshold > best)
  return next ? EXCLUSIVE_REWARDS.filter(r => r.threshold === next.threshold) : []
}
