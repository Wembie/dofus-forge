// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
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
