import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppItem } from '@/data/loaders.ts'
import { localizeEquipment } from '@/data/localizeItems.ts'
import { conditionText, fmtValue } from '../statDisplay.ts'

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

  it('never shows the raw placeholder of the level condition', () => {
    expect(conditionText({ stat: 'Be level {0} or higher', operator: '<', value: 6 }, key)).toBe('level < 6')
  })
})

describe('fmtValue', () => {
  it('shows a malus that starts at zero as a range (Pandasiman Training Shield)', () => {
    expect(fmtValue(0, -10, 'a')).toBe('0 a -10')
  })

  it('keeps the other shapes', () => {
    expect([fmtValue(5, 0), fmtValue(-5, 0), fmtValue(3, 8), fmtValue(-500, -401, 'a'), fmtValue(0, 0)]).toEqual(['+5', '-5', '+3–8', '-401 a -500', '+0'])
  })
})
