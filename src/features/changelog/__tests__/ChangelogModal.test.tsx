// @vitest-environment jsdom
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import i18n from 'i18next'
import '@/test/i18n.ts'
import { CHANGELOG } from '@/data/changelog.ts'
import { ChangelogModal } from '../ChangelogModal.tsx'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); void i18n.changeLanguage('en') })

describe('ChangelogModal languages', () => {
  it('shows the notes in the reader\'s language and keeps an untranslated version in English', async () => {
    const [latest, previous] = CHANGELOG
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify({ [latest.version]: { ...(latest.title ? { title: 'Título' } : {}), notes: latest.notes.map((_, i) => `Nota traducida ${i}`) } })))
    vi.stubGlobal('fetch', fetchMock)
    await i18n.changeLanguage('es')
    render(<ChangelogModal onClose={() => {}} />)
    expect(await screen.findByText('Nota traducida 0')).toBeTruthy()
    expect(fetchMock.mock.calls[0][0]).toMatch(/changelog\/es\.json\?v=/)
    const english = screen.getByText(previous.notes[0])
    expect(english.closest('section')?.getAttribute('lang')).toBe('en')
  })

  it('never fetches a translation in English', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<ChangelogModal onClose={() => {}} />)
    expect(screen.getByText(CHANGELOG[0].notes[0])).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('ChangelogModal deep link', () => {
  it('opens at the linked version, highlighted and scrolled into view, even past the first page', async () => {
    const target = CHANGELOG[20]
    const scrolled = vi.fn()
    // jsdom has no scrollIntoView; the modal calls it only when present.
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrolled })
    onTestFinished(() => { delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView })
    render(<ChangelogModal focusVersion={target.version} onClose={() => {}} />)
    const item = screen.getByText(target.notes[0]).closest('li.notes-focus')
    expect(item).toBeTruthy()
    expect(item?.getAttribute('aria-current')).toBe('true')
    expect(item?.querySelector('strong')?.textContent).toBe(target.version)
    await waitFor(() => expect(scrolled).toHaveBeenCalled())
    expect(scrolled.mock.contexts[0]).toBe(item)
  })

  it('ignores an unknown version and opens normally', () => {
    render(<ChangelogModal focusVersion="9.9.9" onClose={() => {}} />)
    expect(screen.getByText(CHANGELOG[0].notes[0])).toBeTruthy()
    expect(document.querySelector('.notes-focus')).toBeNull()
    expect(screen.queryByText(CHANGELOG[20].notes[0])).toBeNull()
  })
})
