import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PREVIEW_COLORS } from '../../data/visual.ts'
import { renderBuildSvg, type OgBuildData } from '../ogImage.ts'

const font = (name: string) => { const b = readFileSync(join(__dirname, '..', 'fonts', name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
const fonts = [
  { name: 'BarlowCondensed', data: font('BarlowCondensed-SemiBold.ttf'), weight: 600 as const, style: 'normal' as const },
  { name: 'Alegreya', data: font('Alegreya-SemiBold.ttf'), weight: 700 as const, style: 'normal' as const },
  { name: 'SourceSans3', data: font('SourceSans3-Regular.ttf'), weight: 400 as const, style: 'normal' as const },
  { name: 'IBMPlexMono', data: font('IBMPlexMono-Medium.ttf'), weight: 700 as const, style: 'normal' as const },
]
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const FOOTER_TOP = 582
const LOGO_LEFT = 960

const card = (title: string, items: number): OgBuildData => ({
  title, classLabel: 'Ocra', levelLabel: 'Nv. 200', gender: 'female', portraitUrl: PIXEL, logoUrl: PIXEL, ownerLabel: 'de someone',
  equipmentTitle: 'Equipo', noItemsLabel: 'Sin equipo', charsTitle: 'Características',
  items: Array.from({ length: items }, (_, i) => ({ label: `Dofus ${i}`, name: 'Montura del Venerable', iconUri: PIXEL })),
  badges: [{ label: 'PA', value: 12, color: '#f5c518' }], chars: [{ label: 'Vitalidad', value: 3000, color: '#e05252' }], footerText: 'dofusforge.com',
})
const attr = (tag: string, name: string) => Number(tag.match(new RegExp(` ${name}="([\\d.-]+)"`))?.[1])
/** The 20 px item icons, which only the equipment list draws. */
const icons = (svg: string) => [...svg.matchAll(/<image[^>]*>/g)].map(([tag]) => ({ x: attr(tag, 'x'), y: attr(tag, 'y'), size: attr(tag, 'width') })).filter(i => i.size === 20)
/** Rightmost and lowest points of the title: the first text drawn in the text color. */
function titleBox(svg: string) {
  const d = [...svg.matchAll(/<path[^>]*>/g)].map(([tag]) => tag).find(tag => tag.includes(`fill="${PREVIEW_COLORS.text}"`))!.match(/ d="([^"]+)"/)![1]
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
  return { right: Math.max(...n.filter((_, i) => i % 2 === 0)), bottom: Math.max(...n.filter((_, i) => i % 2 === 1)) }
}

describe('build share card layout', () => {
  it.each([1, 14, 15, 16, 17])('keeps %i items between the heading and the footer', async count => {
    const drawn = icons(await renderBuildSvg(card('Ocra aire', count), fonts))
    expect(drawn).toHaveLength(count)
    expect(Math.min(...drawn.map(i => i.y))).toBeGreaterThan(290)
    expect(Math.max(...drawn.map(i => i.y + i.size))).toBeLessThan(FOOTER_TOP - 10)
  })

  it.each(['W'.repeat(60), 'Ocra Aire Fuego 200 PvP 12PA 6PM 6AL critico distancia v2'])('keeps a long name on one line, clear of the logo: %s', async title => {
    const { right, bottom } = titleBox(await renderBuildSvg(card(title, 17), fonts))
    expect(right).toBeLessThan(LOGO_LEFT)
    expect(right).toBeGreaterThan(700)
    expect(bottom).toBeLessThan(80)
  })
})
