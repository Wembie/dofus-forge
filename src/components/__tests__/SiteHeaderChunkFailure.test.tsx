// @vitest-environment jsdom
// A deploy once served a 404 for a header chunk: the whole page crashed on
// "Cannot read properties of undefined (reading 'CosmeticDropEntry')".
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'

vi.mock('@/features/cosmetics/CosmeticEvents.tsx', () => { throw new Error('Failed to fetch dynamically imported module') })
vi.mock('@/features/notifications/NotificationBell.tsx', () => ({}))
vi.mock('@/features/auth/AuthButton.tsx', () => ({ AuthButton: () => <button type="button">sign in</button> }))

import { SiteHeader } from '../SiteHeader.tsx'

afterEach(cleanup)

describe('SiteHeader when a header chunk cannot load', () => {
  it('leaves those buttons out and keeps the page', async () => {
    render(<MemoryRouter><SiteHeader /></MemoryRouter>)
    await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })
    expect(screen.getByRole('navigation')).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'sign in' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'settings_title' })).toBeTruthy()
  })
})
