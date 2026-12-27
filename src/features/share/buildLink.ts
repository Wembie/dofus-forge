import { langPathPrefix } from '@/i18n/langPath.ts'

/** The public page of a saved build, in the given language (English has no prefix). */
export function buildDetailUrl(id: string, lang: string): string {
  return `${location.origin}${import.meta.env.BASE_URL}${langPathPrefix(lang)}build/${id}`
}

/** Copies text to the clipboard; false when the browser has no clipboard or refuses. */
export async function copyText(text: string): Promise<boolean> {
  if (!navigator.clipboard) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
