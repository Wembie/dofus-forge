import type { BackendModule } from 'i18next'

// Replaces i18next-http-backend. That package unconditionally bundles
// cross-fetch (a ~20 KB fetch polyfill nobody targeting a modern browser
// needs) via a `require('cross-fetch')` fallback that bundlers can't
// tree-shake away. All we actually need is "fetch a static JSON file" —
// every supported browser has native fetch, so this is ~15 lines instead
// of two extra dependencies.
export const LOCALE_TIMEOUT_MS = 6000

export const fetchBackend: BackendModule = {
  type: 'backend',
  init() {},
  read(language, namespace, callback) {
    const base = import.meta.env.BASE_URL
    // Cache-bust on app version: translation.json has no content hash in its
    // filename (unlike the JS bundle chunks), so without this the browser's
    // normal HTTP cache can keep serving a pre-deploy copy for its full
    // max-age after a new version ships — missing/renamed keys then render
    // as the raw key string until the cache naturally expires. Bumping
    // VERSION on every change (already this project's convention) changes
    // this URL, forcing a fresh fetch instead of waiting out the cache.
    // A stalled request is cut short and every failure is retried (i18next
    // waits 350 ms, then twice as long each time, see maxRetries in index.ts):
    // a missing language file otherwise shows raw keys until a reload, and
    // the page hydrates only once it has its language.
    const controller = typeof AbortController === 'undefined' ? null : new AbortController()
    const timer = controller ? setTimeout(() => controller.abort(), LOCALE_TIMEOUT_MS) : null
    fetch(`${base}locales/${language}/${namespace}.json?v=${__APP_VERSION__}`, controller ? { signal: controller.signal } : undefined)
      .then(res => {
        if (!res.ok) throw new Error(`Failed to load ${language}/${namespace}: ${res.status}`)
        return res.json()
      })
      .then(data => callback(null, data))
      // true: ask i18next to retry.
      .catch((err: Error) => callback(err, true))
      .finally(() => { if (timer) clearTimeout(timer) })
  },
}
