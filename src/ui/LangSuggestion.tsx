import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Languages, X } from 'lucide-react'
import { langFromPath, type PathLang } from '@/i18n/langPath.ts'
import { dismissLangSuggestion, suggestedLang, useLangSuggestionStore } from '@/i18n/langSuggestion.ts'
import { useLanguageChange } from './LanguageSwitcher.tsx'
import './langSuggestion.css'

interface Offer { lang: PathLang; from: PathLang; t: TFunction }

/**
 * Offers the browser's language when the page is in another one, once per
 * visitor. Never redirects: crawlers and shared links keep their language,
 * and it is decided after mount so the prerendered HTML hydrates unchanged.
 * Its text is in the offered language, which a reader of the current one
 * may not understand.
 */
export function LangSuggestion() {
  const { i18n } = useTranslation()
  const { pathname } = useLocation()
  const urlLang = langFromPath(pathname)
  const [, changeLanguage] = useLanguageChange()
  const [offer, setOffer] = useState<Offer | null>(null)

  useEffect(() => {
    const languages = navigator.languages?.length ? navigator.languages : [navigator.language]
    const lang = suggestedLang(urlLang, languages)
    if (!lang) return
    let cancelled = false
    i18n.loadLanguages(lang).then(() => {
      if (cancelled || !i18n.hasResourceBundle(lang, 'translation')) return
      setOffer({ lang, from: urlLang, t: i18n.getFixedT(lang) })
    }).catch(() => { /* a suggestion is not worth an error message */ })
    return () => { cancelled = true }
    // Decided once per page load, from the language it opened in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Switching language any other way is a choice too: the offer is gone.
  useEffect(() => {
    if (offer && urlLang !== offer.from) setOffer(null)
  }, [offer, urlLang])

  const visible = !!offer && urlLang === offer.from && !/\/admin(\/|$)/.test(pathname)
  useEffect(() => {
    useLangSuggestionStore.setState({ open: visible })
  }, [visible])

  if (!offer || !visible) return null
  const { t, lang } = offer
  const close = () => { dismissLangSuggestion(); setOffer(null) }
  return (
    <div className="lang-suggest" role="status" lang={lang}>
      <Languages size={18} aria-hidden="true" className="lang-suggest-icon" />
      <div className="lang-suggest-body">
        <p className="lang-suggest-text">{t('lang_suggest_text')}</p>
        <button type="button" className="site-primary" onClick={() => changeLanguage(lang)}>{t('lang_suggest_accept')}</button>
      </div>
      <button type="button" className="lang-suggest-close" aria-label={t('lang_suggest_dismiss')} onClick={close}><X size={16} aria-hidden="true" /></button>
    </div>
  )
}
