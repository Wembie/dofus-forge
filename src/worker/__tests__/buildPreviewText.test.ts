import { describe, it, expect } from 'vitest'
import { buildPreviewDescription, DESCRIPTION_MAX, encodeSummary, parseSummary } from '../buildPreviewText.ts'
import type { BuildSummary } from '../buildImageData.ts'

const ES = {
  growth_build_seo_summary: 'Build de {{class}} nivel {{level}}: {{stats}}.',
  growth_build_seo_hp: 'PV',
  growth_build_seo_elements: 'Elementos: {{elements}}.',
  growth_build_seo_set: 'Con {{set}}.',
  stat_ap: 'PA', stat_mp: 'PM', stat_range: 'Alcance',
  elem_fire: 'Fuego', elem_air: 'Aire', elem_omni: 'Omni',
}
const summary = (extra: Partial<BuildSummary> = {}): BuildSummary =>
  ({ ap: 12, mp: 6, range: 5, hp: 14250, elements: ['fire', 'air'], set: 'Set de jalató', ...extra })

describe('build preview description', () => {
  it('lists AP, MP, range, HP, the main elements and the main set in the page language', () => {
    expect(buildPreviewDescription('es', ES, 'Cra', 200, summary()))
      .toBe('Build de Cra nivel 200: 12 PA, 6 PM, 5 Alcance, 14.250 PV. Elementos: Fuego / Aire. Con Set de jalató.')
  })

  it('falls back to English wording when the translation lacks the keys', () => {
    expect(buildPreviewDescription('en', {}, 'Cra', 200, summary({ set: undefined, elements: [] })))
      .toBe('Cra build, level 200: 12 AP, 6 MP, 5 Range, 14,250 HP.')
  })

  it('omits a zero range and calls four elements Omni', () => {
    const text = buildPreviewDescription('es', ES, 'Cra', 200, summary({ range: 0, elements: ['earth', 'fire', 'water', 'air'] }))
    expect(text).not.toContain('Alcance')
    expect(text).toContain('Elementos: Omni.')
  })

  it('stays within the preview length, keeping the numbers', () => {
    const text = buildPreviewDescription('es', ES, 'Cra', 200, summary({ set: 'S'.repeat(80) }))
    expect(Array.from(text).length).toBeLessThanOrEqual(DESCRIPTION_MAX)
    expect(text).not.toContain('SSS')
    expect(text).toContain('Elementos')
    const long = buildPreviewDescription('es', ES, 'C'.repeat(200), 200, summary())
    expect(Array.from(long).length).toBeLessThanOrEqual(DESCRIPTION_MAX)
    expect(long.endsWith('…')).toBe(true)
  })
})

describe('stored summary', () => {
  it('round-trips', () => {
    expect(parseSummary(encodeSummary(summary()))).toEqual(summary())
  })

  it('rejects anything that is not a summary we wrote', () => {
    expect(parseSummary(undefined)).toBeNull()
    expect(parseSummary('not json')).toBeNull()
    expect(parseSummary('{"ap":"12","mp":6,"range":0,"hp":1,"elements":[]}')).toBeNull()
    expect(parseSummary('null')).toBeNull()
    expect(parseSummary('{"ap":1,"mp":6,"range":0,"hp":1,"elements":["fire","<b>"],"set":3}')).toEqual({ ap: 1, mp: 6, range: 0, hp: 1, elements: ['fire'] })
  })
})
