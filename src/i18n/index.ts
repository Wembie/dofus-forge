import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { fetchBackend } from './fetchBackend.ts'
import { captureSavedLang } from './langSuggestion.ts'

export const LANG_KEY = 'dofus-forge-lang'

/**
 * Starts the browser's i18n instance in the URL's language. Resolves once
 * that language's strings are loaded, so the first client render produces
 * the same text as the prerendered HTML it hydrates. The language in use is
 * saved (localStorage) for the bare-URL language redirect; nothing is
 * detected here, the URL always names the language.
 */
export function initI18n(lng: string) {
  captureSavedLang()
  return i18n
    .use(fetchBackend)
    .use(initReactI18next)
    .init({
      lng,
      fallbackLng: 'en',
      supportedLngs: ['en', 'es', 'fr', 'pt'],
      ns: ['translation'],
      // With fetchBackend's 6 s cut: at most ~26 s before giving up on a file.
      maxRetries: 3,
      defaultNS: 'translation',
      interpolation: {
        escapeValue: false,  // React escapes by default
      },
    })
}

// Pages set <html lang> via usePageSeo, but a language switch without a
// route change (or a page that skips usePageSeo) would leave it stale.
i18n.on('languageChanged', lng => {
  if (typeof document !== 'undefined') document.documentElement.lang = lng.slice(0, 2)
  if (lng === 'cimode') return
  try {
    localStorage.setItem(LANG_KEY, lng)
  } catch { /* private mode: the redirect falls back to the browser language */ }
})

export default i18n
