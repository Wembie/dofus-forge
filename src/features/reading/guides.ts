import { SITE, seoTags, type SeoLang } from '@/seo/useSeoMeta.ts'

export type GuideSlug = 'damage-guide' | 'forge-guide' | 'how-to-use' | 'runes'

/** Publication dates from git history. Bump `modified` only when the guide's
 * own text changes (its page or its locale keys), never for unrelated edits. */
export const GUIDES: Record<GuideSlug, { published: string; modified: string; nav: string }> = {
  'damage-guide': { published: '2026-11-22', modified: '2026-11-22', nav: 'nav_damage_guide' },
  'forge-guide':  { published: '2026-10-24', modified: '2026-12-13', nav: 'nav_forge_guide' },
  'how-to-use':   { published: '2026-10-02', modified: '2026-11-24', nav: 'nav_how_to_use' },
  'runes':        { published: '2026-12-18', modified: '2026-12-18', nav: 'nav_runes' },
}

export const GUIDE_AUTHOR = { name: 'Wembie', username: 'wembie' }

/** TechArticle for a guide, tied to the page and organization nodes of siteJsonLd. */
export function guideArticleLd(slug: GuideSlug, lang: SeoLang, headline: string, description: string) {
  const tags = seoTags(lang, slug)
  const { published, modified } = GUIDES[slug]
  return {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    '@id': `${tags.canonical}#article`,
    headline,
    description,
    url: tags.canonical,
    mainEntityOfPage: { '@id': `${tags.canonical}#webpage` },
    inLanguage: lang,
    image: tags.image,
    datePublished: published,
    dateModified: modified,
    author: { '@type': 'Person', name: GUIDE_AUTHOR.name, url: `${SITE}/u/${GUIDE_AUTHOR.username}` },
    publisher: { '@id': `${SITE}/#organization` },
    about: { '@type': 'VideoGame', name: 'Dofus' },
  }
}
