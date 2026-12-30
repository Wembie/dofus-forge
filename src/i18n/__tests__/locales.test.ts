import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import i18next from 'i18next'

const LANGS = ['es', 'en', 'fr', 'pt'] as const
const ROOT = join(__dirname, '..', '..', '..')
const dicts = Object.fromEntries(
  LANGS.map(l => [l, JSON.parse(readFileSync(join(ROOT, 'public', 'locales', l, 'translation.json'), 'utf8')) as Record<string, string>]),
)

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

describe('locales', () => {
  it('every literal t(\'key\') used in src exists in all four languages (or as plural forms)', () => {
    const keys = new Set<string>()
    for (const file of sourceFiles(join(ROOT, 'src'))) {
      for (const m of readFileSync(file, 'utf8').matchAll(/\bt\(\s*['"]([a-z0-9_]+)['"]\s*(?=[,)])/g)) keys.add(m[1])
    }
    expect(keys.size).toBeGreaterThan(100)
    const missing: string[] = []
    for (const key of keys) {
      for (const lang of LANGS) {
        const d = dicts[lang]
        if (d[key] == null && d[`${key}_one`] == null && d[`${key}_other`] == null) missing.push(`${lang}: ${key}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('numbers are never formatted in the browser language instead of the site one', () => {
    const files = sourceFiles(join(ROOT, 'src')).filter(f => /\.toLocaleString\(\)/.test(readFileSync(f, 'utf8')))
    expect(files).toEqual([])
  })

  // The 0.4.0 study's keys (*_v4_*) were retired with it; none may come back.
  it('has no study keys left', () => {
    for (const lang of LANGS) expect(Object.keys(dicts[lang]).filter(k => k.includes('_v4_')), lang).toEqual([])
  })

  it('all four languages have the same keys', () => {
    const base = Object.keys(dicts.es).sort()
    for (const lang of LANGS) expect(Object.keys(dicts[lang]).sort(), lang).toEqual(base)
  })

  it('French and Portuguese call the stats what the game calls them', () => {
    type Item = { ankama_id: number; effects: { stat: string }[] }
    const items = (lang: string) => JSON.parse(readFileSync(join(ROOT, 'public', 'data', lang, 'equipment.json'), 'utf8')) as Item[]
    const english = items('en')
    const NAMES = { 'Lock': ['stat_lock', 'combat_lock'], 'Dodge': ['stat_dodge', 'combat_dodge'], 'Power': ['stat_power'], 'Pushback Damage': ['stat_push_damage'], 'Pushback Resistance': ['stat_push_res'] }
    for (const lang of ['fr', 'pt'] as const) {
      const local = new Map(items(lang).map(i => [i.ankama_id, i]))
      for (const [stat, keys] of Object.entries(NAMES)) {
        const item = english.find(i => i.effects.some(e => e.stat === stat) && local.has(i.ankama_id))!
        const official = local.get(item.ankama_id)!.effects[item.effects.findIndex(e => e.stat === stat)].stat.toLowerCase()
        // "Dommage Poussée" is "Dom Poussée" here: the last word is the name.
        for (const key of keys) expect(dicts[lang][key].toLowerCase().split(' ').at(-1), `${lang} ${key}`).toBe(official.split(' ').at(-1))
      }
    }
  })

  it('spells Dracorruna as the game does in Spanish and Portuguese', () => {
    for (const lang of ['es', 'pt'] as const) expect(Object.keys(dicts[lang]).filter(k => /dracoruna/i.test(dicts[lang][k])), lang).toEqual([])
  })

  it('collection build counts use singular / plural forms', async () => {
    const i18n = i18next.createInstance()
    await i18n.init({ lng: 'es', resources: { es: { translation: dicts.es }, en: { translation: dicts.en } } })
    expect(i18n.t('collections_builds_count', { count: 1 })).toBe('1 build')
    expect(i18n.t('collections_builds_count', { count: 3 })).toBe('3 builds')
    expect(i18n.t('collections_builds_count', { count: 1, lng: 'en' })).toBe('1 build')
  })
})
