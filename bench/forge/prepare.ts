// Turns a scenario into exactly what the Forge's Workers receive: the same
// steps as lightForge() in src/features/optimizer/useForge.ts (order config,
// legendary bans, item passives, pet bonuses, damage spells, wire config,
// Dracorune variants), minus the browser.
import { CHARACTERISTICS, type AllocatedCharacteristics, type ScrolledCharacteristics } from '@/engine/types.ts'
import { ALL_SLOTS, type SlotId } from '@/engine/slots.ts'
import { dracoforgeGateOpen } from '@/data/versionGate.ts'
import { damagePassiveMode, targetResistances, DEFAULTS_REV, parseConfig, toWireConfig, withLegendaryBans, isActive } from '@/features/optimizer/forgeConfig.ts'
import { leyPreset, OPTIMIZER_STATS } from '@/features/optimizer/statList.ts'
import { decodeOrder } from '@/features/optimizer/forgeShare.ts'
import { forgePassiveEffects, forgePassiveState, petBonusWire, withOverrides } from '@/features/optimizer/forgePassives.ts'
import { damageSpells, damageWire, playedElements, suggestedSpells } from '@/features/optimizer/forgeDamage.ts'
import { prepareDracoCatalog, type Variant as DracoVariant } from '@/features/optimizer/dracoCatalog.ts'
import type { OptimizerConfig, OptimizerStatKey } from '@/features/optimizer/types.ts'
import type { Catalog } from './catalog.ts'
import type { Scenario } from './scenario.ts'

/** The site's standard run: 4 Workers of 24 islands (useForge's ISLANDS_PER_WORKER / MIN_TOTAL_ISLANDS). */
export const WORKERS = 4
export const ISLANDS_PER_WORKER = 24
/** The Worker's hammer pass and the Standard intensity's final tempering (optimizer.worker.ts, useForge.ts). */
export const HAMMER_EVERY = 30
export const HAMMER_MS = 250
export const TEMPER_MS = 3000

/** fixed: the rune this copy of the item always carries, for one the search cannot add by itself. */
export type Variant = { realId: number; rune: unknown; fixed?: string }

export type Prepared = {
  config: ReturnType<typeof toWireConfig> & { petBonuses: unknown[] }
  items: unknown[]
  sets: unknown[]
  base: { selectedClass: string; level: number; allocated: AllocatedCharacteristics; scrolled: ScrolledCharacteristics; equipped: Partial<Record<SlotId, number>>; runes: Record<string, Record<string, number>> }
  /** Synthetic Dracorune item id -> the real item and the conversion. */
  variants: Record<number, Variant>
  /** The same, whole: what normalizeDracoResult needs to give a found build its real pieces and runes. */
  draco: ReadonlyMap<number, DracoVariant>
  /** Damage spells averaged (ids), in damage mode. */
  spells: number[]
  /** Stats reported for every recorded build. */
  watch: OptimizerStatKey[]
}

const ALWAYS_WATCHED: OptimizerStatKey[] = ['ap', 'mp', 'range', 'maxHp']

type Order = { config: OptimizerConfig; required: number[]; banned: number[]; locked: Partial<Record<SlotId, number>> }

/** The order a scenario places: its goals and options, or its order code as it is. */
export function scenarioOrder(s: Scenario): Order {
  if (s.order) {
    if (s.goals || s.options || s.required || s.banned || s.locked) throw new Error(`${s.id}: an order code already holds goals, options, picks and locked pieces`)
    const shared = decodeOrder(s.order)
    if (!shared) throw new Error(`${s.id}: not a valid Forge order code`)
    const locked: Partial<Record<SlotId, number>> = {}
    if (shared.build) ALL_SLOTS.forEach((slot, i) => { const id = shared.build!.e[i]; if (id != null && shared.config.lockedSlots.has(slot)) locked[slot] = id })
    return { config: { ...shared.config, damage: { ...shared.config.damage, on: Boolean(s.damage) || shared.config.damage.on } }, required: shared.picks.required, banned: shared.picks.banned, locked }
  }
  if (!s.goals?.length) throw new Error(`${s.id}: give goals or an order code`)
  return { config: orderConfig(s), required: s.required ?? [], banned: s.banned ?? [], locked: s.locked ?? {} }
}

export function orderConfig(s: Scenario): OptimizerConfig {
  const o = s.options ?? {}
  const stats = (s.goals ?? []).map(([stat, minimum, ley = 2, cap, strict]) => ({
    stat, minimum, weight: typeof ley === 'number' ? leyPreset(stat, ley) : ley.w, cap: cap ?? null, strictCap: Boolean(strict && cap != null),
  }))
  const config = parseConfig({
    // parseConfig only trusts exo and scroll settings saved under the current defaults
    // revision; without it a scenario's options were silently replaced by the defaults.
    defaultsRev: DEFAULTS_REV,
    stats,
    // A fresh Forge's exos (rings only, up to 3, Summons off): what every baseline ran with.
    exo: { ap: true, mp: true, range: true, summons: false, onlyOnRing: true, maxCount: 3, ...o.exo },
    ...(o.transcendence != null && { transcendence: o.transcendence }),
    ...(o.dracorunes != null && { dracorunes: o.dracorunes }),
    ...(o.passives && { passives: o.passives }),
    ...(o.legendary != null && { legendary: o.legendary }),
    ...(o.maxLevel != null && { maxLevel: o.maxLevel }),
    ...(o.excludedKinds && { excludedKinds: o.excludedKinds }),
    ...(o.assumeFullyScrolled != null && { assumeFullyScrolled: o.assumeFullyScrolled }),
    ...(o.proExo ? { proExo: true, proExoLines: o.proExo.lines, proExoMax: o.proExo.max } : { proExo: false }),
    lockedSlots: Object.keys(s.locked ?? {}),
    damage: { on: Boolean(s.damage), hit: s.damage?.hit ?? 'expected', spells: [] },
  })
  const asked = new Set((s.goals ?? []).map(g => g[0]))
  const lost = [...asked].filter(k => !config.stats.some(r => r.stat === k && isActive(r)))
  if (lost.length) throw new Error(`${s.id}: the order dropped ${lost.join(', ')} (not Forge goals, or a minimum/ley of 0)`)
  return config
}

export function prepareScenario(s: Scenario, catalog: Catalog): Prepared {
  const order = scenarioOrder(s)
  const config = order.config
  const picks = withLegendaryBans(config, { required: order.required, banned: order.banned }, catalog.equipment)
  const passiveMode = damagePassiveMode(config)
  const passiveEffects = passiveMode === 'off' ? [] : forgePassiveEffects(withOverrides(forgePassiveState(passiveMode, {}), config.passiveOverrides), new Set(config.passiveExcluded))
  const petBonuses = passiveMode === 'off' ? [] : petBonusWire(config.companionBonusCandidates)

  let spells: number[] = []
  let damage = null
  // A pasted order code in damage mode carries its own spells and hit. Like
  // the Forge, spells the pinned data no longer has fall back to the ones the
  // order's characteristics play (ids change between game versions).
  const asked = s.damage ?? (config.damage.on ? { hit: config.damage.hit, elements: playedElements(config.stats.filter(r => r.minimum > 0 || r.weight > 0).map(r => r.stat), null), spells: config.damage.spells } : null)
  if (asked) {
    const all = damageSpells(catalog.spells(s.class), s.level)
    const known = (asked.spells ?? []).filter(id => all.some(sp => sp.spell.id === id))
    spells = known.length ? known : suggestedSpells(all, asked.elements)
    const chosen = all.filter(sp => spells.includes(sp.spell.id))
    damage = damageWire(chosen, asked.hit, asked.elements, null, undefined, targetResistances(config.damage))
    if (!damage) throw new Error(`${s.id}: no ${s.class} spell to average for ${asked.elements.join('/')}`)
  }

  const islands = Math.max(ISLANDS_PER_WORKER, Math.ceil(96 / WORKERS))
  const wire = { ...toWireConfig(config, islands, s.level, picks, passiveEffects, damage), petBonuses }
  const base = {
    selectedClass: s.class,
    level: s.level,
    allocated: Object.fromEntries(CHARACTERISTICS.map(c => [c, 0])) as AllocatedCharacteristics,
    scrolled: Object.fromEntries(CHARACTERISTICS.map(c => [c, false])) as ScrolledCharacteristics,
    equipped: { ...order.locked },
    runes: {},
  }
  for (const slot of Object.keys(base.equipped)) if (!ALL_SLOTS.includes(slot as SlotId)) throw new Error(`${s.id}: unknown slot ${slot}`)

  // Dracorunes off still needs the 3.8 caps and primordial sets, as in lightForge().
  const draco = dracoforgeGateOpen(catalog.pin.gameVersion)
    ? prepareDracoCatalog(wire, catalog.equipment, catalog.sets, base, {}, config.dracorunes ? undefined : [])
    : null
  const variants: Record<number, Variant> = {}
  for (const [id, v] of draco?.variants ?? []) variants[id] = { realId: v.itemId, rune: v.rune, ...(v.fixedRune && { fixed: `${v.fixedRune.value} ${v.fixedRune.stat}` }) }

  const watch = [...new Set<OptimizerStatKey>([...ALWAYS_WATCHED, ...config.stats.filter(isActive).map(r => r.stat)])]
    .filter(k => OPTIMIZER_STATS.some(m => m.key === k))
  return {
    config: (draco?.config ?? wire) as Prepared['config'],
    items: draco?.items ?? catalog.equipment,
    sets: draco?.sets ?? catalog.sets,
    base: (draco?.base ?? base) as Prepared['base'],
    variants,
    draco: draco?.variants ?? new Map(),
    spells,
    watch,
  }
}
