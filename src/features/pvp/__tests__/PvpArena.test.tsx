// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import type { ClassSpells } from '@/data/spellLoaders.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { NO_STATS } from '@/features/optimizer/forgeDamage.ts'
import { PvpArena } from '../PvpArena.tsx'

afterEach(() => {
  cleanup()
  useBuildStore.getState().reset()
  useDataStore.setState({ spells: new Map(), loadSpells: vi.fn() })
})

describe('PvpArena spell loading', () => {
  it('requests the class spells on mount, same as SpellsPanel, instead of relying on it having run first', () => {
    localStorage.setItem('dofus-forge-character', '2d')
    const loadSpells = vi.fn()
    useBuildStore.setState({ selectedClass: 'cra', level: 40 })
    useDataStore.setState({ lang: 'en', spells: new Map(), loadSpells })

    render(<PvpArena />)

    expect(loadSpells).toHaveBeenCalledWith('en', 'cra')
  })
})

describe('PvpArena attacks', () => {
  const cra = JSON.parse(readFileSync('public/data/en/spells/cra.json', 'utf8')) as ClassSpells
  const show = (over: Partial<ReturnType<typeof useBuildStore.getState>>) => {
    localStorage.setItem('dofus-forge-character', '2d')
    useBuildStore.setState({ selectedClass: 'cra', level: 200, equipped: {}, _equipment: [], stats: NO_STATS, ...over })
    useDataStore.setState({ lang: 'en', spells: new Map([['cra', cra]]), loadSpells: vi.fn() })
    render(<PvpArena />)
  }

  it('lists only the spells learnt at the level, at their real grade', () => {
    show({ level: 100 })
    expect(screen.getByRole('row', { name: /Retreat Arrow/ }).textContent).toContain('20 – 22')
    expect(screen.queryByRole('row', { name: /Destructive Bolts/ })).toBeNull()
  })
})
