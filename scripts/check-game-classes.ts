import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { GAME_CLASSES, GAME_CLASSES_VERSION } from '../src/data/classes.generated.ts'
import { validateClasses, classPortraitFiles, type GameClass, type GameClassCatalog } from './lib/classes.ts'

export function checkGameClasses(classes: readonly GameClass[], dir: string, version: { gameVersion: string; channel: string }) {
  validateClasses(classes)
  const read = (path: string) => JSON.parse(readFileSync(resolve(dir, path), 'utf8'))
  if (read('version.json').gameVersion !== version.gameVersion || read('spells-version.json').gameVersion !== version.gameVersion) throw new Error('Class, item and spell snapshots do not share the same game version')
  const names = read('class-names.json') as Record<string, Record<string, string>>
  if (Object.keys(names).length !== classes.length || classes.some(row => !names[row.id])) throw new Error('Class names and class registry differ')
  for (const row of classes) for (const lang of ['es', 'en', 'fr', 'pt']) {
    if (!names[row.id][lang]?.trim()) throw new Error(`Missing class name: ${row.id}/${lang}`)
    const spells = read(`${lang}/spells/${row.id}.json`) as { classSlug: string; spells: { levels?: unknown[] }[] }
    if (spells.classSlug !== row.id || !spells.spells.length || spells.spells.some(spell => !spell.levels?.length)) throw new Error(`Incomplete spell catalog: ${row.id}/${lang}`)
  }
  for (const row of classPortraitFiles(classes)) if (!existsSync(resolve(dir, 'classes', row.slug + '.png'))) throw new Error(`Missing official portrait: ${row.slug}`)
}

async function main() {
  const beta = process.argv.includes('--beta')
  const dir = resolve(beta ? 'tools/beta/data' : 'public/data')
  const catalog: GameClassCatalog = beta ? await import(pathToFileURL(resolve(dir, 'classes.generated.ts')).href) : { GAME_CLASSES, GAME_CLASSES_VERSION }
  if (catalog.GAME_CLASSES_VERSION.channel !== (beta ? 'dofus3beta' : 'dofus3')) throw new Error('Wrong class data channel')
  checkGameClasses(catalog.GAME_CLASSES, dir, catalog.GAME_CLASSES_VERSION)
  console.log(`${catalog.GAME_CLASSES.length} ${beta ? 'beta' : 'official'} classes validated: names, spells, portraits and snapshot ${catalog.GAME_CLASSES_VERSION.gameVersion}`)
}

if (process.argv[1]?.endsWith('check-game-classes.ts')) main().catch(error => { console.error(error); process.exitCode = 1 })
