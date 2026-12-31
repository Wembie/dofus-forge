/**
 * ETL: DofusDude public API -> normalized static JSON
 *
 * Usage:
 *   pnpm fetch-data [--force]
 *
 * Verified endpoints (against live DofusDude API 2026-08-05):
 *   GET /dofus3/v1/meta/version             -> { version, release, update_stamp }
 *   GET /dofus3/v1/{lang}/items/equipment/all -> { items: RawItem[] }
 *   GET /dofus3/v1/{lang}/items/consumables/all -> { items: RawItem[] }
 *   GET /dofus3/v1/{lang}/sets/all           -> { sets: RawSet[] }
 *   GET /dofus3/v1/{lang}/mounts/all         -> { mounts: RawMount[] }
 *
 * DofusDude has no item rarity field at all (verified 2026-10-24: equipment
 * items carry no `rarity`/`item_subtype`). Legendary status comes from
 * DofusDB.fr instead, keyed by the same Ankama item id:
 *   GET https://api.dofusdb.fr/items?isLegendary=true&$select[]=id&$sort[id]=1&$limit=50&$skip=N
 *     -> { total, limit, skip, data: { id: number }[] }  (~26 items; pages hold at most 50)
 * So do the equip criteria DofusDude leaves out (verified 2026-12-30: unequippable
 * items, quest and event items, "only this set"), as the game's own `criterions` text,
 * and which gear takes no magesmithy (`enhanceable: false`).
 *
 * Confirmed field shapes:
 *   image_urls: { icon, sd }  (no "hd" field)
 *   effects[]: { int_minimum, int_maximum, type: { name, id }, formatted (spell modifiers) }
 *   parent_set: { id, name }
 *   sets.effects: Record<"2"|"3"..., effect[]>  (string-keyed by piece count)
 *   mounts: { ankama_id, name, family: { name }, image_urls }  — no level/type/effects
 */

import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { assertAtLeast, checkedVersion } from './lib/safety.ts'
import {
  normalizeItem, normalizeSet, normalizeMount, slotFromType,
  type AppItem, type RawItem, type RawSet, type RawMount,
} from './lib/normalize.ts'

const BASE_URL = 'https://api.dofusdu.de'
const BETA     = process.argv.includes('--beta')
const GAME     = BETA ? 'dofus3beta' : 'dofus3'
const VER      = 'v1'
const LANGS    = ['es', 'en', 'fr', 'pt', 'de'] as const
const DATA_DIR = BETA ? join(process.cwd(), 'tools', 'beta', 'data') : join(process.cwd(), 'public', 'data')
const FORCE    = process.argv.includes('--force')

async function get<T>(path: string): Promise<T> {
  const url = `${BASE_URL}${path}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status} ${res.statusText}`)
  return res.json() as Promise<T>
}

const DOFUSDB_URL = 'https://api.dofusdb.fr'

type DofusDbItem = { id: number; typeId?: number; criterions?: string }

async function dofusDbItems(query: string): Promise<DofusDbItem[]> {
  const items: DofusDbItem[] = []
  for (;;) {
    const page = await fetch(`${DOFUSDB_URL}/items?${query}&$sort[id]=1&$limit=50&$skip=${items.length}`)
    if (!page.ok) throw new Error(`GET DofusDB items -> ${page.status} ${page.statusText}`)
    const body = await page.json() as { total: number; data: DofusDbItem[] }
    items.push(...body.data)
    if (!body.data.length || items.length >= body.total) return items
  }
}

const FORGEABLE = new Set(['hat', 'cape', 'amulet', 'ring', 'belt', 'boots', 'weapon', 'shield'])

const anyOf = (field: string, values: Iterable<number>) => [...values].map(v => `${field}[$in][]=${v}`).join('&')

/** DofusDB's numeric type ids for these items, through one item of each type. */
async function dofusDbTypes(items: RawItem[]): Promise<Set<number>> {
  const sample = new Map<string, number>()
  for (const { ankama_id, type } of items) {
    if (ankama_id != null && type?.name) sample.set(type.name, Math.min(ankama_id, sample.get(type.name) ?? Infinity))
  }
  const rows = await dofusDbItems(`${anyOf('id', sample.values())}&$select[]=id&$select[]=typeId`)
  return new Set(rows.flatMap(row => row.typeId ?? []))
}

function stringify(data: unknown): string {
  return JSON.stringify(data, null, 2)
}

function buildSearchIndex(items: AppItem[]) {
  return items
    .map(it => ({ id: it.ankama_id, name: it.name, type: it.type, slot: it.slot, level: it.level }))
    .sort((a, b) => a.id - b.id)
}

export async function main() {
  console.log('Fetching game version...')
  const meta = await get<{ version: string }>(`/${GAME}/${VER}/meta/version`)
  const gameVersion = checkedVersion(meta.version)

  const versionFile = join(DATA_DIR, 'version.json')
  if (!FORCE && existsSync(versionFile)) {
    const existing = JSON.parse(readFileSync(versionFile, 'utf-8')) as { gameVersion: string }
    if (existing.gameVersion === gameVersion) {
      console.log(`Up to date (${gameVersion}). Pass --force to refresh.`)
      return
    }
  }

  console.log(`New version: ${gameVersion}. Fetching all languages...`)

  // Build canonical (EN) type map: ankama_id → English type name.
  // Non-English API responses return localized type names (e.g. "Dragopavo" instead of
  // "Dragoturkey"), which breaks slotConfig.ts apiTypes filters. We override type+slot
  // in every language with the EN canonical value so filtering always works.
  console.log('  Fetching EN canonical types...')
  const enRaw = await get<{ items: RawItem[] }>(`/${GAME}/${VER}/en/items/equipment/all`)
  const canonicalType = new Map<number, string>()
  for (const item of enRaw.items) {
    if (item.ankama_id != null) canonicalType.set(item.ankama_id, item.type?.name ?? '')
  }

  console.log('  Fetching legendary item ids from DofusDB...')
  const legendaryIds = new Set((await dofusDbItems('isLegendary=true&$select[]=id')).map(it => it.id))
  console.log(`  ${legendaryIds.size} legendary items found`)

  assertAtLeast(`${GAME} items (en)`, enRaw.items.length, 3000)
  console.log('  Fetching equip criteria from DofusDB...')
  const types = await dofusDbTypes(enRaw.items)
  const criterions = new Map((await dofusDbItems(`criterions[$ne]=&${anyOf('typeId', types)}&$select[]=id&$select[]=criterions`)).map(it => [it.id, it.criterions ?? '']))
  assertAtLeast('DofusDB equip criteria', criterions.size, 300)
  console.log(`  ${criterions.size} items with criteria found`)
  const gearTypes = await dofusDbTypes(enRaw.items.filter(it => it.is_weapon || FORGEABLE.has(slotFromType(it.type?.name ?? ''))))
  const fixedIds = new Set((await dofusDbItems(`enhanceable=false&${anyOf('typeId', gearTypes)}&$select[]=id`)).map(it => it.id))
  assertAtLeast('DofusDB gear without magesmithy', fixedIds.size, 100)
  console.log(`  ${fixedIds.size} pieces of gear without magesmithy found`)

  // Every language is checked before the first file is written.
  const catalogs: { lang: string; files: Record<string, unknown> }[] = []
  for (const lang of LANGS) {
    console.log(`  [${lang}] fetching...`)
    const [rawEquip, rawConsum, rawSets, rawMounts] = await Promise.all([
      get<{ items: RawItem[] }>(`/${GAME}/${VER}/${lang}/items/equipment/all`),
      get<{ items: RawItem[] }>(`/${GAME}/${VER}/${lang}/items/consumables/all`),
      get<{ sets: RawSet[] }>(`/${GAME}/${VER}/${lang}/sets/all`),
      get<{ mounts: RawMount[] }>(`/${GAME}/${VER}/${lang}/mounts/all`),
    ])

    const equipment = rawEquip.items.map(raw => {
      const item = normalizeItem(raw, legendaryIds, criterions, fixedIds)
      if (BETA) item.image_url = raw.image_urls?.sd ?? raw.image_urls?.icon ?? null
      const cType = canonicalType.get(item.ankama_id)
      if (cType !== undefined && lang !== 'en') {
        item.type = cType
        if (!raw.is_weapon) item.slot = slotFromType(cType)
      }
      return item
    })
    const consumables = rawConsum.items.map(raw => normalizeItem(raw))
    const sets        = rawSets.sets.map(normalizeSet)
    const mounts      = rawMounts.mounts.map(normalizeMount)

    assertAtLeast(`${GAME} items (${lang})`, equipment.length, 3000)
    assertAtLeast(`${GAME} items with effects (${lang})`, equipment.filter(it => it.effects.length > 0).length, Math.ceil(equipment.length * 0.9))
    assertAtLeast(`${GAME} sets with bonuses (${lang})`, sets.filter(s => Object.keys(s.bonuses).length > 0).length, 400)

    // search index: equipment only (has level + slot for filtering)
    catalogs.push({ lang, files: { equipment, consumables, sets, mounts, index: buildSearchIndex(equipment) } })
    console.log(`  [${lang}] ok — equipment:${equipment.length} sets:${sets.length} mounts:${mounts.length}`)
  }

  for (const { lang, files } of catalogs) {
    const langDir = join(DATA_DIR, lang)
    mkdirSync(langDir, { recursive: true })
    for (const [name, data] of Object.entries(files)) writeFileSync(join(langDir, `${name}.json`), stringify(data), 'utf-8')
  }

  writeFileSync(versionFile, stringify({ gameVersion, generatedAt: new Date().toISOString() }), 'utf-8')
  console.log(`Done. Version ${gameVersion} written.`)
}

if (process.argv[1]?.endsWith('fetch-data.ts')) main().catch(err => {
  console.error(err)
  process.exit(1)
})
