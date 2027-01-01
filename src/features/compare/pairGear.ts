import { ALL_SLOTS, type SlotId } from '@/engine/slots.ts'

type Equipped = Partial<Record<SlotId, number>>
type Pair = { slot: SlotId; a?: number; z?: number }

const kind = (slot: SlotId) => (slot.startsWith('ring') ? 'ring' : slot.startsWith('dofus') ? 'dofus' : slot)

/** The pieces of two builds side by side. The order of the rings and of the
 * Dofus means nothing in the game, so equal ones are paired wherever they sit. */
export function pairGear(a: Equipped, z: Equipped): Pair[] {
  const pairs: Pair[] = []
  for (const group of new Set(ALL_SLOTS.map(kind))) {
    const slots = ALL_SLOTS.filter(slot => kind(slot) === group)
    const left = slots.filter(slot => z[slot] != null)
    const take = (match: (slot: SlotId) => boolean) => {
      const at = left.findIndex(match)
      return at < 0 ? undefined : z[left.splice(at, 1)[0]]
    }
    const rows: Pair[] = slots.filter(slot => a[slot] != null).map(slot => ({ slot, a: a[slot], z: take(other => z[other] === a[slot]) }))
    for (const row of rows) row.z ??= take(other => other === row.slot)
    for (const row of rows) row.z ??= take(() => true)
    for (const slot of slots) if (!rows.some(row => row.slot === slot)) rows.push({ slot, z: take(() => true) })
    pairs.push(...rows)
  }
  return pairs.sort((x, y) => ALL_SLOTS.indexOf(x.slot) - ALL_SLOTS.indexOf(y.slot))
}
