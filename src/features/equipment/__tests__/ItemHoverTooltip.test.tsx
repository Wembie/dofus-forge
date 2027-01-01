// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import i18n from '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { ItemFactsList } from '../ItemFacts.tsx'
import { ItemHoverTooltip } from '../ItemHoverTooltip.tsx'

const item: AppItem = { ankama_id: 1, name: 'Gobball Hat', level: 20, type: 'Hat', slot: 'hat', effects: [{ stat: 'Vitality', min: 10, max: 20 }], set_id: null, image_url: null }
const anchor = (left: number, width = 48) => ({ left, right: left + width, top: 100, bottom: 148, width, height: 48, x: left, y: 100, toJSON: () => ({}) }) as DOMRect

function placed(viewport: number, at: DOMRect) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: viewport })
  render(<ItemHoverTooltip item={item} anchor={at} />)
  const box = document.body.querySelector<HTMLElement>('.fixed.z-\\[9999\\]')!
  return { left: parseFloat(box.style.left), width: parseFloat(box.style.width) }
}

afterEach(cleanup)

it('shows the item type through its translation', () => {
  i18n.addResource('es', 'translation', 'item_type_Hat', 'Sombrero')
  render(<ItemHoverTooltip item={item} anchor={anchor(100)} />)
  expect(document.body.querySelector('.item-card-meta')!.textContent).toBe('level 20 · Sombrero')
})

describe('ItemHoverTooltip placement', () => {
  it('sits right of the piece on desktop, as before', () => {
    expect(placed(1440, anchor(100))).toEqual({ left: 156, width: 288 })
  })

  it('flips left of the piece near the right edge, as before', () => {
    expect(placed(1440, anchor(1300))).toEqual({ left: 1300 - 288 - 8, width: 288 })
  })

  it('stays inside a 320 px phone when neither side has room', () => {
    for (const x of [20, 150, 260]) {
      const { left, width } = placed(320, anchor(x))
      expect(left).toBeGreaterThanOrEqual(8)
      expect(left + width).toBeLessThanOrEqual(312)
      cleanup()
    }
  })
})

describe('weapon attack lines', () => {
  const weapon = (effects: AppItem['effects']): AppItem => ({ ...item, slot: 'weapon', effects })
  const lines = (it: AppItem) => {
    cleanup()
    const card = render(<ItemHoverTooltip item={it} anchor={anchor(100)} />)
    const texts = [...document.body.querySelectorAll('.item-card-lines li')].map(li => li.textContent)
    card.unmount()
    render(<ItemFactsList item={it} />)
    expect([...document.body.querySelectorAll('.facts-effects li')].map(li => li.textContent?.replace('–', 'range_sep_neg'))).toEqual(texts)
    return texts
  }

  it('names heals as heals, not as steals', () => {
    expect(lines(weapon([{ stat: 'Fire heals', min: 1, max: 100, effect_id: 261 }, { stat: 'Neutral heals', min: 26, max: 30, effect_id: 278 }])))
      .toEqual(['1 range_sep_neg 100stat_fire_heal', '26 range_sep_neg 30stat_neutral_heal'])
  })

  it('shows push, pull and advance on weapons, and nowhere else', () => {
    const moves: AppItem['effects'] = [
      { stat: 'Pushes back cell', min: 1, max: 0, effect_id: 225 },
      { stat: 'Attracts by cell', min: 2, max: 0, effect_id: 255 },
      { stat: 'Advances by cell', min: 1, max: 0, effect_id: 258 },
    ]
    expect(lines(weapon(moves))).toEqual(['spell_push', 'spell_pull', 'spell_advance'])
    expect(lines({ ...item, effects: moves })).toEqual([])
  })
})
