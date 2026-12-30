import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const script = join(__dirname, '..', 'build-wasm.mjs')
let root: string
const write = (file: string, text: string) => writeFileSync(join(root, 'rust-optimizer', file), text)
const check = (cwd: string) => spawnSync(process.execPath, [script, '--check'], { cwd, encoding: 'utf8' })

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'df-wasm-'))
  mkdirSync(join(root, 'rust-optimizer', 'src'), { recursive: true })
  write('Cargo.toml', '[package]\n')
  write('Cargo.lock', 'version = 4\n')
  write('src/lib.rs', 'fn a() {}\nfn b() {}\n')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('build-wasm --check', () => {
  it('fails once the engine changes after the build that stamped it', () => {
    const missing = check(root)
    expect(missing.status).toBe(1)
    write('wasm-source.sha256', `${/[0-9a-f]{64}/.exec(missing.stderr)![0]}\n`)
    expect(check(root).status).toBe(0)

    // The same source checked out on Windows is the same source.
    write('src/lib.rs', 'fn a() {}\r\nfn b() {}\r\n')
    expect(check(root).status).toBe(0)

    write('src/lib.rs', 'fn a() {}\nfn c() {}\n')
    expect(check(root).status).toBe(1)
    write('src/lib.rs', 'fn a() {}\nfn b() {}\n')
    write('Cargo.lock', 'version = 5\n')
    expect(check(root).status).toBe(1)
  })
})
