import { VISUAL_REVISION } from '../data/visual.ts'
import { createContext, useContext, useEffect } from 'react'
import { BRAND } from '../data/brand.ts'

export type SeoLang = 'en' | 'es' | 'fr' | 'pt'

export const SITE = 'https://dofusforge.com'
export const DEFAULT_IMAGE = `${SITE}${BRAND.ogImage}`
// One share card per language (scripts/build-brand-v04.mjs writes them).
export const defaultImage = (lang: SeoLang) => `${SITE}${BRAND.ogImageByLang(lang)}`
// Every share image we serve (language cards, build and set previews) is 1200×630.
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const
// Generated per page by the Worker (src/worker/ogPages.ts); the version busts link-preview caches on game updates.
export const pageOgImage = (lang: SeoLang, kind: 'set' | 'class', slug: string, version: string) =>
  `${SITE}/og/${lang}/${kind}/${slug}.png?v=${version}-${VISUAL_REVISION}`
export const ogImageType = (url: string) => (/\.png(\?|$)/.test(url) ? 'image/png' : 'image/jpeg')

const PATH: Record<SeoLang, string> = { en: '', es: '/es', fr: '/fr', pt: '/pt' }
// The Portuguese pages are written in Brazilian Portuguese.
export const OG_LOCALE: Record<SeoLang, string> = { en: 'en_US', es: 'es_ES', fr: 'fr_FR', pt: 'pt_BR' }

const META: Record<SeoLang, { title: string; description: string }> = {
  // Players search the tool by several names (planner, builder, stuff
  // creator/simulator, optimizer); each title/description carries the ones
  // used in that language in a readable sentence, not a keyword list.
  en: {
    title: 'Dofus Forge: Dofus 3 Build Planner, Builder & Optimizer',
    description: 'Free Dofus 3 build planner and stuff builder: every item, set bonuses, magesmithy runes and a stat optimizer. Create and share your build in one link.',
  },
  es: {
    title: 'Dofus Forge: Planner, Builder y Creador de Builds Dofus 3',
    description: 'Planner de builds de Dofus 3 gratis: todos los items, bonus de sets, runas de forjamagia y optimizador de stats. Crea tu stuff y compártelo en un link.',
  },
  fr: {
    title: 'Dofus Forge : Stuffeur et simulateur de stuff Dofus 3',
    description: 'Simulateur de stuff et build planner Dofus 3 gratuit : tous les objets, bonus de panoplies, runes de forgemagie et optimiseur. Partagez votre stuff en un lien.',
  },
  pt: {
    title: 'Dofus Forge: Planner, Builder e Criador de Builds Dofus 3',
    description: 'Planner de builds de Dofus 3 grátis: todos os itens, bônus de conjuntos, runas de forjamagia e otimizador de stats. Monte e compartilhe em um link.',
  },
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function upsertLink(rel: string, href: string, hreflang?: string) {
  const selector = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]`
  let el = document.querySelector<HTMLLinkElement>(selector)
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    if (hreflang) el.setAttribute('hreflang', hreflang)
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

// No trailing slash: matches wrangler.jsonc's html_handling: "drop-trailing-slash".
// Real visits almost always arrive via a bare, non-slash URL (nobody types or
// shares a trailing slash) — canonicalizing to that form means most traffic
// never pays the 307 redirect round-trip that the opposite convention forced
// on every page load (observed live in Cloudflare's Web Vitals: 86ms P75 on
// the redirect leg of TTLB).
function normalizePath(path: string) {
  const trimmed = path.replace(/^\/+|\/+$/g, '')
  return trimmed ? `/${trimmed}` : ''
}

type SeoOptions = { title?: string; description?: string; noindex?: boolean; image?: string }

export type SeoTags = {
  lang:        SeoLang
  title:       string
  description: string
  canonical:   string
  /** hreflang alternates, x-default last. */
  alternates:  { hreflang: string; href: string }[]
  robots:      string
  ogLocale:    string
  image:       string
}

export function seoTags(lang: SeoLang, path = '', opts: SeoOptions = {}): SeoTags {
  const normalized = normalizePath(path)
  return {
    lang,
    title:       opts.title ?? META[lang].title,
    description: opts.description ?? META[lang].description,
    canonical:   `${SITE}${PATH[lang]}${normalized}`,
    alternates:  [
      ...(Object.keys(PATH) as SeoLang[]).map(code => ({ hreflang: code, href: `${SITE}${PATH[code]}${normalized}` })),
      { hreflang: 'x-default', href: `${SITE}${normalized}` },
    ],
    robots:      opts.noindex ? 'noindex, follow' : 'index, follow',
    ogLocale:    OG_LOCALE[lang],
    image:       opts.image ?? defaultImage(lang),
  }
}

/**
 * Set only while rendering HTML on the server: usePageSeo reports the page's
 * tags here during render (effects never run there), and root.tsx writes
 * them into <head>. In the browser there is no collector and the effect
 * below keeps <head> in sync on every navigation.
 */
export const SeoCollectorContext = createContext<((tags: SeoTags) => void) | null>(null)

/** The collected tags, handed back for the server's second render of the document. */
export const SeoTagsContext = createContext<SeoTags | null>(null)

/**
 * The tags the prerendered <head> was written with, for the first client
 * render. React 19 does not hydrate <title>/<meta>/<link> in place: it looks
 * for an existing element with the same attributes and inserts a new one when
 * there is none, so rendering anything else (the language defaults) left a
 * second canonical, description and hreflang set pointing at the home page.
 */
export function readSeoTags(doc: Document, lang: SeoLang): SeoTags {
  const defaults = seoTags(lang)
  const meta = (selector: string) => doc.head.querySelector<HTMLMetaElement>(`meta[${selector}]`)?.content
  const alternates = [...doc.head.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]')]
    .map(link => ({ hreflang: link.getAttribute('hreflang')!, href: link.getAttribute('href')! }))
  return {
    lang,
    title:       doc.title || defaults.title,
    description: meta('name="description"') ?? defaults.description,
    canonical:   doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? defaults.canonical,
    alternates:  alternates.length ? alternates : defaults.alternates,
    robots:      meta('name="robots"') ?? defaults.robots,
    ogLocale:    meta('property="og:locale"') ?? defaults.ogLocale,
    image:       meta('property="og:image"') ?? defaults.image,
  }
}

/**
 * Sets per-page title, description, canonical URL, hreflang alternates
 * and (optionally) a noindex directive, keyed by the route's path
 * (without the /es /fr /pt prefix) so every indexable page — not just
 * the root — gets correct, distinct metadata instead of inheriting the
 * homepage's. Call this from the page component itself, not a shared
 * layout, since each route owns its own title/description.
 */
export function usePageSeo(lang: SeoLang, path = '', opts: SeoOptions = {}) {
  const { title, description, noindex = false, image } = opts
  const collect = useContext(SeoCollectorContext)
  collect?.(seoTags(lang, path, opts))

  useEffect(() => {
    const tags = seoTags(lang, path, { title, description, noindex, image })

    document.title = tags.title
    document.documentElement.lang = lang

    upsertMeta('name', 'description', tags.description)
    upsertMeta('property', 'og:title', tags.title)
    upsertMeta('property', 'og:description', tags.description)
    upsertMeta('name', 'twitter:title', tags.title)
    upsertMeta('name', 'twitter:description', tags.description)
    upsertMeta('property', 'og:image', tags.image)
    upsertMeta('property', 'og:image:type', ogImageType(tags.image))
    upsertMeta('property', 'og:image:alt', tags.title)
    upsertMeta('name', 'twitter:image', tags.image)
    upsertMeta('name', 'twitter:image:alt', tags.title)

    upsertLink('canonical', tags.canonical)
    upsertMeta('property', 'og:url', tags.canonical)
    upsertMeta('property', 'og:locale', tags.ogLocale)
    upsertMeta('name', 'robots', tags.robots)
    for (const { hreflang, href } of tags.alternates) upsertLink('alternate', href, hreflang)
  }, [lang, path, title, description, noindex, image])
}

/** Back-compat wrapper for routes that only need the language-level defaults (the root planner page). */
export function useSeoMeta(lang: SeoLang) {
  usePageSeo(lang, '')
}

// "<" escaped so a name from the data can never close the script element.
export const serialize = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c')

const ORGANIZATION_ID = `${SITE}/#organization`
const WEBSITE_ID      = `${SITE}/#website`
const APP_ID          = `${SITE}/#app`

/**
 * Site-wide structured data for one page, in that page's language: the
 * organization and website (shared @ids, so every page points at the same
 * entities), the page itself, and on the home pages the web application with
 * the localized home description and share image.
 */
export function siteJsonLd(tags: SeoTags, home: boolean) {
  const image = { '@type': 'ImageObject', url: tags.image, width: OG_IMAGE_SIZE.width, height: OG_IMAGE_SIZE.height }
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: 'Dofus Forge',
        url: `${SITE}/`,
        logo: { '@type': 'ImageObject', url: `${SITE}${BRAND.logo512}`, width: 512, height: 512 },
        sameAs: ['https://x.com/DofusForgeApp'],
      },
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        name: 'Dofus Forge',
        alternateName: ['DofusForge', 'dofusforge.com'],
        url: `${SITE}/`,
        inLanguage: ['en', 'es', 'fr', 'pt'],
        publisher: { '@id': ORGANIZATION_ID },
      },
      ...(home ? [{
        '@type': 'WebApplication',
        '@id': APP_ID,
        name: 'Dofus Forge',
        url: tags.canonical,
        inLanguage: tags.lang,
        description: tags.description,
        image: tags.image,
        applicationCategory: 'GameApplication',
        operatingSystem: 'Web Browser',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        author: { '@type': 'Person', name: 'Wembie' },
        publisher: { '@id': ORGANIZATION_ID },
        about: { '@type': 'VideoGame', name: 'Dofus', gamePlatform: 'PC' },
      }] : []),
      {
        '@type': 'WebPage',
        '@id': `${tags.canonical}#webpage`,
        url: tags.canonical,
        name: tags.title,
        description: tags.description,
        inLanguage: tags.lang,
        isPartOf: { '@id': WEBSITE_ID },
        primaryImageOfPage: image,
        ...(home ? { about: { '@id': APP_ID } } : {}),
      },
    ],
  }
}
