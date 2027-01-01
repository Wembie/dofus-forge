import type { AppEffect, AppItem, AppSet } from '@/data/loaders.ts'
import type { OptimizerBuildBase, BuildResult, RuneChoice, DracoruneKind } from './types.ts'
import { ALL_DRACORUNE_KINDS, type toWireConfig } from './forgeConfig.ts'
import { ALL_SLOTS, type SlotId } from '@/engine/slots.ts'
import { TRANSCENDENCE, bestRank } from '@/features/equipment/transcendence.ts'
import { RUNE_WEIGHT } from '@/features/equipment/runeRules.ts'
import { itemStatEffects } from '@/engine/stats.ts'
import { STAT_MAP, WEAPON_ATTACK_IDS } from '@/engine/statMap.ts'
import { ELEMENTS, type ResistanceElement, dracoruneRole, dracoruneSources, dracoruneTouches, transformDracorune, type Dracorune, type DracoruneMap } from '@/engine/dracorunes.ts'
import { effectCaps } from '@/engine/statCaps.ts'
import { PRIMORDIAL_DOFUS } from '@/engine/primordial.ts'

// Dofus 3.8 Dracorunas: expands the catalog the Rust optimizer searches with
// synthetic forged variants of every eligible item (one per valid
// conversion), so the search can pick the best one automatically instead of
// only supporting the manual DracorunesTab. Mirrors tools/beta/forgeCatalog.ts,
// reconciled onto prod's wire-config shape (toWireConfig) and engine helpers.

type WireConfig = ReturnType<typeof toWireConfig>
type DamageWire = { hit: string; spells: { range: string; crit: unknown[]; normal: { element: ResistanceElement }[]; weapon?: boolean; bestElement?: ResistanceElement }[] }
type ForgeRune = { stat: string; value: number }
export { ALL_DRACORUNE_KINDS, type DracoruneKind }
export type DracoBuildResult = BuildResult & { dracorunes?: DracoruneMap }
export type Variant = { itemId: number; rune: Dracorune; fixedRune?: RuneChoice; transcendence: Map<string, ForgeRune>; pro: Map<string, ForgeRune> }
export type VariantItem = AppItem & { identity_id?: number; forge_runes?: ForgeRune[]; forge_pro_runes?: ForgeRune[]; forge_locked?: boolean; stat_caps?: number[] }
const best = (e: AppEffect) => e.max !== 0 && e.max > e.min ? e.max : e.min
const keyOf = (r: ForgeRune) => `${r.stat}:${r.value}`

export function dracoruneOptions(kinds: readonly DracoruneKind[]): Dracorune[] {
  const options: Dracorune[] = []
  for (const to of ELEMENTS) if (kinds.includes(to)) for (const from of ELEMENTS) if (from !== to) options.push({ kind: 'element', from, to })
  if (kinds.includes('ivory')) for (const from of ELEMENTS) for (const to of ELEMENTS) if (from !== to) options.push({ kind: 'ivory', from, to })
  if (kinds.includes('ebony')) options.push({ kind: 'ebony' })
  return options
}

const SCALED_BY: Record<ResistanceElement, string> = { neutral: 'strength', earth: 'strength', fire: 'intelligence', water: 'chance', air: 'agility' }

/** What the spells of damage mode hit with, which no minimum of the order has to name. */
function damageStats(damage: DamageWire | null): string[] {
  if (!damage) return []
  const stats = new Set(['power', 'damage', 'spellDamagePercent'])
  for (const spell of damage.spells) {
    // A weapon hit reads the worn weapon's range and element; the element of
    // the order's other spells and goals stands for it, as no weapon is known yet.
    if (spell.weapon) {
      stats.add('weaponDamagePercent').add('meleeDamagePercent').add('rangedDamagePercent')
      if (spell.bestElement) stats.add(`${spell.bestElement}Damage`).add(SCALED_BY[spell.bestElement])
      if (damage.hit !== 'normal') stats.add('critDamage')
      if (damage.hit === 'expected') stats.add('critChance')
      continue
    }
    if (spell.range) stats.add(`${spell.range}DamagePercent`)
    for (const { element } of spell.normal) stats.add(`${element}Damage`).add(SCALED_BY[element])
    if (!spell.crit.length || damage.hit === 'normal') continue
    stats.add('critDamage')
    if (damage.hit === 'expected') stats.add('critChance')
  }
  return [...stats]
}

function statSums(item: AppItem, rows: AppEffect[]): Map<string, number> {
  const values = new Map<string, number>()
  for (const e of itemStatEffects({ ...item, effects: rows })) values.set(e.stat, (values.get(e.stat) ?? 0) + best(e))
  return values
}

function difference(item: AppItem, before: Map<string, number>, after: AppEffect[]): ForgeRune[] {
  const a = before, b = statSums(item, after)
  return [...new Set([...a.keys(), ...b.keys()])].flatMap(stat => {
    const value = (b.get(stat) ?? 0) - (a.get(stat) ?? 0)
    return value ? [{ stat, value }] : []
  })
}

// What a rune of `value` (> 0) on `stat` changes on an item already
// converted by `rune`, worked out from the one line combinedEffects raises
// instead of converting the item again with the rune: the single change
// difference() would report, null when the conversion no longer applies or
// nothing changes, undefined when only the full conversion can tell.
export function quickRune(item: AppItem, effects: AppEffect[], stat: string, value: number, rune: Dracorune): ForgeRune | null | undefined {
  const role = dracoruneRole(stat, rune)
  if (role.role === 'ebony') return undefined
  // combinedEffects raises the first line of the stat that is no weapon hit,
  // or adds one; a converted line keeps its place but not its effect id.
  const weapon = item.slot === 'weapon'
  const line = (role.role === 'free' ? effects : item.effects).find(e => e.stat === stat && !(weapon && WEAPON_ATTACK_IDS.has(e.effect_id ?? -1)))
  const raised = line ? { ...line, min: line.min + value, max: (line.max === 0 ? line.min : line.max) + value } : { stat, min: value, max: value }
  const before = line ? best(line) : 0
  const after = best(raised)
  // Whether difference() counts the line at all (a weapon's hits are not stats).
  const counted = (row: AppEffect) => itemStatEffects({ slot: item.slot, effects: [row] }).length > 0
  if (role.role === 'free') return after === before || !counted(raised) ? null : { stat, value: after - before }
  // A rune that lights the stat the item converts into: the game refuses it.
  if (role.role === 'target') return after !== 0 ? null : undefined
  // The gain moves with the converted line. Emptying the line that let the
  // conversion apply is left to the full check.
  if (before !== 0 && after === 0) return undefined
  return after === before || !counted({ stat: role.to, min: 0, max: 0 }) ? null : { stat: role.to, value: after - before }
}

// Slots whose items the engine lets magesmithy touch (item slot names, not build slots).
const FORGEABLE_ITEM_SLOTS = new Set(['hat', 'cape', 'amulet', 'ring', 'belt', 'boots', 'weapon', 'shield'])

/** The transcendence table rows the order allows: every one unless the player left some out. */
function allowedTranscendence(config: Pick<WireConfig, 'transcendenceStats'>) {
  const allowed = config.transcendenceStats
  return allowed ? TRANSCENDENCE.filter(row => allowed.includes(row.stat)) : TRANSCENDENCE
}

/** An item's best rank of each allowed transcendence rune, as the engine would size it. */
function itemRunes(item: AppItem, rows: typeof TRANSCENDENCE): ForgeRune[] {
  return rows.flatMap(row => { const rank = bestRank(item, row.stat); return rank ? [{ stat: row.stat, value: rank.value }] : [] })
}

/**
 * With some transcendence runes left out, gives every forgeable item the
 * menu of the ones it may still take (`forge_runes`), which the engine reads
 * instead of its full table. Items with a menu of their own keep it; every
 * rune allowed leaves the catalog untouched.
 */
export function limitTranscendence<T extends AppItem>(items: (T & { forge_runes?: ForgeRune[] })[], config: Pick<WireConfig, 'transcendence' | 'transcendenceStats'>): (T & { forge_runes?: ForgeRune[] })[] {
  if (!config.transcendence || !config.transcendenceStats) return items
  const rows = allowedTranscendence(config)
  return items.map(item => item.forge_runes || !FORGEABLE_ITEM_SLOTS.has(item.slot) || item.enhanceable === false ? item : { ...item, forge_runes: itemRunes(item, rows) })
}

export type DracoProgress = (done: number, total: number) => void

/**
 * Expands `items`/`base` with synthetic forged variants for the Rust
 * optimizer to search over. Call only when dracoforgeGateOpen() — the
 * resulting catalog/base/variants must be used together, and `variants`
 * must be kept to normalize whatever build the search returns. An order that
 * looks for no Dracorune passes no `kinds`: it still needs what 3.8 changed
 * for every build (stat caps, primordial sets, conversions on kept pieces).
 */
export function prepareDracoCatalog(config: WireConfig, items: AppItem[], sets: AppSet[], base: OptimizerBuildBase, applied: DracoruneMap, kinds: readonly DracoruneKind[] = ALL_DRACORUNE_KINDS, onProgress?: DracoProgress) {
  const catalog: VariantItem[] = [...items]
  const variants = new Map<number, Variant>()
  const byId = new Map(items.map(it => [it.ankama_id, it]))
  let nextId = Math.max(0, ...items.map(it => it.ankama_id)) + 1
  const options = dracoruneOptions(kinds)
  const transRows = allowedTranscendence(config)
  const needs = options.map(dracoruneSources)
  const targets = new Set<string>([...config.stats.map(s => s.stat), ...damageStats(config.damage as DamageWire | null)])
  const relevantCache = new Map<string, boolean>()
  const relevant = (stat: string) => {
    let known = relevantCache.get(stat)
    if (known === undefined) relevantCache.set(stat, known = readByOrder(stat))
    return known
  }
  const readByOrder = (stat: string) => {
    const key = STAT_MAP[stat]
    return targets.has(key) || (key === 'power' && ['strength', 'intelligence', 'chance', 'agility'].some(k => targets.has(k))) || (key === 'damage' && ['earthDamage', 'fireDamage', 'waterDamage', 'airDamage', 'neutralDamage'].some(k => targets.has(k))) || (key === 'vitality' && targets.has('maxHp')) || (['strength', 'intelligence', 'chance', 'agility'].includes(key) && targets.has('initiative')) || (key === 'agility' && (targets.has('lock') || targets.has('dodge'))) || (key === 'wisdom' && ['apReduction', 'mpReduction', 'apParry', 'mpParry'].some(k => targets.has(k)))
  }
  const add = (item: AppItem, rune: Dracorune, effects: AppEffect[], extra: Partial<VariantItem>, metadata: Partial<Variant> = {}) => {
    const id = nextId++
    catalog.push({ ...item, ankama_id: id, identity_id: item.ankama_id, effects, ...extra })
    variants.set(id, { itemId: item.ankama_id, rune, transcendence: new Map(), pro: new Map(), ...metadata })
    return id
  }
  const proNames = config.proExoMax > 0 ? config.proExoLines.flatMap(stat => {
    const name = Object.keys(RUNE_WEIGHT).find(name => STAT_MAP[name] === stat)
    return name ? [{ stat, name }] : []
  }) : []
  for (const [index, item] of items.entries()) {
    if (onProgress && index % 64 === 0) onProgress(index, items.length)
    // Vetoed items are expanded too: the engine drops them by identity, so
    // the same catalog serves any pins and vetoes.
    if (item.level > config.maxLevel || item.enhanceable === false) continue
    const present = new Set(item.effects.map(e => e.stat))
    let runes: ForgeRune[] | null = null
    for (const [o, rune] of options.entries()) {
      // No line to convert: transformDracorune would refuse it anyway.
      if (!needs[o].some(stat => present.has(stat))) continue
      const effects = transformDracorune(item, {}, rune)
      if (!effects) continue
      runes ??= config.transcendence ? itemRunes(item, transRows) : []
      let sums: Map<string, number> | null = null
      const trans = new Map<string, ForgeRune>(), pro = new Map<string, ForgeRune>()
      const forgeRunes: ForgeRune[] = [], forgePro: ForgeRune[] = []
      for (const source of runes) {
        // Most of an item's ~35 transcendence runes add a stat the order does
        // not read; the full conversion below would only find that out after
        // the fact. Same outcome, without the work.
        if (!dracoruneTouches(source.stat, rune).some(relevant)) continue
        const quick = source.value > 0 ? quickRune(item, effects, source.stat, source.value, rune) : undefined
        if (quick !== undefined) {
          if (!quick || !relevant(quick.stat)) continue
          if (quick.value > 0) {
            forgeRunes.push(quick); trans.set(keyOf(quick), source)
            continue
          }
        }
        const after = transformDracorune(item, { [`exo:${source.stat}`]: source.value }, rune)
        if (!after) continue
        const delta = difference(item, sums ??= statSums(item, effects), after)
        if (!delta.some(e => relevant(e.stat))) continue
        if (delta.length === 1 && delta[0].value > 0) {
          forgeRunes.push(delta[0]); trans.set(keyOf(delta[0]), source)
        } else {
          add(item, rune, after, { forge_locked: true, forge_runes: [], forge_pro_runes: [] }, { fixedRune: source })
        }
      }
      for (const { stat, name } of proNames) {
        const max = Math.min(Math.floor(config.proExoWeight / RUNE_WEIGHT[name]), config.proExoCaps[stat] ?? Infinity)
        const native = itemStatEffects(item).filter(e => STAT_MAP[e.stat] === stat).reduce((sum, e) => sum + best(e), 0)
        for (let value = 1; value <= max; value++) {
          if ((native + value) * RUNE_WEIGHT[name] > 101) continue
          const quick = quickRune(item, effects, name, value, rune)
          if (quick !== undefined) {
            if (quick && quick.value > 0 && relevant(quick.stat)) { forgePro.push(quick); pro.set(keyOf(quick), { stat: name, value }) }
            continue
          }
          const after = transformDracorune(item, { [name]: value }, rune)
          if (!after) continue
          const delta = difference(item, sums ??= statSums(item, effects), after)
          if (delta.length === 1 && delta[0].value > 0 && relevant(delta[0].stat)) {
            forgePro.push(delta[0]); pro.set(keyOf(delta[0]), { stat: name, value })
          }
        }
      }
      add(item, rune, effects, { forge_runes: forgeRunes, forge_pro_runes: forgePro }, { transcendence: trans, pro })
    }
  }
  onProgress?.(items.length, items.length)
  const nextBase = { ...base, equipped: { ...base.equipped }, runes: { ...base.runes } }
  for (const slot of config.lockedSlots as SlotId[]) {
    if (!ALL_SLOTS.includes(slot)) continue
    const selection = applied[slot], item = byId.get(base.equipped[slot] ?? -1)
    if (!selection || !item || selection.itemId !== item.ankama_id) continue
    const effects = transformDracorune(item, base.runes[slot] ?? {}, selection.rune)
    if (!effects) continue
    nextBase.equipped[slot] = add(item, selection.rune, effects, { forge_locked: true, forge_runes: [], forge_pro_runes: [] })
    nextBase.runes[slot] = {}
  }
  return { config, items: limitTranscendence(catalog, config).map(item => { const c = effectCaps(item.effects); return { ...item, stat_caps: [c.ap, c.mp, c.range, c.summons] } }), sets: sets.map(set => ({ ...set, dofus_id: PRIMORDIAL_DOFUS[set.ankama_id] ?? null })), base: nextBase, variants }
}

/** Maps a BuildResult's synthetic forged-item ids back to the real item each
 * one is a conversion of, and stages which Dracorune produced it. */
export function normalizeDracoResult<R extends Pick<BuildResult, 'equipped' | 'runes'>>(result: R, variants: ReadonlyMap<number, Variant>): R & { dracorunes: DracoruneMap } {
  const equipped = { ...result.equipped }, runes = { ...result.runes }, dracorunes: DracoruneMap = {}
  for (const slot of ALL_SLOTS) {
    const variant = variants.get(equipped[slot] ?? -1)
    if (!variant) continue
    equipped[slot] = variant.itemId
    dracorunes[slot] = { itemId: variant.itemId, rune: variant.rune }
    const chosen = runes[slot]
    if (chosen) {
      const source = (chosen.exotic ? variant.pro : variant.transcendence).get(keyOf(chosen))
      if (source) runes[slot] = { ...source, ...(chosen.exotic ? { exotic: true } : {}) }
      else delete runes[slot]
    } else if (variant.fixedRune) runes[slot] = variant.fixedRune
  }
  return { ...result, equipped, runes, dracorunes }
}

/** The other way round: what real builds wear, with every converted piece as
 * this catalog's copy of it, so the search can start from them. */
export function wearVariants(results: readonly DracoBuildResult[], variants: ReadonlyMap<number, Variant>): BuildResult['equipped'][] {
  const converted = new Set(results.flatMap(r => Object.values(r.dracorunes ?? {}).map(d => d.itemId)))
  const key = (itemId: number, rune: Dracorune, fixed?: ForgeRune) => `${itemId}|${JSON.stringify(rune)}|${fixed ? keyOf(fixed) : ''}`
  const ids = new Map<string, number>()
  if (converted.size) for (const [id, v] of variants) {
    const k = converted.has(v.itemId) ? key(v.itemId, v.rune, v.fixedRune) : null
    if (k && !ids.has(k)) ids.set(k, id)
  }
  return results.map(r => {
    const equipped = { ...r.equipped }
    for (const [slot, d] of Object.entries(r.dracorunes ?? {}) as [SlotId, DracoruneMap[string]][]) {
      const worn = r.runes[slot]
      const id = (worn && !worn.exotic ? ids.get(key(d.itemId, d.rune, worn)) : undefined) ?? ids.get(key(d.itemId, d.rune))
      if (id != null) equipped[slot] = id
    }
    return equipped
  })
}
