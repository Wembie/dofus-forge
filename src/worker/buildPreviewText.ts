import type { BuildSummary } from './buildImageData.ts'
import type { Lang } from './data.ts'
import { interpolate } from './ogRender.ts'

/** customMetadata field of a stored build card that holds its BuildSummary. */
export const SUMMARY_META_KEY = 'summary'

// Link previews cut descriptions around this length (Google ~155, Discord and
// WhatsApp a little more).
export const DESCRIPTION_MAX = 160

const ELEMENTS = ['earth', 'fire', 'water', 'air'] as const
const LOCALE: Record<Lang, string> = { en: 'en-US', es: 'es-ES', fr: 'fr-FR', pt: 'pt-BR' }

// English defaults: a deploy whose translation files lack a key still reads well.
const DEFAULTS: Record<string, string> = {
  growth_build_seo_summary: '{{class}} build, level {{level}}: {{stats}}.',
  growth_build_seo_hp: 'HP',
  growth_build_seo_elements: 'Elements: {{elements}}.',
  growth_build_seo_set: 'With {{set}}.',
  stat_ap: 'AP',
  stat_mp: 'MP',
  stat_range: 'Range',
  elem_omni: 'Omni',
  elem_earth: 'Earth',
  elem_fire: 'Fire',
  elem_water: 'Water',
  elem_air: 'Air',
}

export function encodeSummary(summary: BuildSummary): string {
  return JSON.stringify(summary)
}

/** The stored summary, or null when it is missing or not one we wrote. */
export function parseSummary(raw: string | undefined): BuildSummary | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Record<string, unknown>
    const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
    if (!v || !num(v.ap) || !num(v.mp) || !num(v.range) || !num(v.hp) || !Array.isArray(v.elements)) return null
    const elements = v.elements.filter((e): e is BuildSummary['elements'][number] => (ELEMENTS as readonly unknown[]).includes(e))
    const set = typeof v.set === 'string' && v.set ? v.set : undefined
    return { ap: v.ap as number, mp: v.mp as number, range: v.range as number, hp: v.hp as number, elements, ...(set ? { set } : {}) }
  } catch {
    return null
  }
}

function clip(text: string, max: number): string {
  const chars = Array.from(text)
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : text
}

/**
 * "Cra build, level 200: 12 AP, 6 MP, 6 Range, 4,250 HP. Elements: Fire / Air.
 * With Ougah Set." The set, then the elements, are dropped before the text is
 * cut, so the numbers survive a long class or set name.
 */
export function buildPreviewDescription(lang: Lang, translation: Record<string, string>, classLabel: string, level: number, summary: BuildSummary): string {
  const t = (key: string, vars: Record<string, string | number> = {}) => interpolate(translation[key] ?? DEFAULTS[key] ?? key, vars)
  const n = new Intl.NumberFormat(LOCALE[lang])
  const stats = [
    `${n.format(summary.ap)} ${t('stat_ap')}`,
    `${n.format(summary.mp)} ${t('stat_mp')}`,
    ...(summary.range !== 0 ? [`${n.format(summary.range)} ${t('stat_range')}`] : []),
    `${n.format(summary.hp)} ${t('growth_build_seo_hp')}`,
  ].join(', ')
  const lead = t('growth_build_seo_summary', { class: classLabel, level, stats })
  const elements = summary.elements.length === 0
    ? ''
    : t('growth_build_seo_elements', { elements: summary.elements.length === ELEMENTS.length ? t('elem_omni') : summary.elements.map(e => t(`elem_${e}`)).join(' / ') })
  const set = summary.set ? t('growth_build_seo_set', { set: summary.set }) : ''

  for (const parts of [[lead, elements, set], [lead, elements], [lead]]) {
    const text = parts.filter(Boolean).join(' ')
    if (Array.from(text).length <= DESCRIPTION_MAX) return text
  }
  return clip(lead, DESCRIPTION_MAX)
}
