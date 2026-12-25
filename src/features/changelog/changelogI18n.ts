import type { ChangelogEntry } from '@/data/changelog.ts'

/** Languages whose What's New notes are translated; English is the source in changelog.ts. */
export const CHANGELOG_LANGS = ['es', 'fr', 'pt'] as const
export type ChangelogLang = typeof CHANGELOG_LANGS[number]

/** One language's notes, keyed by version, in the same order as the English entry. */
export type ChangelogTranslations = Record<string, { title?: string; notes: string[] }>

export function changelogLang(language: string): ChangelogLang | null {
  const base = language.slice(0, 2) as ChangelogLang
  return CHANGELOG_LANGS.includes(base) ? base : null
}

const cache = new Map<ChangelogLang, Promise<ChangelogTranslations | null>>()

/** Fetched only when the window opens in that language (public/changelog/<lang>.json, about 60 KB each). */
export function loadChangelogTranslations(lang: ChangelogLang): Promise<ChangelogTranslations | null> {
  let pending = cache.get(lang)
  if (!pending) {
    pending = fetch(`${import.meta.env.BASE_URL}changelog/${lang}.json?v=${__APP_VERSION__}`)
      .then(res => (res.ok ? res.json() as Promise<ChangelogTranslations> : null))
      .catch(() => null)
      .then(data => { if (!data) cache.delete(lang); return data })
    cache.set(lang, pending)
  }
  return pending
}

/**
 * The entry in the reader's language. A version missing from the file, or
 * whose note count no longer matches the English one, stays in English as a
 * whole, so a note never pairs with another note's translation.
 */
export function localizeEntry(entry: ChangelogEntry, translations: ChangelogTranslations | null): { title?: string; notes: string[]; translated: boolean } {
  const tr = translations?.[entry.version]
  if (!tr || tr.notes.length !== entry.notes.length || Boolean(tr.title) !== Boolean(entry.title)) {
    return { title: entry.title, notes: entry.notes, translated: false }
  }
  return { title: tr.title, notes: tr.notes, translated: true }
}
