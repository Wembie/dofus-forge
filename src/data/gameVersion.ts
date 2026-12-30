import gameData from '../../public/data/version.json' with { type: 'json' }

// Split out of changelog.ts so eagerly-loaded code (the app header) doesn't
// pull in the entire CHANGELOG array (~28 KB) just to read one string.
// Without this split, Rollup hoists the whole shared changelog.ts module
// into the main bundle since BuilderPage imports from it eagerly, even
// though the actual CHANGELOG data is only ever needed inside the lazy
// ChangelogModal chunk.
// `typeof` guard: only Vite applies vite.config.ts's `define`. The Cloudflare
// Worker (bundled by wrangler) and react-router.config.ts read this module
// without it, and take the version from the same file the define is built from.
export const DOFUS_GAME_VERSION = typeof __DOFUS_VERSION__ !== 'undefined' ? __DOFUS_VERSION__ : gameData.gameVersion

/** Major.minor patch players search with ("stuff dofus 3.8"), for page titles. */
export const DOFUS_PATCH = DOFUS_GAME_VERSION.split('.').slice(0, 2).join('.')
