import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The hourly refresh pushes to main with nobody watching. When the provider
// answers 200 with an empty or stat-less list (it did at the 3.7.1.0 release),
// a script must fail and keep the previous files, so the next run retries.
const OLD = '3.8.0.0'
const NEW = '3.9.0.0'

let root: string
let items: unknown[]
let sets: unknown[]
let criteria: { id: number; criterions: string }[]
let fixed: { id: number }[]

const effect = { type: { name: 'Vitality', id: 125 }, int_minimum: 1, int_maximum: 10 }
const page = (rows: unknown[], url: string) => ({ total: rows.length, data: rows.slice(Number(url.split('$skip=')[1])).slice(0, 50) })
const fullItems = () => Array.from({ length: 4000 }, (_, i) => ({ ankama_id: i + 1, name: `Item ${i}`, level: 200, type: { name: 'Hat' }, effects: [effect] }))
const fullSets = () => Array.from({ length: 900 }, (_, i) => ({ ankama_id: i + 1, name: `Set ${i}`, equipment_ids: [1, 2], effects: { 2: [effect] } }))

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'df-incomplete-'))
  mkdirSync(join(root, 'public', 'data'), { recursive: true })
  mkdirSync(join(root, 'src', 'data'), { recursive: true })
  writeFileSync(join(root, 'public/data/version.json'), JSON.stringify({ gameVersion: OLD }))
  vi.resetModules()
  vi.spyOn(process, 'cwd').mockReturnValue(root)
  vi.spyOn(console, 'log').mockImplementation(() => {})
  items = fullItems()
  sets = fullSets()
  fixed = Array.from({ length: 120 }, (_, i) => ({ id: i + 1 }))
  criteria = Array.from({ length: 380 }, (_, i) => ({ id: i + 1, criterions: i ? 'CS>10' : 'BI=1' }))
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = String(input)
    const body = url.endsWith('/meta/version') ? { version: NEW }
      : url.includes('criterions[$ne]') ? page(criteria, url)
      : url.includes('enhanceable=false') ? page(fixed, url)
      : url.includes('dofusdb') ? { total: 1, data: [{ id: 1, typeId: 16 }] }
      : url.endsWith('/equipment/all') || url.endsWith('/resources/all') ? { items }
      : url.endsWith('/consumables/all') ? { items: [] }
      : url.endsWith('/sets/all') ? { sets }
      : url.endsWith('/mounts/all') ? { mounts: [] }
      : { references: { RefIds: [] }, entries: {} }
    return new Response(JSON.stringify(body))
  }))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

const version = () => (JSON.parse(readFileSync(join(root, 'public/data/version.json'), 'utf8')) as { gameVersion: string }).gameVersion

describe('fetch-data', () => {
  it.each([
    ['items without effects', () => { items = fullItems().map(({ effects: _, ...rest }) => rest) }],
    ['an empty item list', () => { items = [] }],
    ['sets without bonuses', () => { sets = [] }],
    ['a list without equip criteria', () => { criteria = [] }],
    ['a list without the gear that takes no magesmithy', () => { fixed = [] }],
  ])('refuses %s and writes nothing', async (_, spoil) => {
    spoil()
    const { main } = await import('../fetch-data.ts')
    await expect(main()).rejects.toThrow(/incomplete/i)
    expect(version()).toBe(OLD)
    expect(existsSync(join(root, 'public/data/es/equipment.json'))).toBe(false)
  })

  it('writes every language when the catalog is complete', async () => {
    const { main } = await import('../fetch-data.ts')
    await main()
    expect(version()).toBe(NEW)
    for (const lang of ['es', 'en', 'fr', 'pt', 'de']) expect(existsSync(join(root, `public/data/${lang}/equipment.json`))).toBe(true)
    const [first, last] = [1, 380].map(id => (JSON.parse(readFileSync(join(root, 'public/data/en/equipment.json'), 'utf8')) as { ankama_id: number; restriction?: string; enhanceable?: false }[]).find(it => it.ankama_id === id))
    expect(first?.restriction).toBe('unequippable')
    expect(last?.restriction).toBeUndefined()
    expect([first?.enhanceable, last?.enhanceable]).toEqual([false, undefined])
  })

  it('writes no language when a later one is incomplete', async () => {
    const complete = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (input: string) =>
      String(input).includes('/pt/items/equipment') ? new Response(JSON.stringify({ items: [] })) : complete(input)))
    const { main } = await import('../fetch-data.ts')
    await expect(main()).rejects.toThrow(/incomplete/i)
    expect(existsSync(join(root, 'public/data/en/equipment.json'))).toBe(false)
  })
})

describe('fetch-class-guide', () => {
  const langs = ['en', 'es', 'fr', 'pt']
  const guide = (lang: string) => join(root, `public/data/${lang}/class-guide.json`)
  const versions = () => langs.map(lang => (JSON.parse(readFileSync(guide(lang), 'utf8')) as { gameVersion: string }).gameVersion)
  const breeds = Array.from({ length: 30 }, (_, i) => ({ data: { id: i + 1 } }))
  let failing = ''

  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
    writeFileSync(join(root, 'public/data/version.json'), JSON.stringify({ gameVersion: NEW }))
    for (const lang of langs) {
      mkdirSync(join(root, 'public/data', lang), { recursive: true })
      writeFileSync(guide(lang), JSON.stringify({ schema: 1, gameVersion: OLD }))
    }
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const file = String(input).split('/').pop()
      return file === failing ? new Response('', { status: 502 })
        : new Response(JSON.stringify({ references: { RefIds: breeds }, entries: {} }))
    }))
  })

  it('leaves no language behind when one download fails', async () => {
    const { main } = await import('../fetch-class-guide.ts')
    failing = 'es.json'
    await expect(main()).rejects.toThrow(/502/)
    expect(versions()).toEqual([OLD, OLD, OLD, OLD])
    failing = ''
    await main()
    expect(versions()).toEqual([NEW, NEW, NEW, NEW])
  })

  it('rebuilds when only the English file is current', async () => {
    writeFileSync(guide('en'), JSON.stringify({ schema: 1, gameVersion: NEW }))
    const { main } = await import('../fetch-class-guide.ts')
    await main()
    expect(versions()).toEqual([NEW, NEW, NEW, NEW])
  })
})

describe('generated passives', () => {
  it.each([
    ['fetch-passives', 'passives'],
    ['fetch-legendary-pets', 'legendaryPets'],
  ])('%s keeps the previous file when the game data has none', async (script, file) => {
    const out = join(root, `src/data/${file}.generated.ts`)
    writeFileSync(out, 'previous')
    const { main } = await (script === 'fetch-passives' ? import('../fetch-passives.ts') : import('../fetch-legendary-pets.ts'))
    await expect(main()).rejects.toThrow(/incomplete/i)
    expect(readFileSync(out, 'utf8')).toBe('previous')
  })
})
