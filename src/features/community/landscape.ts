import type { CSSProperties } from 'react'
import { PROFILE_BANNERS } from '@/features/account/profileBanners.ts'

/** One of the profile banner locations, picked at random for each visit. */
export function pickPodiumLandscape(random: () => number = Math.random): string {
  const index = Math.min(PROFILE_BANNERS.length - 1, Math.floor(random() * PROFILE_BANNERS.length))
  return PROFILE_BANNERS[index].url
}

export function landscapeStyle(url: string): CSSProperties {
  return { '--podium-landscape': `url('${url}')` } as CSSProperties
}
