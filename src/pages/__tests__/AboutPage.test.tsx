// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { readFileSync } from 'node:fs'
import '@/test/i18n.ts'

vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
const fetchTotalBuildsCount = vi.fn()
vi.mock('@/features/builds/publicBuilds.ts', () => ({ fetchTotalBuildsCount }))

const { AboutPage } = await import('../AboutPage.tsx')

// The visible count; a hidden placeholder holds its line until it arrives.
const shownCount = () => document.querySelector('.rd-pill:not([data-placeholder])')
const placeholder = () => document.querySelector<HTMLElement>('.rd-pill[data-placeholder]')

afterEach(() => { cleanup(); fetchTotalBuildsCount.mockReset() })

describe('AboutPage', () => {
  it('loads the build module after the page, never in its startup imports', () => {
    expect(readFileSync('src/pages/AboutPage.tsx', 'utf8')).not.toMatch(/^import .*publicBuilds/m)
  })

  it('shows the community build count once it arrives', async () => {
    fetchTotalBuildsCount.mockResolvedValue({ count: 1234, error: null })
    render(<MemoryRouter><AboutPage /></MemoryRouter>)
    expect(placeholder()?.style.visibility).toBe('hidden')
    await waitFor(() => expect(shownCount()?.textContent).toMatch(/about_total_builds/))
    expect(placeholder()).toBeNull()
    expect(fetchTotalBuildsCount).toHaveBeenCalledTimes(1)
  })

  it('leaves the count out when it fails', async () => {
    fetchTotalBuildsCount.mockResolvedValue({ count: null, error: 'down' })
    render(<MemoryRouter><AboutPage /></MemoryRouter>)
    await waitFor(() => expect(fetchTotalBuildsCount).toHaveBeenCalled())
    expect(shownCount()).toBeNull()
    // Still holding the line, hidden from sight and from screen readers.
    expect(placeholder()?.getAttribute('aria-hidden')).toBe('true')
  })
})
