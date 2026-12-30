/**
 * ETL: the game's own class presentation, for the class guides.
 *
 * Usage: pnpm fetch-class-guide [--force]
 *
 * Data source: https://github.com/dofusdude/dofus3-main/releases (same as fetch-spells)
 *   breeds.json         — per class: complexity, role values, official texts
 *   breed_roles.json    — the eight roles of the character creation screen
 *   spell_levels.json   — minPlayerLevel of every spell grade (unlock levels)
 *   spell_variants.json — base/variant spell pairs per breed
 *   {lang}.json         — string id -> translated text
 *
 * Everything here is Ankama's: the role values and texts are the ones the
 * game shows when creating a character, so a guide never has to make them up.
 *
 * Output: public/data/{lang}/class-guide.json
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkedVersion } from './lib/safety.ts'
import { GAME_CLASSES } from '../src/data/classes.generated.ts'
import type { ClassGuideClass, ClassGuideData } from '../src/features/class-guide/data.ts'

const LANGS = ['en', 'es', 'fr', 'pt'] as const
const DATA_DIR = join(process.cwd(), 'public', 'data')
const FORCE = process.argv.includes('--force')
/** Bumped when the output shape changes, so an old file is rebuilt. */
const SCHEMA = 1

type Ref = Record<string, unknown>

function parseRefs(raw: unknown): Map<number, Ref> {
  const result = new Map<number, Ref>()
  const refs = ((raw as Ref)?.references as Ref)?.RefIds as unknown[]
  if (!Array.isArray(refs)) return result
  for (const ref of refs) {
    const data = (ref as Ref)?.data as Ref | undefined
    if (data?.id != null) result.set(Number(data.id), data)
  }
  return result
}

async function download(url: string): Promise<unknown> {
  process.stdout.write(`  ↓ ${url.split('/').pop()} ... `)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed: ${url} → ${res.status}`)
  const data = await res.json()
  console.log('ok')
  return data
}

const arrayOf = (v: unknown) => (((v as Ref)?.Array ?? []) as unknown[])

/** Keeps <b> and </b>, drops any other tag, collapses the game's blank lines. */
function cleanText(s: string): string {
  let stripped = s
  // Looped to a fixed point: a single pass can leave a tag reassembled from
  // the fragments around a removed one (e.g. "<scr<b>ipt>").
  for (;;) {
    const next = stripped.replace(/<(?!\/?b>)[^>]*>/g, '')
    if (next === stripped) break
    stripped = next
  }
  return stripped
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function main() {
  const versionFile = join(DATA_DIR, 'version.json')
  const gameVersion = checkedVersion((JSON.parse(readFileSync(versionFile, 'utf-8')) as { gameVersion: unknown }).gameVersion)

  const outFile = (lang: string) => join(DATA_DIR, lang, 'class-guide.json')
  const upToDate = (lang: string) => {
    if (!existsSync(outFile(lang))) return false
    const current = JSON.parse(readFileSync(outFile(lang), 'utf-8')) as Partial<ClassGuideData>
    return current.gameVersion === gameVersion && current.schema === SCHEMA
  }
  if (!FORCE && LANGS.every(upToDate)) {
    console.log(`Class guide data up to date (${gameVersion}). Pass --force to refresh.`)
    return
  }

  console.log(`Generating class guide data for ${gameVersion}...`)
  const base = `https://github.com/dofusdude/dofus3-main/releases/download/${gameVersion}`
  const [breedsRaw, rolesRaw, levelsRaw, variantsRaw] = await Promise.all([
    download(`${base}/breeds.json`),
    download(`${base}/breed_roles.json`),
    download(`${base}/spell_levels.json`),
    download(`${base}/spell_variants.json`),
  ])
  const breeds = parseRefs(breedsRaw)
  const roles = [...parseRefs(rolesRaw).values()].sort((a, b) => Number(a.id) - Number(b.id))
  const levels = parseRefs(levelsRaw)
  const variants = parseRefs(variantsRaw)

  const unlockBySpell = new Map<number, { grade: number; level: number }[]>()
  for (const sl of levels.values()) {
    const spellId = Number(sl.spellId)
    if (!unlockBySpell.has(spellId)) unlockBySpell.set(spellId, [])
    unlockBySpell.get(spellId)!.push({ grade: Number(sl.grade), level: Number(sl.minPlayerLevel) })
  }

  const pairsByBreed = new Map<number, [number, number][]>()
  for (const v of variants.values()) {
    const pair = arrayOf(v.spellIds).map(Number)
    if (pair.length < 2) continue
    const breedId = Number(v.breedId)
    if (!pairsByBreed.has(breedId)) pairsByBreed.set(breedId, [])
    pairsByBreed.get(breedId)!.push([pair[0], pair[1]])
  }

  // Written only once every language downloaded, so none stays a patch behind.
  const guides: { lang: string; data: ClassGuideData }[] = []
  for (const lang of LANGS) {
    const entries = ((await download(`${base}/${lang}.json`)) as Ref).entries as Record<string, string>
    const text = (id: unknown) => entries[String(Number(id))] ?? ''

    const classes: Record<string, ClassGuideClass> = {}
    for (const cls of GAME_CLASSES) {
      const breed = breeds.get(cls.breed)
      if (!breed) throw new Error(`Breed ${cls.breed} (${cls.id}) missing from breeds.json`)
      const pairs = pairsByBreed.get(cls.breed) ?? []
      const spellIds = new Set([...pairs.flat(), ...arrayOf(breed.breedSpellsId).map(Number)])
      const unlock: Record<number, number[]> = {}
      for (const id of [...spellIds].sort((a, b) => a - b)) {
        const grades = unlockBySpell.get(id)
        if (grades?.length) unlock[id] = grades.sort((a, b) => a.grade - b.grade).map(g => g.level)
      }
      const classRoles = (arrayOf(breed.breedRoles) as Ref[])
        .map(r => {
          const highlight = Number(r.order) >= 0 ? cleanText(text(r.descriptionId)) : ''
          return { id: Number(r.roleId), value: Number(r.value), order: Number(r.order), ...(highlight ? { highlight } : {}) }
        })
        .sort((a, b) => b.value - a.value || (a.order < 0 ? 99 : a.order) - (b.order < 0 ? 99 : b.order) || a.id - b.id)
        .map(({ order: _order, ...r }) => r)
      classes[cls.id] = {
        title: cleanText(text(breed.shortDescriptionId)),
        gameplay: cleanText(text(breed.gameplayDescriptionId)),
        description: cleanText(text(breed.descriptionId)).replace(/<\/?b>/g, ''),
        complexity: Number(breed.complexity),
        roles: classRoles,
        pairs,
        unlock,
      }
    }

    const data: ClassGuideData = {
      schema: SCHEMA,
      gameVersion,
      roles: roles.map(r => ({ id: Number(r.id), name: cleanText(text(r.nameId)), description: cleanText(text(r.descriptionId)) })),
      classes,
    }
    guides.push({ lang, data })
    console.log(`  ${lang}: ${Object.keys(classes).length} classes`)
  }
  for (const { lang, data } of guides) {
    mkdirSync(join(DATA_DIR, lang), { recursive: true })
    writeFileSync(outFile(lang), JSON.stringify(data), 'utf-8')
  }
}

if (process.argv[1]?.endsWith('fetch-class-guide.ts')) main().catch(err => {
  console.error(err)
  process.exit(1)
})
