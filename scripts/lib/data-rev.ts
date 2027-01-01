import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** Hash of every JSON file under `dir`. The app asks for game data with
 * ?v=<this>, so corrected data gets a new URL even when the game version stays
 * the same. */
export function dataRev(dir: string): string {
  const hash = createHash('sha1')
  const files = readdirSync(dir, { recursive: true }).map(f => String(f).replaceAll('\\', '/')).filter(f => f.endsWith('.json')).sort()
  for (const file of files) hash.update(`${file}\0`).update(readFileSync(join(dir, file)))
  return hash.digest('hex').slice(0, 10)
}
