// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { Suspense, lazy, useState } from 'react'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import '@/test/i18n.ts'
import { Modal } from '../Modal.tsx'
import { LoadingStatus, WindowLoading, LAZY_FALLBACK_DELAY_MS } from '../LoadingStatus.tsx'

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const status = () => screen.queryByRole('status')
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

describe('LoadingStatus', () => {
  it('shows at once when not delayed', () => {
    render(<LoadingStatus label="Cargando…" />)
    expect(status()!.textContent).toBe('Cargando…')
  })

  it('holds a silent placeholder until the delay, then announces once', () => {
    const { container } = render(<LoadingStatus label="Cargando…" delayMs={LAZY_FALLBACK_DELAY_MS} />)
    expect(status()).toBeNull()
    expect(container.textContent).toBe('')
    expect(container.firstElementChild!.getAttribute('aria-hidden')).toBe('true')
    advance(LAZY_FALLBACK_DELAY_MS - 1)
    expect(status()).toBeNull()
    advance(1)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(status()!.textContent).toBe('Cargando…')
  })

  it('keeps the same box while waiting so the panel does not jump', () => {
    const { container } = render(<LoadingStatus label="x" className="py-2" delayMs={200} />)
    const before = container.firstElementChild!.className
    advance(200)
    expect(container.firstElementChild!.className).toBe(before)
  })

  it('has no continuous animation', () => {
    render(<LoadingStatus label="x" />)
    expect(status()!.innerHTML).not.toMatch(/animate-/)
  })
})

describe('WindowLoading', () => {
  it('renders nothing before the delay, then a status line', () => {
    const { container } = render(<WindowLoading />)
    expect(container.innerHTML).toBe('')
    advance(LAZY_FALLBACK_DELAY_MS)
    expect(status()!.textContent).toBe('loading_panel')
  })
})

describe('lazy tool fallback', () => {
  it('never shows when the module resolves right away', async () => {
    const Ready = lazy(() => Promise.resolve({ default: () => <p>panel</p> }))
    render(<Suspense fallback={<LoadingStatus label="Cargando…" delayMs={LAZY_FALLBACK_DELAY_MS} />}><Ready /></Suspense>)
    await act(async () => { await Promise.resolve() })
    expect(screen.getByText('panel')).toBeTruthy()
    advance(LAZY_FALLBACK_DELAY_MS * 2)
    expect(status()).toBeNull()
  })

  it('appears on a slow chunk and gives way to the content', async () => {
    let resolve!: (m: { default: () => React.JSX.Element }) => void
    const Slow = lazy(() => new Promise<{ default: () => React.JSX.Element }>(r => { resolve = r }))
    render(<Suspense fallback={<LoadingStatus label="Cargando…" delayMs={LAZY_FALLBACK_DELAY_MS} />}><Slow /></Suspense>)
    expect(status()).toBeNull()
    advance(LAZY_FALLBACK_DELAY_MS)
    expect(status()!.textContent).toBe('Cargando…')
    await act(async () => { resolve({ default: () => <p>link</p> }); await new Promise(r => queueMicrotask(() => r(null))) })
    expect(screen.getByText('link')).toBeTruthy()
    expect(status()).toBeNull()
  })

  it('keeps Close usable inside the dialog while the chunk loads', () => {
    const Never = lazy(() => new Promise<{ default: () => null }>(() => {}))
    function Harness() {
      const [open, setOpen] = useState(true)
      return (
        <Modal open={open} onClose={() => setOpen(false)} title="Compartir">
          {open && <Suspense fallback={<LoadingStatus label="Cargando…" delayMs={LAZY_FALLBACK_DELAY_MS} />}><Never /></Suspense>}
        </Modal>
      )
    }
    render(<Harness />)
    advance(LAZY_FALLBACK_DELAY_MS)
    expect(screen.getByRole('dialog', { name: 'Compartir' }).contains(status())).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'modal_close' }))
    advance(1000)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
