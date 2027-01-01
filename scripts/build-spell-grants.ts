/**
 * Writes src/data/spellGrants.json: for every class spell (and the common ones), the
 * buffs its English text grants the caster, by grade. The Forger's automatic combo
 * reads it by spell id, so a spell loaded in another language still counts its buff.
 *
 *   pnpm build:spell-grants        (also run at the end of `pnpm fetch-spells`)
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseBuffGrants, type BuffGrants } from '../src/features/optimizer/buffText.ts'

type SpellFile = { spells: { id: number; levels: { grade: number; buffs?: string[] }[] }[] }

export function buildSpellGrants(dataDir = join(process.cwd(), 'public', 'data')) {
  const dir = join(dataDir, 'en', 'spells')
  const table: Record<string, Record<string, BuffGrants>> = {}
  for (const file of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const data = JSON.parse(readFileSync(join(dir, file), 'utf-8')) as SpellFile
    for (const spell of data.spells) {
      for (const level of spell.levels) {
        const grants = parseBuffGrants(level.buffs)
        if (grants) (table[spell.id] ??= {})[level.grade] = grants
      }
    }
  }
  return table
}

export function writeSpellGrants(dataDir?: string) {
  const table = buildSpellGrants(dataDir)
  const out = join(process.cwd(), 'src', 'data', 'spellGrants.json')
  writeFileSync(out, JSON.stringify(table, null, 1) + '\n', 'utf-8')
  console.log(`  spellGrants.json written — ${Object.keys(table).length} spells with caster buffs`)
}

if (process.argv[1]?.endsWith('build-spell-grants.ts')) writeSpellGrants()
