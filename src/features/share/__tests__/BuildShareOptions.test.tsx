// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@/test/i18n.ts'
import { useToastStore } from '@/store/toastStore.ts'

const shareTarget = vi.hoisted(() => ({ fetchShareTarget: vi.fn() }))
vi.mock('../shareTarget.ts', () => shareTarget)
const { BuildShareOptions } = await import('../BuildShareOptions.tsx')

const ID = '26ba3a5b-43a7-4e5d-ae86-4abb11865e4e'
const row = { id: ID, name: 'Sacri', class_slug: 'sacrier', level: 200, visibility: 'public' as const, updated_at: '2026-12-01T00:00:00Z', short_code: 'Zz09Ab12' }
const preview = () => screen.getByLabelText('share_links_preview')

beforeEach(() => {
  shareTarget.fetchShareTarget.mockReset()
  useToastStore.setState({ toasts: [] })
})
afterEach(() => {
  cleanup()
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true, writable: true })
})

describe('share options of a saved build (workshop)', () => {
  it('reads the build itself and waits for the short link before offering a copy', async () => {
    let resolve!: (value: typeof row) => void
    shareTarget.fetchShareTarget.mockReturnValue(new Promise(r => { resolve = r }))
    render(<BuildShareOptions buildId={ID} from="workshop" />)
    expect(shareTarget.fetchShareTarget).toHaveBeenCalledWith(ID)
    expect(screen.getByText('share_links_loading')).toBeTruthy()
    resolve(row)
    await waitFor(() => expect(preview().textContent).toBe(`${location.origin}/b/Zz09Ab12`))
    expect(preview().getAttribute('aria-busy')).toBe('false')
  })

  it('keeps the copy disabled while the short link is on its way, even with the page data at hand', async () => {
    shareTarget.fetchShareTarget.mockReturnValue(new Promise(() => {}))
    const { short_code: _code, ...initial } = row
    render(<BuildShareOptions buildId={ID} from="build_detail" initial={initial} />)
    expect(preview().textContent).toBe('share_links_loading')
    expect((screen.getByRole('button', { name: 'share_links_copy_link' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('says so when the build cannot be read', async () => {
    shareTarget.fetchShareTarget.mockResolvedValue(null)
    render(<BuildShareOptions buildId={ID} from="workshop" />)
    expect(await screen.findByText('share_links_error')).toBeTruthy()
  })

  it('explains that a private build has no short link', async () => {
    shareTarget.fetchShareTarget.mockResolvedValue({ ...row, visibility: 'private' })
    render(<BuildShareOptions buildId={ID} from="workshop" />)
    expect(await screen.findByRole('note')).toBeTruthy()
    expect(screen.getByText('share_links_private_body')).toBeTruthy()
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  it('copies the Markdown post and resets the button after a moment', async () => {
    // Real timers: the 2 s reset is taken from setTimeout and run by the test,
    // so a busy run can neither pass it early nor wait for it.
    const timeouts = vi.spyOn(globalThis, 'setTimeout')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true })
    shareTarget.fetchShareTarget.mockResolvedValue(row)
    render(<BuildShareOptions buildId={ID} from="workshop" />)
    await waitFor(() => expect(preview().textContent).toContain('/b/Zz09Ab12'))
    fireEvent.click(screen.getByRole('tab', { name: 'share_links_tab_markdown' }))
    fireEvent.click(screen.getByRole('button', { name: 'share_links_copy_markdown' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^\[Sacri · .*\]\(http.*\/b\/Zz09Ab12\)\n\[share\\_links\\_image\\_label\]\(http.*\/og\/.*\.png\?v=/)))
    expect(await screen.findByRole('button', { name: 'share_links_copied' })).toBeTruthy()
    expect(useToastStore.getState().toasts.map(t => t.message)).toEqual(['share_links_copied_toast_markdown'])
    const reset = timeouts.mock.calls.find(([, ms]) => ms === 2000)?.[0] as (() => void) | undefined
    expect(reset).toBeTypeOf('function')
    act(() => reset!())
    expect(await screen.findByRole('button', { name: 'share_links_copy_markdown' })).toBeTruthy()
    timeouts.mockRestore()
  })
})
