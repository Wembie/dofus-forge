import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { langPathPrefix, langPathRootSegment } from '@/i18n/langPath.ts'
import { Breadcrumbs, JsonLd } from '@/seo/JsonLd.tsx'
import type { SeoLang } from '@/seo/useSeoMeta.ts'
import { DOFUS_GAME_VERSION } from '@/data/gameVersion.ts'
import { GUIDES, GUIDE_AUTHOR, guideArticleLd, type GuideSlug } from './guides.ts'

/** Home › guide trail, for Reading's `before`. */
export function GuideCrumbs({ slug }: { slug: GuideSlug }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="rd-crumbs">
      <Breadcrumbs crumbs={[
        { label: t('app_title'), to: `/${langPathRootSegment(i18n.language)}` },
        { label: t(GUIDES[slug].nav), to: `/${langPathPrefix(i18n.language)}${slug}` },
      ]} />
    </div>
  )
}

/** Who wrote the guide, when it last changed and which game data it describes, plus its TechArticle. */
export function GuideByline({ slug, headline, description, gameData = true }: { slug: GuideSlug; headline: string; description: string; gameData?: boolean }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.slice(0, 2) as SeoLang
  const { modified } = GUIDES[slug]
  const date = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${modified}T00:00:00Z`))
  return (
    <>
      <p className="rd-byline">
        {t('guide_by')} <Link to={`/${langPathPrefix(i18n.language)}u/${GUIDE_AUTHOR.username}`}>{GUIDE_AUTHOR.name}</Link>
        <span aria-hidden="true"> · </span>
        <time dateTime={modified}>{t('guide_updated', { date })}</time>
        {gameData && <><span aria-hidden="true"> · </span>{t('workshop_game_data', { version: DOFUS_GAME_VERSION })}</>}
      </p>
      <JsonLd data={guideArticleLd(slug, lang, headline, description)} />
    </>
  )
}
