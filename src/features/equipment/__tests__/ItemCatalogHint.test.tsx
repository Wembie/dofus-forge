// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import i18next from '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { SLOT_CONFIGS } from '../slotConfig.ts'
import { ItemCatalog } from '../ItemCatalog.tsx'

class FakeObserver { observe() {} disconnect() {} unobserve() {} takeRecords() { return [] } }
const HAT = SLOT_CONFIGS.find(s => s.id === 'hat')!
const items = [{ ankama_id: 1, name: 'Item 1', slot: 'hat', type: 'Hat', level: 100, effects: [], set_id: null }] as unknown as AppItem[]

vi.setConfig({ testTimeout: 30_000 })

describe('ItemCatalog results hint', () => {
  beforeAll(() => {
    i18next.addResource('es', 'translation', 'catalog_items_hint', 'clic derecho para fijar en {{forge}}')
    i18next.addResource('es', 'translation', 'quickfix_catalog_items_hint_touch', 'botón de fijar para {{forge}}')
    i18next.addResource('es', 'translation', 'optimizer_title', 'La Forjadora')
  })
  afterAll(() => { i18next.removeResourceBundle('es', 'translation') })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  function renderWith(touch: boolean) {
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: touch && query === '(pointer: coarse)', media: query, addEventListener() {}, removeEventListener() {} }))
    useDataStore.setState({ equipment: items, sets: [] })
    useBuildStore.setState({ equipped: {} })
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={() => {}} />)
  }

  it('names the Forger instead of showing a raw placeholder', () => {
    renderWith(false)
    expect(screen.getByText('clic derecho para fijar en La Forjadora')).toBeTruthy()
    expect(document.body.textContent).not.toContain('{{forge}}')
  })

  it('describes the pin button on touch screens, where there is no right click', () => {
    renderWith(true)
    expect(screen.getByText('botón de fijar para La Forjadora')).toBeTruthy()
  })
})
