import { VISUAL_REVISION } from '@/data/visual.ts'

/** A short link's code (supabase/migrations/20261228030000_short_links.sql). */
export const SHORT_CODE = /^[0-9A-Za-z]{8}$/

export type ShareFormat = 'link' | 'bbcode' | 'markdown'

export type ShareTextInput = {
  /** The build's short link (or its full page link when it has no code). */
  url: string
  /** The build's share card, versioned so forums show the current one. */
  image: string
  name: string
  classLabel: string
  levelLabel: string
  imageLabel: string
}

export function shortBuildUrl(origin: string, code: string): string {
  return `${origin}/b/${code}`
}

/**
 * The share card of a build, as the Worker serves it (src/worker/index.ts
 * rewriteBuildMeta): ?v= changes with every edit and visual revision, so
 * forums and chat apps that cache images by URL show the current card.
 */
export function buildCardUrl(origin: string, lang: string, id: string, updatedAt: string): string {
  return `${origin}/og/${lang.slice(0, 2)}/${id}.png?v=${Date.parse(updatedAt) || 0}-${VISUAL_REVISION}`
}

/**
 * A build name as plain text for a post: one line, and no web address of
 * its own, so the pasted text links only to our short link and card.
 */
export function plainName(name: string): string {
  return name
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ')
    .replace(/\b[a-z][a-z0-9+.-]*:\/\//gi, '')
    .replace(/\bwww\./gi, 'www ')
    .replace(/\s+/g, ' ')
    .trim()
}

// BBCode has no escape character: brackets in a name would open tags, so
// they become parentheses.
function bbcodeSafe(text: string): string {
  return plainName(text).replace(/\[/g, '(').replace(/\]/g, ')')
}

// Inline syntax in Markdown (Reddit, CommonMark) and Discord, plus @ so a
// name cannot ping @everyone. Line-start syntax cannot occur: every line
// starts with our own [.
function markdownSafe(text: string): string {
  return plainName(text).replace(/[\\`*_~[\]()<>#|!@]/g, '\\$&')
}

export function headline(input: Pick<ShareTextInput, 'name' | 'classLabel' | 'levelLabel'>, escape: (s: string) => string = plainName): string {
  return [input.name, `${input.classLabel} ${input.levelLabel}`].map(escape).filter(Boolean).join(' · ')
}

/** Forum post: the title in bold, then the card as an image linking to the build. */
export function bbcodeText(input: ShareTextInput): string {
  return `[b]${headline(input, bbcodeSafe)}[/b]\n[url=${input.url}][img]${input.image}[/img][/url]\n[url]${input.url}[/url]`
}

/** Reddit and Discord: the title as a link to the build, then the card. */
export function markdownText(input: ShareTextInput): string {
  return `[${headline(input, markdownSafe)}](${input.url})\n[${markdownSafe(input.imageLabel)}](${input.image})`
}

export function shareText(format: ShareFormat, input: ShareTextInput): string {
  if (format === 'bbcode') return bbcodeText(input)
  if (format === 'markdown') return markdownText(input)
  return input.url
}
