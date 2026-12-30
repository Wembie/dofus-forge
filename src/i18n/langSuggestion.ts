import type { PathLang } from './langPath.ts'

const SUPPORTED: readonly PathLang[] = ['en', 'es', 'fr', 'pt']
export const LANG_KEY = 'dofus-forge-lang'
export const DISMISS_KEY = 'dofus-forge-lang-suggest-dismissed'

/** The first browser language the site speaks, matched by prefix (fr-CA → fr). */
export function browserLang(languages: readonly string[]): PathLang | null {
  for (const tag of languages) {
    const code = tag.slice(0, 2).toLowerCase() as PathLang
    if (SUPPORTED.includes(code)) return code
  }
  return null
}

/** Keeps the language the visitor chose; pages without a language in their URL redirect to it. */
export function saveLang(lang: string) {
  try { localStorage.setItem(LANG_KEY, lang) } catch { /* private mode: nothing to redirect to */ }
}

let savedAtBoot: string | null = null
/**
 * Reads the saved language at boot. Opening a page is not choosing its
 * language (a shared /fr link must not turn the whole site French), so with
 * nothing saved yet the URL's language is kept only when it is also the
 * browser's.
 */
export function captureSavedLang(urlLang: string) {
  try { savedAtBoot = localStorage.getItem(LANG_KEY) } catch { savedAtBoot = null }
  if (!savedAtBoot && browserLang(navigator.languages ?? []) === urlLang) saveLang(urlLang)
}

function dismissed() {
  try { return localStorage.getItem(DISMISS_KEY) === '1' } catch { return true }
}

export function dismissLangSuggestion() {
  try { localStorage.setItem(DISMISS_KEY, '1') } catch { /* storage blocked: it just shows again next visit */ }
}

/** The language to offer on this page load, or null when there is nothing to offer. */
export function suggestedLang(urlLang: PathLang, languages: readonly string[]): PathLang | null {
  if (savedAtBoot || dismissed()) return null
  const lang = browserLang(languages)
  return lang && lang !== urlLang ? lang : null
}
