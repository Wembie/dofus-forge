import { langPathPrefix } from '@/i18n/langPath.ts'
import { SITE } from '@/seo/useSeoMeta.ts'
import { useAuthStore } from '@/store/authStore.ts'

/** The server unpins a build that turns private or is deleted (clear_unpinnable_build
 * and the foreign key); this keeps the signed-in profile in step without a reload. */
export function forgetPinnedBuild(buildId: string) {
  const { profile } = useAuthStore.getState()
  if (profile?.pinned_build_id === buildId) useAuthStore.setState({ profile: { ...profile, pinned_build_id: null } })
}

/** The streamer link: /u/<name>/stuff, which the Worker sends to the pinned build.
 * Prerendering has no `location`, so it falls back to the site's own origin. */
export function streamerLinkUrl(username: string, lang: string): string {
  const origin = typeof location === 'undefined' ? SITE : location.origin
  return `${origin}${import.meta.env.BASE_URL}${langPathPrefix(lang)}u/${encodeURIComponent(username)}/stuff`
}
