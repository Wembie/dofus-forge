import type { PathLang } from '@/i18n/langPath.ts'

/**
 * A player's notes on a class (content/class-notes/<class>.json): what the
 * game data can't say, such as which variant to pick, combos, PvP advice and
 * team play. Written by someone who plays the class and signed with their name.
 */
export type ClassNotes = {
  author: string
  /** Optional link to the author's profile or channel. */
  authorUrl?: string
  /** Game patch the notes were written for, e.g. "3.8". */
  patch: string
  /** YYYY-MM-DD of the last revision. */
  updated: string
  /** Per language; a language without sections shows no notes. */
  sections: Partial<Record<PathLang, { title: string; body: string[] }[]>>
}
