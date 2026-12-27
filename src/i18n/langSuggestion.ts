import { create } from 'zustand'
import type { PathLang } from './langPath.ts'

const SUPPORTED: readonly PathLang[] = ['en', 'es', 'fr', 'pt']
const SAVED_KEY = 'dofus-forge-lang'
export const DISMISS_KEY = 'dofus-forge-lang-suggest-dismissed'

/** The first browser language the site speaks, matched by prefix (fr-CA → fr). */
export function browserLang(languages: readonly string[]): PathLang | null {
  for (const tag of languages) {
    const code = tag.slice(0, 2).toLowerCase() as PathLang
    if (SUPPORTED.includes(code)) return code
  }
  return null
}

// i18next's detector writes the URL language to the same key on every page
// load, so a choice saved on an earlier visit has to be read before init.
let savedAtBoot: string | null = null
export function captureSavedLang() {
  try { savedAtBoot = localStorage.getItem(SAVED_KEY) } catch { savedAtBoot = null }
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

/** Lets other bottom notices (EventTeaser) stay out of the way while it is open. */
export const useLangSuggestionStore = create<{ open: boolean }>(() => ({ open: false }))
