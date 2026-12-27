import { SITE, seoTags, type SeoLang } from '@/seo/useSeoMeta.ts'

export type GuideSlug = 'damage-guide' | 'forge-guide' | 'how-to-use' | 'runes' | 'streaks'

/** Publication dates from git history. Bump `modified` only when the guide's
 * own text changes (its page or its locale keys), never for unrelated edits. */
export const GUIDES: Record<GuideSlug, { published: string; modified: string; nav: string }> = {
  'damage-guide': { published: '2026-11-22', modified: '2026-12-20', nav: 'nav_damage_guide' },
  'forge-guide':  { published: '2026-10-24', modified: '2026-12-13', nav: 'nav_forge_guide' },
  'how-to-use':   { published: '2026-10-02', modified: '2026-11-24', nav: 'nav_how_to_use' },
  'runes':        { published: '2026-12-18', modified: '2026-12-18', nav: 'nav_runes' },
  'streaks':      { published: '2026-12-27', modified: '2026-12-27', nav: 'streaks_guide_nav' },
}

export const GUIDE_AUTHOR = { name: 'Wembie', username: 'wembie' }

/** Class guides (/classes/:id): first published 2026-10-02; `modified` moves
 * with their own text, and the page also counts the game data's date. */
export const CLASS_GUIDE_DATES = { published: '2026-10-02', modified: '2026-12-22' }

/** TechArticle tied to the page and organization nodes of siteJsonLd. */
export function articleLd({ path, lang, headline, description, published, modified }: {
  path: string; lang: SeoLang; headline: string; description: string; published: string; modified: string
}) {
  const tags = seoTags(lang, path)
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

/** TechArticle for a guide. */
export function guideArticleLd(slug: GuideSlug, lang: SeoLang, headline: string, description: string) {
  const { published, modified } = GUIDES[slug]
  return articleLd({ path: slug, lang, headline, description, published, modified })
}
