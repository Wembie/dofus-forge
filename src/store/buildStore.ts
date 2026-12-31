import { create } from 'zustand'
import type { DofusClass, Characteristic, AllocatedCharacteristics, ScrolledCharacteristics } from '@/engine/types.ts'
import { CHARACTERISTICS, isDofusClass } from '@/engine/types.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import { pointCost, statBudget } from '@/engine/characteristics.ts'
import { ALL_SLOTS, type SlotId } from '@/engine/slots.ts'
import { buildStats } from '@/engine/buildStats.ts'
import { sanitizePassiveState, setControl, type PassiveState } from '@/engine/passives.ts'
import { withoutExotic, exoticKey, forgeSlotRunes } from '@/engine/runes.ts'
import { sanitizeLegendaryShape, sanitizeSnapshot } from '@/engine/snapshot.ts'
import type { StatBlock } from '@/engine/types.ts'
import { dracoforgeGateOpen } from '@/data/versionGate.ts'
import { useDataStore } from './dataStore.ts'
import { isDracoruneForbidden, transformDracorune, validDracorune, type Dracorune, type DracoruneMap } from '@/engine/dracorunes.ts'

export type RuneMap = Record<string, number>
export type LegendaryPick = { id: string; value: number }

export type WeaponTransform = {
  element: 'fire' | 'earth' | 'water' | 'air'
  ratio:   85 | 68 | 50
}

/** What a piece of the build carries besides its item: magesmithy, signature, weapon element and Dracorune. */
export type PieceSetup = { runes?: RuneMap; name?: string; transform?: WeaponTransform | null; dracorune?: Dracorune }

export { ALL_SLOTS, type SlotId }

const ZERO_ALLOC: AllocatedCharacteristics = {
  vitality: 0, wisdom: 0, strength: 0, intelligence: 0, chance: 0, agility: 0,
}
const NO_SCROLLS: ScrolledCharacteristics = {
  vitality: false, wisdom: false, strength: false, intelligence: false, chance: false, agility: false,
}

export type Gender = 'male' | 'female'

export interface BuildState {
  selectedClass: DofusClass | null
  /** User-given name for the build (e.g. "Mi build PvP"), shown in the class card and carried in shared URLs */
  buildName:     string
  level:         number
  gender:        Gender
  /** id of the cloud `builds` row this local state was loaded from/published
   * as (My Builds, or your own build's detail page) — set so re-publishing
   * updates that same row instead of always inserting a new one. Cleared on
   * reset() or when loading someone else's build. */
  linkedBuildId: string | null
  /** Public build this one was remixed from (someone else's, opened with
   * Remix): recorded as builds.fork_of when it's published as a new build. */
  forkOf:        string | null
  allocated:     AllocatedCharacteristics
  scrolled:      ScrolledCharacteristics
  /** Stores only ankama_id per slot — decoupled from data load state */
  equipped:      Partial<Record<SlotId, number>>
  /** Magesmithy rune bonuses per slot: stat label → flat bonus amount */
  runes:          Partial<Record<SlotId, RuneMap>>
  /** Craftsman signature per slot (only meaningful when runes are present) */
  forjamagoNames: Partial<Record<SlotId, string>>
  /** Elemental weapon damage transformation per slot (weapon slot only) */
  weaponTransforms: Partial<Record<SlotId, WeaponTransform | null>>
  /** Combat passives the player turned on (engine/passives.ts). Only the
   * equipped items' passives count; the gear `stats` never include them. */
  passives:      PassiveState
  /** Companion's rolled legendary bonus (one of src/engine/petLegendary.ts's
   * 31), if the player set one — independent of which pet/mount is equipped. */
  legendaryBonus: LegendaryPick | null

  stats: StatBlock | null

  // data refs — taken from dataStore as each load lands (end of this file)
  _equipment: AppItem[]
  _sets:      AppSet[]

  // actions
  setClass:      (c: DofusClass) => void
  setBuildName:  (name: string) => void
  setLevel:      (l: number) => void
  setGender:     (g: Gender) => void
  addPoint:      (char: Characteristic) => void
  removePoint:   (char: Characteristic) => void
  addPoints:     (char: Characteristic, amount: number) => void
  removePoints:  (char: Characteristic, amount: number) => void
  toggleScroll:   (char: Characteristic) => void
  setAllScrolls:  (active: boolean) => void
  equipItem:     (slot: SlotId, ankama_id: number) => void
  /** Equips several items in one atomic state update — one history entry, not one per item. */
  equipMultiple: (items: { slot: SlotId; ankama_id: number }[]) => void
  /** Loads a La Forjadora result in ONE update (one undo step): gear, points,
   * scrolls and forgemagie. Unlocked slots get fresh forgemagie (runes,
   * craftsman name, weapon transform) plus the result's runes and Dracorunes.
   * A new companion drops the old one's legendary bonus, as equipping it does. */
  applyForgeResult: (result: {
    equipped:  Partial<Record<SlotId, number>>
    allocated: AllocatedCharacteristics
    scrolled:  ScrolledCharacteristics
    exo:       Partial<Record<SlotId, 'ap' | 'mp' | 'range' | 'summons'>>
    runes:     Partial<Record<SlotId, { stat: string; value: number; exotic?: boolean }>>
    dracorunes?: DracoruneMap
    /** Passive settings to merge in (the ones the Forge counted). */
    passives?: PassiveState
    /** The legendary bonus the search picked for the companion; null when it
     * tried some and the build does better with none. */
    petBonus?: LegendaryPick | null
    /** A reopened forge: the level it was forged at, and what its kept pieces
     * carried, for the kept slots that wear another piece now. */
    level?: number
    kept?:  Partial<Record<SlotId, PieceSetup>>
  }, lockedSlots: ReadonlySet<SlotId>) => void
  unequipItem:   (slot: SlotId) => void
  swapSlots:     (slotA: SlotId, slotB: SlotId) => void
  setEquipment:  (equipment: AppItem[]) => void
  setSetsData:   (sets: AppSet[]) => void
  setRune:             (slot: SlotId, stat: string, value: number) => void
  clearRune:           (slot: SlotId, stat: string) => void
  clearAllRunes:       (slot: SlotId) => void
  /** Sets the slot's single exotic effect (exo or transcendence rune), replacing any other. */
  setExotic:           (slot: SlotId, stat: string, value: number) => void
  clearExotic:         (slot: SlotId) => void
  setForjamagoName:    (slot: SlotId, name: string) => void
  setWeaponTransform:  (slot: SlotId, transform: WeaponTransform | null) => void
  /** Stacks or option (0 = off) of one passive control. */
  setPassive:          (id: string, value: number) => void
  /** Picks the companion's legendary bonus; value defaults to its single
   * option when the bonus has one (a plain toggle), else 0. */
  setLegendaryBonus:   (id: string, value?: number) => void
  clearLegendaryBonus: () => void
  setEquipped:         (eq: Partial<Record<SlotId, number>>) => void
  setAllocated:        (allocated: AllocatedCharacteristics) => void
  setScrolled:         (scrolled: ScrolledCharacteristics) => void
  applySnapshot:       (snap: BuildSnapshot) => void
  setLinkedBuildId:    (id: string | null) => void
  setForkOf:           (id: string | null) => void
  reset:         () => void
}

export type BuildSnapshot = {
  v:  1
  c:  string    // class id ('' = none)
  n?: string    // build name (optional, empty when unset)
  l:  number    // level
  g?: 'm' | 'f' // gender (optional, default male)
  a:  number[]  // allocated per CHARACTERISTICS order
  s:  number    // scrolled bitmask (bit i = CHARACTERISTICS[i])
  e:  (number | null)[]  // equipped ankama_ids per ALL_SLOTS order
  r?: Record<string, Record<string, number>>  // runes: slot → stat → value (optional)
  fn?: Record<string, string>                 // forjamagoNames: slot → craftsman name (optional)
  wt?: Record<string, { el: string, r: number }>  // weaponTransforms: slot → { element, ratio }
  p?:  Record<string, number>                     // combat passives: control id → stacks / option (engine/passives.ts)
  lb?: { id: string; value: number }               // companion legendary bonus (engine/petLegendary.ts)
  dr?: Record<string, { i: number; k: Dracorune['kind']; f?: string; t?: string }>  // Dracorunas (3.8): slot → { equipped item id, conversion }
}

/** Exported so read-only build views (build detail, previews) can compute a
 * StatBlock from a fetched snapshot without duplicating this logic. */
export function recompute(
  selectedClass: DofusClass | null,
  level: number,
  allocated: AllocatedCharacteristics,
  scrolled: ScrolledCharacteristics,
  equipped: Partial<Record<SlotId, number>>,
  equipment: AppItem[],
  sets: AppSet[],
  runes: Partial<Record<SlotId, RuneMap>>,
  dracorunes: DracoruneMap = useDracorunes.getState().applied,
): StatBlock | null {
  return buildStats(selectedClass, level, allocated, scrolled, equipped, equipment, sets, runes, dracorunes)
}

/** Dracorunas (Dofus 3.8): which equipped item in each slot has a staged
 * forged conversion, and which one. Kept apart from BuildState so a change
 * of equipped gear can invalidate it by itemId match alone (see the
 * subscribe() below), the same way runes/forjamagoNames already work. */
export const useDracorunes = create<{ applied: DracoruneMap }>(() => ({ applied: {} }))

function matchingDracorunes(applied: DracoruneMap, equipped: BuildState['equipped'], equipment: AppItem[]): DracoruneMap {
  const entries = Object.entries(applied)
  const matching = entries.filter(([slot, selection]) => {
    if (equipped[slot as SlotId] !== selection.itemId || !validDracorune(selection.rune)) return false
    // A snapshot can arrive before its catalog. Recheck the item when the catalog loads.
    const item = equipment.find(row => row.ankama_id === selection.itemId)
    return !item || !isDracoruneForbidden(item)
  })
  return matching.length === entries.length ? applied : Object.fromEntries(matching)
}

/** Stages (or clears, with `rune: null`) a Dracorune conversion for the item
 * currently worn in `slot`. Gated: before Dofus 3.8 this is a no-op. */
export function applyDracorune(slot: SlotId, rune: Dracorune | null) {
  if (!dracoforgeGateOpen()) return
  const state = useBuildStore.getState()
  const itemId = state.equipped[slot]
  if (rune && (itemId == null || !validDracorune(rune) || useDracorunes.getState().applied[slot]?.itemId === itemId)) return
  const applied = { ...useDracorunes.getState().applied }
  if (rune) {
    const item = state._equipment.find(it => it.ankama_id === itemId)
    if (!item || item.enhanceable === false || !transformDracorune(item, state.runes[slot] ?? {}, rune)) return
    applied[slot] = { itemId: itemId!, rune }
  } else delete applied[slot]
  useDracorunes.setState({ applied })
  // No equipment/rune field actually changes; this just forces recompute()
  // to run again now that it would read a different useDracorunes selection.
  state.setEquipment(state._equipment)
}

function dracoLocked(slot: SlotId, equipped: Partial<Record<SlotId, number>>): boolean {
  if (!dracoforgeGateOpen()) return false
  const applied = useDracorunes.getState().applied[slot]
  return applied != null && applied.itemId === equipped[slot]
}

/** The game takes no magesmithy on what this slot wears: runes a build already
 * has there can only go down. */
const fixedPiece = (slot: SlotId, s: Pick<BuildState, 'equipped' | '_equipment'>) =>
  s._equipment.find(it => it.ankama_id === s.equipped[slot])?.enhanceable === false

const DOFUS_SLOTS: SlotId[] = ['dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6']
/** The only Dofus slot a Prysmaradite can be worn in. */
export const PRYSMA_SLOT: SlotId = 'dofus1'
const isPrysmaId = (id: number | undefined, equipment: AppItem[]) =>
  id != null && equipment.find(it => it.ankama_id === id)?.type === 'Prysmaradite'

type Gear = Pick<BuildState, 'equipped' | 'runes' | 'forjamagoNames' | 'weaponTransforms'>
const copyGear = (s: Gear): Gear =>
  ({ equipped: { ...s.equipped }, runes: { ...s.runes }, forjamagoNames: { ...s.forjamagoNames }, weaponTransforms: { ...s.weaponTransforms } })

/** Takes a slot's item off, with everything that was on it. Mutates `gear`. */
function emptySlot(gear: Gear, slot: SlotId) {
  delete gear.equipped[slot]
  gear.runes[slot] = {}
  gear.forjamagoNames[slot] = ''
  gear.weaponTransforms[slot] = null
}

/**
 * Frees other slots that can't hold `id` alongside `slot`, as the game does:
 * a Dofus is unique, the same set ring can't be worn twice, and only one
 * Prysmaradite fits at a time. Mutates `gear`.
 */
function releaseConflicts(gear: Gear, slot: SlotId, id: number, equipment: AppItem[]) {
  const eq = gear.equipped
  if (slot.startsWith('dofus')) {
    for (const ds of DOFUS_SLOTS) if (ds !== slot && eq[ds] === id) emptySlot(gear, ds)
  }
  const item = equipment.find(it => it.ankama_id === id)
  if (!item) return
  if ((slot === 'ring1' || slot === 'ring2') && item.set_id != null) {
    const other: SlotId = slot === 'ring1' ? 'ring2' : 'ring1'
    if (eq[other] === id) emptySlot(gear, other)
  }
  if (item.type === 'Prysmaradite') {
    for (const ds of DOFUS_SLOTS) {
      if (ds === slot || eq[ds] == null) continue
      if (equipment.find(it => it.ankama_id === eq[ds])?.type === 'Prysmaradite') emptySlot(gear, ds)
    }
  }
}

/** A loaded build that wears the same set ring twice keeps the first one. */
function withoutRingCopy(gear: Gear, equipment: AppItem[]): Gear {
  const { ring1, ring2 } = gear.equipped
  if (ring1 == null || ring1 !== ring2) return gear
  const next = copyGear(gear)
  releaseConflicts(next, 'ring1', ring1, equipment)
  return next.equipped.ring2 == null ? next : gear
}

/**
 * Moves a Prysmaradite that landed in another Dofus slot (a Forger result,
 * several items at once) into the first one, trading places with what was
 * there, unless the first slot is kept as is. Mutates `eq`.
 */
function prysmaFirst(eq: Partial<Record<SlotId, number>>, equipment: AppItem[], locked?: ReadonlySet<SlotId>) {
  if (locked?.has(PRYSMA_SLOT)) return
  const at = DOFUS_SLOTS.find(ds => ds !== PRYSMA_SLOT && isPrysmaId(eq[ds], equipment))
  if (!at || (locked?.has(at))) return
  const first = eq[PRYSMA_SLOT]
  eq[PRYSMA_SLOT] = eq[at]
  if (first != null) eq[at] = first; else delete eq[at]
}

export const useBuildStore = create<BuildState>((set) => {
  function update(patch: Partial<BuildState>, state: BuildState, dracorunes?: DracoruneMap): Partial<BuildState> {
    const next = { ...state, ...patch }
    const stats = recompute(
      next.selectedClass, next.level, next.allocated, next.scrolled,
      next.equipped, next._equipment, next._sets, next.runes, dracorunes,
    )
    if (dracorunes && dracorunes !== useDracorunes.getState().applied) {
      // History and URL subscribers must see the same conversions as the stats.
      useDracorunes.setState({ applied: dracorunes })
    }
    return { ...patch, stats }
  }

  return {
    selectedClass:    null,
    buildName:        '',
    level:            200,
    gender:           'male',
    linkedBuildId:    null,
    forkOf:           null,
    allocated:        { ...ZERO_ALLOC },
    scrolled:         { ...NO_SCROLLS },
    equipped:          {},
    runes:             {},
    forjamagoNames:    {},
    weaponTransforms:  {},
    passives:          {},
    legendaryBonus:    null,
    stats:             null,
    _equipment:        [],
    _sets:             [],

    setClass:     (c)    => { if (isDofusClass(c)) set(s => update({ selectedClass: c }, s)) },
    // By code point: slicing UTF-16 could split an emoji and make the share
    // link encoder throw on every later change.
    // The name never feeds the stats, so no recompute().
    setBuildName: (name) => set({ buildName: Array.from(name).slice(0, 60).join('') }),
    setLevel:  (l) => set(s => update({ level: Math.max(1, Math.min(200, l)) }, s)),
    setGender: (g) => set(s => ({ ...s, gender: g })),

    addPoint: (char) => set(s => {
      const budget  = statBudget(s.level)
      const spent   = CHARACTERISTICS.reduce((acc, c) => acc + pointCost(c, s.allocated[c]), 0)
      const current = s.allocated[char]
      const nextCost = pointCost(char, current + 1) - pointCost(char, current)
      if (spent + nextCost > budget) return s
      return update({ allocated: { ...s.allocated, [char]: current + 1 } }, s)
    }),

    removePoint: (char) => set(s => {
      if (s.allocated[char] <= 0) return s
      return update({ allocated: { ...s.allocated, [char]: s.allocated[char] - 1 } }, s)
    }),

    addPoints: (char, amount) => set(s => {
      const budget = statBudget(s.level)
      let spent    = CHARACTERISTICS.reduce((acc, c) => acc + pointCost(c, s.allocated[c]), 0)
      let current  = s.allocated[char]
      let added    = 0
      while (added < amount) {
        const cost = pointCost(char, current + 1) - pointCost(char, current)
        if (spent + cost > budget) break
        spent += cost
        current++
        added++
      }
      if (added === 0) return s
      return update({ allocated: { ...s.allocated, [char]: current } }, s)
    }),

    removePoints: (char, amount) => set(s => {
      const current = s.allocated[char]
      if (current <= 0) return s
      return update({ allocated: { ...s.allocated, [char]: Math.max(0, current - amount) } }, s)
    }),

    toggleScroll: (char) => set(s =>
      update({ scrolled: { ...s.scrolled, [char]: !s.scrolled[char] } }, s)
    ),

    setAllScrolls: (active) => set(s => {
      const scrolled = {} as typeof s.scrolled
      for (const c of CHARACTERISTICS) scrolled[c] = active
      return update({ scrolled }, s)
    }),

    equipItem: (requested, id) => set(s => {
      const gear = copyGear(s)
      const eq = gear.equipped
      // A Prysmaradite always goes to the first Dofus slot; what was there
      // takes the slot that was asked for.
      let slot = requested
      if (requested.startsWith('dofus') && requested !== PRYSMA_SLOT && isPrysmaId(id, s._equipment)) {
        slot = PRYSMA_SLOT
        const moved = eq[PRYSMA_SLOT]
        if (moved != null && !isPrysmaId(moved, s._equipment) && moved !== id) eq[requested] = moved
      }
      // Re-picking the item already in the slot must not wipe its forgemagie.
      if (s.equipped[slot] === id) return s
      releaseConflicts(gear, slot, id, s._equipment)
      emptySlot(gear, slot)
      eq[slot] = id
      // The legendary bonus belongs to the companion that's leaving, not the
      // one coming in — same as how its runes don't carry over on a swap.
      const legendaryBonus = slot === 'companion' ? null : s.legendaryBonus
      return update({ ...gear, legendaryBonus }, s)
    }),
    applyForgeResult: (forged, lockedSlots) => set(s => {
      const equipped = { ...forged.equipped }
      prysmaFirst(equipped, s._equipment, lockedSlots)
      const result = { ...forged, equipped }
      const runes            = { ...s.runes }
      const forjamagoNames   = { ...s.forjamagoNames }
      const weaponTransforms = { ...s.weaponTransforms }
      const previousDracorunes = useDracorunes.getState().applied
      const applied: DracoruneMap = {}
      for (const slot of ALL_SLOTS) {
        const locked = lockedSlots.has(slot)
        const worn = result.equipped[slot]
        if (locked && worn !== s.equipped[slot]) {
          const setup = result.kept?.[slot]
          runes[slot]            = setup?.runes ?? {}
          forjamagoNames[slot]   = setup?.name ?? ''
          weaponTransforms[slot] = setup?.transform ?? null
          if (setup?.dracorune && worn != null) applied[slot] = { itemId: worn, rune: setup.dracorune }
          continue
        }
        const conversion = locked ? previousDracorunes[slot] : result.dracorunes?.[slot]
        if (conversion) applied[slot] = conversion
        if (locked) continue
        runes[slot] = forgeSlotRunes(result.exo[slot], result.runes[slot])
        if (result.equipped[slot] !== s.equipped[slot]) {
          forjamagoNames[slot]   = ''
          weaponTransforms[slot] = null
        }
      }
      const legendaryBonus = result.petBonus ? sanitizeLegendaryShape(result.petBonus)
        : result.petBonus !== null && result.equipped.companion === s.equipped.companion ? s.legendaryBonus : null
      return update({
        equipped: result.equipped, allocated: result.allocated, scrolled: result.scrolled,
        runes, forjamagoNames, weaponTransforms, legendaryBonus,
        ...(result.level != null ? { level: Math.max(1, Math.min(200, result.level)) } : {}),
        ...(result.passives ? { passives: sanitizePassiveState({ ...s.passives, ...result.passives }) } : {}),
      }, s, dracoforgeGateOpen() ? matchingDracorunes(applied, equipped, s._equipment) : undefined)
    }),

    equipMultiple: (items) => set(s => {
      const gear = copyGear(s)
      let legendaryBonus = s.legendaryBonus
      for (const { slot, ankama_id } of items) {
        releaseConflicts(gear, slot, ankama_id, s._equipment)
        emptySlot(gear, slot)
        gear.equipped[slot] = ankama_id
        if (slot === 'companion') legendaryBonus = null
      }
      prysmaFirst(gear.equipped, s._equipment)
      return update({ ...gear, legendaryBonus }, s)
    }),

    unequipItem: (slot) => set(s => {
      const gear = copyGear(s)
      emptySlot(gear, slot)
      const legendaryBonus = slot === 'companion' ? null : s.legendaryBonus
      return update({ ...gear, legendaryBonus }, s)
    }),

    swapSlots: (slotA, slotB) => set(s => {
      const eA = s.equipped[slotA]
      const eB = s.equipped[slotB]
      if ((isPrysmaId(eA, s._equipment) && slotB !== PRYSMA_SLOT) || (isPrysmaId(eB, s._equipment) && slotA !== PRYSMA_SLOT)) return s
      const equipped = { ...s.equipped }
      if (eA !== undefined) equipped[slotB] = eA; else delete equipped[slotB]
      if (eB !== undefined) equipped[slotA] = eB; else delete equipped[slotA]

      const runes = {
        ...s.runes,
        [slotA]: s.runes[slotB] ?? {},
        [slotB]: s.runes[slotA] ?? {},
      }
      const forjamagoNames = {
        ...s.forjamagoNames,
        [slotA]: s.forjamagoNames[slotB] ?? '',
        [slotB]: s.forjamagoNames[slotA] ?? '',
      }
      const weaponTransforms = {
        ...s.weaponTransforms,
        [slotA]: s.weaponTransforms[slotB] ?? null,
        [slotB]: s.weaponTransforms[slotA] ?? null,
      }
      if (dracoforgeGateOpen()) {
        const applied = { ...useDracorunes.getState().applied }
        const first = applied[slotA], second = applied[slotB]
        delete applied[slotA]; delete applied[slotB]
        if (first) applied[slotB] = first
        if (second) applied[slotA] = second
        useDracorunes.setState({ applied })
      }
      return update({ equipped, runes, forjamagoNames, weaponTransforms }, s)
    }),

    setRune: (slot, stat, value) => set(s => {
      if (dracoLocked(slot, s.equipped) || (value > (s.runes[slot]?.[stat] ?? 0) && fixedPiece(slot, s))) return s
      const slotRunes = { ...(s.runes[slot] ?? {}), [stat]: value }
      return update({ runes: { ...s.runes, [slot]: slotRunes } }, s)
    }),

    clearRune: (slot, stat) => set(s => {
      if (dracoLocked(slot, s.equipped)) return s
      const slotRunes = { ...(s.runes[slot] ?? {}) }
      delete slotRunes[stat]
      return update({ runes: { ...s.runes, [slot]: slotRunes } }, s)
    }),

    clearAllRunes: (slot) => set(s =>
      dracoLocked(slot, s.equipped) ? s : update({ runes: { ...s.runes, [slot]: {} } }, s)
    ),

    setExotic: (slot, stat, value) => set(s =>
      dracoLocked(slot, s.equipped) || fixedPiece(slot, s) ? s : update({ runes: { ...s.runes, [slot]: { ...withoutExotic(s.runes[slot]), [exoticKey(stat)]: value } } }, s)
    ),

    clearExotic: (slot) => set(s =>
      dracoLocked(slot, s.equipped) ? s : update({ runes: { ...s.runes, [slot]: withoutExotic(s.runes[slot]) } }, s)
    ),

    setEquipped:  (eq)        => set(s => update({ equipped: eq }, s)),
    setAllocated: (allocated) => set(s => update({ allocated }, s)),
    setScrolled:  (scrolled)  => set(s => update({ scrolled }, s)),

    setForjamagoName:   (slot, name)      => set(s => ({ ...s, forjamagoNames: { ...s.forjamagoNames, [slot]: name } })),
    setWeaponTransform: (slot, transform) => set(s => ({ ...s, weaponTransforms: { ...s.weaponTransforms, [slot]: transform } })),
    setPassive: (id, value) => set(s => ({ passives: setControl(s.passives, id, value) })),
    setLegendaryBonus: (id, value) => set(s => {
      const pick = sanitizeLegendaryShape({ id, value: value ?? 1 })
      return update({ legendaryBonus: pick }, s)
    }),
    clearLegendaryBonus: () => set(s => update({ legendaryBonus: null }, s)),

    setEquipment: (equipment) => set(s => {
      const gear = withoutRingCopy(s, equipment)
      return update(
        { _equipment: equipment, ...(gear !== s && gear) }, s, matchingDracorunes(useDracorunes.getState().applied, gear.equipped, equipment),
      )
    }),

    setSetsData: (sets) => set(s =>
      update({ _sets: sets }, s)
    ),

    applySnapshot: (input) => set(s => {
      const snap = sanitizeSnapshot(input)
      if (!snap) return s
      const selectedClass = isDofusClass(snap.c) ? snap.c : null
      const buildName     = snap.n ?? ''
      const level         = Math.max(1, Math.min(200, snap.l))
      const gender: Gender = snap.g === 'f' ? 'female' : 'male'
      const allocated     = Object.fromEntries(
        CHARACTERISTICS.map((c, i) => [c, snap.a[i] ?? 0])
      ) as AllocatedCharacteristics
      const scrolled      = Object.fromEntries(
        CHARACTERISTICS.map((c, i) => [c, Boolean(snap.s & (1 << i))])
      ) as ScrolledCharacteristics
      const equipped      = Object.fromEntries(
        ALL_SLOTS.map((slot, i) => [slot, snap.e[i] ?? undefined]).filter(([, v]) => v != null)
      ) as Partial<Record<SlotId, number>>
      const runes = snap.r
        ? (snap.r as Partial<Record<SlotId, RuneMap>>)
        : {}
      const forjamagoNames = snap.fn
        ? (snap.fn as Partial<Record<SlotId, string>>)
        : {}
      const weaponTransforms: Partial<Record<SlotId, WeaponTransform | null>> = {}
      if (snap.wt) {
        for (const [slot, v] of Object.entries(snap.wt)) {
          if (v && (v.r === 85 || v.r === 68 || v.r === 50) &&
              (v.el === 'fire' || v.el === 'earth' || v.el === 'water' || v.el === 'air')) {
            weaponTransforms[slot as SlotId] = { element: v.el, ratio: v.r }
          }
        }
      }
      // Loading a snapshot (shared link, My Builds, someone else's build)
      // clears any previous cloud link — the caller re-sets it via
      // setLinkedBuildId() right after, only when it actually knows the id.
      const passives = sanitizePassiveState(snap.p)
      const legendaryBonus = sanitizeLegendaryShape(snap.lb)
      const dracoApplied: DracoruneMap = {}
      for (const [slot, entry] of Object.entries(snap.dr ?? {})) {
        const rune = (entry.k === 'ebony' ? { kind: 'ebony' } : { kind: entry.k, from: entry.f, to: entry.t }) as Dracorune
        dracoApplied[slot] = { itemId: entry.i, rune }
      }
      const gear = withoutRingCopy({ equipped, runes, forjamagoNames, weaponTransforms }, s._equipment)
      return update(
        { selectedClass, buildName, level, gender, linkedBuildId: null, forkOf: null, allocated, scrolled, ...gear, passives, legendaryBonus },
        s, matchingDracorunes(dracoApplied, gear.equipped, s._equipment),
      )
    }),

    setLinkedBuildId: (id) => set({ linkedBuildId: id }),
    setForkOf:        (id) => set({ forkOf: id }),

    reset: () => set(s => ({
      selectedClass:    null,
      buildName:        '',
      level:            200,
      gender:           'male',
      linkedBuildId:    null,
    forkOf:           null,
      allocated:        { ...ZERO_ALLOC },
      scrolled:         { ...NO_SCROLLS },
      equipped:          {},
      runes:             {},
      forjamagoNames:    {},
      weaponTransforms:  {},
      passives:          {},
      legendaryBonus:    null,
      stats:             null,
      _equipment:       s._equipment,
      _sets:            s._sets,
    })),
  }
})

// Dracorunas (Dofus 3.8): any slot whose staged conversion no longer matches
// what's equipped there (gear change, applyForgeResult, snapshot load, reset)
// drops out — same invalidation runes/forjamagoNames already get on equip.
useBuildStore.subscribe((state, previous) => {
  if (!dracoforgeGateOpen() || state.equipped === previous.equipped) return
  const { applied } = useDracorunes.getState()
  const matching = matchingDracorunes(applied, state.equipped, state._equipment)
  if (matching !== applied) useDracorunes.setState({ applied: matching })
})

// The catalog the data store loads. The store does not import this one, so
// pages that never open the planner (every page loads the data store for the
// class names) skip the planner and its stats engine; a catalog loaded before
// this module is taken on creation.
function takeCatalog(equipment: AppItem[] | null, sets: AppSet[] | null) {
  if (equipment) useBuildStore.getState().setEquipment(equipment)
  if (sets) useBuildStore.getState().setSetsData(sets)
}
takeCatalog(useDataStore.getState().equipment, useDataStore.getState().sets)
useDataStore.subscribe((state, previous) => {
  takeCatalog(state.equipment !== previous.equipment ? state.equipment : null, state.sets !== previous.sets ? state.sets : null)
})
