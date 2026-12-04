const BASE = import.meta.env.BASE_URL

export const EXCLUSIVE_SLUGS = [
  'kerubim', 'joris', 'atcham', 'julith', 'bakara', 'jahash', 'otomai',
  'bakara_tipsy', 'goultard', 'bakara_drunk_book', 'dathura',
  'bakara_drunk_lecture', 'djaul', 'bakara_drunk_toast', 'jiva', 'ogrest',
] as const

export type ExclusiveSlug = (typeof EXCLUSIVE_SLUGS)[number]
export type AppearanceSlug = string

export function exclusiveAssetPaths(slug: AppearanceSlug) {
  const file = slug.replace(/_/g, '-')
  return { avatarPath: `${BASE}avatars/exclusive/v1/${file}.webp`, bannerPath: `${BASE}banners/exclusive/v1/${file}.webp` }
}

export function isExclusiveAvatarUrl(url: string): boolean {
  return url.startsWith(BASE) && /^avatars\/exclusive\/v1\/[a-z][a-z0-9-]{0,59}\.webp$/.test(url.slice(BASE.length))
}

export function isExclusiveBannerUrl(url: string): boolean {
  return url.startsWith(BASE) && /^banners\/exclusive\/v1\/[a-z][a-z0-9-]{0,59}\.webp$/.test(url.slice(BASE.length))
}

function knownReward(slug: string | null | undefined) {
  return slug && /^[a-z][a-z0-9_]{0,59}$/.test(slug) ? exclusiveAssetPaths(slug) : undefined
}

export function effectiveAvatarUrl(avatarUrl: string | null, slug: string | null | undefined): string | null {
  return knownReward(slug)?.avatarPath ?? avatarUrl
}

export function effectiveBannerUrl(bannerUrl: string | null, slug: string | null | undefined): string | null {
  return knownReward(slug)?.bannerPath ?? bannerUrl
}

export function resolveProfileAvatar<T extends { avatar_url: string | null; exclusive_avatar_slug?: string | null }>(profile: T): T {
  return { ...profile, avatar_url: effectiveAvatarUrl(profile.avatar_url, profile.exclusive_avatar_slug) }
}
