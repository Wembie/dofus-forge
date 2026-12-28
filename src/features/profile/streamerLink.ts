import { langPathPrefix } from '@/i18n/langPath.ts'

/** The streamer link: /u/<name>/stuff, which the Worker sends to the pinned build. */
export function streamerLinkUrl(username: string, lang: string): string {
  return `${location.origin}${import.meta.env.BASE_URL}${langPathPrefix(lang)}u/${encodeURIComponent(username)}/stuff`
}
