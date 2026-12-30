import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = { fail: true, gate: null as Promise<void> | null }

vi.mock('@/data/loaders.ts', () => ({
  pruneDataCache: () => {},
  prefetchLocalized: () => {},
  loadIndex: async (lang: string) => {
    if (state.gate) await state.gate
    if (state.fail) throw new Error('Failed to load data/en/index.json: 503')
    return [{ id: 1, name: `index-${lang}` }]
  },
  loadEquipment:  (lang: string) => Promise.resolve([{ ankama_id: 1, name: `item-${lang}`, effects: [] }]),
  loadSets:       (lang: string) => Promise.resolve([{ ankama_id: 2, name: `set-${lang}`, items: [] }]),
  loadClassNames: () => Promise.resolve({}),
  loadDracorunes: () => Promise.resolve(new Map()),
}))

const { useDataStore } = await import('../dataStore.ts')
const { useBuildStore } = await import('../buildStore.ts')

beforeEach(() => {
  state.fail = true
  state.gate = null
  useDataStore.setState({ lang: 'en', loading: false, error: null, equipment: null, spells: new Map() })
  useBuildStore.getState().reset()
})

describe('dataStore.retry', () => {
  it('reloads the catalog after a failure and keeps the build', async () => {
    useBuildStore.getState().setClass('iop')
    useBuildStore.getState().setLevel(150)
    await useDataStore.getState().load('fr')
    expect(useDataStore.getState().error).toMatch(/503/)

    state.fail = false
    await useDataStore.getState().retry()

    const s = useDataStore.getState()
    expect(s.error).toBeNull()
    expect(s.equipment?.[0].name).toBe('item-fr')
    expect(useBuildStore.getState().selectedClass).toBe('iop')
    expect(useBuildStore.getState().level).toBe(150)
  })

  it('does nothing when there is no error', async () => {
    state.fail = false
    await useDataStore.getState().retry()
    expect(useDataStore.getState().equipment).toBeNull()
  })

  it('a language switch during the retry wins over the retried language', async () => {
    await useDataStore.getState().load('fr')
    state.fail = false
    let release!: () => void
    state.gate = new Promise(r => { release = r })
    const retried = useDataStore.getState().retry()
    state.gate = null
    await useDataStore.getState().load('es')
    release()
    await retried
    expect(useDataStore.getState().lang).toBe('es')
    expect(useDataStore.getState().equipment?.[0].name).toBe('item-es')
  })
})
