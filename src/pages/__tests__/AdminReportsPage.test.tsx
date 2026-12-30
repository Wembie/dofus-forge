// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'

const api = vi.hoisted(() => ({
  fetchReports: vi.fn(async () => ({
    data: [{ id: 'r1', kind: 'build', reason: 'spam', detail: null, created_at: '2026-11-01T00:00:00Z', reporter: { username: 'ana' }, build: { id: 'b1', name: 'Spam build', visibility: 'public' } }],
    commentsError: null,
  })),
  setReportStatus: vi.fn(async () => ({ error: null })),
  moderateContent: vi.fn(async () => ({ error: null })),
}))
vi.mock('@/features/builds/api.ts', async importOriginal => ({ ...(await importOriginal<object>()), ...api }))

import { AdminReportsPage } from '../AdminReportsPage.tsx'
import { useAuthStore } from '@/store/authStore.ts'

beforeEach(() => {
  Object.values(api).forEach(fn => fn.mockClear())
  useAuthStore.setState({ session: { user: { id: 'admin' } } as never, profile: { role: 'admin' } as never, loading: false } as never)
})
afterEach(cleanup)

describe('AdminReportsPage', () => {
  it('asks before deleting a reported build, then removes it from the queue', async () => {
    render(<MemoryRouter><AdminReportsPage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /admin_reports_delete_build/ }))
    expect(api.moderateContent).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'admin_reports_delete_build' }))
    await waitFor(() => expect(api.moderateContent).toHaveBeenCalledWith('build', 'b1', 'delete'))
    await waitFor(() => expect(screen.queryByText(/Spam build/)).toBeNull())
  })

  it('says the reports failed to load instead of showing an empty queue, and retries', async () => {
    api.fetchReports.mockResolvedValueOnce({ data: [], error: 'timeout', commentsError: null } as never)
    render(<MemoryRouter><AdminReportsPage /></MemoryRouter>)
    expect((await screen.findByRole('alert')).textContent).toContain('admin_reports_load_error')
    expect(screen.queryByText('admin_reports_empty')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'admin_insights_retry' }))
    expect(await screen.findByText(/Spam build/)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps the comment reports it could load next to the warning', async () => {
    api.fetchReports.mockResolvedValueOnce({ data: [{ id: 'c1', kind: 'comment', reason: 'spam', detail: null, created_at: '2026-11-01T00:00:00Z', reporter: null, comment: { id: 'k1', content: 'Buy kamas', build_id: 'b1', deleted_at: null } }], error: 'timeout', commentsError: null } as never)
    render(<MemoryRouter><AdminReportsPage /></MemoryRouter>)
    expect(await screen.findByText(/Buy kamas/)).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('admin_reports_load_error')
  })

  it('warns when only the comment reports failed, and keeps the setup hint for a missing table', async () => {
    api.fetchReports.mockResolvedValueOnce({ data: [], error: null, commentsError: 'TypeError: Failed to fetch' } as never)
    render(<MemoryRouter><AdminReportsPage /></MemoryRouter>)
    expect((await screen.findByRole('alert')).textContent).toContain('admin_reports_load_error')
    expect(screen.queryByText('admin_reports_empty')).toBeNull()
    expect(screen.queryByText('admin_reports_comments_missing')).toBeNull()
    api.fetchReports.mockResolvedValueOnce({ data: [], error: null, commentsError: "Could not find the table 'public.comment_reports' in the schema cache" } as never)
    fireEvent.click(screen.getByRole('button', { name: 'admin_insights_retry' }))
    expect(await screen.findByText('admin_reports_comments_missing')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('switches status tabs', async () => {
    render(<MemoryRouter><AdminReportsPage /></MemoryRouter>)
    await screen.findByText(/Spam build/)
    fireEvent.click(screen.getByRole('button', { name: /admin_reports_status_dismissed/ }))
    await waitFor(() => expect(api.fetchReports).toHaveBeenLastCalledWith('dismissed'))
  })
})
