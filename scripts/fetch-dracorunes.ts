/**
 * ETL: the Dofus 3.8 Dracorunes (names, flavor text, icons) per language.
 *
 * Usage: pnpm fetch-dracorunes [--force]
 *
 * Dracorunes are resources (type "Dracorune", id 274), not equipment or
 * consumables, so fetch-data.ts never brings them in. The planner's
 * Dracorunes tab, the slot/rune icons and the Forge's result tooltips need
 * their name, description and icon; this writes them to
 * public/data/<lang>/dracorunes.json as { gameVersion, items }.
 *
 * Found by type, not by a hand-kept id list. Before 3.8 the type does not
 * exist and the list is empty; from 3.8 on, fewer than 6 complete Dracorunes
 * (name and icon) is refused so a partial API response never ships.
 * Icons use the same self-hosted /img/item/<file> URLs as equipment, so
 * sync-item-images.ts mirrors them to R2 (the worker falls back to
 * DofusDude's CDN until then).
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkedVersion } from './lib/safety.ts'
import { normalizeItem, type AppItem, type RawItem } from './lib/normalize.ts'
import { dracoforgeGateOpen } from '../src/data/versionGate.ts'

const ROOT = process.cwd()
const DATA_DIR = join(ROOT, 'public', 'data')
const FORCE = process.argv.includes('--force')
const API = 'https://api.dofusdu.de/dofus3/v1'
const LANGS = ['es', 'en', 'fr', 'pt', 'de'] as const
export const DRACORUNE_TYPE_ID = 274
/** Emerald, Crimson, Turquoise, Ochre, Ivory and Ebony. */
export const DRACORUNE_COUNT = 6

export type DracoruneFile = { gameVersion: string; items: AppItem[] }

/** The Dracorunes out of a resources listing, normalized like equipment. */
export function pickDracorunes(resources: (RawItem & { type?: { id?: number } })[], gameVersion: string): AppItem[] {
  const items = resources
    .filter(raw => raw.type?.id === DRACORUNE_TYPE_ID && typeof raw.ankama_id === 'number')
    .map(raw => normalizeItem(raw))
    .sort((a, b) => a.ankama_id - b.ankama_id)
  if (!dracoforgeGateOpen(gameVersion)) return items
  const complete = items.filter(it => it.name && it.image_url)
  if (complete.length < DRACORUNE_COUNT) throw new Error(`Refusing incomplete Dracorunes for ${gameVersion}: ${complete.length} of ${DRACORUNE_COUNT}`)
  return items
}

function upToDate(gameVersion: string): boolean {
  return LANGS.every(lang => {
    const path = join(DATA_DIR, lang, 'dracorunes.json')
    if (!existsSync(path)) return false
    return (JSON.parse(readFileSync(path, 'utf-8')) as DracoruneFile).gameVersion === gameVersion
  })
}

async function main() {
  const versionFile = join(DATA_DIR, 'version.json')
  if (!existsSync(versionFile)) throw new Error('Run pnpm fetch-data first to set the game version.')
  const gameVersion = checkedVersion((JSON.parse(readFileSync(versionFile, 'utf-8')) as { gameVersion: unknown }).gameVersion)
  if (!FORCE && upToDate(gameVersion)) {
    console.log(`Dracorunes up to date (${gameVersion}). Pass --force to refresh.`)
    return
  }
  for (const lang of LANGS) {
    const res = await fetch(`${API}/${lang}/items/resources/all`, { signal: AbortSignal.timeout(120_000) })
    if (!res.ok) throw new Error(`resources/all (${lang}): ${res.status}`)
    const { items: resources } = await res.json() as { items: (RawItem & { type?: { id?: number } })[] }
    const items = pickDracorunes(resources, gameVersion)
    mkdirSync(join(DATA_DIR, lang), { recursive: true })
    writeFileSync(join(DATA_DIR, lang, 'dracorunes.json'), JSON.stringify({ gameVersion, items } satisfies DracoruneFile), 'utf-8')
    console.log(`  [${lang}] ${items.length} Dracorunes`)
  }
}

if (process.argv[1]?.endsWith('fetch-dracorunes.ts')) main().catch(error => { console.error(error); process.exitCode = 1 })
