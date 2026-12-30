import barlowSemiBold from './fonts/BarlowCondensed-SemiBold.ttf'
import { VISUAL_REVISION } from '../data/visual.ts'
import { Resvg } from '@cf-wasm/resvg/workerd'
import cinzelBold from './fonts/Alegreya-SemiBold.ttf'
import interRegular from './fonts/SourceSans3-Regular.ttf'
import jetBrainsMonoBold from './fonts/IBMPlexMono-Medium.ttf'
import type { OgFont } from './ogImage.ts'
import { buildCardKey, interpolate, pageCardKey, renderBuildCard, renderClassCard, renderSetCard, type OgSources } from './ogRender.ts'
import { allBuildsPublic, fetchBuildMeta, fetchBuildPageMeta, fetchPinnedBuildId, fetchProfileMeta, resolveShortCode, SUPABASE_TIMEOUT_MS, type BuildPageMeta, type ProfileMeta } from './supabase.ts'
import { profileCardFor, profileCardKey, profileCardVersion, renderProfileSvg, type ProfileCardInput } from './ogProfile.ts'
import { decodeWebp } from './webpCodec.ts'
import { getClassNames, getTranslation, type Lang } from './data.ts'
import { buildPreviewDescription, encodeSummary, parseSummary, SUMMARY_META_KEY } from './buildPreviewText.ts'
import type { BuildSummary } from './buildImageData.ts'
import { withSecurityHeaders } from './securityHeaders.ts'
import { serveAlmanax } from './almanax.ts'

type Env = {
  ASSETS: Fetcher
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  // items/<id>-128.png and chars/<path>, also public at VITE_ASSETS_URL.
  ASSETS_BUCKET?: R2Bucket
  // Rendered share cards (keys in ogRender.ts). Private: no public domain, so
  // the visibility check below stays the only way to a build's card.
  OG_BUCKET?: R2Bucket
  // Optional "ratelimits" binding (docs/security/CLOUDFLARE_HARDENING.md);
  // without it renders are bounded only by the cache key below.
  OG_RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

// Upstream image types the item fallback may serve on our origin; anything
// else (HTML, SVG) would run as same-origin content next to the session.
const SAFE_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

const LANGS: Lang[] = ['en', 'es', 'fr', 'pt']
// Same values as useSeoMeta's OG_LOCALE: the app document carries en_US.
const OG_LOCALE: Record<Lang, string> = { en: 'en_US', es: 'es_ES', fr: 'fr_FR', pt: 'pt_BR' }
// Also matches the page's .data file (client-side navigation data).
const BUILD_ROUTE = /^\/(?:(en|es|fr|pt)\/)?build\/([0-9a-f-]{36})(\.data)?\/?$/i
// Short build links: /b/<code>, optionally under a language prefix. Anything
// after the code is ignored; the code itself is validated by resolveShortCode.
const SHORT_LINK_ROUTE = /^\/(?:(en|es|fr|pt)\/)?b\/([^/]*)(?:\/.*)?$/
const PROFILE_ROUTE = /^\/(?:(en|es|fr|pt)\/)?u\/([^/]+?)(\.data)?\/?$/
// /u/<name>/stuff: anything after "stuff" is ignored.
const STUFF_ROUTE = /^\/(?:(en|es|fr|pt)\/)?u\/([^/]+)\/stuff(?:\/.*)?$/
const STUFF_USERNAME = /^[a-z0-9_-]{3,30}$/
const STUFF_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PROFILE_OG_ROUTE = /^\/og\/(en|es|fr|pt)\/u\/([a-z0-9_-]{3,30})\.png$/
const OG_IMAGE_ROUTE = /^\/og\/(en|es|fr|pt)\/([0-9a-f-]{36})\.png$/i
const PAGE_OG_ROUTE = /^\/og\/(en|es|fr|pt)\/(set|class)\/([a-z0-9-]{1,80})\.png$/
const CHAR_ROUTE = /^\/char\/((?:[\w-]+\/)*[\w.-]+\.(?:json|bin|webp))$/
const CHAR_TYPES: Record<string, string> = { json: 'application/json', bin: 'application/octet-stream', webp: 'image/webp' }
const ITEM_IMAGE_ROUTE = /^\/img\/item\/(\d+-(?:64|128)\.png)$/

// Written by React Router next to the prerendered pages: the bare document
// that boots the app on any route that has no HTML of its own (build pages,
// profiles, admin). Served without its extension because html_handling
// redirects /x.html to /x.
const SPA_FALLBACK = '/__spa-fallback'
const NO_STORE_404 = /^\/(assets|data|locales)\//
const FILE_EXTENSION = /\.[a-z0-9]+$/i

// Every indexable page is prerendered; these are the only app routes that
// exist without a file of their own (builds and profiles are routed above).
// Any other miss is a page that does not exist: a real 404 for crawlers,
// instead of a copy of the home page, while the fallback body still renders
// the app for people. Keep it in step with routes.ts: a page added there that
// is neither prerendered nor listed here answers 404 (tested in __tests__/index.test.ts).
const CLIENT_ONLY = /^(?:\/(?:en|es|fr|pt))?\/(?:community|c\/[^/]+|admin(?:\/(?:ranks|reports|cosmetics))?)$/

async function serveFallback(env: Env, request: Request, status = 200): Promise<Response> {
  const fallback = await env.ASSETS.fetch(new Request(new URL(SPA_FALLBACK, request.url), { method: request.method }))
  return new Response(fallback.body, { status, headers: fallback.headers })
}

// The prerendered not-found page of each language (NOT_FOUND_PAGE in
// react-router.config.ts): readable before the app code loads, which the
// blank fallback is not. Its own route (`*`) takes over once the app boots.
const NOT_FOUND_LANG = /^\/(en|es|fr|pt)(?:\/|$)/
// A missing set, class or malformed build id still matches its page's route
// in the app, which then shows its own answer: the not-found HTML would be
// replaced by that page once the app boots, so these keep the app document.
const PARAM_ROUTE = /^(?:\/(?:en|es|fr|pt))?\/(?:build|sets|classes)\/[^/]+$/

async function serveNotFound(env: Env, request: Request): Promise<Response> {
  const { pathname } = new URL(request.url)
  if (PARAM_ROUTE.test(pathname)) return serveFallback(env, request, 404)
  const lang = NOT_FOUND_LANG.exec(pathname)?.[1]
  const page = await env.ASSETS.fetch(new Request(new URL(lang ? `/${lang}/not-found` : '/not-found', request.url), { method: request.method }))
  // Missing from a build that predates it: the fallback still renders the page.
  if (!page.ok) return serveFallback(env, request, 404)
  return new Response(page.body, { status: 404, headers: page.headers })
}

async function serveAsset(env: Env, request: Request): Promise<Response> {
  const response = await env.ASSETS.fetch(request)
  const url = new URL(request.url)
  if (response.status !== 404 || (request.method !== 'GET' && request.method !== 'HEAD') || FILE_EXTENSION.test(url.pathname)) {
    return response
  }
  return CLIENT_ONLY.test(url.pathname) ? serveFallback(env, request) : serveNotFound(env, request)
}

const NOT_FOUND = () => new Response('Not found', { status: 404 })

/**
 * Builds and profiles are prerendered at deploy time, but can turn private
 * or be deleted afterwards. These paths run the Worker first
 * (wrangler.jsonc run_worker_first), which serves the prerendered file only
 * while the build is still public; otherwise the app document, which loads
 * the build in the browser under the visitor's own permissions. A failed
 * lookup counts as "not public": never serve a page that may be private.
 * The app document answers 404 when the build is private or gone (its owner
 * still gets the app), but 200 when the lookup itself failed, so a Supabase
 * outage never tells crawlers a live build is gone.
 */
async function serveBuildPage(env: Env, request: Request, lang: Lang, id: string, isData: boolean): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  const build = await fetchBuildPageMeta(env, id).catch(() => undefined)
  const isPublic = build?.visibility === 'public'
  if (isData) return isPublic ? env.ASSETS.fetch(request) : NOT_FOUND()
  const summary = isPublic ? storedSummary(env, id, lang, build) : undefined
  if (isPublic) {
    const prerendered = await env.ASSETS.fetch(request)
    if (prerendered.status !== 404) return withBuildSummary(env, new URL(request.url).origin, lang, id, build, await summary!, prerendered)
  }
  // Published since the last deploy, unlisted, private or gone: the app
  // document, with the preview tags filled in for public/unlisted builds.
  const fallback = await serveFallback(env, request, build === null ? 404 : 200)
  if (!build) return fallback
  // Link-only builds stay out of search results.
  if (!isPublic) fallback.headers.set('X-Robots-Tag', 'noindex')
  try {
    return await rewriteBuildMeta(env, new URL(request.url).origin, lang, id, build, fallback, summary)
  } catch {
    return fallback
  }
}

/** The first language in an Accept-Language header the site speaks, by weight; English otherwise. */
function preferredLang(header: string | null): Lang {
  const ranked = (header ?? '').split(',')
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(';')
      const q = params.map(p => p.trim()).find(p => p.startsWith('q='))
      return { code: tag.trim().slice(0, 2).toLowerCase(), q: q ? Number(q.slice(2)) : 1, i }
    })
    .filter(l => l.q > 0 && LANGS.includes(l.code as Lang))
    .sort((a, b) => b.q - a.q || a.i - b.i)
  return (ranked[0]?.code as Lang | undefined) ?? 'en'
}

/**
 * A short link answers a 302 to the build's page in the visitor's language:
 * the URL's prefix if it has one, else their browser's. The Location is
 * always a path on this site built from the resolved build id, never from
 * the request (no open redirect). 302, not 301: a build can turn private
 * later, and then its short link must stop leading anywhere. Private,
 * hidden, deleted and malformed codes get the app's not-found page.
 */
async function serveShortLink(env: Env, request: Request, langSeg: string | undefined, code: string): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  let id: string | null
  try {
    id = await resolveShortCode(env, code)
  } catch {
    return new Response('Temporarily unavailable', { status: 503, headers: { 'Retry-After': '30', 'Cache-Control': 'no-store' } })
  }
  if (!id) return serveFallback(env, request, 404)
  const lang = langSeg ? (langSeg as Lang) : preferredLang(request.headers.get('Accept-Language'))
  const headers: Record<string, string> = {
    Location: `/${lang === 'en' ? '' : `${lang}/`}build/${id}`,
    'Cache-Control': 'private, max-age=300',
  }
  if (!langSeg) headers.Vary = 'Accept-Language'
  return new Response(null, { status: 302, headers })
}

const BUILD_LINK = /\/build\/([0-9a-f-]{36})/gi

/**
 * The profile's page from the last deploy, or undefined when there is none or
 * it lists a build that is no longer public: the app document then loads the
 * current list. Asked without the visitor's conditional headers, because a
 * 304 has no list to check.
 */
async function currentProfilePage(env: Env, request: Request): Promise<Response | undefined> {
  const page = await env.ASSETS.fetch(new Request(request.url, { redirect: 'manual' }))
  if (page.status === 404) return undefined
  if (!page.ok) return page
  const html = await page.text()
  const listed = [...html.matchAll(BUILD_LINK)].map(m => m[1])
  const current = await allBuildsPublic(env, listed).catch(() => false)
  return current ? new Response(html, { status: page.status, headers: page.headers }) : undefined
}

async function serveProfilePage(env: Env, request: Request, lang: Lang, username: string, isData: boolean): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  // The app never asks for this file: the page's clientLoader reads the live profile.
  if (isData) return NOT_FOUND()
  const profile = await fetchProfileMeta(env, username).catch(() => undefined)
  const page = (profile ? await currentProfilePage(env, request) : undefined) ?? await serveFallback(env, request, profile === null ? 404 : 200)
  if (!profile) return page
  // Prerendered or not, the page gets the profile's own preview: its name,
  // bio and share card (the prerender only knows the username).
  try {
    return await rewriteProfileMeta(env, new URL(request.url).origin, lang, profile, page)
  } catch {
    return page
  }
}

/**
 * Where a profile's streamer link (/u/<name>/stuff, for a !stuff chat
 * command) leads: the pinned build while visitors may open it, else the
 * profile. Every player has one; a future per-player gate (a custom-rank
 * benefit) belongs here and nowhere else. The returned path is always one
 * of two fixed shapes built from validated values, so the link can never
 * point off the site.
 */
async function stuffTarget(env: Env, username: string): Promise<{ path: string; cacheable: boolean }> {
  const profilePath = `/u/${username}`
  let pinned: string | null | undefined
  try {
    pinned = await fetchPinnedBuildId(env, username)
  } catch {
    return { path: profilePath, cacheable: false }
  }
  return { path: pinned && STUFF_UUID.test(pinned) ? `/build/${pinned.toLowerCase()}` : profilePath, cacheable: true }
}

async function serveStuffRedirect(env: Env, request: Request, url: URL, langSeg: string | undefined, rawUsername: string): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  let username: string
  try {
    username = decodeURIComponent(rawUsername)
  } catch {
    username = ''
  }
  // A name no account can have has no profile to fall back to: the 404 page.
  if (!STUFF_USERNAME.test(username)) return serveFallback(env, request, 404)
  const { path, cacheable } = await stuffTarget(env, username)
  const prefix = langSeg && LANGS.includes(langSeg as Lang) ? `/${langSeg}` : ''
  // Absolute on our own origin: the request's query, headers and the rest of the path never reach it.
  const location = new URL(`${prefix}${path}`, url.origin)
  return new Response(null, {
    status: 302,
    headers: {
      Location: location.toString(),
      'Cache-Control': cacheable ? 'public, max-age=60' : 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}

async function rewriteProfileMeta(env: Env, origin: string, lang: Lang, profile: ProfileMeta, page: Response): Promise<Response> {
  const card = await profileCardFor({ assets: env.ASSETS, origin }, lang, profile)
  const translation = await getTranslation(env.ASSETS, origin, lang)
  const handle = card.name.toLowerCase() === profile.username ? profile.username : `${card.name} (@${profile.username})`
  const title = interpolate(translation.profile_seo_title ?? '{{username}} | Dofus Forge', { username: handle })
  const description = card.bio || interpolate(translation.profile_seo_description ?? '{{username}} | Dofus Forge', { username: card.name })
  const langPrefix = lang === 'en' ? '' : `/${lang}`
  const canonicalUrl = `${origin}${langPrefix}/u/${profile.username}`
  const imageUrl = `${origin}/og/${lang}/u/${profile.username}.png?v=${profileCardVersion(card)}`
  return rewriteMeta(page, lang, { title, description, canonicalUrl, imageUrl })
}

const FONTS: OgFont[] = [
  {name:'BarlowCondensed',data:barlowSemiBold,weight:600,style:'normal'},
  { name: 'Alegreya', data: cinzelBold, weight: 700, style: 'normal' },
  { name: 'SourceSans3', data: interRegular, weight: 400, style: 'normal' },
  { name: 'IBMPlexMono', data: jetBrainsMonoBold, weight: 700, style: 'normal' },
]

const sources = (env: Env, origin: string): OgSources => ({ assets: env.ASSETS, origin, bucket: env.ASSETS_BUCKET, fonts: FONTS })

// A build card's URL and key change with every edit, so it can stay a day at
// the edge. A set/class card is overwritten in place when a game patch changes
// it (scripts/og-pregenerate.ts), so locations keep it 6 h at most.
const BUILD_CARD_CACHE = 'public, max-age=3600, s-maxage=86400'
const PAGE_CARD_CACHE = 'public, max-age=3600, s-maxage=21600'

async function rasterize(svg: string): Promise<Uint8Array> {
  const resvg = await Resvg.async(svg)
  return resvg.render().asPng()
}

/**
 * A share card from this location's cache, else from the OG bucket, else
 * rendered and then kept in both. A render costs 0.1–1.4 s of CPU, far past
 * the Free plan's 10 ms per request; the bucket is shared by every
 * Cloudflare location, so a card is rendered once in total rather than once
 * per location and cache expiry, and the set/class cards are stored ahead of
 * time by scripts/og-pregenerate.ts. Bucket errors fall through to
 * rendering: never worse than without the bucket.
 */
async function serveCard(
  request: Request,
  env: Env,
  ctx: ExecutionContext | undefined,
  cacheUrl: string,
  key: string,
  cacheControl: string,
  // A card may come with metadata kept beside it in the bucket (a build's
  // summary, read back by its page's preview text).
  render: () => Promise<string | null | { svg: string; metadata?: Record<string, string> }>,
): Promise<Response> {
  const headers = { 'Content-Type': 'image/png', 'Cache-Control': cacheControl }
  const cache = caches.default
  const cacheKey = new Request(cacheUrl)
  const cached = await cache.match(cacheKey)
  if (cached) return cached

  // Writes after the response when the runtime lets us; awaited in tests.
  const pending: Promise<unknown>[] = []
  const keep = (work: Promise<unknown> | undefined) => {
    if (!work) return
    const safe = work.catch(() => undefined)
    if (ctx) ctx.waitUntil(safe)
    else pending.push(safe)
  }

  const stored = await env.OG_BUCKET?.get(key).catch(() => null)
  if (stored) {
    const response = new Response(await stored.arrayBuffer(), { headers })
    keep(cache.put(cacheKey, response.clone()))
    await Promise.all(pending)
    return response
  }

  if (env.OG_RATE_LIMITER) {
    const { success } = await env.OG_RATE_LIMITER.limit({ key: request.headers.get('cf-connecting-ip') ?? 'unknown' })
    if (!success) return new Response('Too many requests', { status: 429, headers: { 'Retry-After': '60' } })
  }

  const rendered = await render()
  if (rendered === null) return new Response('Not found', { status: 404 })
  const { svg, metadata } = typeof rendered === 'string' ? { svg: rendered, metadata: undefined } : rendered
  const png = await rasterize(svg)
  const response = new Response(png as BufferSource, { headers })
  keep(cache.put(cacheKey, response.clone()))
  keep(env.OG_BUCKET?.put(key, png, { httpMetadata: { contentType: 'image/png' }, ...(metadata ? { customMetadata: metadata } : {}) }))
  await Promise.all(pending)
  return response
}

async function gameDataVersion(env: Env, origin: string): Promise<string> {
  try {
    const res = await env.ASSETS.fetch(new Request(`${origin}/data/version.json`))
    return res.ok ? ((await res.json()) as { gameVersion?: string }).gameVersion ?? '0' : '0'
  } catch {
    return '0'
  }
}

// Set and class cards only change with the game data, so the cache key is the
// data version — never the request's own query, which can't force a re-render.
async function servePageOg(request: Request, env: Env, ctx: ExecutionContext | undefined, url: URL, lang: Lang, kind: 'set' | 'class', slug: string): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  const version = await gameDataVersion(env, url.origin)
  const src = sources(env, url.origin)
  return serveCard(
    request, env, ctx,
    `${url.origin}/og/${lang}/${kind}/${slug}.png?data=${version}`,
    pageCardKey(lang, kind, slug),
    PAGE_CARD_CACHE,
    () => (kind === 'set' ? renderSetCard(src, lang, slug) : renderClassCard(src, lang, slug)),
  )
}

/**
 * The numbers the build's share card drew (AP, MP, elements, set), read from
 * the card stored in the bucket. Computing them here would mean parsing the
 * 5 MB item catalog on a page view, far past the Free plan's 10 ms of CPU, so
 * a build whose card was never rendered keeps the generic text.
 */
async function storedSummary(env: Env, id: string, lang: Lang, build: BuildPageMeta): Promise<BuildSummary | null> {
  try {
    const head = await env.OG_BUCKET?.head(buildCardKey(id, lang, build.updated_at))
    return parseSummary(head?.customMetadata?.[SUMMARY_META_KEY])
  } catch {
    return null
  }
}

/**
 * The share card's URL for this version of the build. It changes with every
 * edit: link-preview services (Discord, WhatsApp, ...) cache images by exact
 * URL, so an unchanged URL would keep showing the old card after an edit. The
 * owner's client warms this same URL right after saving (PublishModal).
 */
function buildCardUrl(origin: string, lang: Lang, id: string, updatedAt: string): string {
  return `${origin}/og/${lang}/${id}.png?v=${Date.parse(updatedAt) || 0}-${VISUAL_REVISION}`
}

/** The title and description of a build's page, from its current row. */
async function buildPageText(env: Env, origin: string, lang: Lang, build: BuildPageMeta, summary: BuildSummary | null): Promise<{ title: string; description: string }> {
  const [classNames, translation] = await Promise.all([getClassNames(env.ASSETS, origin), getTranslation(env.ASSETS, origin, lang)])
  const vars = { class: classNames[build.class_slug]?.[lang] ?? build.class_slug, level: build.level }
  const title = interpolate(translation.build_detail_seo_title ?? '{{class}} | Dofus Forge', vars)
  return {
    title: build.name ? `${build.name} | ${title}` : title,
    description: summary
      ? buildPreviewDescription(lang, translation, vars.class, vars.level, summary)
      : interpolate(translation.build_detail_seo_description ?? '{{class}} build, level {{level}} | Dofus Forge', vars),
  }
}

/**
 * A prerendered build page dates from the last deploy: its title, description
 * and share card are rewritten from the build as it is now (it may have been
 * renamed since). The rest of its tags don't change.
 */
async function withBuildSummary(env: Env, origin: string, lang: Lang, id: string, build: BuildPageMeta, summary: BuildSummary | null, page: Response): Promise<Response> {
  try {
    const imageUrl = buildCardUrl(origin, lang, id, build.updated_at)
    const { title, description } = await buildPageText(env, origin, lang, build, summary)
    const setImage = { element(el: Element) { el.setAttribute('content', imageUrl) } }
    const setTitle = { element(el: Element) { el.setAttribute('content', title) } }
    const setDescription = { element(el: Element) { el.setAttribute('content', description) } }
    return new HTMLRewriter()
      .on('title', { element(el) { el.setInnerContent(title) } })
      .on('meta[property="og:title"]', setTitle)
      .on('meta[name="twitter:title"]', setTitle)
      .on('meta[property="og:image:alt"]', setTitle)
      .on('meta[name="twitter:image:alt"]', setTitle)
      .on('meta[name="description"]', setDescription)
      .on('meta[property="og:description"]', setDescription)
      .on('meta[name="twitter:description"]', setDescription)
      .on('meta[property="og:image"]', setImage)
      .on('meta[name="twitter:image"]', setImage)
      .transform(page)
  } catch {
    return page
  }
}

// `pending` reuses the summary lookup a public build already started.
async function rewriteBuildMeta(env: Env, origin: string, lang: Lang, id: string, build: BuildPageMeta, assetResponse: Response, pending?: Promise<BuildSummary | null>): Promise<Response> {
  const { title, description } = await buildPageText(env, origin, lang, build, await (pending ?? storedSummary(env, id, lang, build)))

  const langPrefix = lang === 'en' ? '' : `/${lang}`
  const canonicalUrl = `${origin}${langPrefix}/build/${id}`
  const imageUrl = buildCardUrl(origin, lang, id, build.updated_at)

  return rewriteMeta(assetResponse, lang, { title, description, canonicalUrl, imageUrl, noindex: build.visibility !== 'public' })
}

/** Fills a page's title, description, canonical URL and link-preview tags. */
function rewriteMeta(page: Response, lang: Lang, m: { title: string; description: string; canonicalUrl: string; imageUrl: string; noindex?: boolean }): Response {
  const rewriter = new HTMLRewriter()
    .on('html', { element(el) { el.setAttribute('lang', lang) } })
    .on('title', { element(el) { el.setInnerContent(m.title) } })
    .on('meta[property="og:locale"]', { element(el) {
      el.setAttribute('content', OG_LOCALE[lang])
      el.after(LANGS.filter(l => l !== lang).map(l => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}" />`).join(''), { html: true })
    } })
    .on('meta[property="og:locale:alternate"]', { element(el) { el.remove() } })
    .on('meta[name="description"]', { element(el) { el.setAttribute('content', m.description) } })
    .on('meta[property="og:title"]', { element(el) { el.setAttribute('content', m.title) } })
    .on('meta[property="og:description"]', { element(el) { el.setAttribute('content', m.description) } })
    .on('meta[name="twitter:title"]', { element(el) { el.setAttribute('content', m.title) } })
    .on('meta[name="twitter:description"]', { element(el) { el.setAttribute('content', m.description) } })
    .on('meta[property="og:url"]', { element(el) { el.setAttribute('content', m.canonicalUrl) } })
    .on('link[rel="canonical"]', { element(el) { el.setAttribute('href', m.canonicalUrl) } })
    .on('meta[property="og:image"]', { element(el) { el.setAttribute('content', m.imageUrl) } })
    .on('meta[property="og:image:type"]', { element(el) { el.setAttribute('content', 'image/png') } })
    .on('meta[property="og:image:alt"]', { element(el) { el.setAttribute('content', m.title) } })
    .on('meta[name="twitter:image"]', { element(el) { el.setAttribute('content', m.imageUrl) } })
    .on('meta[name="twitter:image:alt"]', { element(el) { el.setAttribute('content', m.title) } })
  if (m.noindex) rewriter.on('meta[name="robots"]', { element(el) { el.setAttribute('content', 'noindex, follow') } })
  return rewriter.transform(page)
}

const UNAVAILABLE = () => new Response('Temporarily unavailable', { status: 503, headers: { 'Retry-After': '30', 'Cache-Control': 'no-store' } })

class BucketUnavailable extends Error {}

/** An R2 read that honors the request's conditional headers. A failed read
 * throws BucketUnavailable, so callers answer 503 instead of a cached 404. */
async function bucketGet(bucket: R2Bucket | undefined, key: string, request: Request): Promise<R2ObjectBody | R2Object | null> {
  if (!bucket) return null
  try {
    return await bucket.get(key, { onlyIf: request.headers })
  } catch (e) {
    console.error('R2 read failed', key, e)
    throw new BucketUnavailable()
  }
}

/** The object's body response, or a 304 when its precondition failed (R2
 * then returns the object without a body). */
function objectResponse(object: R2ObjectBody | R2Object, headers: Record<string, string>): Response {
  const all = { ...headers, ETag: object.httpEtag }
  if (!('body' in object)) return new Response(null, { status: 304, headers: all })
  return new Response(object.body, { headers: all })
}

// Animated character assets (scripts/extract-characters.py) live in R2, not
// in the static bundle: they are tens of megabytes and change only with game
// updates.
async function serveCharacterAsset(env: Env, request: Request, key: string): Promise<Response> {
  let object: R2ObjectBody | R2Object | null
  try {
    object = await bucketGet(env.ASSETS_BUCKET, `chars/${key}`, request)
  } catch {
    return UNAVAILABLE()
  }
  if (!object) return new Response('Not found', { status: 404 })
  return objectResponse(object, {
    'Content-Type': CHAR_TYPES[key.split('.').pop() ?? ''] ?? 'application/octet-stream',
    'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
  })
}

// Item icons (scripts/upload-items.mjs) mirror DofusDude's image CDN into R2
// so the catalog doesn't depend on that third party's live uptime. A miss
// (item added since the last manual sync) falls back to their live CDN so
// the image still shows up instead of breaking.
/** The icon sizes to try for a key: a missing 128 px icon falls back to the
 *  64 px one (new items can reach DofusDude's CDN in the small size first,
 *  as Dofus 3.8's Guira Hammer did). */
function itemAssetKeys(key: string): string[] {
  return key.endsWith('-128.png') ? [key, key.slice(0, -'-128.png'.length) + '-64.png'] : [key]
}

// A confirmed miss is kept briefly at the edge, so an icon missing everywhere
// does not send every view upstream.
const ITEM_MISS_CACHE = 'public, max-age=300'

async function serveItemAsset(request: Request, ctx: ExecutionContext | undefined, key: string, bucket: R2Bucket | undefined): Promise<Response> {
  // Upstream answers (hits and confirmed misses) are kept in this location's
  // cache; R2 is still read first, so a newly synced icon wins over them.
  const cache = caches.default
  const cacheKey = new Request(new URL(`/img/item/${key}`, request.url).toString())
  const remember = async (response: Response): Promise<Response> => {
    const stored = cache.put(cacheKey, response.clone()).catch(() => undefined)
    if (ctx) ctx.waitUntil(stored)
    else await stored
    return response
  }
  let status = 404
  // A timeout or an upstream error is not a confirmed miss: never cached.
  let transient = false
  let cacheChecked = false
  for (const candidate of itemAssetKeys(key)) {
    let object: R2ObjectBody | R2Object | null
    try {
      object = await bucketGet(bucket, `items/${candidate}`, request)
    } catch {
      return UNAVAILABLE()
    }
    if (object) return objectResponse(object, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=604800, immutable' })

    if (!cacheChecked) {
      cacheChecked = true
      const cached = await cache.match(cacheKey).catch(() => undefined)
      if (cached) return cached
    }

    // A hung/slow dofusdu.de (it's been down before — this is exactly the
    // outage this whole mirror exists to route around) must not hang this
    // request too: without a timeout, a dead upstream resolves only after
    // Cloudflare's own multi-second connect timeout instead of failing fast.
    try {
      const liveResponse = await fetch(`https://api.dofusdu.de/dofus3/v1/img/item/${candidate}`, { signal: AbortSignal.timeout(5000) })
      if (!liveResponse.ok) {
        status = liveResponse.status
        if (status !== 404) transient = true
        continue
      }
      const type = liveResponse.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() ?? ''
      if (!SAFE_IMAGE_TYPES.includes(type)) return remember(new Response('Not found', { status: 404, headers: { 'Cache-Control': ITEM_MISS_CACHE } }))
      return remember(new Response(liveResponse.body, {
        headers: {
          'Content-Type': type,
          'Cache-Control': 'public, max-age=3600',
        },
      }))
    } catch {
      status = 404
      transient = true
    }
  }
  if (transient) return new Response('Not found', { status, headers: { 'Cache-Control': 'no-store' } })
  return remember(new Response('Not found', { status, headers: { 'Cache-Control': ITEM_MISS_CACHE } }))
}

// The edit time a card URL names (?v=<ms>-<revision>), or 0. A made-up
// version costs one uncached row read at most, never a render: the card's
// key still comes from the row.
function requestedVersion(url: URL): number {
  return Number(/^\d{1,15}/.exec(url.searchParams.get('v') ?? '')?.[0] ?? 0)
}

async function serveOgImage(request: Request, env: Env, ctx: ExecutionContext | undefined, url: URL, lang: Lang, id: string): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }

  // The visibility check runs before any cache or bucket lookup, so a card
  // stored while the build was public stops being served once it turns
  // private, gets hidden by a moderator or is deleted (fetchBuildMeta is
  // edge-cached for 60s, so that's the staleness window). The keys come from
  // the build, never from the request: an arbitrary ?query can't force a
  // fresh render, and an edit (new updated_at) naturally gets a new card.
  let build = await fetchBuildMeta(env, id)
  if (!build) return new Response('Not found', { status: 404 })
  // Asked for a newer version than the row's minute of edge cache knows (the
  // owner's warm-up right after an edit, or a page that already saw the edit):
  // read the row again, uncached, rather than answer with the old card and
  // leave the new one unrendered (its page would keep the generic text).
  if (requestedVersion(url) > (Date.parse(build.updated_at) || 0)) {
    build = await fetchBuildMeta(env, id, { fresh: true })
    if (!build) return new Response('Not found', { status: 404 })
  }

  return serveCard(
    request, env, ctx,
    buildCardUrl(url.origin, lang, id, build.updated_at),
    buildCardKey(id, lang, build.updated_at),
    BUILD_CARD_CACHE,
    async () => {
      const { svg, summary } = await renderBuildCard(sources(env, url.origin), lang, build)
      return { svg, metadata: summary ? { [SUMMARY_META_KEY]: encodeSummary(summary) } : undefined }
    },
  )
}

// Like a build card, the visibility check (here: the profile still exists)
// runs before any cache lookup, and the key comes from what the card draws,
// never from the request's query.
async function serveProfileOg(request: Request, env: Env, ctx: ExecutionContext | undefined, url: URL, lang: Lang, username: string): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  const profile = await fetchProfileMeta(env, username)
  if (!profile) return new Response('Not found', { status: 404 })
  const card: ProfileCardInput = await profileCardFor({ assets: env.ASSETS, origin: url.origin }, lang, profile)
  const version = profileCardVersion(card)
  return serveCard(
    request, env, ctx,
    `${url.origin}/og/${lang}/u/${profile.username}.png?v=${version}`,
    profileCardKey(profile.username, lang, version),
    BUILD_CARD_CACHE,
    () => renderProfileSvg({ assets: env.ASSETS, origin: url.origin, fonts: FONTS, decodeWebp }, card, lang),
  )
}

// The community boards change at most every 10 minutes (pg_cron refreshes
// them in the database), so 5 minutes of edge cache keeps almost every visit
// off Supabase. One cache entry for everyone: the answer is the same for all.
const COMMUNITY_WEEK_TTL = 300

async function serveCommunityWeek(request: Request, env: Env, ctx: ExecutionContext | undefined): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  const cache = caches.default
  const cacheKey = new Request(new URL('/api/community-week', request.url).toString())
  const cached = await cache.match(cacheKey)
  if (cached) return cached

  const unavailable = () => new Response('{"error":"unavailable"}', { status: 502, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
  let upstream: Response
  try {
    upstream = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/get_community_week`, {
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}` },
    })
  } catch {
    return unavailable()
  }
  if (!upstream.ok) return unavailable()

  const response = new Response(await upstream.text(), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${COMMUNITY_WEEK_TTL}` },
  })
  const stored = cache.put(cacheKey, response.clone()).catch(() => undefined)
  if (ctx) ctx.waitUntil(stored)
  else await stored
  return response
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    try {
      return await route(request, env, ctx)
    } catch (e) {
      // Last resort: an uncaught error would otherwise surface as Cloudflare's
      // own 1101 page, without our headers.
      console.error('Worker request failed', e)
      return withSecurityHeaders(new Response('Internal error', { status: 500, headers: { 'Cache-Control': 'no-store' } }))
    }
  },
}

async function route(request: Request, env: Env, ctx: ExecutionContext | undefined): Promise<Response> {
  const url = new URL(request.url)

  const charMatch = url.pathname.match(CHAR_ROUTE)
  if (charMatch) return withSecurityHeaders(await serveCharacterAsset(env, request, charMatch[1]))

  const itemMatch = url.pathname.match(ITEM_IMAGE_ROUTE)
  if (itemMatch) return withSecurityHeaders(await serveItemAsset(request, ctx, itemMatch[1], env.ASSETS_BUCKET))

  const ogMatch = url.pathname.match(OG_IMAGE_ROUTE)
  if (ogMatch) {
    const [, lang, id] = ogMatch
    try {
      return withSecurityHeaders(await serveOgImage(request, env, ctx, url, lang as Lang, id))
    } catch (e) {
      console.error('OG image render failed', e)
      return withSecurityHeaders(new Response('Internal error', { status: 500 }))
    }
  }

  const pageOgMatch = url.pathname.match(PAGE_OG_ROUTE)
  if (pageOgMatch) {
    const [, lang, kind, slug] = pageOgMatch
    try {
      return withSecurityHeaders(await servePageOg(request, env, ctx, url, lang as Lang, kind as 'set' | 'class', slug))
    } catch (e) {
      console.error('page OG image render failed', e)
      return withSecurityHeaders(new Response('Internal error', { status: 500 }))
    }
  }

  const profileOgMatch = url.pathname.match(PROFILE_OG_ROUTE)
  if (profileOgMatch) {
    const [, lang, username] = profileOgMatch
    try {
      return withSecurityHeaders(await serveProfileOg(request, env, ctx, url, lang as Lang, username))
    } catch (e) {
      console.error('profile OG image render failed', e)
      return withSecurityHeaders(new Response('Internal error', { status: 500 }))
    }
  }

  if (url.pathname === '/api/community-week') return withSecurityHeaders(await serveCommunityWeek(request, env, ctx))
  if (url.pathname === '/api/almanax') return withSecurityHeaders(await serveAlmanax(request, env, ctx))

  const buildMatch = url.pathname.match(BUILD_ROUTE)
  if (buildMatch) {
    const [, langSeg, id, data] = buildMatch
    const lang = (LANGS.includes(langSeg as Lang) ? langSeg : 'en') as Lang
    return withSecurityHeaders(await serveBuildPage(env, request, lang, id, !!data))
  }

  const stuffMatch = url.pathname.match(STUFF_ROUTE)
  if (stuffMatch) return withSecurityHeaders(await serveStuffRedirect(env, request, url, stuffMatch[1], stuffMatch[2]))
  const shortMatch = url.pathname.match(SHORT_LINK_ROUTE)
  if (shortMatch) return withSecurityHeaders(await serveShortLink(env, request, shortMatch[1], shortMatch[2]))

  const profileMatch = url.pathname.match(PROFILE_ROUTE)
  if (profileMatch) {
    const [, langSeg, username, data] = profileMatch
    const lang = (LANGS.includes(langSeg as Lang) ? langSeg : 'en') as Lang
    let decoded: string
    try {
      decoded = decodeURIComponent(username)
    } catch {
      // Malformed percent-encoding (/u/%E0) names no profile.
      return withSecurityHeaders(await serveFallback(env, request, 404))
    }
    return withSecurityHeaders(await serveProfilePage(env, request, lang, decoded, !!data))
  }

  const assetResponse = await serveAsset(env, request)
  if (url.pathname.startsWith('/assets/') && assetResponse.headers.get('Content-Type')?.startsWith('text/html')) {
    return withSecurityHeaders(new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } }))
  }
  // A missing hashed asset (a deploy still reaching this edge) must not keep
  // the year-long immutable header of /assets/*, or browsers keep the 404.
  // Same for game data and translations (a day of cache from _headers): a
  // file briefly missing during a deploy would stay missing for that day.
  if (assetResponse.status === 404 && NO_STORE_404.test(url.pathname)) {
    const headers = new Headers(assetResponse.headers)
    headers.set('Cache-Control', 'no-store')
    return withSecurityHeaders(new Response(assetResponse.body, { status: 404, headers }))
  }
  return withSecurityHeaders(assetResponse)
}
