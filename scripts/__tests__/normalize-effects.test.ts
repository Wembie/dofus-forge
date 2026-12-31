import { describe, expect, it } from 'vitest'
import { normalizeItem, normalizeSet } from '../lib/normalize.ts'

describe('normalizeItem special spell effects', () => {
  it('preserves localized game text for spell effects without adding it to regular stats', () => {
    const item = normalizeItem({
      ankama_id: 1,
      name: 'Example hat',
      type: { name: 'Hat' },
      effects: [
        {
          int_minimum: 32453,
          int_maximum: 0,
          type: { id: 276, name: ': + cast per turn' },
          formatted: 'Abolition Arrow: +1 casts per turn',
        },
        {
          int_minimum: 10,
          int_maximum: 20,
          type: { id: 6, name: 'Strength' },
          formatted: '+10 to 20 Strength',
        },
        {
          int_minimum: 1,
          int_maximum: 0,
          type: { id: 123, name: 'Number of victims:' },
          formatted: 'Number of victims:',
        },
      ],
    })

    expect(item.effects).toEqual([
      {
        stat: ': + cast per turn',
        min: 32453,
        max: 0,
        effect_id: 276,
        formatted: 'Abolition Arrow: +1 casts per turn',
      },
      { stat: 'Strength', min: 10, max: 20, effect_id: 6 },
      { stat: 'Number of victims:', min: 1, max: 0, effect_id: 123 },
    ])
  })
})

describe('the passive air damage bonus', () => {
  const passive = { int_minimum: 14, int_maximum: 18, type: { id: 47, name: 'Air damage' } }
  const hit = { int_minimum: 9, int_maximum: 11, type: { id: 189, name: 'Air damage' } }

  it('is named like the other four, on items and set bonuses, and never like the weapon hit', () => {
    const sword = normalizeItem({ ankama_id: 1, name: 'Sword', type: { name: 'Sword' }, is_weapon: true, effects: [hit, passive] })
    expect(sword.effects.map(e => [e.stat, e.effect_id])).toEqual([['Air damage', 189], ['Air Damage', 47]])
    expect(normalizeSet({ ankama_id: 1, effects: { 2: [passive] } }).bonuses[2]).toEqual([{ stat: 'Air Damage', min: 14, max: 18 }])
  })
})

describe('item conditions', () => {
  const ask = (name: string, operator: string, int_value: number) => ({ is_operand: true, condition: { operator, int_value, element: { name } } })
  const all = (...children: object[]) => ({ is_operand: false, relation: 'and', children })
  const any = (...children: object[]) => ({ is_operand: false, relation: 'or', children })
  const read = (conditions: object) => normalizeItem({ ankama_id: 1, conditions: conditions as never }).conditions
  const S = { stat: 'Strength', operator: '>', value: 299 }, I = { ...S, stat: 'Intelligence' }, C = { ...S, stat: 'Chance' }
  const [s, i, c] = [S, I, C].map(x => ask(x.stat, x.operator, x.value))

  it('keep "and" as separate conditions and "or" as alternatives of one', () => {
    expect(read(s)).toEqual([S])
    expect(read(all(all(s, i), c))).toEqual([S, I, C])
    expect(read(any(any(s, i), c))).toEqual([{ ...S, or: [I, C] }])
    expect(read(all(s, any(i, c)))).toEqual([S, { ...I, or: [C] }])
    expect(read(any(all(s, i), c))).toEqual([{ ...S, or: [C] }, { ...I, or: [C] }])
  })

  it('ignore the parts the source leaves empty', () => {
    expect(read(all(s, { is_operand: true, condition: {} }))).toEqual([S])
    expect(read(any({ is_operand: true }, s))).toEqual([S])
    expect(read(any())).toBeUndefined()
  })
})
