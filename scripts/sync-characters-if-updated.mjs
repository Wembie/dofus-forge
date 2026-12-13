/**
 * Re-extracts and republishes animated character assets only when the
 * installed Dofus client has moved past the version last published to
 * assets.dofusforge.com/chars/manifest.json. Meant to run on a recurring
 * local schedule (the client only exists on this machine) so a new class,
 * look or item picks up its 3D render without a manual extract+upload.
 *
 * Usage: node scripts/sync-characters-if-updated.mjs [--client PATH]
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const clientArg = process.argv.indexOf('--client')
const client = clientArg > 0 ? process.argv[clientArg + 1]
  : join(process.env.LOCALAPPDATA ?? '', 'Ankama', 'Dofus-dofus3')

const versionSource = readFileSync(join(client, 'Dofus_Data/StreamingAssets/version'), 'utf8')
const installedVersion = versionSource.match(/^Version=(.+)$/m)?.[1]?.trim()
if (!installedVersion) throw new Error(`could not read client version from ${client}`)

const assetsUrl = process.env.VITE_ASSETS_URL ?? 'https://assets.dofusforge.com/'
let publishedVersion = null
try {
  const res = await fetch(new URL('chars/manifest.json', assetsUrl))
  if (res.ok) publishedVersion = (await res.json()).clientVersion
} catch {
  // First run, or the manifest isn't there yet: treat as stale and publish.
}

console.log(`installed ${installedVersion}; published ${publishedVersion ?? '(none)'}`)
if (publishedVersion === installedVersion) {
  console.log('up to date, nothing to do')
  process.exit(0)
}

for (const [cmd, args] of [['pnpm', ['extract-characters', '--client', client]], ['pnpm', ['upload-characters']]]) {
  const result = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.status !== 0) {
    console.error(`${cmd} ${args.join(' ')} failed (exit ${result.status})`)
    process.exit(result.status ?? 1)
  }
}
console.log(`published client ${installedVersion}`)
