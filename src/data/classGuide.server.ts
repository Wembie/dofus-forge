import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { localizeSpells, withSpellImageUrls, type ClassSpells } from './spellLoaders.ts'
import type { PathLang } from '@/i18n/langPath.ts'
import { elementsByLevel, spellPairs, summarize, type DamageElement } from '@/features/class-guide/analysis.ts'
import type { ClassGuideData } from '@/features/class-guide/data.ts'
import type { ClassNotes } from '@/features/class-guide/notes.ts'

// Runs while prerendering (react-router.config.ts), reading the same files
// the browser fetches from /data.
const DATA = join(process.cwd(), 'public', 'data')
const NOTES = join(process.cwd(), 'content', 'class-notes')

async function readSpells(lang: string, classId: string): Promise<ClassSpells> {
  return JSON.parse(await readFile(join(DATA, lang, 'spells', `${classId}.json`), 'utf-8')) as ClassSpells
}

async function readGuideData(lang: string): Promise<ClassGuideData | null> {
  const file = join(DATA, lang, 'class-guide.json')
  return existsSync(file) ? (JSON.parse(await readFile(file, 'utf-8')) as ClassGuideData) : null
}

/** A player's own notes on the class, in this language; null when nobody wrote them (the section is then left out). */
async function readNotes(lang: PathLang, classId: string) {
  const file = join(NOTES, `${classId}.json`)
  if (!existsSync(file)) return null
  const notes = JSON.parse(await readFile(file, 'utf-8')) as ClassNotes
  const sections = notes.sections[lang] ?? []
  if (sections.length === 0) return null
  return { author: notes.author, ...(notes.authorUrl ? { authorUrl: notes.authorUrl } : {}), patch: notes.patch, updated: notes.updated, sections }
}

/**
 * Everything a class guide shows, computed at build time so the page ships
 * numbers, not the ~33 kB spell file: the game's own presentation of the
 * class (roles, complexity, texts), which elements its spells hit with at
 * each level, every base/variant pair at its last grade, and a player's notes.
 */
export async function loadClassGuide(lang: PathLang, classId: string) {
  const names = JSON.parse(await readFile(join(DATA, 'class-names.json'), 'utf-8')) as Record<string, Record<string, string>>
  if (!names[classId]) return null

  const data = await readSpells('en', classId)
  if (lang !== 'en') {
    data.spells = localizeSpells(data.spells, (await readSpells(lang, classId)).spells)
  }
  const spells = withSpellImageUrls(data).spells
  const guide = (await readGuideData(lang)) ?? (await readGuideData('en'))
  const official = guide?.classes[classId]
  const unlock = official?.unlock ?? {}

  const pairs = official ? spellPairs(spells, official.pairs, unlock) : []
  // Spells the pairs don't cover (a class whose variants are missing) still show, unpaired.
  const paired = new Set(pairs.flatMap(([a, b]) => [a.id, b.id]))
  const single = spells.filter(sp => !paired.has(sp.id)).map(sp => summarize(sp, unlock[sp.id]))

  const elementCounts: Partial<Record<DamageElement, number>> = {}
  for (const sp of [...pairs.flat(), ...single]) {
    for (const el of Object.keys(sp.damage) as DamageElement[]) elementCounts[el] = (elementCounts[el] ?? 0) + 1
  }

  const spellsVersion = JSON.parse(await readFile(join(DATA, 'spells-version.json'), 'utf-8')) as { generatedAt?: string }

  return {
    className: names[classId][lang] ?? names[classId].en,
    gameVersion: guide?.gameVersion ?? null,
    /** YYYY-MM-DD the spell data was generated: the guide's numbers are as fresh as that. */
    dataDate: spellsVersion.generatedAt?.slice(0, 10) ?? null,
    official: official
      ? {
          title: official.title,
          gameplay: official.gameplay,
          description: official.description,
          complexity: official.complexity,
          roles: official.roles.map(r => {
            const role = guide!.roles.find(x => x.id === r.id)
            return { ...r, name: role?.name ?? '', description: role?.description ?? '' }
          }),
        }
      : null,
    levels: Object.keys(unlock).length > 0 ? elementsByLevel(spells, unlock) : [],
    pairs,
    single,
    elementCounts,
    notes: await readNotes(lang, classId),
  }
}

export type ClassGuide = NonNullable<Awaited<ReturnType<typeof loadClassGuide>>>
