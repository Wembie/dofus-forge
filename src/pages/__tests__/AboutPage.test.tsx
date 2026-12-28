// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { readFileSync } from 'node:fs'
import '@/test/i18n.ts'

vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
const fetchTotalBuildsCount = vi.fn()
vi.mock('@/features/builds/publicBuilds.ts', () => ({ fetchTotalBuildsCount }))

const { AboutPage } = await import('../AboutPage.tsx')

afterEach(() => { cleanup(); fetchTotalBuildsCount.mockReset() })

describe('AboutPage', () => {
  it('loads the build module after the page, never in its startup imports', () => {
    expect(readFileSync('src/pages/AboutPage.tsx', 'utf8')).not.toMatch(/^import .*publicBuilds/m)
  })

  it('shows the community build count once it arrives', async () => {
    fetchTotalBuildsCount.mockResolvedValue({ count: 1234, error: null })
    render(<MemoryRouter><AboutPage /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText(/about_total_builds/)).toBeTruthy())
    expect(fetchTotalBuildsCount).toHaveBeenCalledTimes(1)
  })

  it('leaves the count out when it fails', async () => {
    fetchTotalBuildsCount.mockResolvedValue({ count: null, error: 'down' })
    render(<MemoryRouter><AboutPage /></MemoryRouter>)
    await waitFor(() => expect(fetchTotalBuildsCount).toHaveBeenCalled())
    expect(screen.queryByText(/about_total_builds/)).toBeNull()
  })
})
