import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CHANGELOG } from '../../src/data/changelog.ts'
import { DESCRIPTION_LIMIT, LINK_TEXT, buildDescription, buildPayload, releaseNotes, releaseNotesUrl } from '../discord-release-payload.ts'

const english = [
  { version: '1.0.1', date: '2026-12-27', notes: ['First note.', 'Second note.'] },
  { version: '1.0.0', date: '2026-12-20', title: 'Big one', notes: ['Only note.'] },
]

describe('release workflow', () => {
  it('waits for the deploy of this commit right before every Discord post', () => {
    const workflow = readFileSync(join(__dirname, '..', '..', '.github', 'workflows', 'release.yml'), 'utf8')
    const steps = workflow.split(/\n {6}- /).slice(1)
    const post = steps.findIndex(s => s.startsWith('name: Post release notes to Discord'))
    const wait = steps[post - 1]
    expect(wait).toContain('Workers Builds: dofus-forge')
    expect(wait).toContain('${GITHUB_SHA}')
    const condition = (step: string) => /^\s+if: (.*)$/m.exec(step)![1]
    expect(condition(wait)).toBe(condition(steps[post]))
  })
})

describe('discord release payload', () => {
  it('posts the English notes and links the English site at the version, never GitHub', () => {
    const payload = buildPayload('1.0.1', english)
    const [embed] = payload.embeds
    expect(embed.url).toBe('https://dofusforge.com/?changelog=1.0.1')
    expect(embed.title).toContain('Dofus Forge v1.0.1')
    expect(embed.description).toBe(`- First note.\n- Second note.\n\n[${LINK_TEXT}](${releaseNotesUrl('1.0.1')})`)
    expect(JSON.stringify(payload)).not.toMatch(/github/i)
  })

  it('puts the headline in bold above the notes', () => {
    const notes = releaseNotes('1.0.0', english)
    expect(notes).toEqual({ title: 'Big one', notes: ['Only note.'] })
    expect(buildDescription(notes, 'https://x')).toMatch(/^\*\*Big one\*\*\n\n- Only note\.\n\n\[/)
  })

  it('still posts the link for an unknown version', () => {
    expect(releaseNotes('9.9.9', english)).toBeNull()
    const description = buildDescription(null, 'https://x')
    expect(description).toContain('A new version of Dofus Forge is out.')
    expect(description).toContain(`[${LINK_TEXT}](https://x)`)
  })

  it('cuts long notes on a line boundary, under the limit, and still ends with the link', () => {
    const notes = Array.from({ length: 60 }, (_, i) => `Note ${i} ${'x'.repeat(90)}`)
    const url = releaseNotesUrl('1.0.1')
    const description = buildDescription({ notes }, url)
    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_LIMIT)
    expect(description.endsWith(`\n…\n\n[${LINK_TEXT}](${url})`)).toBe(true)
    const kept = description.split('\n…\n\n')[0].split('\n')
    kept.forEach((line, i) => expect(line).toBe(`- ${notes[i]}`))
    expect(kept.length).toBeLessThan(notes.length)
  })

  it('hard-cuts a single line longer than the limit', () => {
    const description = buildDescription({ notes: ['y'.repeat(5000)] }, 'https://x')
    expect(description.length).toBe(DESCRIPTION_LIMIT)
    expect(description).toMatch(/^- y+\n…\n\n\[/)
  })

  it('builds a valid payload from the real changelog for every recent release', () => {
    for (const entry of CHANGELOG.slice(0, 10)) {
      const [embed] = buildPayload(entry.version, CHANGELOG).embeds
      expect(embed.description.length).toBeLessThanOrEqual(DESCRIPTION_LIMIT)
      expect(embed.description).toContain(releaseNotesUrl(entry.version))
      expect(embed.description).toContain(`- ${entry.notes[0].replace(/\s*\n\s*/g, ' ').trim()}`)
    }
  })
})
