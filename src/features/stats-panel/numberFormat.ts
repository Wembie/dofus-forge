const formats = new Map<string, Intl.NumberFormat>()

/** The stats panel's number format for a UI language, built once per language. */
export function statNumberFormat(language: string): Intl.NumberFormat {
  let format = formats.get(language)
  if (!format) {
    // "es" alone drops the thousands separator on four-digit values.
    format = new Intl.NumberFormat(language === 'es' ? 'es-CO' : language)
    formats.set(language, format)
  }
  return format
}
