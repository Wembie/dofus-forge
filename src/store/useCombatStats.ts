import { useMemo } from 'react'
import type { StatBlock } from '@/engine/types.ts'
import { passiveBonus, withPassives, type PassiveState } from '@/engine/passives.ts'
import { legendaryStatBonus } from '@/engine/petLegendary.ts'
import { useBuildStore } from './buildStore.ts'

/** Gear stats plus the active passives of the equipped items (Dofus,
 * Prysmaradites, legendary gear), of a Dofus granted by a primordial set and the companion's legendary bonus, if any
 * and a companion is actually equipped: what damage and the PvP arena use. */
export function useCombatStats(override?: PassiveState, countCompanion = true): StatBlock | null {
  const stats     = useBuildStore(s => s.stats)
  const equipped  = useBuildStore(s => s.equipped)
  const sets      = useBuildStore(s => s._sets)
  const passives  = useBuildStore(s => s.passives)
  const companion = useBuildStore(s => s.equipped.companion)
  const legendary = useBuildStore(s => s.legendaryBonus)
  return useMemo(() => {
    if (!stats) return null
    const withGear = withPassives(stats, passiveBonus(Object.values(equipped), override ?? passives, sets))
    return companion && countCompanion ? withPassives(withGear, legendaryStatBonus(legendary)) : withGear
  }, [stats, equipped, sets, passives, companion, legendary, override, countCompanion])
}
