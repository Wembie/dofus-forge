// @vitest-environment jsdom
import '@/test/i18n.ts'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { AppItem } from '@/data/loaders.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { RuneModal } from '../RuneModal.tsx'
import { runeImpossible, runeRoom } from '../runeRules.ts'

afterEach(() => {
  cleanup()
  useBuildStore.getState().reset()
})

const gear = (slot: string, effects: [string, number][]) =>
  ({ ankama_id: 1, name: 'Piece', slot, level: 200, effects: effects.map(([stat, max]) => ({ stat, min: max, max: 0 })) }) as unknown as AppItem

describe('impossible magesmithy', () => {
  // Brus ring: a native +1 Range, so another +1 Range would weigh 102.
  const ring = gear('ring', [['Range', 1], ['Vitality', 300]])

  it('blocks doubling a line past the 101 weight limit', () => {
    expect(runeRoom(ring, {}, 'Range')).toMatchObject({ room: 0, block: 'line', lineWeight: 102 })
    expect(runeRoom(gear('hat', [['AP', 1]]), {}, 'AP')).toMatchObject({ room: 0, block: 'line' })
    expect(runeRoom(gear('hat', []), {}, 'AP').room).toBe(1)
  })

  it('lets an exotic % resistance reach 101, minus what the item already rolls', () => {
    expect(runeRoom(gear('hat', []), {}, '% Earth Resistance').room).toBe(16)
    expect(runeRoom(gear('hat', [['% Earth Resistance', 12]]), {}, '% Earth Resistance').room).toBe(4)
  })

  it('never grows a line whose own roll already weighs more than 101', () => {
    expect(runeRoom(gear('cape', [['Vitality', 600]]), {}, 'Vitality')).toMatchObject({ room: 0, block: 'line' })
  })

  it('caps the exo and over weight of the whole item at 101', () => {
    const hat = gear('hat', [])
    expect(runeRoom(hat, { AP: 1 }, 'Strength')).toMatchObject({ room: 1, itemWeight: 100 })
    expect(runeRoom(hat, { AP: 1 }, 'MP')).toMatchObject({ room: 0, block: 'item' })
    expect(runeImpossible(hat, { AP: 1, MP: 1 }, 'MP')).toBe('item')
  })

  it('takes no other rune next to a transcendence rune', () => {
    expect(runeRoom(gear('hat', []), { 'exo:Vitality': 100 }, 'Strength')).toMatchObject({ room: 0, block: 'transcendence' })
  })

  it('takes nothing on an item the game does not magesmith, and flags what it carries', () => {
    const hat = { ...gear('hat', []), enhanceable: false } as AppItem
    expect(runeRoom(hat, {}, 'Strength')).toMatchObject({ room: 0, block: 'fixed' })
    expect(runeImpossible(hat, { Strength: 5 }, 'Strength')).toBe('fixed')
    useBuildStore.setState({ _equipment: [hat], equipped: { hat: 1 }, runes: { hat: { Strength: 5 } } })
    render(<RuneModal slotId="hat" item={hat} onClose={() => {}} />)
    expect(screen.getByText('runes_fixed_carried')).toBeTruthy()
    expect(screen.getByText('runes_block_fixed')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /runes_remove_rune/ }))
    expect(useBuildStore.getState().runes.hat).toEqual({})
    expect(screen.queryByText('runes_fixed_carried')).toBeNull()
  })

  it('flags what a slot already carries when the game would not allow it', () => {
    expect(runeImpossible(ring, { Range: 1 }, 'Range')).toBe('line')
    expect(runeImpossible(ring, { Vitality: 100 }, 'Vitality')).toBeNull()
  })

  it('warns that a second AP exo adds nothing, and keeps it', () => {
    const hat = { ...gear('hat', []), ankama_id: 2 }, cape = { ...gear('cape', []), ankama_id: 3 }
    useBuildStore.setState({ _equipment: [hat, cape], equipped: { hat: 2, cape: 3 }, runes: { hat: { AP: 1 }, cape: { AP: 1 } } })
    render(<RuneModal slotId="cape" item={cape} onClose={() => {}} />)
    expect(screen.getByText('runes_exo_repeated')).toBeTruthy()
    expect(useBuildStore.getState().runes.cape).toEqual({ AP: 1 })
    cleanup()
    // Before adding it, too.
    useBuildStore.setState({ runes: { hat: { AP: 1 } } })
    render(<RuneModal slotId="cape" item={cape} onClose={() => {}} />)
    expect(screen.queryByText('runes_exo_repeated')).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: /stat_ap|^AP$/ })[0])
    expect(screen.getByText('runes_exo_repeated')).toBeTruthy()
    cleanup()
    render(<RuneModal slotId="hat" item={hat} onClose={() => {}} />)
    expect(screen.queryByText('runes_exo_repeated')).toBeNull()
  })

  it('greys the rune out and explains why in the editor', () => {
    useBuildStore.setState({ runes: { ring1: { Range: 1 } } })
    render(<RuneModal slotId="ring1" item={ring} onClose={() => {}} />)
    const range = screen.getAllByRole('button', { name: /stat_range|Range/ })[0]
    expect(range.className).toContain('is-blocked')
    fireEvent.click(range)
    expect(screen.getByText('runes_block_line')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'runes_add' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('runes_impossible')).toBeTruthy()
  })
})

describe('RuneModal', () => {
  it('keeps its two standard tabs unless an extra item panel is provided', () => {
    const props = { slotId: 'hat' as const, item: gear('hat', []), onClose: () => {} }
    const { rerender } = render(<RuneModal {...props} />)
    expect(screen.getAllByRole('tab')).toHaveLength(2)
    rerender(<RuneModal {...props} extraTab={{ label: 'Extra item rule', content: <p>Item-specific content</p> }} />)
    expect(screen.getAllByRole('tab')).toHaveLength(3)
    fireEvent.click(screen.getByRole('tab', { name: 'Extra item rule' }))
    expect(screen.getByRole('tabpanel').textContent).toContain('Item-specific content')
    rerender(<RuneModal {...props} extraTab={{ label: 'Extra item rule', content: <p>Locked item</p>, locked: true }} />)
    expect((screen.getByRole('tab', { name: /rune_tab_normal/ }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('tab', { name: /runes_transcendence/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('tabpanel').textContent).toBe('Locked item')
  })
  it('moves between enabled editor tabs with the keyboard', () => {
    render(<RuneModal slotId="hat" item={gear('hat', [])} onClose={() => {}} />)
    const normal = screen.getByRole('tab', { name: /rune_tab_normal/ })
    normal.focus()
    fireEvent.keyDown(normal, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: /runes_transcendence/ }).getAttribute('aria-selected')).toBe('true')
  })
  it('renders as a dialog in a portal with a scrollable body', () => {
    const item = {
      ankama_id: 1,
      name: 'Test Hat',
      slot: 'hat',
      level: 200,
      effects: [],
    } as unknown as AppItem

    const { container } = render(<RuneModal slotId="hat" item={item} onClose={() => {}} />)
    expect(container.childElementCount).toBe(0)
    const dialog = screen.getByRole('dialog')
    expect(dialog.querySelector('.overflow-y-auto.flex-1.min-h-0')).not.toBeNull()
    expect(screen.getByText('Test Hat')).toBeTruthy()
  })
})
