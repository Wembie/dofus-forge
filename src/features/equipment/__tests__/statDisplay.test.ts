import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { localizeEquipment } from '@/data/localizeItems.ts'
import { ItemCard } from '../ItemCard.tsx'
import { ItemFactsList } from '../ItemFacts.tsx'
import { conditionLines, conditionText, fmtValue } from '../statDisplay.ts'

const equipment = (lang: string) => JSON.parse(readFileSync(join(__dirname, '../../../../public/data', lang, 'equipment.json'), 'utf8')) as AppItem[]
const key = (k: string) => k

describe('conditionText', () => {
  it.each([
    ['es', 'Bonus de sets < 2'],
    ['fr', 'Bonus de panoplies < 2'],
    ['pt', 'Bônus de conjuntos < 2'],
  ])('names the set bonus condition in %s and keeps the English name the engine reads', (lang, text) => {
    const trophy = localizeEquipment(equipment('en'), equipment(lang)).find(it => it.ankama_id === 16182)!
    const condition = trophy.conditions!.find(c => c.stat === 'Set bonus')!
    expect(conditionText(condition, key)).toBe(text)
  })

  it('uses the stat labels when there is one', () => {
    expect(conditionText({ stat: 'Strength', operator: '>', value: 300, label: 'Fuerza' }, key)).toBe('stat_strength > 300')
  })

  it.each([['en', 'or'], ['es', 'o'], ['fr', 'ou'], ['pt', 'ou']])('joins the alternatives of a condition in %s', (lang, or) => {
    const words = JSON.parse(readFileSync(join(__dirname, '../../../../public/locales', lang, 'translation.json'), 'utf8')) as Record<string, string>
    const hat = localizeEquipment(equipment('en'), equipment(lang)).find(it => it.ankama_id === 14063)!
    expect(hat.conditions!.map(c => conditionText(c, k => words[k]))).toEqual([`${words.stat_ap} < 12 ${or} ${words.stat_mp} < 6`])
  })

  it('never shows the raw placeholder of the level condition', () => {
    expect(conditionText({ stat: 'Be level {0} or higher', operator: '<', value: 6 }, key)).toBe('level < 6')
  })
})

describe('conditionLines', () => {
  const lines = (id: number) => conditionLines(equipment('en').find(it => it.ankama_id === id)!, key).map(l => l.text)

  it('says when nobody can wear an item, when only for a while, and when only with its set', () => {
    expect(lines(2155)).toEqual(['condition_unequippable'])  // Jiva Necklace
    expect(lines(8513)).toContain('condition_temporary')     // Bworknroll's Scalpel
    expect(lines(27284)).toEqual(['condition_only_set'])     // Khardboard Gelano
    expect(lines(19482)).toEqual([])                         // Necronyx Sword stays after its quest
  })

  it('shows on the item card', () => {
    const html = renderToStaticMarkup(createElement(ItemCard, { item: equipment('en').find(it => it.ankama_id === 27284)! }))
    expect(html).toContain('condition_only_set')
  })
})

describe('fmtValue', () => {
  it('shows a malus that starts at zero as a range (Pandasiman Training Shield)', () => {
    expect(fmtValue(0, -10, 'a')).toBe('0 a -10')
  })

  it('keeps the other shapes', () => {
    expect([fmtValue(5, 0), fmtValue(-5, 0), fmtValue(3, 8), fmtValue(-500, -401, 'a'), fmtValue(0, 0)]).toEqual(['+5', '-5', '+3–8', '-401 a -500', '+0'])
  })

  it('marks that malus as negative wherever the item is described', () => {
    const shield = equipment('en').find(it => it.ankama_id === 23501)!
    for (const html of [renderToStaticMarkup(createElement(ItemCard, { item: shield })), renderToStaticMarkup(createElement(ItemFactsList, { item: shield }))])
      expect(html.match(/is-negative/g)).toHaveLength(2)
  })
})
