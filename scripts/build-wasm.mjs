// Builds the Forge engine twice into public/wasm: the plain build every
// browser runs, and a SIMD128 build (same source, same results, a few %
// faster) that the optimizer worker picks where the engine supports it.
// Both share one JS glue, so only the SIMD .wasm is copied; the script
// fails if the glue of the two builds ever differs.
// The build also stamps the hash of the Rust it compiled: builds differ byte by
// byte between Windows and Linux, so CI cannot compare the .wasm itself.
//   node scripts/build-wasm.mjs
//   node scripts/build-wasm.mjs --check   fails if the Rust changed since the stamp
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = process.cwd()
const crate = resolve(root, 'rust-optimizer')
const out = resolve(root, 'public/wasm')
const stamp = join(crate, 'wasm-source.sha256')

function sourceHash() {
  const hash = createHash('sha256')
  const files = readdirSync(join(crate, 'src'), { recursive: true }).map(f => `src/${String(f).replaceAll('\\', '/')}`).filter(f => f.endsWith('.rs')).sort()
  for (const file of ['Cargo.toml', 'Cargo.lock', ...files]) hash.update(`${file}\0${readFileSync(join(crate, file), 'utf8').replaceAll('\r\n', '\n')}\0`)
  return hash.digest('hex')
}

// Before the build, so a file saved while it runs does not count as built.
const source = sourceHash()
if (process.argv.includes('--check')) {
  let built = 'none'
  try { built = readFileSync(stamp, 'utf8').trim() } catch { /* never stamped */ }
  if (built === source) process.exit(0)
  console.error(`::error::public/wasm was built from other Rust sources (stamp ${built}, sources ${source}). Run node scripts/build-wasm.mjs and commit public/wasm and rust-optimizer/wasm-source.sha256.`)
  process.exit(1)
}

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
  writeFileSync(stamp, `${source}\n`)
} finally {
  rmSync(simd, { recursive: true, force: true })
}
