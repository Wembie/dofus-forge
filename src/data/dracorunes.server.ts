import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DRACORUNE_IDS } from '@/engine/dracorunes.ts'
import type { PathLang } from '@/i18n/langPath.ts'
import { itemImageUrl } from './loaders.ts'

// Runs while prerendering, reading the same file the planner fetches.
const DATA = join(process.cwd(), 'public', 'data')

export type DracoruneKind = keyof typeof DRACORUNE_IDS
export const DRACORUNE_KINDS: DracoruneKind[] = ['air', 'fire', 'water', 'earth', 'ivory', 'ebony']

/** The six Dracorunes with their official name and icon in `lang`, in a fixed order. */
export async function loadDracorunes(lang: PathLang) {
  const file = JSON.parse(await readFile(join(DATA, lang, 'dracorunes.json'), 'utf-8')) as {
    items: { ankama_id: number; name: string; image_url: string | null }[]
  }
  const byId = new Map(file.items.map(it => [it.ankama_id, it]))
  return DRACORUNE_KINDS.flatMap(kind => {
    const item = byId.get(DRACORUNE_IDS[kind])
    return item ? [{ kind, name: item.name, image: itemImageUrl(item.image_url) }] : []
  })
}

export type DracoruneEntry = Awaited<ReturnType<typeof loadDracorunes>>[number]
