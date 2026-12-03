/**
 * ETL: dofusdude/dofus3-main GitHub releases -> game images
 *
 * Usage: pnpm fetch-images [--force]
 *
 * Downloads and extracts:
 *   statistics_images_48.tar.gz  -> public/data/stats/{char}.png (6 characteristic icons)
 *   class_head_images_64.tar.gz  -> data/classes/{slug}.png (every discovered breed, both sexes)
 *
 * Existing curated WebP portraits are preserved. New classes use the
 * extracted official PNGs until curated artwork is explicitly added.
 */

import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { checkedVersion, extractRegularFiles } from './lib/safety.ts'
import { GAME_CLASSES, GAME_CLASSES_VERSION } from '../src/data/classes.generated.ts'
import { classPortraitFiles, type GameClassCatalog } from './lib/classes.ts'
import { pathToFileURL } from 'node:url'

const BETA = process.argv.includes('--beta')
const DATA_DIR = BETA ? join(process.cwd(), 'tools/beta/data') : join(process.cwd(), 'public/data')
const FORCE    = process.argv.includes('--force')

// Characteristic stat ID -> slug mapping (verified from characteristics.json, 2026-08-05)
const STAT_FILES: Array<{ id: number; slug: string }> = [
  { id: 10, slug: 'strength'     },
  { id: 11, slug: 'vitality'     },
  { id: 12, slug: 'wisdom'       },
  { id: 13, slug: 'chance'       },
  { id: 14, slug: 'agility'      },
  { id: 15, slug: 'intelligence' },
]


async function download(url: string, dest: string): Promise<void> {
  process.stdout.write(`  ↓ ${url.split('/').pop()} ... `)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed: ${url} → ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(dest, buf)
  console.log(`ok (${Math.round(buf.length / 1024)}KB)`)
}

async function main() {
  const versionFile = join(DATA_DIR, 'version.json')
  const imagesVersionFile = join(DATA_DIR, 'images-version.json')

  if (!existsSync(versionFile)) {
    console.error('Run pnpm fetch-data first to set the game version.')
    process.exit(1)
  }

  const gameVersion = checkedVersion((JSON.parse(readFileSync(versionFile, 'utf-8')) as { gameVersion: unknown }).gameVersion)
  const catalog: GameClassCatalog = BETA ? await import(pathToFileURL(join(DATA_DIR, 'classes.generated.ts')).href) : { GAME_CLASSES, GAME_CLASSES_VERSION }
  if (catalog.GAME_CLASSES_VERSION.gameVersion !== gameVersion || catalog.GAME_CLASSES_VERSION.channel !== (BETA ? 'dofus3beta' : 'dofus3')) throw new Error('Run fetch-spells for this channel/version before fetching class portraits')
  const CLASS_FILES = classPortraitFiles(catalog.GAME_CLASSES)

  if (!FORCE && existsSync(imagesVersionFile)) {
    const iv = (JSON.parse(readFileSync(imagesVersionFile, 'utf-8')) as { gameVersion: string }).gameVersion
    if (iv === gameVersion && CLASS_FILES.every(row => existsSync(join(DATA_DIR, 'classes', row.slug + '.png')))) {
      console.log(`Image assets up to date (${gameVersion}). Pass --force to refresh.`)
      process.exit(0)
    }
  }

  console.log(`Fetching image assets for ${gameVersion}...`)
  const base = `https://github.com/dofusdude/dofus3-${BETA ? 'beta' : 'main'}/releases/download/${gameVersion}`
  const tmp  = tmpdir()

  const statsTar  = join(tmp, `df3_${BETA ? 'beta' : 'main'}_stats.tar.gz`)
  const classTar  = join(tmp, `df3_${BETA ? 'beta' : 'main'}_classes.tar.gz`)
  const statsDir  = join(DATA_DIR, 'stats')
  const classesDir = join(DATA_DIR, 'classes')

  mkdirSync(statsDir,   { recursive: true })
  mkdirSync(classesDir, { recursive: true })

  await download(`${base}/statistics_images_48.tar.gz`, statsTar)
  await download(`${base}/class_head_images_64.tar.gz`, classTar)

  console.log('Extracting characteristic icons...')
  extractRegularFiles(statsTar, Object.fromEntries(STAT_FILES.map(({ id, slug }) => [`data/img/statistics/1x/${id}-48.png`, join(statsDir, `${slug}.png`)])))
  process.stdout.write(STAT_FILES.map(({ slug }) => `  ${slug}`).join(' '))
  console.log('\n  done.')

  console.log('Extracting class portraits...')
  const portraits = extractRegularFiles(classTar, Object.fromEntries(CLASS_FILES.map(({ headId, slug }) => [`data/img/class_head/2x/Head_${headId}-64.png`, join(classesDir, `${slug}.png`)])))
  if (portraits.length !== CLASS_FILES.length) throw new Error(`Missing official class portraits: ${portraits.length}/${CLASS_FILES.length}`)
  process.stdout.write(CLASS_FILES.map(({ slug }) => `  ${slug}`).join(' '))
  console.log('\n  done.')

  writeFileSync(imagesVersionFile, JSON.stringify({ gameVersion, generatedAt: new Date().toISOString() }), 'utf-8')
  console.log(`Image assets ${gameVersion} written.`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
