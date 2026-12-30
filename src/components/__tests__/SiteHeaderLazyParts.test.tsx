// @vitest-environment jsdom
// The command palette and the menu sheet are loaded on first use, not with the
// prerendered page; the shortcut and the buttons still open them.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'

const loaded = vi.hoisted(() => ({ palette: 0, sheet: 0 }))
vi.mock('@/components/CommandPalette.tsx', async importOriginal => {
  loaded.palette++
  return importOriginal()
})
vi.mock('@/components/SiteNavSheet.tsx', () => {
  loaded.sheet++
  return { SiteNavSheet: ({ open }: { open: boolean }) => (open ? <div role="dialog" aria-label="menu">menu</div> : null) }
})
vi.mock('@/features/auth/AuthButton.tsx', () => ({ AuthButton: () => null }))
vi.mock('@/features/notifications/NotificationBell.tsx', () => ({ NotificationBell: () => null }))
vi.mock('@/features/cosmetics/CosmeticEvents.tsx', () => ({ CosmeticDropEntry: () => null }))

import { SiteHeader } from '../SiteHeader.tsx'

afterEach(cleanup)

const flush = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })

describe('SiteHeader lazy palette and menu', () => {
  it('does not import the palette or the menu sheet statically', () => {
    const src = readFileSync(join(__dirname, '..', 'SiteHeader.tsx'), 'utf8')
    expect(src).not.toMatch(/import \{[^}]*\bCommandPalette\b[^}]*\} from '@\/components\/CommandPalette\.tsx'/)
    expect(src).not.toMatch(/import \{[^}]*SiteNavSheet[^}]*\} from/)
  })

  it('opens the palette on Ctrl+K, loading it on that first press', async () => {
    render(<MemoryRouter><SiteHeader /></MemoryRouter>)
    await flush()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(loaded.palette).toBe(0)
    const key = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true, bubbles: true })
    act(() => { window.dispatchEvent(key) })
    expect(key.defaultPrevented).toBe(true)
    expect(await screen.findByRole('dialog', { name: 'command_palette_title' })).toBeTruthy()
    expect(loaded.palette).toBe(1)
    expect(screen.getByRole('option', { name: /explore_open/ })).toBeTruthy()
    // Once mounted, the palette's own shortcut toggles it closed.
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true })) })
    expect(screen.queryByRole('dialog', { name: 'command_palette_title' })).toBeNull()
  })

  it('opens the palette from its search button and from the open event', async () => {
    render(<MemoryRouter><SiteHeader /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /palette_open/ }))
    expect(await screen.findByRole('dialog', { name: 'command_palette_title' })).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'command_palette_title' }), { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'command_palette_title' })).toBeNull()
    act(() => { window.dispatchEvent(new Event('forge:open-palette')) })
    expect(await screen.findByRole('dialog', { name: 'command_palette_title' })).toBeTruthy()
  })

  it('loads the menu sheet on first open (prefetched on pointer)', async () => {
    render(<MemoryRouter><SiteHeader /></MemoryRouter>)
    await flush()
    expect(loaded.sheet).toBe(0)
    const menu = screen.getByRole('button', { name: 'open_menu' })
    fireEvent.pointerEnter(menu)
    await flush()
    expect(loaded.sheet).toBe(1)
    expect(screen.queryByRole('dialog', { name: 'menu' })).toBeNull()
    fireEvent.click(menu)
    expect(await screen.findByRole('dialog', { name: 'menu' })).toBeTruthy()
  })
})
