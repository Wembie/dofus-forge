import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { CHANGELOG } from '../../src/data/changelog.ts'
import { DESCRIPTION_LIMIT, LINK_TEXT, buildDescription, buildPayload, releaseNotes, releaseNotesUrl } from '../discord-release-payload.ts'

const english = [
  { version: '1.0.1', date: '2026-12-27', notes: ['First note.', 'Second note.'] },
  { version: '1.0.0', date: '2026-12-20', title: 'Big one', notes: ['Only note.'] },
]

describe('discord release payload', () => {
  it('links the Spanish site with What\'s New open at the version, never GitHub', () => {
    const payload = buildPayload('1.0.1', english, { '1.0.1': { notes: ['Primera.', 'Segunda.'] } })
    const [embed] = payload.embeds
    expect(embed.url).toBe('https://dofusforge.com/es/?novedades=1.0.1')
    expect(embed.title).toContain('Dofus Forge v1.0.1')
    expect(embed.description).toBe(`- Primera.\n- Segunda.\n\n[${LINK_TEXT}](${releaseNotesUrl('1.0.1')})`)
    expect(JSON.stringify(payload)).not.toMatch(/github/i)
  })

  it('puts the headline in bold above the notes', () => {
    const notes = releaseNotes('1.0.0', english, { '1.0.0': { title: 'La grande', notes: ['Única.'] } })
    expect(notes).toEqual({ title: 'La grande', notes: ['Única.'], lang: 'es' })
    expect(buildDescription(notes, 'https://x')).toMatch(/^\*\*La grande\*\*\n\n- Única\.\n\n\[/)
  })

  it('falls back to English when the version is missing in Spanish or out of step with it', () => {
    expect(releaseNotes('1.0.1', english, null)).toEqual({ title: undefined, notes: english[0].notes, lang: 'en' })
    expect(releaseNotes('1.0.1', english, { '1.0.1': { notes: ['Solo una.'] } })?.lang).toBe('en')
    expect(releaseNotes('1.0.0', english, { '1.0.0': { notes: ['Sin título.'] } })?.lang).toBe('en')
    expect(releaseNotes('9.9.9', english, null)).toBeNull()
    expect(buildDescription(null, 'https://x')).toContain(`[${LINK_TEXT}](https://x)`)
  })

  it('cuts long notes on a line boundary, under the limit, and still ends with the link', () => {
    const notes = Array.from({ length: 60 }, (_, i) => `Nota ${i} ${'x'.repeat(90)}`)
    const url = releaseNotesUrl('1.0.1')
    const description = buildDescription({ notes, lang: 'es' }, url)
    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_LIMIT)
    expect(description.endsWith(`\n…\n\n[${LINK_TEXT}](${url})`)).toBe(true)
    const kept = description.split('\n…\n\n')[0].split('\n')
    kept.forEach((line, i) => expect(line).toBe(`- ${notes[i]}`))
    expect(kept.length).toBeLessThan(notes.length)
  })

  it('hard-cuts a single line longer than the limit', () => {
    const description = buildDescription({ notes: ['y'.repeat(5000)], lang: 'es' }, 'https://x')
    expect(description.length).toBe(DESCRIPTION_LIMIT)
    expect(description).toMatch(/^- y+\n…\n\n\[/)
  })

  it('builds a valid payload from the real changelog for every recent release', () => {
    const es = JSON.parse(readFileSync('public/changelog/es.json', 'utf8'))
    for (const entry of CHANGELOG.slice(0, 10)) {
      const [embed] = buildPayload(entry.version, CHANGELOG, es).embeds
      expect(embed.description.length).toBeLessThanOrEqual(DESCRIPTION_LIMIT)
      expect(embed.description).toContain(releaseNotesUrl(entry.version))
    }
  })
})
