// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { OptimizerModal } from '../OptimizerModal.tsx'
import { activatedReq, makeDefaultConfig, persistConfig } from '../forgeConfig.ts'
import { useForgePicks } from '../forgePicks.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'

vi.mock('@/features/builds/api.ts', () => ({
  startForgeRun: vi.fn().mockResolvedValue(null),
  finishForgeRun: vi.fn().mockResolvedValue(undefined),
}))

afterEach(() => {
  cleanup()
  localStorage.clear()
  useBuildStore.getState().reset()
  useDataStore.setState({ equipment: null, sets: null })
  useForgePicks.setState({ required: [], banned: [] })
  vi.unstubAllGlobals()
})

const AMULET = { ankama_id: 70, name: 'Card Amulet', level: 200, type: 'Misc', slot: 'amulet', effects: [], set_id: null, image_url: null } as unknown as AppItem

/** Lights a forge asking for AP and has its worker report one result. */
function anvil(result: { score: number; meetsRequired: boolean; requirementsMet: number; requirementsTotal: number }) {
  const workers: { onmessage: ((e: MessageEvent) => void) | null }[] = []
  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null
    constructor() { workers.push(this) }
    postMessage() {}
    terminate() {}
  }
  vi.stubGlobal('Worker', FakeWorker)
  useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
  useDataStore.setState({ equipment: [AMULET], sets: [] })
  const order = makeDefaultConfig()
  persistConfig({ ...order, dracorunes: false, intensity: 'quick', stats: order.stats.map(r => r.stat === 'ap' ? activatedReq('ap') : r) })
  render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
  const full = { equipped: { amulet: AMULET.ankama_id }, stats: {}, conditionsOk: true, allocated: {}, scrolled: {}, exo: {}, runes: {}, ...result }
  act(() => {
    workers.forEach(w => w.onmessage?.({ data: { type: 'report', report: { generation: 1, evaluations: 1, bestScore: result.score, results: [full] } } } as MessageEvent))
  })
  return document.querySelector<HTMLElement>('.fg-result')!
}

const toggle = (card: HTMLElement) => card.querySelector<HTMLButtonElement>('.fg-quality-toggle')!
const explain = (card: HTMLElement) => card.querySelector<HTMLElement>('.fg-quality-explain')!

describe('The Forger result card', () => {
  it('leads with the goals met and calls a quality of 0 an exact fit, not a failure', () => {
    const card = anvil({ score: 0, meetsRequired: true, requirementsMet: 1, requirementsTotal: 1 })
    const status = card.querySelector('.fg-goal-status')!
    expect(status.textContent).toBe('forger_goals_met')
    expect(status.classList.contains('is-met')).toBe(true)
    expect(card.classList.contains('is-unmet')).toBe(false)
    expect(card.querySelector('.fg-quality-exact')?.textContent).toBe('forger_quality_exact')
    expect(card.querySelector('.fg-quality b')?.textContent).toBe('0')
  })

  it('explains the quality in a button disclosure, not a hover tooltip', () => {
    const card = anvil({ score: 0, meetsRequired: true, requirementsMet: 1, requirementsTotal: 1 })
    const button = toggle(card)
    expect(card.querySelector('.fg-quality[title]')).toBeNull()
    expect(button.tagName).toBe('BUTTON')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.getAttribute('aria-controls')).toBe(explain(card).id)
    expect(explain(card).hidden).toBe(true)
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(explain(card).hidden).toBe(false)
    expect(explain(card).textContent).toBe('forger_quality_explain_exact')
    fireEvent.click(button)
    expect(explain(card).hidden).toBe(true)
  })

  it('shows how many goals are met and explains a negative quality as what is missing', () => {
    const card = anvil({ score: -40, meetsRequired: false, requirementsMet: 0, requirementsTotal: 1 })
    const status = card.querySelector('.fg-goal-status')!
    expect(status.textContent).toBe('forger_goals_unmet')
    expect(status.classList.contains('is-unmet')).toBe(true)
    expect(card.querySelector('.fg-quality-exact')).toBeNull()
    fireEvent.click(toggle(card))
    expect(explain(card).textContent).toBe('forger_quality_explain_missing')
  })

  it('does not call a negative quality missing when every goal is met', () => {
    const card = anvil({ score: -750, meetsRequired: true, requirementsMet: 1, requirementsTotal: 1 })
    expect(card.querySelector('.fg-goal-status')!.textContent).toBe('forger_goals_met')
    fireEvent.click(toggle(card))
    expect(explain(card).textContent).toBe('forger_quality_explain_below')
  })

  it('explains a positive quality as the weighted surplus', () => {
    const card = anvil({ score: 25, meetsRequired: true, requirementsMet: 1, requirementsTotal: 1 })
    expect(card.querySelector('.fg-quality-exact')).toBeNull()
    fireEvent.click(toggle(card))
    expect(explain(card).textContent).toBe('forger_quality_explain_surplus')
  })

  it('makes loading the build the card\'s primary action', () => {
    const card = anvil({ score: 25, meetsRequired: true, requirementsMet: 1, requirementsTotal: 1 })
    const load = card.querySelector('.fg-card-foot button')!
    expect(load.textContent).toContain('optimizer_load_build')
    expect(load.classList.contains('fg-load')).toBe(true)
    expect(load.classList.contains('site-primary')).toBe(true)
  })
})
