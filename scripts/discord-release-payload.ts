// Builds the Discord webhook payload for a release: the player-facing English
// What's New notes (src/data/changelog.ts) and a link to read them on the
// site, never to the GitHub release. Runs on plain Node (24+ strips the types):
//   RELEASE_VERSION=0.4.66 node scripts/discord-release-payload.ts payload.json
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { ChangelogEntry } from '../src/data/changelog.ts'

export const SITE = 'https://dofusforge.com'
/** Discord's cap on an embed description. */
export const DESCRIPTION_LIMIT = 4096
export const LINK_TEXT = 'Read all the release notes on the site'
const EMBED_COLOR = 13148498

type Notes = { title?: string; notes: string[] }

/** The English home with What's New open at this version (BuilderPage reads ?changelog). */
export function releaseNotesUrl(version: string): string {
  return `${SITE}/?changelog=${encodeURIComponent(version)}`
}

export function releaseNotes(version: string, changelog: ChangelogEntry[]): Notes | null {
  const entry = changelog.find(e => e.version === version)
  return entry ? { title: entry.title, notes: entry.notes } : null
}

/**
 * Headline and one bullet per note, then the site link. Past the limit it
 * keeps whole lines, marks the cut with an ellipsis and still ends with the link.
 */
export function buildDescription(notes: Notes | null, url: string, limit = DESCRIPTION_LIMIT): string {
  const suffix = `\n\n[${LINK_TEXT}](${url})`
  const lines: string[] = []
  if (notes?.title) lines.push(`**${oneLine(notes.title)}**`, '')
  for (const note of notes?.notes ?? []) lines.push(`- ${oneLine(note)}`)
  if (lines.length === 0) lines.push('A new version of Dofus Forge is out.')

  const full = lines.join('\n')
  if (full.length + suffix.length <= limit) return full + suffix

  const cut = '\n…'
  const room = limit - suffix.length - cut.length
  let body = ''
  for (const line of lines) {
    const next = body ? `${body}\n${line}` : line
    if (next.length > room) break
    body = next
  }
  if (!body) body = lines[0].slice(0, room)
  return body.trimEnd() + cut + suffix
}

export function buildPayload(version: string, changelog: ChangelogEntry[]) {
  const url = releaseNotesUrl(version)
  return {
    embeds: [{
      title: `\u{1F528} Dofus Forge v${version}`,
      description: buildDescription(releaseNotes(version, changelog), url),
      url,
      color: EMBED_COLOR,
    }],
  }
}

function oneLine(text: string): string {
  return text.replace(/\s*\n\s*/g, ' ').trim()
}

async function main() {
  const version = (process.env.RELEASE_VERSION ?? await readFile('VERSION', 'utf8')).trim()
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Invalid version '${version}'`)
  const { CHANGELOG } = await import('../src/data/changelog.ts')
  const out = process.argv[2] ?? 'payload.json'
  await writeFile(out, JSON.stringify(buildPayload(version, CHANGELOG)), 'utf8')
  console.log(`Wrote the Discord payload for ${version} to ${out}.`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
