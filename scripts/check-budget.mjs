// JavaScript and CSS each prerendered page loads before it is interactive
// (its <script>, modulepreload and stylesheet links), brotli-compressed as
// Cloudflare serves them, checked against a budget. Deterministic, unlike a
// timed Lighthouse run: a dependency or an eager import that grows the
// critical path fails here first. Run after `pnpm build`.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync } from 'node:zlib'

const CLIENT = 'dist/client'

// kB, brotli. JS measured 2026-10-31 (0.3.140) plus ~10% headroom; CSS
// re-measured 2026-11-19 (0.4.0: the new design system ships its own CSS on
// top of the legacy index.css still to be trimmed) plus ~10%. Raise them on
// purpose, in the same commit as the change that needs it.
//
// /classes/iop and /sets re-measured 2026-11-27 (0.4.29: the streak/exclusive-
// rewards profile features grew the shared header/account bundle every page
// loads) at 172.2 / 170.2 kB actual, both already over their old budget by a
// sliver — raised with the same ~5% headroom the other routes already carry.
//
// / re-measured 2026-12-13 (0.4.51: CLASS_DATA gained a logoUrl per class for
// the class-crest background, a few bytes per class loaded on every page) at
// 210.2 kB actual, already over by a sliver — raised with the same headroom.
//
// / re-measured 2026-12-18 (0.4.55: the new /runes guide is linked from the
// footer, the nav sheet and the home copy, and its route joins the manifest
// every page loads) at 212.3 kB actual — raised with the same headroom.
//
// /classes/iop re-measured 2026-12-22 (0.4.63: the class guide gained the
// official overview, the element-by-level table, the spell pairs, author
// notes and an FAQ, ~4.6 kB for the page chunk) at 181.8 kB actual — raised
// with the same headroom.
//
// / re-measured 2026-12-27 (0.4.67: the route manifest gained a not-found
// route per language tree, the browser-language suggestion's boot check and
// store load on every page, and the share icon became a shared chunk) at
// 215.0 kB actual — raised with the same headroom.
//
// /classes/iop re-measured 2026-12-27 (0.4.67: wide tables became keyboard-
// scrollable regions that only take a Tab stop while they overflow, an
// accessibility audit fix; that TableScroll is now a shared 0.3 kB chunk with
// /runes and /streaks) at 185.1 kB actual, after 0.4.67 moved ~1 kB of startup
// code off every page (the auth error tables load with the first error, the
// language-suggestion store no longer splits zustand into its own chunk) —
// raised by 1 kB.
//
// /, /sets, /sets/gobball-set and /classes/iop re-measured 2026-12-27 (0.4.68:
// the root route now renders a loading screen for pages that are not
// prerendered and an error screen with Retry and Report, about 0.45 kB on
// every page; / also loads the phone-safe slot tooltip placement and the
// recommended-build gate, /sets the sliced set grid) at 217.5 / 179.4 /
// 183.2 / 185.9 kB actual — raised by 1 kB each.
//
// / re-measured 2026-12-28 (0.4.68: the planner reads which offers and
// panels the visitor turned off in Settings, and the header links the
// Almanax; the Settings window itself moved off the page into a chunk loaded
// on first open) at 218.3 kB actual — raised by 1 kB.
//
// All JS budgets lowered 2026-12-28 (0.4.69) after the startup trim: the
// planner store and its stats engine, the consent window, tailwind-merge,
// the browser language detector and (on /about) the build module left the
// shared critical path. Measured 204.3 / 175.2 / 149.8 / 161.9 / 155.2 /
// 168.8 kB, budgets set ~1.5 kB above so a regression shows up here.
//
// Raised 1 kB each the same day: chunks that cannot load no longer take the
// page down (safeLazy + the ChunkError notice in the header, the time-gated
// preload recovery, the stuck-page notice in the boot script), ~0.8 kB on
// every page. Measured 205.2 / 176.0 / 150.6 / 162.7 / 156.0 / 169.6 kB.
//
// / raised 1 kB on 2026-12-29 (0.4.69 audit fixes): the stats panel values
// that explain themselves open by keyboard and touch (shared breakdown hook),
// lazy panels delay their loading line, the mobile heading drops duplicated
// actions and the localized catalog is fetched alongside the base. Measured
// 207.6 kB.
//
// Raised 2026-12-30 (0.4.70, about 140 audit fixes): / 2 kB, /explore and
// /classes/iop 1 kB, /about CSS 1 kB, set pages 1 kB (they refresh their
// community builds; 157.0 kB with a local .env). Undo keeps each build with its own link,
// windows answer Android's Back, the request timeout covers the whole body and
// weapon lines show their transform; the spell code left the startup of / in
// exchange. Measured 209.2 / 176.2 / 160.2 kB of JS and 16.0 kB of CSS.
//
// / and /explore raised 1 kB on 2026-12-31 (0.4.70): the planner counts one
// exo of each kind, the passives primordial sets grant and gear that takes no
// runes. Measured 210.2 / 177.0 kB.
const BUDGETS = {
  '/':                 { js: 211, css: 16 },
  '/explore':          { js: 178, css: 17 },
  '/about':            { js: 148, css: 17 },
  '/classes/iop':      { js: 161, css: 20 },
  '/sets':             { js: 156, css: 16 },
  '/sets/gobball-set': { js: 158, css: 16 },
}

const sizeCache = new Map()
function brotliKb(path) {
  if (!sizeCache.has(path)) sizeCache.set(path, brotliCompressSync(readFileSync(join(CLIENT, path))).length / 1024)
  return sizeCache.get(path)
}

function pageAssets(route) {
  const html = readFileSync(join(CLIENT, route === '/' ? '' : route, 'index.html'), 'utf-8')
  const urls = (pattern) => [...new Set([...html.matchAll(pattern)].map(m => m[1]))]
  // The inline module script imports the manifest and the route modules.
  const js = urls(/(?:<link rel="modulepreload" href="|<script[^>]* src="|import ")(\/assets\/[^"]+\.js)"/g)
  const css = urls(/<link rel="stylesheet" href="(\/assets\/[^"]+\.css)"/g)
  return { js, css }
}

let failed = false
for (const [route, budget] of Object.entries(BUDGETS)) {
  const { js, css } = pageAssets(route)
  const jsKb = js.reduce((sum, path) => sum + brotliKb(path), 0)
  const cssKb = css.reduce((sum, path) => sum + brotliKb(path), 0)
  const over = jsKb > budget.js || cssKb > budget.css
  failed ||= over
  console.log(`${over ? 'OVER' : 'ok  '} ${route.padEnd(20)} js ${jsKb.toFixed(1).padStart(6)} / ${budget.js} kB (${js.length} files)   css ${cssKb.toFixed(1).padStart(5)} / ${budget.css} kB`)
}
if (failed) {
  console.error('\nA page is over its JavaScript or CSS budget (scripts/check-budget.mjs).')
  process.exit(1)
}
