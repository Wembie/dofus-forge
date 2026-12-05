/**
 * Production deploy for Cloudflare Workers Builds (its "Deploy command":
 * `pnpm run deploy:worker`). Runs `wrangler deploy` and, if it fails, runs it
 * again.
 *
 * A game data update changes thousands of prerendered pages and per-locale
 * data files at once, and Cloudflare's asset upload API sometimes rejects
 * some of those batches. Wrangler retries each batch only 5 times (hardcoded,
 * no flag or env var), then fails the whole deploy. Assets are
 * content-addressed: a new `wrangler deploy` asks the API which hashes are
 * missing and uploads only those, so each attempt picks up where the
 * previous one stopped instead of starting over.
 *
 * Usage:
 *   pnpm run deploy:worker              deploy, up to 3 attempts
 *   pnpm run deploy:worker --dry-run    extra args go to wrangler deploy
 */
import { spawnSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const ATTEMPTS = 3
const args = ['deploy', ...process.argv.slice(2)]

for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  const result = spawnSync('wrangler', args, { stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.status === 0) process.exit(0)
  if (attempt === ATTEMPTS) break
  const waitSeconds = 30 * attempt
  console.warn(`\nwrangler deploy failed (attempt ${attempt} of ${ATTEMPTS}). Retrying in ${waitSeconds} s; assets already uploaded are skipped.\n`)
  await sleep(waitSeconds * 1000)
}

console.error(`wrangler deploy failed after ${ATTEMPTS} attempts.`)
process.exit(1)
