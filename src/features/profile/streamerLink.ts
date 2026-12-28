import { langPathPrefix } from '@/i18n/langPath.ts'
import { SITE } from '@/seo/useSeoMeta.ts'

/** The streamer link: /u/<name>/stuff, which the Worker sends to the pinned build.
 * Prerendering has no `location`, so it falls back to the site's own origin. */
export function streamerLinkUrl(username: string, lang: string): string {
  const origin = typeof location === 'undefined' ? SITE : location.origin
  return `${origin}${import.meta.env.BASE_URL}${langPathPrefix(lang)}u/${encodeURIComponent(username)}/stuff`
}
