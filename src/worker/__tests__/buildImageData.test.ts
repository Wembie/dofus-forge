import { describe, it, expect, vi } from 'vitest'

vi.mock('../data.ts', () => ({
  toDataUri: async () => undefined,
  statIconDataUri: async () => undefined,
}))

import { buildOgImageData } from '../buildImageData.ts'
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

  it('does not crash on a malformed stored snapshot', async () => {
    const broken = meta({ snapshot: { v: 1 } as unknown as BuildSnapshot })
    await expect(run(broken)).resolves.toMatchObject({ title: 'Build' })
  })

  it("shows the stats with the build's Dracorunes applied", async () => {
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
