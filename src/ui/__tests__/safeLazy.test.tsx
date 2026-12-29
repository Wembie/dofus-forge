// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Suspense } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import { safeLazy, Nothing } from '../safeLazy.ts'
import { ChunkError } from '../ChunkError.tsx'
import { CHUNK_RECOVERY_GAP_MS, CHUNK_RECOVERY_KEY, shouldRecoverChunk } from '../chunkRecovery.ts'

afterEach(cleanup)

const Panel = ({ label }: { label: string }) => <p>{label}</p>
const show = (C: React.ComponentType<{ label: string }>) => render(<Suspense fallback={<p>loading</p>}><C label="panel" /></Suspense>)

describe('safeLazy', () => {
  it('renders the picked component once its chunk loads', async () => {
    show(safeLazy(async () => ({ Panel }), m => m.Panel, Nothing))
    expect(await screen.findByText('panel')).toBeTruthy()
  })

  it('renders the fallback when the chunk cannot load, never throwing to the page', async () => {
    show(safeLazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')), (m: { Panel: typeof Panel }) => m.Panel, () => <p>fallback</p>))
    expect(await screen.findByText('fallback')).toBeTruthy()
  })

  it('renders the fallback when the module came back undefined (a cancelled preload error)', async () => {
    show(safeLazy(async () => undefined as unknown as { Panel: typeof Panel }, m => m.Panel, () => <p>fallback</p>))
    expect(await screen.findByText('fallback')).toBeTruthy()
  })
})

describe('ChunkError', () => {
  it('says the part could not load, offers a reload and closes the window it stands for', () => {
    const onClose = vi.fn()
    render(<ChunkError onClose={onClose} />)
    expect(screen.getByRole('alert').textContent).toContain('chunk_error_title')
    expect(screen.getByRole('button', { name: 'update_reload' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'dismiss' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('shouldRecoverChunk', () => {
  const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, m } }

  it('never reloads while offline: the reload would land on the browser offline page', () => {
    const s = memory()
    expect(shouldRecoverChunk(false, s, 1_000_000)).toBe(false)
    expect(s.m.size).toBe(0)
  })

  it('reloads once, then not again within the gap, and again after it (a later deploy)', () => {
    const s = memory()
    const t0 = 10_000_000
    expect(shouldRecoverChunk(true, s, t0)).toBe(true)
    expect(s.m.get(CHUNK_RECOVERY_KEY)).toBe(String(t0))
    expect(shouldRecoverChunk(true, s, t0 + 60_000)).toBe(false)
    expect(shouldRecoverChunk(true, s, t0 + CHUNK_RECOVERY_GAP_MS + 1)).toBe(true)
  })

  it('does not reload when session storage cannot keep the loop guard', () => {
    const broken = { getItem: () => { throw new DOMException('denied', 'SecurityError') }, setItem: () => {} }
    expect(shouldRecoverChunk(true, broken)).toBe(false)
  })
})
