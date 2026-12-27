export const BUILD_LANGUAGES = ['es', 'en', 'fr', 'pt'] as const
export type BuildLanguage = typeof BUILD_LANGUAGES[number]

/** A stored or URL value as a build language, or null when absent or unknown. */
export function parseBuildLanguage(value: string | null | undefined): BuildLanguage | null {
  return BUILD_LANGUAGES.includes(value as BuildLanguage) ? value as BuildLanguage : null
}

/** The site language (i18n code such as 'pt-BR') as a build language; English when unsupported. */
export function buildLanguageFromLocale(locale: string | null | undefined): BuildLanguage {
  return parseBuildLanguage(locale?.slice(0, 2).toLowerCase()) ?? 'en'
}
