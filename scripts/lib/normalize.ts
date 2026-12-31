import { SPELL_ITEM_EFFECT_IDS } from '../../src/data/effectIds.ts'

export type AppEffect = {
  stat:       string
  min:        number
  max:        number
  effect_id?: number
  formatted?: string
}

export type AppCondition = {
  stat:     string   // English stat name (e.g. "Strength", "Chance")
  operator: string   // ">", "<", ">=", "<="
  value:    number
  /** Other ways to meet this condition: any one of them is enough. */
  or?:      AppCondition[]
}

export type AppItem = {
  ankama_id: number
  name: string
  level: number
  type: string
  slot: string
  effects: AppEffect[]
  /** Every one must hold, each through itself or one of its `or`. */
  conditions?: AppCondition[]
  set_id: number | null
  image_url: string | null
  description?: string
  ability?: string
  // Weapon combat stats (only present for weapon-slot items)
  ap_cost?: number
  crit_chance?: number
  crit_bonus?: number
  min_range?: number
  max_range?: number
  max_per_turn?: number
  legendary?: boolean
  /** `unequippable`: no player can wear it. `temporary`: only during a quest or an event. */
  restriction?: 'unequippable' | 'temporary'
  /** The only set whose pieces may be worn together with this one. */
  only_set?: number
  /** false: the game takes no magesmithy on this piece of gear. */
  enhanceable?: false
}

export type AppSet = {
  ankama_id: number
  name: string
  items: number[]
  bonuses: Record<number, AppEffect[]>
}

export type AppMount = {
  ankama_id: number
  name: string
  family: string
  image_url: string | null
}

export type RawEffect = {
  type?: { name?: string; id?: number; is_meta?: boolean }
  int_minimum?: number
  int_maximum?: number
  formatted?: string
}

type RawConditionNode = {
  is_operand: boolean
  relation?: string
  children?: RawConditionNode[]
  condition?: {
    operator?: string
    int_value?: number
    element?: { name?: string; id?: number }
  }
}

/** The condition tree as groups that must all hold, each met by any of its alternatives. */
function conditionGroups(node: RawConditionNode): AppCondition[][] {
  if (node.is_operand) {
    const c = node.condition
    if (!c || !c.element?.name || !c.operator) return []
    return [[{ stat: c.element.name, operator: c.operator, value: c.int_value ?? 0 }]]
  }
  const children = (node.children ?? []).map(conditionGroups).filter(groups => groups.length > 0)
  if (node.relation !== 'or' || !children.length) return children.flat()
  // "(A and B) or C" is "(A or C) and (B or C)".
  return children.reduce((all, groups) => all.flatMap(a => groups.map(b => [...a, ...b])))
}

function readConditions(node: RawConditionNode): AppCondition[] {
  return conditionGroups(node).map(([first, ...or]) => (or.length ? { ...first, or } : first))
}

export type RawItem = {
  ankama_id?: number
  name?: string
  level?: number
  type?: { name?: string }
  effects?: RawEffect[]
  conditions?: RawConditionNode | null
  parent_set?: { id?: number }
  image_urls?: { icon?: string; sd?: string }
  description?: string
  is_weapon?: boolean
  ap_cost?: number
  critical_hit_probability?: number
  critical_hit_bonus?: number
  range?: { min?: number; max?: number }
  max_cast_per_turn?: number
}

export type RawSet = {
  ankama_id?: number
  name?: string
  equipment_ids?: number[]
  effects?: Record<string, RawEffect[]>
}

export type RawMount = {
  ankama_id?: number
  name?: string
  family?: { name?: string }
  image_urls?: { icon?: string; sd?: string }
}

const SLOT_MAP: Record<string, string> = {
  Hat: 'hat', Helmet: 'hat',
  Cape: 'cape', Cloak: 'cape',
  Amulet: 'amulet',
  Ring: 'ring',
  Belt: 'belt',
  Boots: 'boots',
  Sword: 'weapon', Wand: 'weapon', Bow: 'weapon',
  Dagger: 'weapon', Staff: 'weapon', Hammer: 'weapon',
  Shovel: 'weapon', Axe: 'weapon', Scythe: 'weapon',
  Lance: 'weapon', 'Magic weapon': 'weapon', Pickaxe: 'weapon',
  Shield: 'shield',
  Pet: 'pet', Petsmount: 'pet',
  Dofus: 'dofus', Trophy: 'dofus',
  Prysmaradite: 'dofus',
  Mount: 'mount',
}

export function slotFromType(type: string): string {
  return SLOT_MAP[type] ?? 'other'
}

// effect type id 166: dofusdude never named this Ankama effect ("Max." with no
// real label), and its fields are reversed from every other effect — int_minimum
// holds the ANKAMA CHARACTERISTIC ID being capped (not a value), int_maximum holds
// the actual cap value. Verified against dofus3-main's characteristics.json
// (id -> keyword): 1=actionPoints, 19=range, 23=movementPoints, 26=maxSummonedCreaturesBoost.
// e.g. Cire Momore's Curse showed "+23 Max." / "+19 Max." / "+26 Max." (the raw
// characteristic ids, not real values) instead of "Range Max. 4" / "MP Max. 4" / "Summons Max. 4".
const MAX_CAP_EFFECT_ID = 166
const MAX_CAP_CHAR_NAMES: Record<number, string> = {
  1:  'AP Max.',
  19: 'Range Max.',
  23: 'MP Max.',
  26: 'Summons Max.',
}
// The passive "+X Air damage" bonus (effect 47) is the only one of the five the
// source spells like the weapon hit of the same name (effect 189).
const AIR_DAMAGE_EFFECT_ID = 47
const canonicalStat = (e: RawEffect) => (e.type?.id === AIR_DAMAGE_EFFECT_ID && e.type.name === 'Air damage' ? 'Air Damage' : e.type?.name ?? '')

function normalizeRawEffect(e: RawEffect): { stat: string; min: number; max: number; formatted?: string } {
  if (e.type?.id === MAX_CAP_EFFECT_ID) {
    const charId = e.int_minimum ?? 0
    return { stat: MAX_CAP_CHAR_NAMES[charId] ?? `Characteristic #${charId} Max.`, min: e.int_maximum ?? 0, max: 0 }
  }
  return {
    stat: canonicalStat(e),
    min: e.int_minimum ?? 0,
    max: e.int_maximum ?? 0,
    ...(SPELL_ITEM_EFFECT_IDS.has(e.type?.id ?? -1) && e.formatted ? { formatted: e.formatted } : {}),
  }
}

// Some item "ability" text (the is_meta effect's `formatted` field) embeds
// Ankama's rich-text reference markup verbatim, e.g.
// "{{spell,31858,1::Clarividencia de Meriana}}" (a clickable in-game link to
// a spell/effect popup) — our plain-text rendering has nowhere to resolve
// that link, so just keep the display name after "::" and drop the rest.
// Spell texts carry the same links plus inline tags (<b>, <color>, <sprite>).
export function cleanFormattedText(text: string): string {
  let clean = text
    .replace(/\{\{[^{}]*?::([^{}]*)\}\}/g, '$1')
    .replace(/\{\{([^{}]*)\}\}/g, '$1')
  // To a fixed point: removing one tag can join the pieces of another.
  for (let next = ''; next !== clean;) {
    next = clean
    clean = clean.replace(/<\/?(?:sprite|color|b|i|u|size)\b[^<>]*>/g, '')
  }
  return clean
}

// Item icons are mirrored into our own R2 bucket (scripts/upload-items.mjs)
// and served by the worker at /img/item/*, so the catalog doesn't depend on
// DofusDude's live CDN uptime. The filename (e.g. "6007-128.png") is the
// same for both, so we just rewrite the host.
function selfHostedItemImageUrl(url: string | undefined): string | null {
  const filename = url?.match(/\/([^/]+-(?:64|128)\.png)$/)?.[1]
  return filename ? `/img/item/${filename}` : (url ?? null)
}

// Equip criteria DofusDude leaves out of its condition tree, with the text the
// 3.8 client shows for each (ItemCriterionFactory):
//   BI "Unequippable item", PN tied to one character's name, PX staff accounts;
//   Qa/Qo quest or objective in progress, Pm map, SG/Sd month/day.
// The others a player can meet for good (alignment, class, sex, job, guild,
// finished quest, server, subscription...), so they do not restrict the item.
const NEVER_MET = /^(?:BI|(?:PN|PX)[^!])/
const MET_FOR_A_WHILE = /^(?:Qa|Qo|Pm|SG|Sd)[^!]/

/** Whether a criteria text ("A&(B|C)") can hold when every criterion `off` matches is false. */
function canHold(criterions: string, off: (criterion: string) => boolean): boolean {
  const tokens = criterions.match(/[&|()]|[^&|()]+/g) ?? []
  let at = 0
  const one = (): boolean => {
    if (tokens[at] !== '(') return !off(tokens[at++] ?? '')
    at++
    const inside = any()
    at++
    return inside
  }
  const all = (): boolean => {
    let ok = one()
    while (tokens[at] === '&') { at++; ok = one() && ok }
    return ok
  }
  const any = (): boolean => {
    let ok = all()
    while (tokens[at] === '|') { at++; ok = all() || ok }
    return ok
  }
  return any()
}

export function readCriterions(criterions: string): Pick<AppItem, 'restriction' | 'only_set'> {
  if (!criterions) return {}
  const onlySet = /^OS=(\d+)$/.exec(criterions)
  if (onlySet) return { only_set: Number(onlySet[1]) }
  if (!canHold(criterions, c => NEVER_MET.test(c))) return { restriction: 'unequippable' }
  if (!canHold(criterions, c => NEVER_MET.test(c) || MET_FOR_A_WHILE.test(c))) return { restriction: 'temporary' }
  return {}
}

// DofusDude doesn't expose item rarity at all (verified against its live API
// 2026-10-24 — no `rarity`/`item_subtype` field on equipment, only on recipe
// resource entries). DofusDB.fr does, as a plain `isLegendary` boolean keyed
// by the same Ankama item id, so fetch-data.ts builds that id set separately
// and passes it in here.
export function normalizeItem(raw: RawItem, legendaryIds?: Set<number>, criterions?: Map<number, string>, fixedIds?: Set<number>): AppItem {
  const abilityEffect = raw.effects?.find(e => e.type?.is_meta && e.formatted)
  const item: AppItem = {
    ankama_id: raw.ankama_id ?? 0,
    name:      raw.name ?? '',
    level:     raw.level ?? 1,
    type:      raw.type?.name ?? '',
    slot:      raw.is_weapon ? 'weapon' : slotFromType(raw.type?.name ?? ''),
    effects:   (raw.effects ?? []).map(e => ({
      ...normalizeRawEffect(e),
      effect_id: e.type?.id,
    })),
    set_id:    raw.parent_set?.id ?? null,
    image_url: selfHostedItemImageUrl(raw.image_urls?.sd ?? raw.image_urls?.icon),
  }
  if (raw.description) item.description = raw.description
  if (abilityEffect?.formatted) item.ability = cleanFormattedText(abilityEffect.formatted)
  if (legendaryIds?.has(item.ankama_id)) item.legendary = true
  if (raw.conditions) {
    const conds = readConditions(raw.conditions)
    if (conds.length > 0) item.conditions = conds
  }
  Object.assign(item, readCriterions(criterions?.get(item.ankama_id) ?? ''))
  if (fixedIds?.has(item.ankama_id)) item.enhanceable = false
  if (raw.is_weapon) {
    item.ap_cost     = raw.ap_cost                   ?? 0
    item.crit_chance = raw.critical_hit_probability  ?? 0
    item.crit_bonus  = raw.critical_hit_bonus         ?? 0
    item.min_range   = raw.range?.min                ?? 0
    item.max_range   = raw.range?.max                ?? 0
    item.max_per_turn = raw.max_cast_per_turn         ?? 0
  }
  return item
}

export function normalizeSet(raw: RawSet): AppSet {
  const bonuses: Record<number, AppEffect[]> = {}
  for (const [key, effects] of Object.entries(raw.effects ?? {})) {
    const pieces = Number(key)
    if (!Number.isNaN(pieces) && Array.isArray(effects)) {
      bonuses[pieces] = effects.map(normalizeRawEffect)
    }
  }
  return {
    ankama_id: raw.ankama_id ?? 0,
    name:      raw.name ?? '',
    items:     raw.equipment_ids ?? [],
    bonuses,
  }
}

export function normalizeMount(raw: RawMount): AppMount {
  return {
    ankama_id: raw.ankama_id ?? 0,
    name:      raw.name ?? '',
    family:    raw.family?.name ?? '',
    image_url: raw.image_urls?.sd ?? raw.image_urls?.icon ?? null,
  }
}
