// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import i18n from '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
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
