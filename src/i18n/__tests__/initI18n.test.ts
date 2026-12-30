// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

describe('initI18n', () => {
  it('saves the language in use for the bare-URL redirect, and every switch after it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    localStorage.setItem('dofus-forge-lang', 'pt')
    const { initI18n, LANG_KEY, default: i18n } = await import('../index.ts')
    expect(LANG_KEY).toBe('dofus-forge-lang')
    await initI18n('fr')
    expect(localStorage.getItem(LANG_KEY)).toBe('fr')
    expect(document.documentElement.lang).toBe('fr')
    await i18n.changeLanguage('es')
    expect(localStorage.getItem(LANG_KEY)).toBe('es')
  })
})
