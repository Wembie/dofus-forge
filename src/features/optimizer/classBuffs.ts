import type { AppSpell, AppSpellLevel } from '@/data/spellLoaders.ts'
import type { ComboGrants } from './comboSim.ts'
import { parseBuffGrants } from './buffText.ts'
import SPELL_GRANTS from '@/data/spellGrants.json'

// Class buffs by spell id and grade, read from the English text by
// scripts/build-spell-grants.ts: a spell loaded in another language keeps its buff.
const TABLE = SPELL_GRANTS as Record<string, Record<string, ComboGrants>>

/**
 * What a spell grade grants the caster for the later casts of the turn, assuming a
 * class buff targets the caster. Spells outside the table (a newer patch, a test) are
 * read from their own text when it is English.
 */
export function spellGrants(spell: AppSpell, level: AppSpellLevel): ComboGrants | null {
  const known = TABLE[spell.id]
  if (known) return known[level.grade] ?? null
  return parseBuffGrants(level.buffs)
}
