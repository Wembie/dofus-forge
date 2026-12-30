import { describe, it, expect, vi, beforeEach } from 'vitest'

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void }
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const gates = new Map<string, Deferred<unknown>>()
function gate<T>(key: string): Promise<T> {
  if (!gates.has(key)) gates.set(key, deferred())
  return gates.get(key)!.promise as Promise<T>
}
const open = (key: string, value: unknown) => { gate(key); gates.get(key)!.resolve(value) }
const fail = (key: string, error: unknown) => { gate(key); gates.get(key)!.reject(error) }
const started: string[] = []

vi.mock('@/data/loaders.ts', () => ({
  loadVersion:    () => gate('version'),
  pruneDataCache: () => {},
  prefetchLocalized: (lang: string) => { started.push(`prefetch:${lang}`) },
  loadIndex:      (lang: string) => { started.push(`index:${lang}`); return gate(`index:${lang}`) },
  loadEquipment:  (lang: string) => { started.push(`equipment:${lang}`); return gate(`equipment:${lang}`) },
  loadSets:       (lang: string) => { started.push(`sets:${lang}`); return gate(`sets:${lang}`) },
  loadClassNames: () => Promise.resolve({}),
  loadDracorunes: () => Promise.resolve(new Map()),
}))

const { useDataStore } = await import('../dataStore.ts')

const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0)) }
const item = (lang: string) => [{ ankama_id: 1, name: `item-${lang}`, level: 200, type: 'Hat', slot: 'hat', effects: [{ stat: 'Vitality', min: 1, max: 2 }], set_id: null, image_url: null }]
const openBase = (lang: string) => {
  open(`index:${lang}`, [{ id: 1, name: `index-${lang}`, type: 'Hat', slot: 'hat', level: 200 }])
  open(`equipment:${lang}`, item(lang))
  open(`sets:${lang}`, [])
}

beforeEach(() => {
  gates.clear()
  started.length = 0
  useDataStore.setState({ lang: 'en', loading: false, error: null, index: null, equipment: null, sets: null })
})

describe('dataStore.load, localized catalog (DF-11)', () => {
  it('downloads the localized files with the English base but parses them after it, one at a time', async () => {
    const done = useDataStore.getState().load('es')
    open('version', { gameVersion: 'v1' })
    await flush()

    // English is still downloading, yet the Spanish overlay is already on its way...
    expect(started).toEqual(['prefetch:es', 'index:en', 'equipment:en', 'sets:en'])
    expect(useDataStore.getState().equipment).toBeNull()

    // ...and its parse starts only once the base is in, one file per task.
    openBase('en')
    await flush()
    expect(started.slice(4)).toEqual(['index:es'])
    open('index:es', [{ id: 1, name: 'index-es', type: 'Hat', slot: 'hat', level: 200 }])
    await flush()
    expect(started.slice(4)).toEqual(['index:es', 'equipment:es'])
    open('equipment:es', item('es'))
    await flush()
    expect(started.slice(4)).toEqual(['index:es', 'equipment:es', 'sets:es'])
    open('sets:es', [])
    await done
    const s = useDataStore.getState()
    expect(s.loading).toBe(false)
    expect(s.equipment?.[0]).toMatchObject({ name: 'item-es', effects: [{ stat: 'Vitality' }] })
    expect(s.index?.[0].name).toBe('index-es')
  })

  it('waits for the English base even when the localized files arrive first', async () => {
    const done = useDataStore.getState().load('fr')
    open('version', { gameVersion: 'v1' })
    await flush()
    openBase('fr')
    await flush()
    expect(useDataStore.getState().equipment).toBeNull()
    expect(useDataStore.getState().loading).toBe(true)

    openBase('en')
    await done
    expect(useDataStore.getState().equipment?.[0].name).toBe('item-fr')
  })

  it('reports a failed localized file as a load error and stops before the next one', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    try {
      const done = useDataStore.getState().load('pt')
      open('version', { gameVersion: 'v1' })
      await flush()
      openBase('en')
      open('index:pt', [])
      await flush()
      fail('equipment:pt', new Error('404 pt'))
      await done
      await flush()

      const s = useDataStore.getState()
      expect(s.loading).toBe(false)
      expect(s.error).toContain('404 pt')
      expect(s.equipment).toBeNull()
      expect(started).not.toContain('sets:pt')
      expect(unhandled).not.toHaveBeenCalled()
    } finally {
      process.off('unhandledRejection', unhandled)
    }
  })

  it('does not fetch a localized overlay in English', async () => {
    const done = useDataStore.getState().load('en')
    open('version', { gameVersion: 'v1' })
    await flush()
    openBase('en')
    await done
    expect(started.filter(k => !k.endsWith(':en'))).toEqual([])
    expect(useDataStore.getState().equipment?.[0].name).toBe('item-en')
  })
})
