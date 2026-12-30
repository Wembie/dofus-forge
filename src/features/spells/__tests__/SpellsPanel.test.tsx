// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import type { ClassSpells } from '@/data/spellLoaders.ts'
import type { DofusClass } from '@/engine/types.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { SpellsPanel } from '../SpellsPanel.tsx'

afterEach(() => {
  cleanup()
  useBuildStore.getState().reset()
  useDataStore.setState({ spells: new Map(), loadSpells: vi.fn() })
})

describe('SpellsPanel item modifiers', () => {
  it('shows the Prince of Thieves spell effect and its increased range on the matching Cra spell', () => {
    const equipment = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/data/en/equipment.json'), 'utf8'),
    ) as AppItem[]
    const item = equipment.find(e => e.ankama_id === 8636)!
    const weapon: AppItem = {
      ankama_id: 999999,
      name: 'Iron Knight Ice Blade',
      level: 40,
      type: 'Sword',
      slot: 'weapon',
      effects: [],
      set_id: null,
      image_url: null,
      ap_cost: 4,
      min_range: 1,
      max_range: 1,
      crit_chance: 32,
      crit_bonus: 10,
    }
    const classSpells = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/data/en/spells/cra.json'), 'utf8'),
    ) as ClassSpells

    useBuildStore.setState({
      selectedClass: 'cra',
      level: 40,
      equipped: { hat: item.ankama_id, weapon: weapon.ankama_id },
      _equipment: [...equipment, weapon],
      stats: null,
    })
    useDataStore.setState({
      lang: 'en',
      spells: new Map([
        ['cra', classSpells],
        ['common', { classSlug: 'common', spells: [] }],
      ]),
      loadSpells: vi.fn(),
    })

    render(<SpellsPanel />)

    // The mobile (single column) and desktop (two columns) layouts both
    // render in the DOM — CSS picks which is visible — so each spell appears
    // twice; either copy carries the same content.
    const spellCard = screen.getAllByText('Tyrannical Arrow')[0].closest('article')!
    expect(spellCard.textContent).toContain('1–11')
    expect(spellCard.textContent).toContain('Tyrannical Arrow: +3 Maximum Range')

    const weaponCard = screen.getByText('Iron Knight Ice Blade').closest('article')!
    const iconSources = [...weaponCard.querySelectorAll('img')].map(image => image.getAttribute('src'))
    expect(iconSources.some(src => src?.endsWith('/data/stats/ap.webp'))).toBe(true)
    expect(iconSources.some(src => src?.endsWith('/data/stats/range.webp'))).toBe(true)
    expect(iconSources.some(src => src?.endsWith('/data/stats/crit.webp'))).toBe(true)
  })
})

describe('SpellsPanel weapon', () => {
  it('shows the bare hands when no weapon is worn, and what a weapon does besides damage', () => {
    const equipment = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/en/equipment.json'), 'utf8')) as AppItem[]
    useBuildStore.setState({ selectedClass: 'cra', level: 200, equipped: {}, _equipment: equipment, stats: null })
    const view = render(<SpellsPanel />)
    const fist = screen.getByRole('article', { name: 'weapon_fist' })
    expect(fist.textContent).toContain('3 badge_ap')
    expect(fist.textContent).toContain('6–7')
    view.unmount()
    useBuildStore.setState({ equipped: { weapon: 7172 } })
    render(<SpellsPanel />)
    expect(screen.getByRole('article', { name: 'Boogey Wand' }).textContent).toContain('stat_fire_heal1–100')
  })
})

describe('SpellsPanel grades', () => {
  it("shows the grade the character has, flags locked spells and offers only the grades that exist", () => {
    const cra = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/en/spells/cra.json'), 'utf8')) as ClassSpells
    useBuildStore.setState({ selectedClass: 'cra', level: 100, equipped: {}, _equipment: [], stats: null })
    useDataStore.setState({ lang: 'en', spells: new Map([['cra', cra], ['common', { classSlug: 'common', spells: [] }]]), loadSpells: vi.fn() })
    render(<SpellsPanel />)
    const card = (name: string) => screen.getByRole('article', { name })
    // Retreat Arrow: 20–22 from level 66, 25–28 only from 132.
    expect(card('Retreat Arrow').textContent).toContain('20–22')
    expect(card('Retreat Arrow').textContent).not.toContain('spells_learnt_at')
    expect(card('Destructive Bolts').textContent).toContain('spells_learnt_at')

    const buttons = [...screen.getByRole('group', { name: 'spells_grades' }).querySelectorAll('button')]
    expect(buttons.map(b => b.textContent)).toEqual(['class_guide_unlock', '1', '2', '3'])
    fireEvent.click(buttons[3])
    expect(card('Retreat Arrow').textContent).toContain('25–28')
    fireEvent.click(buttons[0])
    expect(card('Retreat Arrow').textContent).toContain('20–22')
  })
})

describe('SpellsPanel Bellaphone notice (Dofus 3.8)', () => {
  const show = (selectedClass: DofusClass) => {
    useBuildStore.setState({ selectedClass, level: 200, equipped: {}, _equipment: [], stats: null })
    useDataStore.setState({
      lang: 'en',
      spells: new Map([
        [selectedClass, { classSlug: selectedClass, spells: [] }],
        ['common', { classSlug: 'common', spells: [] }],
      ]),
      loadSpells: vi.fn(),
    })
    render(<SpellsPanel />)
  }

  it('warns that Bellaphone is only partly simulated', () => {
    show('bellaphone')
    expect(screen.getByRole('note').textContent).toBe('spells_bellaphone_partial')
  })

  it('shows no notice for the other classes', () => {
    show('cra')
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('names what is not simulated, in all four languages', () => {
    for (const lang of ['en', 'es', 'fr', 'pt']) {
      const json = JSON.parse(readFileSync(resolve(process.cwd(), `public/locales/${lang}/translation.json`), 'utf8')) as Record<string, string>
      expect(json.spells_bellaphone_partial, lang).toMatch(/Bellaphone/)
      expect(json.spells_bellaphone_partial, lang).toMatch(/3\.8/)
    }
  })
})
