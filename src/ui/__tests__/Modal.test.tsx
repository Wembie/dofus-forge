// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { useState } from 'react'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import '@/test/i18n.ts'
import { Modal } from '../Modal.tsx'

afterEach(cleanup)

function Harness({ nested = false }: { nested?: boolean }) {
  const [open, setOpen] = useState(false)
  const [inner, setInner] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>open</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Outer">
        <button>first</button>
        <button onClick={() => setInner(true)}>last</button>
      </Modal>
      {nested && (
        <Modal open={inner} onClose={() => setInner(false)} ariaLabel="Inner">
          <button>inner action</button>
        </Modal>
      )}
    </>
  )
}

async function flush() {
  await act(async () => { await new Promise(r => requestAnimationFrame(() => r(null))) })
}

function AutoFocusHarness({ unmount }: { unmount: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>open</button>
      {(open || !unmount) && (
        <Modal open={open} onClose={() => setOpen(false)} title="Search">
          <button>first</button>
          <input autoFocus aria-label="search" />
        </Modal>
      )}
    </>
  )
}

describe('Modal accessibility', () => {
  it.each([true, false])('returns focus to the opener when a field took it with autoFocus (unmounted by the page: %s)', async unmount => {
    render(<AutoFocusHarness unmount={unmount} />)
    const opener = screen.getByText('open')
    opener.focus()
    fireEvent.click(opener)
    await flush()
    expect(document.activeElement).toBe(screen.getByLabelText('search'))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(document.activeElement).toBe(opener)
  })

  it('is a named modal dialog that takes focus, traps Tab, closes on Escape and restores focus', async () => {
    render(<Harness />)
    const opener = screen.getByText('open')
    opener.focus()
    fireEvent.click(opener)
    await flush()

    const dialog = screen.getByRole('dialog', { name: 'Outer' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    const close = screen.getByRole('button', { name: 'modal_close' })
    expect(document.activeElement).toBe(close)

    screen.getByText('last').focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(close)
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(screen.getByText('last'))

    fireEvent.keyDown(document, { key: 'Escape' })
    await flush()
    expect(document.activeElement).toBe(opener)
  })

  it('lets only the topmost dialog react to Escape', async () => {
    render(<Harness nested />)
    fireEvent.click(screen.getByText('open'))
    await flush()
    screen.getByText('last').focus()
    fireEvent.click(screen.getByText('last'))
    await flush()
    expect(screen.getByRole('dialog', { name: 'Inner' })).toBeTruthy()

    fireEvent.keyDown(document, { key: 'Escape' })
    await flush()
    expect(document.activeElement).toBe(screen.getByText('last'))
    expect(screen.getByRole('dialog', { name: 'Outer' })).toBeTruthy()
  })
})

describe('Modal and the phone Back gesture', () => {
  // Stands in for Chromium's CloseWatcher: Back closes the newest one.
  let watchers: { onclose: (() => void) | null; destroy: () => void }[] = []
  const back = () => act(async () => {
    const top = watchers.pop()
    top?.onclose?.()
    await new Promise(r => setTimeout(r, 0))
  })
  const touch = (coarse: boolean) => {
    watchers = []
    vi.stubGlobal('CloseWatcher', class {
      onclose: (() => void) | null = null
      constructor() { watchers.push(this) }
      destroy() { watchers = watchers.filter(w => w !== this) }
    })
    vi.stubGlobal('matchMedia', () => ({ matches: coarse }))
  }
  afterEach(() => { vi.unstubAllGlobals() })

  it('closes the top window only, then the one below, without adding history entries', async () => {
    touch(true)
    const entries = history.length
    render(<Harness nested />)
    fireEvent.click(screen.getByText('open'))
    await flush()
    fireEvent.click(screen.getByText('last'))
    await flush()
    expect(watchers).toHaveLength(2)
    await back()
    expect(screen.getByRole('dialog', { name: 'Outer' })).toBeTruthy()
    expect(watchers).toHaveLength(1)
    await back()
    expect(watchers).toHaveLength(0)
    await act(async () => { await new Promise(r => setTimeout(r, 200)) })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(history.length).toBe(entries)
  })

  it('keeps listening when the window refuses to close', async () => {
    touch(true)
    const onClose = vi.fn()
    render(<Modal open onClose={onClose} title="Busy"><button>x</button></Modal>)
    await back()
    await back()
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('answers in the window on top, once, whichever watcher the browser closes', async () => {
    touch(true)
    const inner = vi.fn()
    function Asks() {
      const [asking, setAsking] = useState(false)
      return <>
        <Modal open onClose={() => setAsking(true)} title="Draft"><button>x</button></Modal>
        {asking && <Modal open onClose={inner} title="Discard?"><button>y</button></Modal>}
      </>
    }
    render(<Asks />)
    await back()
    expect(screen.getByRole('dialog', { name: 'Discard?' })).toBeTruthy()
    expect(watchers).toHaveLength(2)
    // Without a tap in between the browser groups both and closes them together.
    await act(async () => {
      for (const w of watchers.splice(0).reverse()) w.onclose?.()
      await new Promise(r => setTimeout(r, 5))
    })
    expect(inner).toHaveBeenCalledTimes(1)
    expect(watchers).toHaveLength(2)
    for (const w of [...watchers]) {
      inner.mockClear()
      await act(async () => {
        watchers = watchers.filter(o => o !== w)
        w.onclose?.()
        await new Promise(r => setTimeout(r, 5))
      })
      expect(inner).toHaveBeenCalledTimes(1)
    }
  })

  it('does not hold Back in a window that has to be answered', async () => {
    touch(true)
    const below = vi.fn()
    const { unmount } = render(<Modal open labelledBy="t"><button>accept</button></Modal>)
    expect(watchers).toHaveLength(0)
    unmount()
    render(<><Modal open onClose={below} title="Below"><button>x</button></Modal><Modal open labelledBy="t"><button>accept</button></Modal></>)
    await back()
    expect(below).not.toHaveBeenCalled()
    expect(watchers).toHaveLength(0)
  })

  it('lets go once closed another way, and is not used with a mouse', async () => {
    touch(true)
    const { unmount } = render(<Modal open onClose={() => {}} title="A"><button>x</button></Modal>)
    expect(watchers).toHaveLength(1)
    unmount()
    expect(watchers).toHaveLength(0)
    touch(false)
    render(<Modal open onClose={() => {}} title="B"><button>x</button></Modal>)
    expect(watchers).toHaveLength(0)
  })

  it('answers Escape once when a phone has a keyboard', () => {
    touch(true)
    const onClose = vi.fn()
    render(<Modal open onClose={onClose} title="A"><button>x</button></Modal>)
    // A prevented Escape never reaches the browser's close watchers.
    expect(fireEvent.keyDown(document.activeElement!, { key: 'Escape' })).toBe(false)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('leaves an Escape meant for a menu inside to that menu', () => {
    touch(true)
    const onClose = vi.fn()
    render(<Modal open onClose={onClose} title="A"><button onKeyDown={e => e.stopPropagation()}>menu</button></Modal>)
    // Not prevented, the browser would also close the window's watcher.
    expect(fireEvent.keyDown(screen.getByText('menu'), { key: 'Escape' })).toBe(false)
    expect(onClose).not.toHaveBeenCalled()
  })
})
