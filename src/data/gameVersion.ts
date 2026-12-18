// Split out of changelog.ts so eagerly-loaded code (the app header) doesn't
// pull in the entire CHANGELOG array (~28 KB) just to read one string.
// Without this split, Rollup hoists the whole shared changelog.ts module
// into the main bundle since BuilderPage imports from it eagerly, even
// though the actual CHANGELOG data is only ever needed inside the lazy
// ChangelogModal chunk.
// `typeof` guard: react-router.config.ts reaches this module (via setGuide.ts
// -> engine/stats.ts -> versionGate.ts) through react-router's own config
// loader, a separate vite instance that never applies vite.config.ts's
// `define` — there __DOFUS_VERSION__ stays undeclared. Harmless there (the
// gate's real value is never read during config loading); Vite's `define`
// still replaces the token with the real string everywhere the app and tests
// actually run.
export const DOFUS_GAME_VERSION = typeof __DOFUS_VERSION__ !== 'undefined' ? __DOFUS_VERSION__ : '0.0.0.0'  // auto desde public/data/version.json

/** Major.minor patch players search with ("stuff dofus 3.8"), for page titles. */
export const DOFUS_PATCH = DOFUS_GAME_VERSION.split('.').slice(0, 2).join('.')
