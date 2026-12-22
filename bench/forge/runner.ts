// Builds the native Forge runner (rust-optimizer/tests/forge_bench.rs) and
// runs one prepared order through it. Shared by the bench and the class
// guides' gear (guide.ts).
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { BENCH_DIR } from './catalog.ts'
import type { RawRun } from './results.ts'

const RUST = join(resolve(BENCH_DIR, '../..'), 'rust-optimizer')

/** Compiles the runner (release) and returns the test binary's path. */
export function buildRunner(): string {
  console.error('[bench] building the Rust runner (release)…')
  const out = execFileSync('cargo', ['test', '--release', '--locked', '--test', 'forge_bench', '--no-run', '--message-format=json'], { cwd: RUST, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] })
  for (const line of out.split('\n')) {
    if (!line.startsWith('{')) continue
    const msg = JSON.parse(line) as { reason?: string; target?: { name?: string }; executable?: string | null }
    if (msg.reason === 'compiler-artifact' && msg.target?.name === 'forge_bench' && msg.executable) return msg.executable
  }
  throw new Error('cargo did not report the forge_bench test binary')
}

/** Runs one order (the runner's input, as run.ts writes it); one line per seed. */
export function runOrder(runner: string, id: string, input: unknown, files: string): Promise<RawRun[]> {
  const inputPath = `${files}-input.json`
  const output = `${files}-output.jsonl`
  writeFileSync(inputPath, JSON.stringify(input))
  rmSync(output, { force: true })
  return new Promise((done, fail) => {
    const child = spawn(runner, ['--ignored', '--exact', 'run_order', '--nocapture'], { env: { ...process.env, BENCH_INPUT: inputPath, BENCH_OUTPUT: output }, stdio: ['ignore', 'ignore', 'inherit'] })
    child.on('error', fail)
    child.on('close', (code, signal) => {
      if (code !== 0) return fail(new Error(`${id}: the runner exited with ${code ?? signal}`))
      try {
        done(readFileSync(output, 'utf8').trim().split('\n').map(l => JSON.parse(l) as RawRun))
      } catch (e) {
        fail(e)
      }
    })
  })
}
