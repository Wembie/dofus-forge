import type { Config } from '@react-router/dev/config'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadEnv } from 'vite'
import { SENTINEL_BUILD_ID, SENTINEL_USERNAME } from './src/data/prerenderSentinels.ts'
import { setSlugs } from './src/data/setGuide.ts'
import { COSMETIC_CATALOG_FILE, buildCosmeticCatalog } from './src/data/cosmeticCatalogFile.ts'

const SITE = 'https://dofusforge.com'
const LANG_PREFIXES = { en: '', es: '/es', fr: '/fr', pt: '/pt' } as const
const PREFIXES = ['', '/en', '/es', '/fr', '/pt']
const readData = <T>(file: string): T => JSON.parse(readFileSync(`./public/data/${file}`, 'utf-8')) as T
const CLASS_IDS = Object.keys(readData<Record<string, unknown>>('class-names.json'))
// One page per set with known items (src/data/setGuide.ts), at /sets/<slug>.
const SET_SLUGS = [...setSlugs(
  readData<{ ankama_id: number; name: string; items: number[] }[]>('en/sets.json'),
  new Set(readData<{ ankama_id: number }[]>('en/equipment.json').map(it => it.ankama_id)),
).values()]

// Every page that has to reach crawlers as real HTML. my-builds and account
// are noindex (their body is a sign-in prompt) but are still prerendered so a
// direct load gets that noindex in the HTML itself.
const STATIC_PAGES = [
  '', 'explore', 'events', 'community', 'about', 'how-to-use', 'forge-guide', 'damage-guide', 'runes', 'streaks', 'almanax', 'shortcuts', 'privacy', 'terms', 'sets',
  ...CLASS_IDS.map(id => `classes/${id}`),
  ...SET_SLUGS.map(slug => `sets/${slug}`),
]
const NOINDEX_PAGES = ['my-builds', 'account']
// The not-found page (the `*` route) as HTML, one per language: the Worker
// answers unknown paths with it and HTTP 404 instead of the blank app shell,
// so the message shows before the app code loads. noindex, not in the sitemap.
// Not "404": public/404.html (the static branded page) already answers /404.
const NOT_FOUND_PAGE = 'not-found'

type PublicBuild = { id: string; username: string | null; lastmod: string | null }

// Rows come from the network and end up in file paths (prerendered pages)
// and in sitemap.xml, so only well-formed values get through: a build id is
// a UUID, a username follows the app's own rule (authStore USERNAME_RE; the
// database does not enforce it), and the date is re-serialized from a Date.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const USERNAME = /^[a-z0-9_-]{3,30}$/

function toPublicBuild(row: unknown): PublicBuild | null {
  const r = row as { id?: unknown; updated_at?: unknown; profiles?: { username?: unknown } | null }
  if (typeof r.id !== 'string' || !UUID.test(r.id)) return null
  const username = r.profiles?.username
  const updated = typeof r.updated_at === 'string' ? new Date(r.updated_at) : null
  return {
    id: r.id,
    username: typeof username === 'string' && USERNAME.test(username) ? username : null,
    lastmod: updated && !Number.isNaN(updated.getTime()) ? updated.toISOString().slice(0, 10) : null,
  }
}

const XML_ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }
const xml = (value: string) => value.replace(/[&<>"']/g, c => XML_ENTITIES[c])

const buildEnv = () => ({ ...loadEnv('production', process.cwd(), 'VITE_'), ...process.env })

/**
 * Public builds and their authors, read at build time. Without Supabase
 * credentials (CI) or when the request fails, the site still builds with its
 * static pages only: those builds then load in the browser as before.
 */
async function fetchPublicBuilds(): Promise<PublicBuild[]> {
  const env = buildEnv()
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_ANON_KEY
  if (!url || !key || url.endsWith('.invalid')) {
    console.warn('[prerender] No Supabase credentials: community builds and profiles are not prerendered.')
    return []
  }
  const rows: PublicBuild[] = []
  const PAGE = 1000
  try {
    for (let from = 0; ; from += PAGE) {
      const res = await fetch(`${url}/rest/v1/builds?select=id,updated_at,profiles!builds_user_id_fkey(username)&visibility=eq.public&order=id`, {
        headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + PAGE - 1}` },
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const page = (await res.json()) as unknown[]
      for (const row of page) {
        const build = toPublicBuild(row)
        if (build) rows.push(build)
        else console.warn('[prerender] Skipping a public build row with an unexpected id.')
      }
      if (page.length < PAGE) break
    }
  } catch (err) {
    console.warn(`[prerender] Could not list public builds (${(err as Error).message}): community builds and profiles are not prerendered.`)
    return []
  }
  console.log(`[prerender] ${rows.length} public builds by ${new Set(rows.map(r => r.username).filter(Boolean)).size} authors.`)
  return rows
}

// Once per build, and only when a build asks (not on `react-router dev`).
let publicBuildsRequest: Promise<PublicBuild[]> | null = null
const publicBuilds = () => (publicBuildsRequest ??= fetchPublicBuilds())

async function dynamicPages() {
  const builds = await publicBuilds()
  const usernames = [...new Set(builds.map(b => b.username).filter((u): u is string => !!u))]
  return [...builds.map(b => `build/${b.id}`), ...usernames.map(u => `u/${encodeURIComponent(u)}`)]
}

const withPrefixes = (pages: string[]) => PREFIXES.flatMap(prefix => pages.map(page => (page ? `${prefix}/${page}` : prefix || '/')))

/**
 * sitemap.xml from the same lists, so it can't drift from what is actually
 * prerendered: every indexable page once, at its canonical (unprefixed
 * English) URL, with its hreflang alternates. /en mirrors canonicalize back
 * to the bare URLs, so they are not listed.
 */
async function writeSitemap(clientDir: string) {
  // Set pages change only when the game data does.
  const dataDate = readData<{ generatedAt: string }>('version.json').generatedAt.slice(0, 10)
  const lastmod = new Map<string, string>([
    ...SET_SLUGS.map(slug => [`sets/${slug}`, dataDate] as const),
    ...(await publicBuilds()).flatMap(b => (b.lastmod ? [[`build/${b.id}`, b.lastmod] as const] : [])),
  ])
  const url = (page: string) => {
    const loc = (prefix: string) => `${SITE}${prefix}${page ? `/${page}` : ''}`
    const alternates = Object.entries(LANG_PREFIXES)
      .map(([lang, prefix]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${xml(loc(prefix))}"/>`)
      .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${xml(loc(''))}"/>`)
    return Object.values(LANG_PREFIXES).map(prefix => [
      '  <url>',
      `    <loc>${xml(loc(prefix))}</loc>`,
      ...alternates,
      ...(lastmod.has(page) ? [`    <lastmod>${xml(lastmod.get(page)!)}</lastmod>`] : []),
      '  </url>',
    ].join('\n')).join('\n')
  }
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...[...STATIC_PAGES, ...await dynamicPages()].map(url),
    '</urlset>',
    '',
  ].join('\n')
  writeFileSync(join(clientDir, 'sitemap.xml'), sitemap)
}

async function writeCosmeticCatalog(clientDir: string) {
  const env = buildEnv()
  writeFileSync(join(clientDir, COSMETIC_CATALOG_FILE), await buildCosmeticCatalog(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY))
}

export default {
  appDirectory: 'src',
  buildDirectory: 'dist',
  // Rendered by React at build time, no server runtime: on the Workers Free
  // plan (10 ms CPU per request) rendering per visit is not an option. The
  // Worker serves these files, checks that a prerendered build or profile is
  // still public before serving it, and serves __spa-fallback.html for every
  // route that has no file (new builds, collections, admin).
  ssr: false,
  prerender: async () => withPrefixes([
    ...STATIC_PAGES,
    ...NOINDEX_PAGES,
    NOT_FOUND_PAGE,
    ...await dynamicPages(),
    `build/${SENTINEL_BUILD_ID}`,
    `u/${SENTINEL_USERNAME}`,
  ]),
  buildEnd: async ({ reactRouterConfig }) => {
    const clientDir = join(reactRouterConfig.buildDirectory, 'client')
    await Promise.all([writeSitemap(clientDir), writeCosmeticCatalog(clientDir)])
  },
  // React Router v8's defaults, adopted now so that upgrade is a version bump.
  future: {
    v8_middleware: true,
    v8_splitRouteModules: true,
    v8_viteEnvironmentApi: true,
    v8_passThroughRequests: true,
    v8_trailingSlashAwareDataRequests: true,
  },
} satisfies Config
