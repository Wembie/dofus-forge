import type { AppItem, AppSet } from '../data/loaders.ts'
import type { AllocatedCharacteristics, DofusClass, ScrolledCharacteristics, StatBlock } from './types.ts'
import { ALL_SLOTS, type SlotId } from './slots.ts'
import { computeStats } from './stats.ts'
import { countedRunes, runeEffectsForSlots } from './runes.ts'
import { transformDracorune, type DracoruneMap } from './dracorunes.ts'
import { dracoforgeGateOpen } from '../data/versionGate.ts'
import { itemIndex } from './itemIndex.ts'

/** A whole build's stats. No store: the planner's recompute() adds its own
 * staged Dracorunes, saved builds bring theirs. */
export function buildStats(
  selectedClass: DofusClass | null,
  level: number,
  allocated: AllocatedCharacteristics,
  scrolled: ScrolledCharacteristics,
  equipped: Partial<Record<SlotId, number>>,
  equipment: AppItem[],
  sets: AppSet[],
  runes: Partial<Record<SlotId, Record<string, number>>>,
  dracorunes: DracoruneMap,
): StatBlock | null {
  if (!selectedClass) return null

  const equipMap = itemIndex(equipment)
  const counted = countedRunes(runes, slot => equipMap.has(equipped[slot as SlotId] ?? -1))
  // Dofus 3.8 Dracorunas: a slot with a staged conversion (useDracorunes)
  // swaps in its transformed effects and drops out of runeEffectsForSlots,
  // since transformDracorune() already folds that slot's runes into them.
  const gateOpen = dracoforgeGateOpen()
  const transformed = new Set<SlotId>()
  const items = ALL_SLOTS
    .map(slot => {
      const id = equipped[slot]
      if (id == null) return null
      const it = equipMap.get(id)
      if (!it) return null
      const selection = gateOpen ? dracorunes[slot] : undefined
      const effects = selection?.itemId === it.ankama_id ? transformDracorune(it, counted[slot] ?? {}, selection.rune) : null
      if (effects) transformed.add(slot)
      return { ankama_id: it.ankama_id, effects: effects ?? it.effects, set_id: it.set_id, slot: it.slot }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)

  const runeEffects = runeEffectsForSlots(counted, slot => !transformed.has(slot as SlotId))

  return computeStats({ class: selectedClass, level, allocated, scrolled, items, sets, runeEffects })
}
