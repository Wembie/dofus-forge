// The game data the bench forges against, read from one pinned commit
// (pin.json) instead of the working tree: an hourly data refresh must not
// move the baseline, only an engine change may. Moving the pin means a new
// baseline (see README.md).
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import type { AppSpell } from '@/data/spellLoaders.ts'

export type Pin = { gameVersion: string; commit: string }

export const BENCH_DIR = join(import.meta.dirname, '.')

export function readPin(): Pin {
  const pin = JSON.parse(readFileSync(join(BENCH_DIR, 'pin.json'), 'utf8')) as Pin
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(pin.gameVersion) || !/^[0-9a-f]{40}$/.test(pin.commit)) throw new Error('bench/forge/pin.json: expected a game version and a full commit sha')
  return pin
}

/** A data file as it was at the pinned commit. */
export function pinnedJson<T>(pin: Pin, path: string): T {
  const text = execFileSync('git', ['show', `${pin.commit}:${path}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
  return JSON.parse(text) as T
}

export type Catalog = {
  pin: Pin
  equipment: AppItem[]
  sets: AppSet[]
  spells: (classSlug: string) => AppSpell[]
}

export function loadCatalog(pin: Pin = readPin()): Catalog {
  const spells = new Map<string, AppSpell[]>()
  return {
    pin,
    equipment: pinnedJson<AppItem[]>(pin, 'public/data/en/equipment.json'),
    sets: pinnedJson<AppSet[]>(pin, 'public/data/en/sets.json'),
    spells: classSlug => {
      let list = spells.get(classSlug)
      if (!list) {
        list = pinnedJson<{ spells: AppSpell[] }>(pin, `public/data/en/spells/${classSlug}.json`).spells
        spells.set(classSlug, list)
      }
      return list
    },
  }
}
