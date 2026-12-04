import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { GAME_CLASSES, GAME_CLASSES_VERSION } from '../src/data/classes.generated.ts'
import { validateClasses, type GameClass } from './lib/classes.ts'

export function classCatalogSql(classes: readonly GameClass[], channel: string): string {
  if (channel !== 'dofus3') throw new Error('Only official classes may be added to the publishing allowlist')
  validateClasses(classes)
  return 'begin;\ninsert into public.game_classes (slug, breed_id) values\n' +
    classes.map(row => `  ('${row.id}', ${row.breed})`).join(',\n') +
    '\non conflict (slug) do update set breed_id = excluded.breed_id where game_classes.breed_id is distinct from excluded.breed_id;\ncommit;\n'
}

function main() {
  if (process.argv.slice(2).some(arg => !['--apply', '--sql'].includes(arg))) throw new Error('Unsupported class sync option; beta data is never accepted')
  const version = JSON.parse(readFileSync('public/data/version.json', 'utf8')) as { gameVersion: string }
  if (version.gameVersion !== GAME_CLASSES_VERSION.gameVersion) throw new Error('Official class catalog does not match the game snapshot')
  const sql = classCatalogSql(GAME_CLASSES, GAME_CLASSES_VERSION.channel)
  if (process.argv.includes('--apply')) {
    const uri = process.env.DB_URL?.trim()
    if (!uri || !/^postgres(?:ql)?:\/\//.test(uri)) throw new Error('DB_URL must be configured to sync the official class allowlist')
    execFileSync('psql', ['--no-psqlrc', '--set', 'ON_ERROR_STOP=1', '--quiet'], { input: sql, env: { ...process.env, PGDATABASE: uri, PGCONNECT_TIMEOUT: '15' }, stdio: ['pipe', 'pipe', 'pipe'] })
    console.log(`Official publishing allowlist synchronized: ${GAME_CLASSES.length} classes`)
  } else process.stdout.write(sql)
}

if (process.argv[1]?.endsWith('sync-game-classes.ts')) {
  try { main() } catch (error) {
    console.error('Class allowlist sync failed. Check the one-time catalog migration, official snapshot and database connection.')
    console.error(error instanceof Error ? error.message : error)
    const stderr = (error as { stderr?: Buffer | string })?.stderr
    if (stderr) console.error(stderr.toString())
    process.exitCode = 1
  }
}
