import { Suspense, lazy, useContext, useEffect, useState, type ReactNode } from 'react'
import { Links, Outlet, ScrollRestoration, Scripts, isRouteErrorResponse, useLocation, useRouteError, Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import stylesheet from './index.css?url'
import { Toaster } from './components/Toaster.tsx'
import { UpdateBanner } from './components/UpdateBanner.tsx'
import { useAuthStore, mayHaveSession } from './store/authStore.ts'
import { needsUsername, pendingLegalDocs } from './features/auth/legal.ts'
import { langFromPath, langPathRootSegment } from './i18n/langPath.ts'
import { SeoTagsContext, seoTags, readSeoTags, OG_IMAGE_SIZE, OG_LOCALE, ogImageType, serialize, siteJsonLd } from './seo/useSeoMeta.ts'
import { BRAND } from './data/brand.ts'
import { LoadingStatus } from './ui/LoadingStatus.tsx'
// Extras mounted on every page: a chunk that cannot load (a deploy still
// reaching this edge, or a 404 a browser kept) leaves them out instead of
// taking the whole page down.
const Nothing = () => null
const CosmeticEvents = lazy(() => import('./features/cosmetics/CosmeticEvents.tsx').then(m => ({ default: m?.CosmeticEvents ?? Nothing })).catch(() => ({ default: Nothing })))
const EventTeaser = lazy(() => import('./features/cosmetics/EventTeaser.tsx').then(m => ({ default: m?.EventTeaser ?? Nothing })).catch(() => ({ default: Nothing })))
const LangSuggestion = lazy(() => import('./ui/LangSuggestion.tsx').then(m => ({ default: m?.LangSuggestion ?? Nothing })).catch(() => ({ default: Nothing })))
// The consent window (and the planner store its layout reads) loads only for
// an account that still has something to accept or a username to choose.
const ConsentGate = lazy<() => ReactNode>(() => import('./features/auth/ConsentGate.tsx').then(m => ({ default: m?.ConsentGate ?? Nothing })).catch(() => ({ default: Nothing })))

export function ConsentGateWhenDue() {
  const user = useAuthStore(s => s.session?.user)
  if (!pendingLegalDocs(user).length && !needsUsername(user)) return null
  return <Suspense fallback={null}><ConsentGate /></Suspense>
}

export const links = () => [{ rel: 'stylesheet', href: stylesheet }]


// These run before hydration, in this order, so they are plain inline
// scripts rather than effects.
//
// 1. A tab restored from the browser's own cache (session restore after a
//    reboot, a frozen background tab) keeps the previous deploy's HTML,
//    whose hashed /assets/ files that deploy removed: the entry script 404s
//    and the page stays blank, before any app code can recover it. Reload
//    once to fetch the current HTML. Only during the initial load (later
//    chunk failures are entry.client's vite:preloadError job, and may just
//    be offline), and at most once per 30s so it can never loop.
// 2. Legacy build links used HashRouter (/#/?b=<encoded>); the fragment
//    never reaches the server, so it is rewritten into a real query here.
// 3. A returning visitor with a saved non-English language who opens a bare
//    (English) URL is sent to their language before anything renders. The
//    hash is kept: Supabase's auth confirmation links carry the session in
//    it. In-app navigation is handled by LangRoute.
// 4. Theme class before first paint, so there is no flash of the wrong theme.
//    Dark unless the visitor picked light in Settings.
// 5. The font stylesheet loads as media="print" (never render-blocking) and
//    switches to its data-swap-media once loaded. Load events don't bubble,
//    but a capturing listener on the document still sees them.
export const BOOT_SCRIPT = `
(function() {
  var KEY = 'df-stale-asset-reload'
  var TEXT = { en: ['The page could not finish loading.', 'Reload'], es: ['La página no terminó de cargar.', 'Recargar'],
    fr: ["La page n'a pas fini de se charger.", 'Recharger'], pt: ['A página não terminou de carregar.', 'Recarregar'] }
  // Already reloaded once: say so instead of leaving a page that looks ready
  // but never answers.
  function stuck() {
    if (!document.body) return document.addEventListener('DOMContentLoaded', stuck)
    if (document.getElementById('df-stuck')) return
    var text = TEXT[(document.documentElement.lang || 'en').slice(0, 2)] || TEXT.en
    var box = document.createElement('div')
    box.id = 'df-stuck'
    box.className = 'site-update'
    box.setAttribute('role', 'alert')
    box.appendChild(document.createTextNode(text[0] + ' '))
    var button = document.createElement('button')
    button.type = 'button'
    button.className = 'site-primary'
    button.textContent = text[1]
    button.onclick = function() { location.reload() }
    box.appendChild(button)
    document.body.appendChild(box)
  }
  function onError(e) {
    var el = e.target
    if (!el || (el.tagName !== 'SCRIPT' && el.tagName !== 'LINK')) return
    if ((el.src || el.href || '').indexOf('/assets/') === -1) return
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 30000) return stuck()
      sessionStorage.setItem(KEY, String(Date.now()))
    } catch (_) { return stuck() }
    location.reload()
  }
  window.addEventListener('error', onError, true)
  window.addEventListener('load', function() { window.removeEventListener('error', onError, true) })
})();
(function(l) {
  if (l.hash.indexOf('#/') === 0) {
    var afterHash = l.hash.slice(2)
    var qIndex = afterHash.indexOf('?')
    var query = qIndex === -1 ? '' : afterHash.slice(qIndex)
    history.replaceState(null, '', l.pathname + (query || l.search))
  }
})(location);
(function(l) {
  if (/^\\/(en|es|fr|pt)(\\/|$)/.test(l.pathname)) return
  var stored = null
  try { stored = localStorage.getItem('dofus-forge-lang') } catch (_) {}
  if (stored !== 'es' && stored !== 'fr' && stored !== 'pt') return
  l.replace('/' + stored + l.pathname.replace(/\\/+$/, '') + l.search + l.hash)
})(location);
(function() {
  var t = null
  try { t = localStorage.getItem('dofus-forge-theme') } catch (_) {}
  document.documentElement.classList.add(t === 'light' ? 'light' : 'dark')
})();
document.addEventListener('load', function(e) {
  var el = e.target
  if (el && el.tagName === 'LINK' && el.getAttribute('data-swap-media')) el.media = el.getAttribute('data-swap-media')
}, true);
`

// Google Analytics, through the Tag Manager container. Consent mode v2
// defaults go first: denied in the EEA, the UK and Switzerland until the
// Google consent message (loaded with AdSense) grants them, granted
// elsewhere. The container only loads on the production host, so local
// runs, previews and tests send nothing.
const GTM_ID = 'GTM-M8TP3WDV'
const ADSENSE_CLIENT = 'ca-pub-7408183630551993'
const CONSENT_REGIONS = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH']
const ANALYTICS_SCRIPT = `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', region: ${JSON.stringify(CONSENT_REGIONS)}, wait_for_update: 500 });
gtag('consent', 'default', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
gtag('js', new Date());
`

// AdSense and Tag Manager insert their own <script> tags before the first
// script in <head>. Injected before hydration, those tags (no `async`
// attribute, so React does not skip them) shift every <head> script one
// slot, hydration fails and React re-renders the whole document: a full
// layout shift on desktop. Loading both only after hydration avoids it.
let thirdPartyLoaded = false
function loadThirdPartyScripts() {
  if (thirdPartyLoaded) return
  thirdPartyLoaded = true
  const add = (src: string, crossOrigin?: string) => {
    const s = document.createElement('script')
    s.async = true
    s.src = src
    if (crossOrigin) s.crossOrigin = crossOrigin
    document.head.appendChild(s)
  }
  add(`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`, 'anonymous')
  if (location.hostname === 'dofusforge.com') add(`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`)
}

/**
 * Per-page tags. On the server they come from the page's usePageSeo call
 * (SeoTagsContext, see entry.server.tsx). In the browser this renders the
 * values the prerendered <head> already has (readSeoTags), once, so React
 * adopts those elements instead of adding a second set; usePageSeo's effect
 * owns them from then on.
 */
function SeoHead({ lang }: { lang: ReturnType<typeof langFromPath> }) {
  const serverTags = useContext(SeoTagsContext)
  const [clientTags] = useState(() => (serverTags || typeof document === 'undefined' ? null : readSeoTags(document, lang)))
  const tags = serverTags ?? clientTags ?? seoTags(lang)
  const home = tags.canonical === seoTags(lang).canonical
  return (
    <>
      <title suppressHydrationWarning>{tags.title}</title>
      <meta name="description" content={tags.description} suppressHydrationWarning />
      <meta name="robots" content={tags.robots} suppressHydrationWarning />
      <link rel="canonical" href={tags.canonical} suppressHydrationWarning />
      {tags.alternates.map(a => (
        <link key={a.hreflang} rel="alternate" hrefLang={a.hreflang} href={a.href} suppressHydrationWarning />
      ))}
      <meta property="og:url" content={tags.canonical} suppressHydrationWarning />
      <meta property="og:title" content={tags.title} suppressHydrationWarning />
      <meta property="og:description" content={tags.description} suppressHydrationWarning />
      <meta property="og:image" content={tags.image} suppressHydrationWarning />
      <meta property="og:image:type" content={ogImageType(tags.image)} suppressHydrationWarning />
      <meta property="og:image:width" content={String(OG_IMAGE_SIZE.width)} />
      <meta property="og:image:height" content={String(OG_IMAGE_SIZE.height)} />
      <meta property="og:image:alt" content={tags.title} suppressHydrationWarning />
      <meta property="og:locale" content={tags.ogLocale} suppressHydrationWarning />
      <meta name="twitter:title" content={tags.title} suppressHydrationWarning />
      <meta name="twitter:description" content={tags.description} suppressHydrationWarning />
      <meta name="twitter:image" content={tags.image} suppressHydrationWarning />
      <meta name="twitter:image:alt" content={tags.title} suppressHydrationWarning />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serialize(siteJsonLd(tags, home)) }} suppressHydrationWarning />
    </>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const lang = langFromPath(pathname)

  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, minimum-scale=1.0, viewport-fit=cover" />
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: ANALYTICS_SCRIPT }} />

        {/* AdSense site ownership; the ad script itself loads after hydration (loadThirdPartyScripts). */}
        <meta name="google-adsense-account" content={ADSENSE_CLIENT} />

        <SeoHead lang={lang} />
        {/* Ignored by Google for ranking since ~2009; kept because it costs nothing. */}
        <meta name="keywords" content="dofus forge, dofus planner, dofus build planner, dofus builder, dofus build creator, dofus stuff builder, dofus 3, dofus optimizer, dofus sets, dofus equipment, dofus stats, dofus runes, dofus classes, dofus calculator, planificador de builds dofus, creador de builds dofus, simulador de stuff dofus, panoplias dofus, equipo dofus, optimizador dofus, runas de forjamagia, estadisticas dofus, clases dofus, planificateur de builds dofus, panoplies dofus, equipement dofus, optimiseur dofus, forgemagie, statistiques dofus, classes dofus, créateur de stuff dofus, simulateur de stuff dofus, planejador de builds dofus, criador de builds dofus, conjuntos dofus, equipamento dofus, otimizador dofus, forjamagia, estatisticas dofus, classes de dofus" />
        <meta name="author" content="Wembie" />
        <meta property="og:type" content="website" />
        {/* The other languages this page exists in (its own is og:locale). */}
        {(Object.keys(OG_LOCALE) as (keyof typeof OG_LOCALE)[]).filter(l => l !== lang).map(l => <meta key={l} property="og:locale:alternate" content={OG_LOCALE[l]} />)}
        <meta property="og:site_name" content="Dofus Forge" />
        <meta name="twitter:card" content="summary_large_image" />

        {/*
          SVG for modern browsers, PNG fallbacks alongside it because Google's
          search-result favicon fetcher (and older browsers/Safari pinned tabs)
          are more reliable with a plain square PNG.
        */}
        <link rel="icon" href={BRAND.favicon.ico} sizes="48x48" />
        <link rel="icon" type="image/svg+xml" href={BRAND.favicon.svg} />
        <link rel="icon" type="image/png" sizes="48x48" href={BRAND.favicon.png48} />
        <link rel="icon" type="image/png" sizes="192x192" href={BRAND.favicon.png192} />
        <link rel="apple-touch-icon" href={BRAND.favicon.appleTouch} />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="application-name" content="Dofus Forge" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Dofus Forge" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content="#111615" />

        {/* Never render-blocking: fetched as print media, switched to all once loaded (BOOT_SCRIPT). */}
        <link rel="preload" as="font" type="font/woff2" href="/fonts/sourcesans3/SourceSans3-v04.woff2" crossOrigin="anonymous" />
        <Links />
      </head>
      {/* No element of ours before the page: Cloudflare's AI Labyrinth puts a
          hidden <a> first in <body> for unverified bots, and React only skips it
          while the first child it expects is not an <a> too (the page's skip
          link lives in SiteHeader). */}
      <body>
        {children}
        {/* New pages open at the top; back/forward returns to where the reader was. */}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export default function App() {
  useEffect(() => {
    // Anonymous visitors don't download the auth client on page load; it
    // loads when they sign in or open a page that reads cloud data.
    let storageKeys: string[] = []
    try { storageKeys = Object.keys(localStorage) } catch { /* storage blocked: treat as signed out */ }
    const auth = useAuthStore.getState()
    if (mayHaveSession(storageKeys, location)) auth.init()
    else auth.deferInit()
    // Prerendered buttons are on screen before React handles their clicks;
    // the end-to-end tests wait for this before interacting.
    document.documentElement.dataset.hydrated = ''
    loadThirdPartyScripts()
  }, [])

  return (
    <>
      <Outlet />
      <Toaster />
      <UpdateBanner />
      <ConsentGateWhenDue />
      <Suspense fallback={null}><CosmeticEvents /></Suspense>
      <Suspense fallback={null}><EventTeaser /></Suspense>
      <Suspense fallback={null}><LangSuggestion /></Suspense>
    </>
  )
}

// Every route that is not prerendered (build pages, profiles, admin) starts
// from __spa-fallback.html, which renders this and nothing else.
// The fallback HTML is prerendered once, in English, so the label only
// appears after hydration (in the page's language) and the server markup
// still matches. The empty header bar keeps the page from jumping.
export function HydrateFallback() {
  const { t } = useTranslation()
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  return (
    <div className="min-h-screen bg-forge-bg flex flex-col">
      <div className="site-header" aria-hidden="true" />
      <LoadingStatus label={hydrated ? t('loading_page') : ''} className="flex-1" />
    </div>
  )
}

// The community Discord, also linked from the site footer.
const REPORT_URL = 'https://discord.gg/Rv8q4C8C5j'

export function ErrorBoundary() {
  const error = useRouteError()
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const home = `/${langPathRootSegment(langFromPath(pathname))}`
  if (!isRouteErrorResponse(error)) console.error(error)

  return (
    <main id="main-content" className="min-h-screen bg-forge-bg flex flex-col items-center justify-center gap-3 px-4 text-sm" style={{ color: 'var(--ink-faint)' }}>
      <h1 className="font-display text-lg font-bold" style={{ color: 'var(--gold)' }}>{t('error_page_title')}</h1>
      <p>{t('error_page_body')}</p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <button type="button" onClick={() => window.location.reload()} className="rounded px-3 py-1.5 text-xs font-semibold" style={{ background: 'var(--gold)', color: 'var(--ink-invert)' }}>{t('error_page_retry')}</button>
        <Link to={home} className="text-xs font-semibold" style={{ color: 'var(--gold)' }}>{t('error_page_home')}</Link>
        <a href={REPORT_URL} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold underline" style={{ color: 'var(--ink-muted)' }}>{t('error_page_report')}</a>
      </div>
    </main>
  )
}
