import type { SlotId } from '@/store/buildStore.ts'
import type { AppItem } from '@/data/loaders.ts'
import { SLOT_CONFIGS } from './slotConfig.ts'

const SLOTS_BY_API_SLOT = new Map<string, SlotId[]>()
for (const sc of SLOT_CONFIGS) {
  for (const s of Array.isArray(sc.apiSlot) ? sc.apiSlot : [sc.apiSlot]) {
    if (!SLOTS_BY_API_SLOT.has(s)) SLOTS_BY_API_SLOT.set(s, [])
    SLOTS_BY_API_SLOT.get(s)!.push(sc.id)
  }
}

function setPieceSlots(items: AppItem[], equipped: Partial<Record<SlotId, number>>): Set<SlotId> {
  const ids = new Set(items.map(it => it.ankama_id))
  return new Set((Object.entries(equipped) as [SlotId, number | undefined][]).flatMap(([slot, id]) => (id != null && ids.has(id) ? [slot] : [])))
}

/**
 * Where one piece of a set goes on its own: its first empty slot, else one
 * that holds no other piece of the set, else the first one it fits.
 */
export function slotForPiece(
  item:     AppItem,
  items:    AppItem[],
  equipped: Partial<Record<SlotId, number>>,
): SlotId | undefined {
  const slots = SLOTS_BY_API_SLOT.get(item.slot) ?? []
  const own = setPieceSlots(items, equipped)
  return slots.find(sid => equipped[sid] == null) ?? slots.find(sid => !own.has(sid)) ?? slots[0]
}

/**
 * Target slot for every not-yet-equipped item of a set ("Equip All"). Prefers
 * empty slots, then replaces occupied ones, but never gives two items of the
 * batch the same slot (both rings of a set land in ring1 + ring2) nor takes the
 * slot of a set piece already worn. `items` is the whole set.
 */
export function assignSetSlots(
  items:    AppItem[],
  equipped: Partial<Record<SlotId, number>>,
): { slot: SlotId; item: AppItem }[] {
  const equippedIds = new Set(Object.values(equipped))
  const taken = setPieceSlots(items, equipped)
  const out: { slot: SlotId; item: AppItem }[] = []
  for (const item of items) {
    if (equippedIds.has(item.ankama_id)) continue
    const slots = (SLOTS_BY_API_SLOT.get(item.slot) ?? []).filter(sid => !taken.has(sid))
    const target = slots.find(sid => equipped[sid] == null) ?? slots[0]
    if (!target) continue
    taken.add(target)
    out.push({ slot: target, item })
  }
  return out
}
