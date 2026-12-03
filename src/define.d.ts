// Vite `define` build-time constants (vite.config.ts). Split out of
// vite-env.d.ts so the scripts/ tsconfig (tsconfig.node.json) can see them
// too, without pulling in vite/client's DOM-dependent ambient types: scripts
// importing src/ modules that read DOFUS_GAME_VERSION (src/data/gameVersion.ts)
// need this declaration in scope as well.
declare const __APP_VERSION__: string
declare const __DOFUS_VERSION__: string
