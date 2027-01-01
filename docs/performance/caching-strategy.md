# Caching Strategy

Companion to `request-consumption-audit.md`. Covers what is cached, where,
and why — browser, CDN, application, and Supabase layers.

## Browser / CDN caching (Cloudflare Workers Assets + `public/_headers`)

Static files under `dist/client` are served by Cloudflare's asset edge layer
(Workers Assets, `wrangler.jsonc:6-25`), not the Worker script, for every
path except `run_worker_first` routes. Headers for these come from
`public/_headers`, mirrored for Worker-built responses by
`src/worker/securityHeaders.ts` (kept in sync by
`src/worker/__tests__/headers.test.ts`).

| Path | Cache-Control | Cache key | Invalidation | Public/private | Notes |
|---|---|---|---|---|---|
| `/assets/*` | `public, max-age=31536000, immutable` | filename (Vite content hash) | new hash on content change — old URL never revalidated | public | pre-existing, correct |
| `/data/*` (new) | `public, max-age=86400, stale-while-revalidate=604800` | path + `?v=<hash of public/data>` | a data change is a new URL (`__DATA_REV__`, 0.4.70) | public | **added in this audit** |
| `/data/version.json` (new) | `public, max-age=60, must-revalidate` | path | — | public | needs `! Cache-Control` first: Cloudflare joins the values of every matching rule (0.4.70) |
| `/img/item/*`, R2 object hit | `public, max-age=604800, immutable` | key | re-sync via `upload-items.mjs` changes the R2 object, not the key — relies on the 7-day TTL, not a hash | public | pre-existing (`src/worker/index.ts:331`) |
| `/og/*` | edge-cached via `caches.default`, keyed by game-data version | `serveOgImage`, `src/worker/index.ts:249-263` | automatic — new game version = new cache key | public | pre-existing, already correct |

### Why `/data/*` got a shorter TTL than `/assets/*`

Since 0.4.70 every game data request (catalogs, Dracorunes, class names,
spells, `class-gear.json`) carries `?v=__DATA_REV__`, a hash of `public/data`
computed at build time (`scripts/lib/data-rev.ts`) and compiled into the JS.
New JS therefore never reads old data, including data corrected without a new
game version. Before that the key was the game version read from
`data/version.json`, which was itself cached for a day.

`/data/*` still is not `immutable`: a tab opened before a deploy asks for its
old hash and gets the new file, and that pairing must not be kept for a year.

## Application-level caching (already in place, confirmed during this audit)

These existed before this audit and are listed for completeness, not as new
work:

| What | Where | Mechanism | TTL |
|---|---|---|---|
| Game data JSON (items/sets/index) | `src/data/loaders.ts:3,7` | module-level `Map`, keyed by `path?v=bust` | session lifetime |
| Community stats | `src/features/builds/api.ts:984-994` | module-scope variable, mirrors a 5-minute server-side cache | 5 min |
| Tag catalog | `api.ts:195-212` | shared in-flight promise, fetched once per session | session lifetime |
| Version snapshots | `api.ts:540-560` | `Map<string, Promise<...>>` dedupes concurrent loads | until resolved, then cached |
| Build view counts | `api.ts:594-611` | `sessionStorage` flag per build | 1 hour |

None of these needed changes — they already follow stale-while-revalidate-
style patterns appropriate to each data shape (none risk cross-user leakage;
all are either public data or deduped per-session, not shared across users).

## Supabase caching

- RLS policies wrap privilege-check function calls as `(select is_moderator())`
  so Postgres caches the result per statement instead of re-evaluating per
  row (`schema.sql:1576`) — already correct.
- Aggregation RPCs (`get_community_stats`, etc.) are documented as
  server-side cached for 5 minutes, matched by the client TTL above — no
  double-caching risk since both windows are the same length and the client
  cache is strictly a subset of the server one.
- No materialized views were found or recommended — current RPC-based
  aggregation is already pre-computed enough for this traffic level; revisit
  only if `free-tier-capacity-analysis.md`'s higher-DAU projections become
  real and Supabase CPU/DB-size metrics show pressure.

## Cosmetic catalog (0.4.67)

`cosmetics-catalog.json` is written by every build and served as a static asset
with the default `max-age=0, must-revalidate`: no Worker request, no database
read, and a deploy reaches everyone. It is invalidated by deploying, not by
time, because new cosmetics ship their art in the site anyway. See
`src/data/cosmeticCatalogFile.ts` for the fallback to the database.

## What was deliberately NOT cached

- `data/version.json` — must stay near-fresh. The app no longer reads it.
- Anything user-specific (session, notifications, profile edit state) —
  never cached at the CDN/edge layer; this audit found no instance of
  private data being cached publicly, and introduced none.
- `/build/*`, `/u/*` — intentionally routed through the Worker
  (`run_worker_first`) because visibility (private/deleted) must be checked
  per request; caching these at the edge would risk serving a deleted or
  since-privated build/profile to someone who shouldn't see it. Correct as
  is — not a caching gap, a deliberate correctness/security tradeoff.

## Consistency risks introduced by this audit's changes

Data updates must go through a full build and deploy: the hash that names the
new URLs is computed there. Replacing files in `dist/client/data` alone would
leave returning visitors on the old copy for up to a day.
