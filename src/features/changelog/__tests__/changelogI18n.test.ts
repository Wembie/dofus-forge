import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CHANGELOG } from '@/data/changelog.ts'
import { CHANGELOG_LANGS, changelogLang, localizeEntry, type ChangelogTranslations } from '../changelogI18n.ts'

const ROOT = join(__dirname, '..', '..', '..', '..')
const DASH = /[—–]/

describe('What\'s New in every language', () => {
  it('has no long dashes in the English notes the window shows', () => {
    const dashed = CHANGELOG.flatMap(e => [e.title ?? '', ...e.notes].filter(n => DASH.test(n)).map(() => e.version))
    expect(dashed).toEqual([])
  })

  for (const lang of CHANGELOG_LANGS) {
    it(`translates every version to ${lang}, note for note, without long dashes`, () => {
      const file = JSON.parse(readFileSync(join(ROOT, 'public', 'changelog', `${lang}.json`), 'utf8')) as ChangelogTranslations
      const problems: string[] = []
      for (const entry of CHANGELOG) {
        const tr = file[entry.version]
        if (!tr) { problems.push(`${entry.version}: missing`); continue }
        if (tr.notes.length !== entry.notes.length) problems.push(`${entry.version}: ${tr.notes.length} notes, English has ${entry.notes.length}`)
        if (Boolean(tr.title) !== Boolean(entry.title)) problems.push(`${entry.version}: title differs`)
        if ([tr.title ?? '', ...tr.notes].some(n => DASH.test(n))) problems.push(`${entry.version}: long dash`)
        if (tr.notes.some(n => !n.trim())) problems.push(`${entry.version}: empty note`)
      }
      const known = new Set(CHANGELOG.map(e => e.version))
      for (const v of Object.keys(file)) if (!known.has(v)) problems.push(`${v}: not in the English changelog`)
      expect(problems).toEqual([])
    })
  }
})

describe('localizeEntry', () => {
  const entry = { version: '9.9.9', date: '2026-12-25', notes: ['One', 'Two'] }

  it('uses the translation when it matches the English entry note for note', () => {
    expect(localizeEntry(entry, { '9.9.9': { notes: ['Uno', 'Dos'] } })).toEqual({ title: undefined, notes: ['Uno', 'Dos'], translated: true })
  })

  it('keeps the whole version in English when it is missing or its notes no longer line up', () => {
    expect(localizeEntry(entry, null).translated).toBe(false)
    expect(localizeEntry(entry, {}).notes).toEqual(['One', 'Two'])
    expect(localizeEntry(entry, { '9.9.9': { notes: ['Uno'] } })).toEqual({ title: undefined, notes: ['One', 'Two'], translated: false })
    expect(localizeEntry({ ...entry, title: 'Big' }, { '9.9.9': { notes: ['Uno', 'Dos'] } }).translated).toBe(false)
  })

  it('reads the language from the site locale and leaves English to the source', () => {
    expect(changelogLang('es')).toBe('es')
    expect(changelogLang('pt-BR')).toBe('pt')
    expect(changelogLang('fr')).toBe('fr')
    expect(changelogLang('en')).toBeNull()
    expect(changelogLang('de')).toBeNull()
  })
})
