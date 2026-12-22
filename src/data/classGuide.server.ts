import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { localizeSpells, withSpellImageUrls, type ClassSpells } from './spellLoaders.ts'
import type { PathLang } from '@/i18n/langPath.ts'
import { elementsByLevel, spellPairs, summarize, type DamageElement } from '@/features/class-guide/analysis.ts'
import type { ClassGuideData } from '@/features/class-guide/data.ts'
import type { ClassNotes } from '@/features/class-guide/notes.ts'
import type { GearBuild, GearData, GearElement } from '@/features/class-guide/gear.ts'
import type { ClassPatch, SpellSig } from '@/features/class-guide/patch.ts'
import type { AppSpell } from './spellLoaders.ts'
import { catalog } from './buildCatalog.server.ts'
import { setSlugs } from './setGuide.ts'
import { encodeSnapshot } from '@/features/share/codec.ts'
import { ALL_SLOTS, type BuildSnapshot } from '@/store/buildStore.ts'
import { CHARACTERISTICS } from '@/engine/types.ts'
import { forgeSlotRunes } from '@/engine/runes.ts'
import { OPTIMIZER_STATS } from '@/features/optimizer/statList.ts'
import { snapshotStats } from '@/features/builds/snapshotStats.ts'
import type { Dracorune } from '@/engine/dracorunes.ts'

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

const GEAR_STAT: Record<GearElement, { stat: string; damage: string }> = {
  earth: { stat: 'strength', damage: 'earthDamage' },
  fire: { stat: 'intelligence', damage: 'fireDamage' },
  water: { stat: 'chance', damage: 'waterDamage' },
  air: { stat: 'agility', damage: 'airDamage' },
}
const GEAR_RES = ['neutralResPercent', 'earthResPercent', 'fireResPercent', 'waterResPercent', 'airResPercent']

/**
 * The Forger's gear for each element the class plays (bench/forge/guide.ts):
 * the pieces with their names and icons in this language, the sets two or
 * more of them complete, the stats the order asked for, and the planner
 * link that opens the build with its runes, Dracorunes and points.
 */
async function loadGear(lang: PathLang, classId: string, elements: GearElement[]) {
  const file = join(DATA, 'class-gear.json')
  if (!existsSync(file) || elements.length === 0) return null
  const data = JSON.parse(await readFile(file, 'utf-8')) as GearData
  const [{ items, sets }, en] = await Promise.all([catalog(lang), catalog('en')])
  const slugs = setSlugs([...en.sets.values()], new Set(en.items.keys()))
  const enItems = [...en.items.values()]
  const enSets = [...en.sets.values()]
  const stat = (key: string, value: number) => {
    const meta = OPTIMIZER_STATS.find(m => m.key === key)
    return meta ? [{ key, icon: meta.icon, label: meta.tKey, value }] : []
  }

  const toBuild = (b: GearBuild) => {
    const worn = ALL_SLOTS.flatMap(slot => {
      const id = b.equipped[slot]
      const item = id != null ? items.get(id) : undefined
      return item ? [{ slot, item }] : []
    })
    const pieces = worn.map(({ slot, item }) => {
      const draco = b.dracorunes?.[slot]
      const exo = b.exo[slot]
      return { slot, name: item.name, image: item.image_url, level: item.level, ...(draco ? { dracorune: draco.k } : {}), ...(exo ? { exo } : {}) }
    })
    const bySet = new Map<number, number>()
    for (const { item } of worn) if (item.set_id != null) bySet.set(item.set_id, (bySet.get(item.set_id) ?? 0) + 1)
    const fullSets = [...bySet].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).flatMap(([id, n]) => {
      const set = sets.get(id)
      return set ? [{ name: set.name, slug: slugs.get(id) ?? null, pieces: n }] : []
    })
    const { stat: main, damage } = GEAR_STAT[b.element]
    const keys = ['ap', 'mp', 'range', main, damage, 'maxHp', ...(b.pvp ? GEAR_RES : [])]
    const snapshot: BuildSnapshot = {
      v: 1,
      c: classId,
      l: b.level,
      a: CHARACTERISTICS.map(c => b.allocated[c] ?? 0),
      s: CHARACTERISTICS.reduce((mask, c, i) => mask | (b.scrolled[c] ? 1 << i : 0), 0),
      e: ALL_SLOTS.map(slot => b.equipped[slot] ?? null),
    }
    const runes = Object.fromEntries(ALL_SLOTS.flatMap(slot => {
      const map = forgeSlotRunes(b.exo[slot] as Parameters<typeof forgeSlotRunes>[0], b.runes[slot])
      return Object.keys(map).length > 0 ? [[slot, map]] : []
    }))
    if (Object.keys(runes).length > 0) snapshot.r = runes
    if (b.dracorunes) snapshot.dr = b.dracorunes as Record<string, { i: number; k: Dracorune['kind']; f?: string; t?: string }>
    // The numbers the planner shows once the build is loaded, so the page and
    // the planner never disagree (the Forger's own sheet can differ slightly).
    const planner = (snapshotStats(snapshot, enItems, enSets) ?? {}) as unknown as Record<string, number>
    return {
      id: b.id,
      level: b.level,
      pvp: b.pvp,
      met: b.met,
      total: b.total,
      stats: keys.flatMap(k => (b.stats[k] != null && planner[k] != null ? stat(k, planner[k]) : [])),
      pieces,
      sets: fullSets,
      code: encodeSnapshot(snapshot),
    }
  }

  return {
    gameVersion: data.gameVersion,
    generated: data.generated,
    elements: elements.flatMap(element => {
      const builds = data.builds.filter(b => b.element === element).sort((a, b) => Number(a.pvp) - Number(b.pvp) || a.level - b.level).map(toBuild)
      return builds.length > 0 ? [{ element, builds }] : []
    }),
  }
}

type Hit = { kind: string; element: string; min: number; max: number }
const PATCH_FIELDS = ['ap', 'range', 'perTurn', 'crit', 'hits', 'grades'] as const

function parseHits(hits: string[]): Hit[] {
  return hits.map(h => {
    const [kind, element, range] = h.split(':')
    const [min, max] = range.split('-').map(Number)
    return { kind, element, min, max }
  })
}

/** What changed in the class's spells since the previous patch (scripts/class-patch.ts), named in this language. */
async function loadPatch(classId: string, spells: AppSpell[]) {
  const file = join(DATA, 'class-patch.json')
  if (!existsSync(file)) return null
  const data = JSON.parse(await readFile(file, 'utf-8')) as ClassPatch
  const own = data.classes[classId]
  if (!own) return null
  const byId = new Map(spells.map(sp => [sp.id, sp]))
  const field = (k: typeof PATCH_FIELDS[number], sig: SpellSig) => (k === 'hits' ? parseHits(sig.hits) : sig[k])
  return {
    patch: data.patch,
    from: data.from,
    to: data.to,
    isNew: own.isNew,
    changed: own.changed.flatMap(c => {
      const sp = byId.get(c.id)
      if (!sp) return []
      const fields = PATCH_FIELDS
        .filter(k => JSON.stringify(c.before[k]) !== JSON.stringify(c.after[k]))
        .map(k => ({ field: k, before: field(k, c.before), after: field(k, c.after) }))
      return fields.length > 0 ? [{ id: sp.id, name: sp.name, image: sp.image_url, fields }] : []
    }),
    added: own.added.flatMap(id => (byId.has(id) ? [byId.get(id)!.name] : [])),
    removed: own.removed.length,
  }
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
    patch: await loadPatch(classId, spells),
    // Elements the class has damage spells in, most spells first.
    gear: await loadGear(lang, classId, (Object.keys(GEAR_STAT) as GearElement[])
      .filter(el => (elementCounts[el] ?? 0) > 0)
      .sort((a, b) => (elementCounts[b] ?? 0) - (elementCounts[a] ?? 0))),
  }
}

export type ClassGuide = NonNullable<Awaited<ReturnType<typeof loadClassGuide>>>
