import { useTranslation } from 'react-i18next'
import { useNavigate, useLocation } from 'react-router'

export const LANGUAGES = [
  { code: 'es', label: 'Español' },
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'pt', label: 'Português' },
] as const

/** The same page in another language: /es/sets/x → /fr/sets/x, /sets/x. */
export function languagePath(code: string, currentLang: string, pathname: string) {
  // Prerendering sees /fr/sets/x/; the live URLs have no trailing slash.
  pathname = pathname.replace(/(.)\/+$/, '$1')
  const currentCode = currentLang === 'en' ? null : currentLang
  const subPath = currentCode
    ? pathname.replace(new RegExp(`^/${currentCode}(?=/|$)`), '') || '/'
    : pathname
  return code === 'en' ? subPath : `/${code}${subPath === '/' ? '' : subPath}`
}

/** Current language and a setter that changes it through the URL.
 *
 * Navigating updates the path, which LangRoute picks up to call
 * i18n.changeLanguage — the URL stays the single source of truth for the
 * language (required for /es /fr /pt to be distinct, crawlable, correctly
 * indexed pages). The current sub-path is kept (e.g. /classes/cra, /about)
 * instead of bouncing back to the planner. `explicit: true` tells RootRoute
 * this is a deliberate choice, not a fresh page load — otherwise choosing
 * English loops back to whatever language was cached in localStorage. */
export function useLanguageChange() {
  const { i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const lang = i18n.language.slice(0, 2)

  const change = (code: string) => {
    if (code === lang) return
    // The planner writes the build to the address bar first and tells the
    // router a moment later; read the bar so a quick switch keeps the build.
    const search = typeof window === 'undefined' ? location.search : window.location.search
    navigate(`${languagePath(code, lang, location.pathname)}${search}`, { state: { explicit: true } })
  }

  return [lang, change] as const
}
