import { STAT_MAP, IGNORED_STATS } from '../../src/engine/statMap.ts'
import { CAP_KEYS } from '../../src/engine/statCaps.ts'
import { itemStatEffects } from '../../src/engine/stats.ts'

/** The PA/PM/Alcance/Invocaciones hard-cap effects (new in Dofus 3.8) — never "unmapped", the engine already understands them. */
export const KNOWN_CAP_STATS = new Set(Object.keys(CAP_KEYS))

const isUnmapped = (stat: string, excluded: ReadonlySet<string>) =>
  !STAT_MAP[stat] && !IGNORED_STATS.has(stat) && !excluded.has(stat)

export function unmappedEffectStats(
  items: readonly { slot?: string; effects: readonly { stat: string; effect_id?: number }[] }[],
  excluded: ReadonlySet<string> = new Set(),
): string[] {
  // A weapon's own attack-range effects (e.g. "Water steal", "Neutral heals") are not
  // stat bonuses — itemStatEffects already filters them out the same way the engine
  // does, so they never show here as a false "unmapped" positive.
  return [...new Set(
    items.flatMap(it => itemStatEffects({ slot: it.slot ?? '', effects: it.effects as never }).map(e => e.stat))
      .filter(s => isUnmapped(s, excluded)),
  )]
}

export function unmappedSetEffectStats(
  sets: readonly { bonuses: Record<number, readonly { stat: string }[]> }[],
  excluded: ReadonlySet<string> = new Set(),
): string[] {
  return [...new Set(sets.flatMap(s => Object.values(s.bonuses).flat()).map(e => e.stat).filter(s => isUnmapped(s, excluded)))]
}
