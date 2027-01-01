// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import '@/test/i18n.ts'
import type { StatBlock } from '@/engine/types.ts'
import { NO_STATS, type DamageSpell } from '../forgeDamage.ts'
import { RotationPanel } from '../RotationPanel.tsx'
import type { ComboDamageFn } from '../rotation.ts'

afterEach(cleanup)

function spell(id: number, name: string, ap: number, maxPerTurn: number): DamageSpell {
  return {
    spell: { id, name, element: 'neutral', is_variant: false, image_url: `/img/${id}.png`, levels: [{ grade: 1, ap, minRange: 1, maxRange: 1, maxPerTurn, critChance: 0, effects: [] }] },
    elements: ['neutral'], ap, maxPerTurn, critChance: 0, minRange: 1, maxRange: 1,
    normal: [{ element: 'neutral', min: 1, max: 1, share: 1 }], crit: [], source: 'direct', extras: [],
  }
}

const BASE: Record<number, number> = { 1: 100, 2: 150, 3: 60 }
const flat: ComboDamageFn = casts => {
  const perCast = casts.map(c => ({ spellId: c.spell.spell.id, damage: BASE[c.spell.spell.id] * c.times }))
  return { total: perCast.reduce((t, p) => t + p.damage, 0), perCast, notes: [] }
}
const spells = [spell(1, 'Pressure', 3, 2), spell(2, 'Fracture', 4, 1), spell(3, 'Fervour', 2, 3)]
const stats = NO_STATS as StatBlock

describe('RotationPanel', () => {
  it('lists the best rotation and two alternatives, each cast with its AP and damage', () => {
    render(<RotationPanel spells={spells} stats={stats} hit="expected" ap={7} damage={flat} />)
    const list = screen.getByRole('list', { name: 'optimizer_rotation_label' })
    const rotations = within(list).getAllByRole('listitem').filter(li => li.parentElement === list)
    expect(rotations).toHaveLength(3)
    expect(within(rotations[0]).getByText('optimizer_rotation_best')).toBeTruthy()
    expect(within(rotations[0]).getByText('Pressure')).toBeTruthy()
    expect(within(rotations[0]).getByText('Fracture')).toBeTruthy()
    expect(within(rotations[0]).queryByText('optimizer_rotation_gap')).toBeNull()
    expect(within(rotations[1]).getByText('optimizer_rotation_alt')).toBeTruthy()
    expect(within(rotations[1]).getByText('optimizer_rotation_gap')).toBeTruthy()
    const casts = within(rotations[0]).getAllByRole('listitem')
    expect(casts).toHaveLength(2)
    expect(casts.map(li => li.querySelector('.fg-rotation-dmg')!.textContent).sort()).toEqual(['100', '150'])
    expect(screen.getByRole('region', { name: 'optimizer_rotation_title' })).toBeTruthy()
  })

  it('says so when no spell fits the AP', () => {
    render(<RotationPanel spells={spells} stats={stats} hit="expected" ap={1} damage={flat} />)
    expect(screen.getByText('optimizer_rotation_empty')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
  })
})
