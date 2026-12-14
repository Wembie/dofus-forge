import type { DofusClass } from '@/engine/types.ts'
import { GAME_CLASSES } from '../../data/classes.generated.ts'

const BASE = import.meta.env.BASE_URL

export type Element = 'earth' | 'fire' | 'water' | 'air' | 'neutral' | 'multi'

export type ClassInfo = {
  id:        DofusClass
  name:      string
  element:   Element
  breed:     number   // game breed id
  imageUrl:  string   // male portrait
  imageFUrl: string   // female portrait
  logoUrl:   string   // faint class crest/weapon watermark, behind the character stage
  profileAvatars: boolean
}

// Curated presentation only: a missing entry never excludes a game class.
const PRESENTATION: Record<string, Element> = {
  cra: 'air', ecaflip: 'fire', eniripsa: 'water', enutrof: 'fire', eliotrope: 'multi',
  feca: 'earth', foggernaut: 'neutral', forgelance: 'earth', huppermage: 'multi', iop: 'earth',
  masqueraider: 'earth', osamodas: 'air', ouginak: 'earth', pandawa: 'water', rogue: 'fire',
  sacrier: 'neutral', sadida: 'earth', sram: 'air', xelor: 'air',
}

const PROFILE_AVATAR_CLASSES = new Set([...Object.keys(PRESENTATION), 'bellaphone'])

export function classCatalog(rows: readonly { id: string; name: string; breed: number }[]): ClassInfo[] {
  return rows.map(row => {
    const curated = Object.prototype.hasOwnProperty.call(PRESENTATION, row.id)
    const extension = curated ? 'webp' : 'png'
    return { ...row, id: row.id as DofusClass, element: curated ? PRESENTATION[row.id] : 'multi', profileAvatars: PROFILE_AVATAR_CLASSES.has(row.id),
      imageUrl: `${BASE}data/classes/${row.id}.${extension}`, imageFUrl: `${BASE}data/classes/${row.id}-f.${extension}`,
      logoUrl: `${BASE}data/classes/logos/${row.breed}.png` }
  })
}

export const CLASS_DATA = classCatalog(GAME_CLASSES)

export const ELEMENT_COLORS: Record<Element, string> = {
  earth:   'border-forge-earth   text-forge-earth',
  fire:    'border-forge-fire    text-forge-fire',
  water:   'border-forge-water   text-forge-water',
  air:     'border-forge-air     text-forge-air',
  neutral: 'border-forge-neutral text-forge-neutral',
  multi:   'border-forge-gold    text-forge-gold',
}

export const ELEMENT_HEX: Record<Element, string> = {
  earth:   '#b8860b',
  fire:    '#dc4e22',
  water:   '#2a8fd4',
  air:     '#6ab04c',
  neutral: '#9b9b9b',
  multi:   '#c9a84c',
}
