import { create } from 'zustand'
export type LocalizedText = Partial<Record<'es' | 'en' | 'fr' | 'pt', string>>
export type CosmeticAsset = {
  id: string; kind: 'avatar' | 'banner' | 'frame'; appearanceSlug: string | null; assetPath: string
  name: LocalizedText; unlockSource: 'streak' | 'event'; threshold: number | null; outset: number
}
export function localizedText(text: LocalizedText | undefined, language: string): string {
  return text?.[language.slice(0, 2) as keyof LocalizedText]?.trim() || text?.en?.trim() || text?.es?.trim() || ''
}
export function parseLocalizedText(raw: unknown): LocalizedText {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(['es', 'en', 'fr', 'pt'].flatMap(lang => {
    const value = (raw as Record<string, unknown>)[lang]
    return typeof value === 'string' ? [[lang, value.slice(0, 2000)]] : []
  }))
}
export function isLocalCosmeticPath(kind: string, slug: unknown, path: unknown): path is string {
  if (typeof path !== 'string') return false
  if (kind === 'frame') return /^\/frames\/v1\/[a-z][a-z0-9-]*\.(svg|png|webp)$/.test(path)
  return (kind === 'avatar' || kind === 'banner') && typeof slug === 'string' && /^[a-z][a-z0-9_]{0,59}$/.test(slug)
    && path === `/${kind}s/exclusive/v1/${slug.replace(/_/g, '-')}.webp`
}
export function parseCosmeticAsset(raw: unknown): CosmeticAsset | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || !/^[a-z][a-z0-9_]{0,79}$/.test(r.id) || typeof r.kind !== 'string' || !isLocalCosmeticPath(r.kind, r.appearance_slug, r.asset_path)) return null
  return { id: r.id, kind: r.kind as CosmeticAsset['kind'], appearanceSlug: typeof r.appearance_slug === 'string' ? r.appearance_slug : null,
    assetPath: import.meta.env.BASE_URL + r.asset_path.slice(1), name: parseLocalizedText(r.name_i18n), unlockSource: r.unlock_source === 'streak' ? 'streak' : 'event',
    threshold: typeof r.threshold === 'number' && r.threshold > 0 ? r.threshold : null, outset: typeof r.frame_outset === 'number' && r.frame_outset >= 0 && r.frame_outset <= 25 ? r.frame_outset : 10 }
}
export const useCosmeticAssets = create<{ items: CosmeticAsset[] }>(() => ({ items: [] }))
