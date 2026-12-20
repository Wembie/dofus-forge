// Builds the Forge engine twice into public/wasm: the plain build every
// browser runs, and a SIMD128 build (same source, same results, a few %
// faster) that the optimizer worker picks where the engine supports it.
// Both share one JS glue, so only the SIMD .wasm is copied; the script
// fails if the glue of the two builds ever differs.
//   node scripts/build-wasm.mjs
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = process.cwd()
const crate = resolve(root, 'rust-optimizer')
const out = resolve(root, 'public/wasm')
const wasmPack = process.platform === 'win32' ? 'wasm-pack.exe' : 'wasm-pack'
const build = (dir, env = {}) =>
  execFileSync(wasmPack, ['build', crate, '--target', 'web', '--release', '--out-dir', dir, '--no-pack', '--locked'], { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } })

build(out)
// wasm-pack writes a catch-all .gitignore that would hide the SIMD engine.
rmSync(join(out, '.gitignore'), { force: true })
const simd = mkdtempSync(join(tmpdir(), 'forge-simd-'))
try {
  // A separate target dir: other RUSTFLAGS would rebuild the plain one.
  build(simd, { RUSTFLAGS: '-C target-feature=+simd128', CARGO_TARGET_DIR: resolve(crate, 'target-simd') })
  for (const file of ['dofus_forge_optimizer.js', 'dofus_forge_optimizer.d.ts', 'dofus_forge_optimizer_bg.wasm.d.ts']) {
    if (!readFileSync(join(out, file)).equals(readFileSync(join(simd, file)))) throw new Error(`${file} differs between the plain and the SIMD build`)
  }
  copyFileSync(join(simd, 'dofus_forge_optimizer_bg.wasm'), join(out, 'dofus_forge_optimizer_simd_bg.wasm'))
} finally {
  rmSync(simd, { recursive: true, force: true })
}
