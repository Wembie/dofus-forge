// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { useBuildStore, type BuildSnapshot } from '@/store/buildStore.ts'
import { decodeBuild, encodeSnapshot } from '@/features/share/codec.ts'
import { DRAFT_KEY } from '@/features/share/buildDraft.ts'
import { compareWithMyBuildPath } from '../compareLink.ts'

const reference = { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: [], n: 'Fire Iop' } as unknown as BuildSnapshot
const draftOf = (snap: BuildSnapshot, extra: Record<string, unknown> = {}) =>
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ b: encodeSnapshot(snap), savedAt: Date.now(), ...extra }))
const parse = (path: string) => new URL(path, 'https://x.test')

beforeEach(() => {
  useBuildStore.getState().reset()
  localStorage.clear()
})

describe('compareWithMyBuildPath', () => {
  it('uses the build open in the planner, with its remix link, in the URL language', () => {
    useBuildStore.getState().setClass('cra')
    useBuildStore.getState().setForkOf('parent-1')
    const { path, hasOwn } = compareWithMyBuildPath(reference, 'fr')
    const url = parse(path)
    expect(hasOwn).toBe(true)
    expect(url.pathname).toBe('/fr')
    expect(decodeBuild(url.searchParams.get('b')!)?.c).toBe('cra')
    expect(url.searchParams.get('fork')).toBe('parent-1')
    expect(url.searchParams.has('edit')).toBe(false)
    expect(decodeBuild(url.searchParams.get('c')!)).toMatchObject({ c: 'iop', n: 'Fire Iop' })
  })

  it('falls back to the draft kept on this device, keeping its edit link', () => {
    draftOf({ ...reference, c: 'eniripsa', n: 'My Eni' } as BuildSnapshot, { edit: 'mine-2' })
    const url = parse(compareWithMyBuildPath(reference, 'en').path)
    expect(url.pathname).toBe('/')
    expect(decodeBuild(url.searchParams.get('b')!)?.c).toBe('eniripsa')
    expect(url.searchParams.get('edit')).toBe('mine-2')
  })

  it('prefers the planner over an older draft', () => {
    draftOf({ ...reference, c: 'eniripsa' } as BuildSnapshot)
    useBuildStore.getState().setClass('sram')
    expect(decodeBuild(parse(compareWithMyBuildPath(reference, 'es').path).searchParams.get('b')!)?.c).toBe('sram')
  })

  it('sends only the reference when there is no own build (or the draft has no class)', () => {
    draftOf({ ...reference, c: '' } as unknown as BuildSnapshot)
    const { path, hasOwn } = compareWithMyBuildPath(reference, 'pt')
    expect(hasOwn).toBe(false)
    expect(parse(path).pathname).toBe('/pt')
    expect(parse(path).searchParams.has('b')).toBe(false)
    expect(parse(path).searchParams.get('c')).toBe(encodeSnapshot(reference))
  })
})
