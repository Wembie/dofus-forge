// Builds the Discord webhook payload for a release: the player-facing Spanish
// What's New notes (public/changelog/es.json, falling back to the English
// notes in src/data/changelog.ts) and a link to read them on the site, never
// to the GitHub release. Runs on plain Node (24+ strips the types):
//   RELEASE_VERSION=0.4.66 node scripts/discord-release-payload.ts payload.json
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { ChangelogEntry } from '../src/data/changelog.ts'

export const SITE = 'https://dofusforge.com'
/** Discord's cap on an embed description. */
export const DESCRIPTION_LIMIT = 4096
export const LINK_TEXT = 'Ver todas las novedades en la web'
const EMBED_COLOR = 13148498

type Translations = Record<string, { title?: string; notes: string[] }>
type Notes = { title?: string; notes: string[]; lang: 'es' | 'en' }

/** The Spanish home with What's New open at this version (BuilderPage reads ?novedades). */
export function releaseNotesUrl(version: string): string {
  return `${SITE}/es/?novedades=${encodeURIComponent(version)}`
}

/**
 * The notes players read in Spanish on the site. Same rule as the in-app
 * window (localizeEntry): a version missing from es.json, or whose note count
 * or headline no longer matches the English entry, stays in English as a whole.
 */
export function releaseNotes(version: string, changelog: ChangelogEntry[], es: Translations | null): Notes | null {
  const entry = changelog.find(e => e.version === version)
  const tr = es?.[version]
  if (tr && (!entry || (tr.notes.length === entry.notes.length && Boolean(tr.title) === Boolean(entry.title)))) {
    return { title: tr.title, notes: tr.notes, lang: 'es' }
  }
  return entry ? { title: entry.title, notes: entry.notes, lang: 'en' } : null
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
  if (lines.length === 0) lines.push('Ya está disponible una nueva versión de Dofus Forge.')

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

export function buildPayload(version: string, changelog: ChangelogEntry[], es: Translations | null) {
  const url = releaseNotesUrl(version)
  return {
    embeds: [{
      title: `\u{1F528} Dofus Forge v${version}`,
      description: buildDescription(releaseNotes(version, changelog, es), url),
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
  const es = await readFile('public/changelog/es.json', 'utf8')
    .then(text => JSON.parse(text) as Translations)
    .catch(() => null)
  const out = process.argv[2] ?? 'payload.json'
  await writeFile(out, JSON.stringify(buildPayload(version, CHANGELOG, es)), 'utf8')
  console.log(`Wrote the Discord payload for ${version} to ${out}.`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
