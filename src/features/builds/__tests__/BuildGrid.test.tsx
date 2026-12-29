// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import type { BuildRow } from '../publicBuilds.ts'

vi.mock('../BuildCard.tsx', () => ({
  BuildCard: ({ build, activeTag }: { build: BuildRow; activeTag?: string | null }) => <article data-tag={activeTag ?? ''}>{build.name}</article>,
}))
const { BuildGrid } = await import('../BuildGrid.tsx')

const rows = ['a', 'b', 'c'].map(id => ({ id, name: `Build ${id}` }) as unknown as BuildRow)
afterEach(cleanup)

describe('BuildGrid', () => {
  it('hydrates prerendered cards and takes new props right after, without dropping the HTML', async () => {
    const html = renderToString(<BuildGrid builds={rows} className="build-grid explore-grid" />)
    const host = document.createElement('div')
    host.innerHTML = html
    document.body.appendChild(host)
    const first = host.querySelector('article')
    const errors: unknown[] = []
    let root!: ReturnType<typeof hydrateRoot>
    await act(async () => { root = hydrateRoot(host, <BuildGrid builds={rows} className="build-grid explore-grid" />, { onRecoverableError: e => errors.push(e) }) })
    // The page re-renders with filters from the URL straight after hydrating.
    await act(async () => { root.render(<BuildGrid builds={rows} className="build-grid explore-grid" activeTag="pvp" onTag={() => {}} />) })
    expect(errors).toEqual([])
    // Same DOM node: hydrated in place, not thrown away and rebuilt.
    expect(host.querySelector('article')).toBe(first)
    expect([...host.querySelectorAll('article')].map(a => a.dataset.tag)).toEqual(['pvp', 'pvp', 'pvp'])
    host.remove()
  })
})
