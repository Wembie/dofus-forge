// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'

const loaded = vi.hoisted(() => ({ count: 0 }))
vi.mock('@/components/SettingsModal.tsx', () => {
  loaded.count++
  return { SettingsModal: ({ open }: { open: boolean }) => (open ? <div role="dialog">settings</div> : null) }
})
vi.mock('@/features/auth/AuthButton.tsx', () => ({ AuthButton: () => null }))
vi.mock('@/features/notifications/NotificationBell.tsx', () => ({ NotificationBell: () => null }))
vi.mock('@/features/cosmetics/CosmeticEvents.tsx', () => ({ CosmeticDropEntry: () => null }))

import { SiteHeader } from '../SiteHeader.tsx'

afterEach(cleanup)

const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve() })

describe('SiteHeader settings and mid-size links', () => {
  it('fetches the settings chunk when the pointer reaches the button, before any click', async () => {
    render(<MemoryRouter><SiteHeader /></MemoryRouter>)
    expect(loaded.count).toBe(0)
    const button = screen.getByRole('button', { name: 'settings_title' })
    fireEvent.pointerEnter(button)
    await flush()
    expect(loaded.count).toBe(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(button)
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('marks Sets to move into the menu on narrow screens, after Almanax and Events', () => {
    render(<MemoryRouter><SiteHeader /></MemoryRouter>)
    const nav = screen.getByRole('navigation')
    expect(nav.querySelector('a[href$="/sets"]')?.className).toBe('site-nav-late')
    expect(nav.querySelector('a[href$="/almanax"]')?.className).toBe('site-nav-extra')
    expect(nav.querySelector('a[href$="/explore"]')?.className ?? '').toBe('')
  })
})
