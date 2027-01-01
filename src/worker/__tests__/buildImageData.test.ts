import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

vi.mock('../data.ts', () => ({
  toDataUri: async () => undefined,
  statIconDataUri: async () => undefined,
}))

import { buildOgImageData, summarizeBuild } from '../buildImageData.ts'
import type { BuildMeta } from '../supabase.ts'
import type { BuildSnapshot } from '../../store/buildStore.ts'

const meta = (extra: Partial<BuildMeta> = {}): BuildMeta => ({
  name: 'Build', class_slug: 'iop', level: 200, gender: 'male', visibility: 'public', updated_at: '',
  profiles: { username: 'ana' },
  snapshot: { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: [] } as unknown as BuildSnapshot,
  ...extra,
})

const run = (build: BuildMeta) => buildOgImageData({} as Fetcher, 'https://x', build, [], [], 'Yopuka', {})

describe('OG image data', () => {
  it('uses the female portrait for builds stored with gender "female"', async () => {
    expect((await run(meta({ gender: 'female' }))).gender).toBe('female')
    expect((await run(meta({ gender: 'male' }))).gender).toBe('male')
  })

  it('leaves out emoji the card fonts cannot draw, and uses the class when nothing is left', async () => {
    expect((await run(meta({ name: '🔥 Ocra aire 🏹' }))).title).toBe('Ocra aire')
    expect((await run(meta({ name: '🔥🏹' }))).title).toBe('Yopuka')
    expect((await run(meta({ name: 'x'.repeat(200) }))).title).toHaveLength(60)
  })

  it.each([
    ['en', ['AP', 'MP', 'HP'], 'Lvl 200', 'by ana', 'Equipment', 'Characteristics'],
    ['es', ['PA', 'PM', 'PV'], 'Nv. 200', 'de ana', 'Equipo', 'Características'],
    ['fr', ['PA', 'PM', 'PV'], 'Niv. 200', 'par ana', 'Équipement', 'Caractéristiques'],
    ['pt', ['PA', 'PM', 'PV'], 'Nv. 200', 'de ana', 'Equipamento', 'Características'],
  ])('writes every label of the card in its language (%s)', async (lang, badges, levelLabel, ownerLabel, equipmentTitle, charsTitle) => {
    const labels = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', `public/locales/${lang}/translation.json`), 'utf8'))
    const data = await buildOgImageData({} as Fetcher, 'https://x', meta(), [], [], 'Yopuka', labels)
    expect(data).toMatchObject({ levelLabel, ownerLabel, equipmentTitle, charsTitle, noItemsLabel: labels.export_no_equipment })
    expect(data.badges.map(b => b.label)).toEqual(badges)
  })

  it('does not crash on a malformed stored snapshot', async () => {
    const broken = meta({ snapshot: { v: 1 } as unknown as BuildSnapshot })
    await expect(run(broken)).resolves.toMatchObject({ title: 'Build' })
  })

  // wrangler bundles the Worker without Vite's define for the game version.
  it.each(['with', 'without'])("shows the stats with the build's Dracorunes applied (%s the build-time game version)", async define => {
    if (define === 'without') vi.stubGlobal('__DOFUS_VERSION__', undefined)
    vi.resetModules()
    const { buildOgImageData } = await import('../buildImageData.ts')
    vi.unstubAllGlobals()
    const cape = { ankama_id: 2, name: 'Cape', slot: 'cape', set_id: null, image_url: null, effects: [{ stat: 'Intelligence', min: 190, max: 190 }] }
    const e = Array.from({ length: 17 }, (_, i) => (i === 1 ? 2 : null))
    const snapshot = (dr?: object) => ({ v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e, dr }) as unknown as BuildSnapshot
    const chars = async (dr?: object) => {
      const data = await buildOgImageData({} as Fetcher, 'https://x', meta({ snapshot: snapshot(dr) }), [cape], [], 'Yopuka', {})
      return Object.fromEntries(data.chars.map(c => [c.label, c.value]))
    }
    expect(await chars()).toMatchObject({ intelligence: 190 })
    const converted = await chars({ cape: { i: 2, k: 'element', f: 'fire', t: 'water' } })
    expect(converted.intelligence).toBeUndefined()
    expect(converted).toMatchObject({ chance: 190 })
  })
})

describe('build card stats', () => {
  it('counts one AP exo however many pieces carry it, as the planner does', async () => {
    const pieces = [{ ankama_id: 1, name: 'Hat', slot: 'hat' }, { ankama_id: 2, name: 'Cape', slot: 'cape' }].map(p => ({ ...p, set_id: null, image_url: null, effects: [] }))
    const e = Array.from({ length: 17 }, (_, i) => (i < 2 ? i + 1 : null))
    const ap = async (r?: object) =>
      (await buildOgImageData({} as Fetcher, 'https://x', meta({ snapshot: { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e, r } as unknown as BuildSnapshot }), pieces, [], 'Yopuka', {})).summary?.ap
    const bare = await ap()
    expect(await ap({ hat: { AP: 1 }, cape: { AP: 1 } })).toBe(bare! + 1)
  })
})

describe('build summary for the preview text', () => {
  const item = (id: number, setId: number | null, effects: { stat: string; min: number; max: number }[] = []) =>
    ({ ankama_id: id, name: `I${id}`, slot: 'hat', set_id: setId, image_url: null, effects })
  const stats = (extra: Record<string, number>) => ({ ap: 11, mp: 6, range: 2, maxHp: 4000, strength: 0, intelligence: 0, chance: 0, agility: 0, ...extra }) as never

  it('picks every element close to the strongest one', () => {
    expect(summarizeBuild(stats({ intelligence: 900, agility: 850, chance: 100 }), [], [])?.elements).toEqual(['fire', 'air'])
    expect(summarizeBuild(stats({}), [], [])?.elements).toEqual([])
  })

  it('names the set with the most equipped pieces, and none for single pieces', () => {
    const sets = [{ ankama_id: 1, name: 'Ougah Set', items: [], bonuses: {} }, { ankama_id: 2, name: 'Other Set', items: [], bonuses: {} }]
    expect(summarizeBuild(stats({}), [item(1, 1), item(2, 1), item(3, 2)], sets)?.set).toBe('Ougah Set')
    expect(summarizeBuild(stats({}), [item(1, 1), item(3, 2)], sets)?.set).toBeUndefined()
    const ring = item(4, 1)
    expect(summarizeBuild(stats({}), [ring, ring], sets)?.set).toBeUndefined()
  })

  it('comes with the card data, computed from the same stats', async () => {
    const data = await run(meta())
    expect(data.summary).toMatchObject({ elements: [] })
    expect(data.summary?.ap).toBe(data.badges.find(b => b.label === 'AP')?.value)
  })

  it('is null without a class', () => {
    expect(summarizeBuild(null, [], [])).toBeNull()
  })
})
