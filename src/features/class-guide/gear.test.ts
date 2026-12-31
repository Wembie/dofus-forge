import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import { loadClassGuide } from '@/data/classGuide.server.ts'
import { decodeBuild } from '@/features/share/codec.ts'
import { snapshotStats } from '@/features/builds/snapshotStats.ts'
import { transformDracorune, type Dracorune } from '@/engine/dracorunes.ts'
import type { GearData } from './gear.ts'
import type { ClassPatch } from './patch.ts'
import { GAME_CLASSES } from '@/data/classes.generated.ts'
import { GUIDE_LEVELS, gearSnapshot } from './gear.ts'

const ROOT = join(__dirname, '..', '..', '..')
const read = <T>(path: string) => JSON.parse(readFileSync(join(ROOT, 'public', 'data', path), 'utf8')) as T

describe('class gear', () => {
  const data = read<GearData>('class-gear.json')
  const equipment = read<AppItem[]>('en/equipment.json')
  const sets = read<AppSet[]>('en/sets.json')

  it('has every element at every guide level plus PvP, each meeting its minimums with real items', () => {
    const ids = new Set(equipment.map(i => i.ankama_id))
    const expected = (['earth', 'fire', 'water', 'air'] as const).flatMap(el => [...GUIDE_LEVELS.map(l => `${el}-${l}`), `pvp-${el}-200`])
    expect(data.builds.map(b => b.id).sort()).toEqual(expected.sort())
    expect(data.gameVersion).toBe(read<{ gameVersion: string }>('version.json').gameVersion)
    for (const b of data.builds) {
      expect(b.met, b.id).toBe(b.total)
      for (const id of Object.values(b.equipped)) expect(ids.has(id), `${b.id} ${id}`).toBe(true)
      for (const id of Object.values(b.equipped)) expect(equipment.find(i => i.ankama_id === id)!.level, `${b.id} ${id}`).toBeLessThanOrEqual(b.level)
    }
  })

  // Schema 1 kept each rune as the conversion left it, which the planner refuses.
  it.skipIf(data.schema < 2)('keeps every Dracorune once loaded, with the stats the Forge computed', () => {
    const lost: string[] = []
    for (const b of data.builds.filter(x => x.dracorunes)) {
      const snap = gearSnapshot(b, 'cra')
      for (const [slot, d] of Object.entries(b.dracorunes!)) {
        const item = equipment.find(i => i.ankama_id === d.i)!
        if (!transformDracorune(item, snap.r?.[slot] ?? {}, { kind: d.k, from: d.f, to: d.t } as Dracorune)) lost.push(`${b.id} ${slot}`)
      }
      const stats = snapshotStats(snap, equipment, sets) as unknown as Record<string, number>
      for (const [key, value] of Object.entries(b.stats)) if (stats[key] !== value) lost.push(`${b.id} ${key} forge=${value} planner=${stats[key]}`)
    }
    expect(lost).toEqual([])
  })

  it('opens in the planner, which shows the stats the page lists', async () => {
    const guide = await loadClassGuide('en', 'cra')
    const builds = guide!.gear!.elements.flatMap(e => e.builds)
    expect(builds).toHaveLength(32)
    const out: string[] = []
    for (const b of builds) {
      const snap = decodeBuild(b.code)
      expect(snap, b.id).not.toBeNull()
      expect(snap!.c).toBe('cra')
      expect(snap!.l).toBe(b.level)
      expect(snap!.e.filter(id => id != null)).toHaveLength(b.pieces.length)
      const stats = snapshotStats(snap!, equipment, sets) as unknown as Record<string, number>
      for (const st of b.stats) if (stats[st.key] !== st.value) out.push(`${b.id} ${st.key} page=${st.value} planner=${stats[st.key]}`)
      const value = (key: string) => b.stats.find(st => st.key === key)?.value ?? 0
      expect(value('ap'), b.id).toBeGreaterThanOrEqual(6)
      expect(value('mp'), b.id).toBeGreaterThanOrEqual(3)
      expect(value('maxHp'), b.id).toBeGreaterThan(0)
    }
    expect(out).toEqual([])
  })
})

describe('class patch', () => {
  it('compares every class with the previous patch, up to the current game data', () => {
    const patch = read<ClassPatch>('class-patch.json')
    const current = read<{ gameVersion: string }>('version.json').gameVersion
    expect(patch.to).toBe(current)
    expect(patch.patch).toBe(current.split('.').slice(0, 2).join('.'))
    expect(patch.from.split('.').slice(0, 2).join('.')).not.toBe(patch.patch)
    for (const cls of GAME_CLASSES) {
      const c = patch.classes[cls.id]
      expect(c, cls.id).toBeDefined()
      expect(c.isNew || Boolean(patch.base[cls.id]), cls.id).toBe(true)
    }
  })
})
