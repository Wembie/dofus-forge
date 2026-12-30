// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LANG_KEY } from '../langSuggestion.ts'

beforeEach(() => { vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 }))) })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear() })

const browserIn = (...languages: string[]) => vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)

describe('initI18n', () => {
  it('opening a page in another language does not change the saved one', async () => {
    browserIn('fr-FR')
    localStorage.setItem(LANG_KEY, 'en')
    const { initI18n, default: i18n } = await import('../index.ts')
    await initI18n('fr')
    expect(document.documentElement.lang).toBe('fr')
    expect(localStorage.getItem(LANG_KEY)).toBe('en')
    await i18n.changeLanguage('es')
    expect(document.documentElement.lang).toBe('es')
    expect(localStorage.getItem(LANG_KEY)).toBe('en')
  })

  it('on a first visit saves the URL language only if it is the browser one', async () => {
    const { initI18n } = await import('../index.ts')
    browserIn('en-US')
    await initI18n('fr')
    expect(localStorage.getItem(LANG_KEY)).toBeNull()
    browserIn('es-CO', 'en')
    await initI18n('es')
    expect(localStorage.getItem(LANG_KEY)).toBe('es')
  })
})
