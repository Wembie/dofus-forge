// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import i18n from '@/test/i18n.ts'
import { LangSuggestion } from '../LangSuggestion.tsx'
import { DISMISS_KEY, browserLang, captureSavedLang } from '@/i18n/langSuggestion.ts'
import { langFromPath } from '@/i18n/langPath.ts'
import { useLangSuggestionStore } from '@/i18n/langSuggestionStore.ts'
import { setNoticeOn } from '@/lib/noticeSettings.ts'

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>
}

async function show(path: string, languages: string[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)
  captureSavedLang(langFromPath(path))
  render(<MemoryRouter initialEntries={[path]}><LangSuggestion /><Where /></MemoryRouter>)
  await act(async () => { await Promise.resolve() })
}

beforeAll(() => {
  i18n.addResourceBundle('fr', 'translation', {
    lang_suggest_text: 'Ce site est disponible en français',
    lang_suggest_accept: 'Passer en français',
    lang_suggest_dismiss: 'Fermer',
  })
  i18n.addResourceBundle('pt', 'translation', { lang_suggest_accept: 'Mudar para português' })
})
beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  useLangSuggestionStore.setState({ open: false })
})

describe('browserLang', () => {
  it('takes the first supported language, matching by prefix', () => {
    expect(browserLang(['fr-CA', 'en'])).toBe('fr')
    expect(browserLang(['de-DE', 'pt-BR', 'es'])).toBe('pt')
    expect(browserLang(['ES-mx'])).toBe('es')
    expect(browserLang(['de', 'ja'])).toBeNull()
  })
})

describe('LangSuggestion', () => {
  it('offers the browser language in that language when the page is in another', async () => {
    await show('/es/sets/x', ['fr-CA', 'es'])
    const notice = screen.getByRole('status')
    expect(notice.getAttribute('lang')).toBe('fr')
    expect(notice.textContent).toContain('Ce site est disponible en français')
    expect(screen.getByRole('button', { name: 'Passer en français' })).toBeTruthy()
    expect(document.activeElement).toBe(document.body)
    expect(useLangSuggestionStore.getState().open).toBe(true)
  })

  it('stays hidden while turned off in Settings', async () => {
    setNoticeOn('language', false)
    await show('/es/sets/x', ['fr-CA', 'es'])
    expect(screen.queryByRole('status')).toBeNull()
    expect(useLangSuggestionStore.getState().open).toBe(false)
  })

  it('stays hidden when the page is already in the browser language', async () => {
    await show('/es/sets/x', ['es-AR', 'fr'])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('stays hidden for a visitor with a saved language', async () => {
    localStorage.setItem('dofus-forge-lang', 'es')
    await show('/es', ['fr-FR'])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('stays hidden on admin pages', async () => {
    await show('/es/admin', ['fr-FR'])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('never shows again once dismissed', async () => {
    await show('/es', ['fr-FR'])
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(localStorage.getItem(DISMISS_KEY)).toBe('1')
    cleanup()
    await show('/es', ['fr-FR'])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('is offered once, even to a visitor who ignores it', async () => {
    await show('/es', ['fr-FR'])
    expect(screen.getByRole('status')).toBeTruthy()
    cleanup()
    await show('/es', ['fr-FR'])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('accepting opens the same page in the offered language and remembers it', async () => {
    await show('/es/sets/x', ['pt-BR'])
    fireEvent.click(screen.getByRole('button', { name: 'Mudar para português' }))
    expect(screen.getByTestId('where').textContent).toBe('/pt/sets/x')
    expect(localStorage.getItem('dofus-forge-lang')).toBe('pt')
    expect(screen.queryByRole('status')).toBeNull()
  })
})
