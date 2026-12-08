import { describe, expect, it } from 'vitest'
import { DRACORUNE_TYPE_ID, pickDracorunes } from '../fetch-dracorunes.ts'

const rune = (ankama_id: number, name: string, icon = 26000 + ankama_id) => ({
  ankama_id, name, level: 200, description: `${name} flavor`,
  type: { id: DRACORUNE_TYPE_ID, name: 'Dracorune' },
  image_urls: { icon: `https://api.dofusdu.de/dofus3/v1/img/item/${icon}-64.png`, sd: `https://api.dofusdu.de/dofus3/v1/img/item/${icon}-128.png` },
})
const SIX = [31573, 31564, 31565, 31566, 31569, 31571].map(id => rune(id, `Dracorune ${id}`))
const OTHER = { ankama_id: 1, name: 'Wheat', type: { id: 41, name: 'Cereal' }, image_urls: { sd: 'https://api.dofusdu.de/dofus3/v1/img/item/1-128.png' } }

describe('pickDracorunes', () => {
  it('keeps only the Dracorune type, sorted, with self-hosted icons and flavor text', () => {
    const items = pickDracorunes([OTHER, ...SIX], '3.8.2.5')
    expect(items.map(it => it.ankama_id)).toEqual([31564, 31565, 31566, 31569, 31571, 31573])
    expect(items[0]).toMatchObject({ name: 'Dracorune 31564', description: 'Dracorune 31564 flavor', image_url: '/img/item/57564-128.png' })
  })

  it('accepts an empty list before Dofus 3.8', () => {
    expect(pickDracorunes([OTHER], '3.7.14.18')).toEqual([])
  })

  it('refuses a partial list from 3.8 on', () => {
    expect(() => pickDracorunes([OTHER, ...SIX.slice(0, 5)], '3.8.2.5')).toThrow('5 of 6')
    const noIcon = SIX.map((r, i) => i === 0 ? { ...r, image_urls: undefined } : r)
    expect(() => pickDracorunes(noIcon, '3.8.2.5')).toThrow('5 of 6')
  })
})
