// What changed in each class's spells since the previous patch, for the
// class guides: AP cost, range, casts per turn, critical chance, the hits at
// the last grade, and spells added or removed. Compares the spell data in
// the working tree with the last data of the previous patch (3.7 for 3.8):
//
//   - a new patch (the minor version changed): the baseline is HEAD's spell
//     files, i.e. the data before this update (run it after fetch-data,
//     before committing, as update-data.yml does);
//   - the same patch: the baseline stored in the file, so a hotfix adds to
//     the patch's changes instead of replacing them;
//   - `--from <commit>`: that commit's data, to start over.
//
// Writes public/data/class-patch.json; nothing when the game version is the
// one already compared (unless --force or --from).
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import type { ClassPatch, SpellSig } from '../src/features/class-guide/patch.ts'

const DATA = join(import.meta.dirname, '..', 'public', 'data')
const OUT = join(DATA, 'class-patch.json')
const SCHEMA = 1

// Just what is compared, from public/data/<lang>/spells/<class>.json.
type AppSpellLevel = { ap: number; minRange: number; maxRange: number; maxPerTurn: number; critChance: number; effects: { kind: string; element: string; min: number; max: number }[] }
type AppSpell = { id: number; levels: AppSpellLevel[] }

const minor = (version: string) => version.split('.').slice(0, 2).join('.')

const hits = (level: AppSpellLevel) => [...new Set(level.effects
  .filter(e => (e.kind === 'damage' || e.kind === 'steal') && e.max >= 0)
  .map(e => `${e.kind}:${e.element}:${e.min}-${Math.max(e.min, e.max)}`))].sort()

function sig(spell: AppSpell): SpellSig {
  const last = spell.levels.at(-1)!
  return { ap: last.ap, range: [last.minRange, last.maxRange], perTurn: last.maxPerTurn, crit: last.critChance, hits: hits(last), grades: spell.levels.length }
}

type Sigs = Record<string, Record<number, SpellSig>>

function classFiles(): string[] {
  return readdirSync(join(DATA, 'en', 'spells')).filter(f => f.endsWith('.json') && f !== 'common.json').map(f => f.slice(0, -'.json'.length))
}

function sigsFrom(read: (classId: string) => string | null): Sigs {
  const out: Sigs = {}
  for (const id of classFiles()) {
    const text = read(id)
    if (text == null) continue
    out[id] = Object.fromEntries((JSON.parse(text) as { spells: AppSpell[] }).spells.map(s => [s.id, sig(s)]))
  }
  return out
}

function gitShow(rev: string, path: string): string | null {
  try {
    return execFileSync('git', ['show', `${rev}:${path}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {
    return null
  }
}

/** The file's previous contents, or null when it does not exist yet (read once: no check-then-read race). */
function readPrevious<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

const same = (a: SpellSig, b: SpellSig) => JSON.stringify(a) === JSON.stringify(b)

function main() {
  const { values } = parseArgs({ options: { force: { type: 'boolean' }, from: { type: 'string' } } })
  const { gameVersion } = JSON.parse(readFileSync(join(DATA, 'version.json'), 'utf8')) as { gameVersion: string }
  const previous = readPrevious<ClassPatch>(OUT)
  if (!values.force && !values.from && previous?.schema === SCHEMA && previous.to === gameVersion) {
    console.log(`[class-patch] up to date for ${gameVersion}`)
    return
  }

  let from: string
  let base: Sigs
  if (!values.from && previous?.schema === SCHEMA && previous.patch === minor(gameVersion)) {
    from = previous.from
    base = previous.base
  } else {
    const rev = values.from ?? 'HEAD'
    const version = gitShow(rev, 'public/data/version.json')
    if (!version) throw new Error(`no game data at ${rev}`)
    from = (JSON.parse(version) as { gameVersion: string }).gameVersion
    base = sigsFrom(id => gitShow(rev, `public/data/en/spells/${id}.json`))
  }

  const now = sigsFrom(id => readFileSync(join(DATA, 'en', 'spells', `${id}.json`), 'utf8'))
  const classes: ClassPatch['classes'] = {}
  for (const [id, spells] of Object.entries(now)) {
    const before = base[id]
    if (!before) {
      classes[id] = { isNew: true, changed: [], added: [], removed: [] }
      continue
    }
    classes[id] = {
      isNew: false,
      changed: Object.entries(spells).flatMap(([sid, s]) => (before[Number(sid)] && !same(before[Number(sid)], s) ? [{ id: Number(sid), before: before[Number(sid)], after: s }] : [])),
      added: Object.keys(spells).map(Number).filter(sid => !before[sid]),
      removed: Object.keys(before).map(Number).filter(sid => !spells[sid]),
    }
  }
  const data: ClassPatch = { schema: SCHEMA, patch: minor(gameVersion), from, to: gameVersion, classes, base }
  writeFileSync(OUT, JSON.stringify(data) + '\n')
  const total = Object.values(classes).reduce((n, c) => n + c.changed.length + c.added.length + c.removed.length, 0)
  console.log(`[class-patch] ${from} → ${gameVersion}: ${total} spell changes`)
}

main()
