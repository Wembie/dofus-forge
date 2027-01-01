// A class spell's buff lines as the game words them in English ("300 Power (3T)",
// "15% Critical (1T)", "3% final damage (3T)"), turned into what they add to the
// caster's later casts. Only raises read: a line starting with "-" is a debuff on
// an enemy (or the caster's own drawback), and heals, shields, "damage sustained"
// (a target's vulnerability or an ally's mitigation), pushback, critical damage
// and resistances change nothing the combo totals.

/** A caster buff's raises, as comboSim's ComboGrants reads them (kept import-free for the data script). */
export type BuffGrants = {
  power?: number
  damage?: number
  spellDamagePercent?: number
  weaponDamagePercent?: number
  finalDamagePercent?: number
  meleeDamagePercent?: number
  rangedDamagePercent?: number
  critChance?: number
}
type GrantKey = keyof BuffGrants

const STAT_OF: Record<string, { key: GrantKey; percent: boolean }> = {
  'power': { key: 'power', percent: false },
  'damage': { key: 'damage', percent: false },
  'critical': { key: 'critChance', percent: true },
  'final damage': { key: 'finalDamagePercent', percent: true },
  'spell damage': { key: 'spellDamagePercent', percent: true },
  'weapon damage': { key: 'weaponDamagePercent', percent: true },
  'melee damage': { key: 'meleeDamagePercent', percent: true },
  'ranged damage': { key: 'rangedDamagePercent', percent: true },
}

const LINE = /^(\d+)(?: to (\d+))?(%)? (power|damage|critical|final damage|spell damage|weapon damage|melee damage|ranged damage)(?: \(\d+T\))?$/i

/** One English buff line as a grant; null when it raises nothing the combo reads. */
export function parseBuffLine(line: string): { key: GrantKey; value: number } | null {
  const m = LINE.exec(line.trim())
  if (!m) return null
  const stat = STAT_OF[m[4].toLowerCase()]
  if (!stat || stat.percent !== (m[3] === '%')) return null
  const low = Number(m[1])
  // A random roll ("3 to 18% Critical") counts by its average.
  const value = m[2] != null ? (low + Number(m[2])) / 2 : low
  return value > 0 ? { key: stat.key, value } : null
}

/**
 * What a spell grade's English buff lines add to the caster; null when nothing.
 * When a spell lists the same stat twice (Cabal's 100 then 200 Power, Gnaw's 80 then
 * 30), the later lines are other cases (a condition, the allies): the first one counts.
 */
export function parseBuffGrants(buffs: readonly string[] | undefined): BuffGrants | null {
  const out: BuffGrants = {}
  for (const line of buffs ?? []) {
    const g = parseBuffLine(line)
    if (g && out[g.key] == null) out[g.key] = g.value
  }
  return Object.keys(out).length ? out : null
}
