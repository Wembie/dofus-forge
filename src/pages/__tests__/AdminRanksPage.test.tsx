// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { AdminRanksPage } from '../AdminRanksPage.tsx'

type Call = { table: string; method: string; args: unknown[] }
type Result = { data?: unknown; error?: { message: string; code?: string } | null }
const db = vi.hoisted(() => ({ calls: [] as Call[], answer: (_table: string, _methods: Call[]): Result => ({ data: [] }) }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/lib/supabase.ts', async original => ({
  ...await original<object>(),
  getSupabase: async () => ({
    from(table: string) {
      const own: Call[] = []
      const query: unknown = new Proxy({}, {
        get(_target, method: string) {
          if (method === 'then') return (resolve: (value: Result) => void) => resolve({ data: null, error: null, ...db.answer(table, own) })
          return (...args: unknown[]) => { const call = { table, method, args }; own.push(call); db.calls.push(call); return query }
        },
      })
      return query
    },
  }),
}))

const rank = { id: 'rank-1', slug: 'founder', name: 'Founder', description: '', icon: 'sparkles', color: '#C9A24B', is_public: true, is_active: true, sort_order: 1, created_at: '2026-01-01T00:00:00Z' }
const assignment = { id: 'a-1', user_id: 'member', rank_id: 'rank-1', starts_at: '2026-01-01T00:00:00Z', expires_at: null as string | null, revoked_at: null as string | null, internal_note: '', created_at: '2026-01-01T00:00:00Z' }
let tables: Record<string, unknown[]>
const writes = (table: string, method: string) => db.calls.filter(call => call.table === table && call.method === method)

beforeEach(() => {
  db.calls = []
  tables = { custom_rank_definitions: [rank], custom_rank_benefits: [], custom_rank_assignments: [assignment], profiles: [{ id: 'member', username: 'foo_bar', display_name: null, avatar_url: null }] }
  db.answer = (table, methods) => methods.some(call => call.method === 'single') ? { data: rank } : { data: tables[table] }
  useAuthStore.setState({ session: { user: { id: 'admin' } } as never, profile: { id: 'admin', role: 'admin' } as never, loading: false })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
const show = async () => {
  render(<MemoryRouter><AdminRanksPage /></MemoryRouter>)
  await screen.findByRole('button', { name: 'admin_ranks_edit' })
}

describe('AdminRanksPage', () => {
  it('finds an account by a full username with an underscore', async () => {
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'admin_ranks_assign' }))
    fireEvent.change(screen.getByPlaceholderText('admin_ranks_search_user_placeholder'), { target: { value: 'foo_bar' } })
    expect(await screen.findByRole('button', { name: /@foo_bar/ })).toBeTruthy()
    expect(writes('profiles', 'ilike')[0].args).toEqual(['username', '%foo\\_bar%'])
    expect(writes('profiles', 'order')[0].args).toEqual(['username'])
  })

  it('refuses a build limit that the base allowance already covers', async () => {
    tables.custom_rank_benefits = [{ rank_id: 'rank-1', benefit_key: 'build_limit', benefit_value: '30' }]
    await show()
    expect(screen.getByText('admin_ranks_builds').textContent).toBe('50 admin_ranks_builds')
    fireEvent.click(screen.getByRole('button', { name: 'admin_ranks_edit' }))
    const dialog = screen.getByRole('dialog')
    const input = within(dialog).getByDisplayValue('30') as HTMLInputElement
    expect(input.min).toBe('51')
    fireEvent.submit(input.form!)
    expect((await within(dialog).findByRole('alert')).textContent).toBe('admin_ranks_build_limit_invalid')
    expect(writes('custom_rank_definitions', 'update')).toHaveLength(0)
    fireEvent.change(input, { target: { value: '51' } })
    fireEvent.submit(input.form!)
    await waitFor(() => expect(writes('custom_rank_benefits', 'upsert')).toHaveLength(2))
    expect(writes('custom_rank_benefits', 'upsert')[1].args[0]).toMatchObject({ benefit_key: 'build_limit', benefit_value: '51' })
  })

  it('finishes a half-created rank on retry instead of calling its identifier taken', async () => {
    const created = { ...rank, id: 'rank-2', slug: 'helper', name: 'Helper' }
    let benefitsFail = true
    db.answer = (table, methods) => {
      const did = (method: string) => methods.some(call => call.method === method)
      if (did('insert')) {
        if (tables.custom_rank_definitions.includes(created)) return { error: { message: 'duplicate', code: '23505' } }
        tables.custom_rank_definitions = [rank, created]
        return { data: created }
      }
      if (did('update')) return { data: created }
      if (table === 'custom_rank_benefits' && !did('select') && benefitsFail) return { error: { message: 'offline' } }
      return { data: tables[table] }
    }
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'admin_ranks_new' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getAllByRole('textbox')[0], { target: { value: 'Helper' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'admin_ranks_save' }))
    expect((await within(dialog).findByRole('alert')).textContent).toBe('admin_ranks_save_error')
    expect(await screen.findByRole('heading', { name: 'Helper' })).toBeTruthy()
    benefitsFail = false
    fireEvent.click(within(dialog).getByRole('button', { name: 'admin_ranks_save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(writes('custom_rank_definitions', 'insert')).toHaveLength(1)
    expect(writes('custom_rank_definitions', 'eq')[0].args).toEqual(['id', 'rank-2'])
  })

  it('shows when a rank ends because another one is scheduled to replace it', async () => {
    const end = new Date(Date.now() + 5 * 86_400_000).toISOString()
    tables.custom_rank_assignments = [{ ...assignment, revoked_at: end }]
    await show()
    fireEvent.click(screen.getByRole('button', { name: /admin_ranks_tab_assignments/ }))
    expect(screen.getByText('admin_ranks_status_active')).toBeTruthy()
    expect(screen.queryByText('admin_ranks_permanent')).toBeNull()
    expect(screen.getByText('admin_ranks_expires:').nextElementSibling?.getAttribute('datetime')).toBe(end)
  })

  it('lists a scheduled rank that an earlier one replaced as revoked', async () => {
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()
    tables.custom_rank_assignments = [{ ...assignment, starts_at: inDays(5), revoked_at: inDays(3) }]
    await show()
    fireEvent.click(screen.getByRole('button', { name: /admin_ranks_tab_assignments/ }))
    expect(screen.getByText('admin_ranks_status_revoked')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'admin_ranks_revoke' })).toBeNull()
  })

  it('warns that archiving a rank takes it away from its holders', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'admin_ranks_edit' }))
    const dialog = screen.getByRole('dialog')
    const save = within(dialog).getByRole('button', { name: 'admin_ranks_save' })
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /admin_ranks_enabled/ }))
    fireEvent.click(save)
    expect(confirm).toHaveBeenCalledExactlyOnceWith('admin_ranks_archive_confirm')
    expect(writes('custom_rank_definitions', 'update')).toHaveLength(0)
    confirm.mockReturnValue(true)
    fireEvent.click(save)
    await waitFor(() => expect(writes('custom_rank_definitions', 'update')[0].args[0]).toMatchObject({ is_active: false }))
  })

  it('does not ask when the archived rank has no current holder', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    tables.custom_rank_assignments = [{ ...assignment, revoked_at: '2026-01-02T00:00:00Z' }]
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'admin_ranks_edit' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /admin_ranks_enabled/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'admin_ranks_save' }))
    await waitFor(() => expect(writes('custom_rank_definitions', 'update')).toHaveLength(1))
    expect(confirm).not.toHaveBeenCalled()
  })

  it('shows the holders of an archived rank as inactive', async () => {
    tables.custom_rank_definitions = [{ ...rank, is_active: false }]
    await show()
    expect(screen.getByText('admin_ranks_metric_assigned').previousElementSibling?.textContent).toBe('0')
    fireEvent.click(screen.getByRole('button', { name: /admin_ranks_tab_assignments/ }))
    expect(screen.getByText('admin_ranks_status_inactive')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'admin_ranks_filter_current' }))
    expect(screen.getByRole('button', { name: 'admin_ranks_revoke' })).toBeTruthy()
  })
})
