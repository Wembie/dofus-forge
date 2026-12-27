import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import { langPathPrefix, langPathRootSegment } from '@/i18n/langPath.ts'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { openCommandPalette } from '@/components/CommandPalette.tsx'
import { Actions, GoLink, Reading } from '@/features/reading/Reading.tsx'

/**
 * Any path no route claims. The Worker already answers these with HTTP 404
 * (src/worker/index.ts CLIENT_ONLY); this is what people see in that response.
 */
export function NotFoundPage() {
  const { t, i18n } = useTranslation()
  const params = useParams()
  const lang = i18n.language.slice(0, 2) as SeoLang
  const prefix = langPathPrefix(i18n.language)
  usePageSeo(lang, params['*'] ?? '', { title: `${t('not_found_title')} · Dofus Forge`, noindex: true })

  return (
    <Reading className="rd-not-found" kicker={t('not_found_kicker')} title={t('not_found_title')} intro={<p>{t('not_found_body')}</p>}>
      <Actions>
        <GoLink to={`/${langPathRootSegment(i18n.language)}`} primary>{t('not_found_planner')}</GoLink>
        <GoLink to={`/${prefix}explore`}>{t('explore_open')}</GoLink>
        <GoLink to={`/${prefix}community`}>{t('nav_community')}</GoLink>
        <button type="button" className="rd-button" onClick={openCommandPalette}>
          <Search size={15} aria-hidden="true" />
          {t('palette_open')}
        </button>
      </Actions>
    </Reading>
  )
}

export default NotFoundPage
