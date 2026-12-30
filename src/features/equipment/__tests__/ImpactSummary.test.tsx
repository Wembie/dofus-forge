// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { SLOT_CONFIGS } from '../slotConfig.ts'
import { ItemCatalog } from '../ItemCatalog.tsx'
import { ImpactDeltas, ImpactSummary } from '../ImpactDeltas.tsx'

class FakeObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
  takeRecords() { return [] }
}

const before = { maxHp: 1050, ap: 7, mp: 3, range: 2, strength: 500 } as unknown as StatBlock
const after = { maxHp: 1450, ap: 8, mp: 3, range: 2, strength: 480 } as unknown as StatBlock

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', FakeObserver)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  useBuildStore.setState({ stats: null })
})

describe('ImpactSummary (DF-12)', () => {
  it('lists only the changed totals with the same numbers as the full delta list', () => {
    useBuildStore.setState({ stats: before })
    const { container } = render(<><ImpactSummary preview={after} /><ImpactDeltas preview={after} /></>)

    const summary = screen.getByRole('region', { name: 'catalog_impact_summary' })
    const chips = within(summary).getAllByRole('listitem').map(li => li.textContent?.replace(/\s+/g, ' ').trim())
    expect(chips).toEqual(['+400 badge_hp', '+1 stat_ap', '-20 stat_strength'])

    const full = [...container.querySelectorAll('.catalog-deltas .has-change')].map(row => ({
      label: row.querySelector('dt')!.textContent,
      diff: row.querySelector('em')!.textContent,
    }))
    expect(full).toEqual([
      { label: 'badge_hp', diff: '+400' },
      { label: 'stat_ap', diff: '+1' },
      { label: 'stat_strength', diff: '-20' },
    ])
  })

  it('says so when nothing changes', () => {
    useBuildStore.setState({ stats: before })
    render(<ImpactSummary preview={before} />)
    expect(screen.queryByRole('listitem')).toBeNull()
    expect(screen.getByText('catalog_impact_none')).toBeTruthy()
  })

  it('renders right under the item name, before the effect list and the full delta list', () => {
    const HAT = SLOT_CONFIGS.find(s => s.id === 'hat')!
    const items = [1, 2].map(id => ({
      ankama_id: id, name: `Item ${id}`, slot: 'hat', type: 'Hat', level: 100, effects: [], set_id: null,
    }) as unknown as AppItem)
    useDataStore.setState({ equipment: items, sets: [] })
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={() => {}} />)
    fireEvent.click(screen.getByText('Item 2', { selector: 'button' }).closest('article')!.querySelector<HTMLButtonElement>('.catalog-card-inspect')!)

    const inspection = document.querySelector('.catalog-inspection')!
    const heading = inspection.querySelector('.catalog-item-heading')!
    const summary = inspection.querySelector('.catalog-impact-summary')!
    const facts = inspection.querySelector('.catalog-mobile-facts')!
    const deltas = inspection.querySelector('.catalog-deltas')!
    expect(summary).toBeTruthy()
    expect(heading.nextElementSibling).toBe(summary)
    expect(summary.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(summary.compareDocumentPosition(deltas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows the summary only in the touch (narrow) layout, keeping desktop unchanged', () => {
    const css = readFileSync(resolve(__dirname, '../catalog.css'), 'utf8')
    expect(css).toMatch(/\.catalog-mobile-facts,\s*\.catalog-impact-summary\s*\{\s*display: none;/)
    const narrow = css.slice(css.indexOf('@media (max-width: 700px)'))
    expect(narrow).toMatch(/\.catalog-impact-summary\s*\{\s*display: block;/)
  })
})
