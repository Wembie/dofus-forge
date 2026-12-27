import { useTranslation } from 'react-i18next'

/** ES / EN / FR / PT next to a build (styled in build-detail.css; BuildCard inlines its own); nothing for builds whose language is unknown. */
export function BuildLanguageBadge({ language }: { language?: string | null }) {
  const { t } = useTranslation()
  if (!language || !/^(es|en|fr|pt)$/.test(language)) return null
  const label = t(`build_lang_badge_${language}`)
  return <span className="build-language" title={label}><span aria-hidden="true">{language.toUpperCase()}</span><span className="sr-only">{label}</span></span>
}
