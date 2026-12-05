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

export const DEPLOY_ATTEMPTS = 3

/** Seconds to wait after a failed attempt: 30 s, then 60 s. */
export const retryDelaySeconds = (attempt: number) => 30 * attempt

/**
 * Runs `deploy` until it succeeds or `attempts` runs have failed, waiting
 * between runs. Returns the number of the successful attempt, or null.
 */
export async function deployWithRetry(
  deploy: () => boolean,
  wait: (seconds: number) => Promise<void>,
  attempts = DEPLOY_ATTEMPTS,
  log: (message: string) => void = console.warn,
): Promise<number | null> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (deploy()) return attempt
    if (attempt === attempts) break
    const seconds = retryDelaySeconds(attempt)
    log(`\nwrangler deploy failed (attempt ${attempt} of ${attempts}). Retrying in ${seconds} s; assets already uploaded are skipped.\n`)
    await wait(seconds)
  }
  return null
}

if (process.argv[1]?.endsWith('deploy-worker.ts')) {
  const args = ['deploy', ...process.argv.slice(2)]
  const succeeded = await deployWithRetry(
    () => spawnSync('wrangler', args, { stdio: 'inherit', shell: process.platform === 'win32' }).status === 0,
    seconds => sleep(seconds * 1000),
  )
  if (succeeded === null) {
    console.error(`wrangler deploy failed after ${DEPLOY_ATTEMPTS} attempts.`)
    process.exitCode = 1
  }
}
