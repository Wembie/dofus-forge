/**
 * ETL: dofusdude/dofus3-main GitHub releases -> per-class spell JSON + images
 *
 * Usage: pnpm fetch-spells [--force]
 *
 * Data source: https://github.com/dofusdude/dofus3-main/releases
 * Files used:
 *   breeds.json          — breed (class) definitions + spell ID lists
 *   spells.json          — spell metadata (nameId, iconId, spellLevels IDs)
 *   spell_levels.json    — per-grade stats (AP cost, range, effects)
 *   spell_variants.json  — pairs of [normalSpellId, variantSpellId] per breed
 *   spell_states.json    — combat state id -> nameId (resolves `*e<id>`/`*E<id>` condition labels)
 *   spell_images_48.tar.gz — 48px spell icon PNGs (sort_{iconId}-48.png)
 *   {lang}.json          — string ID -> translated text
 *
 * effectElement mapping (verified 2026-08-05 from effects.json descriptions):
 *   0=neutral, 1=earth, 2=fire, 3=water, 4=air
 *
 * Output: public/data/{lang}/spells/{classSlug}.json
 *         public/data/spells/img/sort_{iconId}-48.png  (extracted from tar)
 */

import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { checkedVersion } from './lib/safety.ts'
import { createGunzip } from 'node:zlib'
import { bellaphoneRules } from './lib/bellaphone.ts'
import { ULTIMATES } from '../tools/beta/bellaphone.ts'
import { pathToFileURL } from 'node:url'
import { GAME_CLASSES } from '../src/data/classes.generated.ts'
import { CLASS_SCHEMA, gameClasses, renderClasses } from './lib/classes.ts'
import { cleanFormattedText } from './lib/normalize.ts'
import { writeSpellGrants } from './build-spell-grants.ts'

const LANGS    = ['en', 'es', 'fr', 'pt'] as const
const BETA = process.argv.includes('--beta')
const DATA_DIR = BETA ? join(process.cwd(), 'tools', 'beta', 'data') : join(process.cwd(), 'public', 'data')
const FORCE    = process.argv.includes('--force')

const ELEMENT_OF: Record<number, AppSpellElement> = {
  0: 'neutral',
  1: 'earth',
  2: 'fire',
  3: 'water',
  4: 'air',
}


export type AppSpellElement = 'earth' | 'fire' | 'water' | 'air' | 'neutral' | 'mixed'

export type AppSpellEffectKind =
  | 'damage' | 'steal' | 'poison' | 'push'
  | 'ap' | 'ap_gain'
  | 'mp' | 'mp_gain'
  | 'erosion' | 'heal_mod' | 'spell_buff'

/**
 * A mutually-exclusive alternative branch of an effect, read from the raw targetMask's
 * criterion tokens (lowercase = branch inactive, uppercase = branch active — same convention
 * for all three): `pb`/`PB` (shielded target), `v<N>`/`V<N>` (target below N% HP, the literal
 * threshold is the number itself, not a lookup), and `*e<id>`/`*E<id>` (a named combat state —
 * `id` resolves via `spell_states.json`'s id → nameId → the per-language string table, same
 * table every other spell name/description already resolves through).
 */
export type AppSpellCondition =
  | { kind: 'shield' }
  | { kind: 'low_target_hp'; threshold: number }
  | { kind: 'state'; id: number; label: string }

export type AppSpellEffect = {
  element:    Exclude<AppSpellElement, 'mixed'>
  min:        number
  max:        number
  kind:       AppSpellEffectKind
  condition?: AppSpellCondition
  /** Hits this many turns after the cast (e.g. Persecuting Arrow's second hit), not with it. */
  delayed?:   number
  /** Shown in the game's tooltip only: the damage really comes from a sub-spell, a zone or a
   * later trigger (a splash on other cells, a return hit), never as one more hit of this line. */
  display?:   true
  /** One random outcome among the spell's others (% as the game draws it, e.g. Topkaj). */
  chance?:    number
  /** The line repeats this many times on the same target in one cast (absent = once). */
  hits?:       number
  /** Dealt in the caster's best (or worst) element; `element` is then only a placeholder. */
  best?:       'best' | 'worst'
  spellId?:    number
  stack?:      number
  /** Most charges a spell_buff reaches, when the game says so. */
  maxStack?:   number
  turns?:      number
  deathReset?: boolean
}

export type AppSpellLevel = {
  grade:       number
  /** Character level this grade is learnt at. */
  minLevel:    number
  ap:          number
  minRange:    number
  maxRange:    number   // 0 = melee
  /** False when the caster's Range bonus does not extend the spell. */
  rangeModifiable: boolean
  maxPerTurn:  number   // 0 = unlimited
  critChance:  number   // %
  effects:     AppSpellEffect[]
  critEffects?: AppSpellEffect[]  // crit hit effects (absent = same as normal or no crit)
  buffs?:      string[]
}

export type AppSpell = {
  id:          number
  name:        string
  element:     AppSpellElement
  is_variant:  boolean
  image_url:   string | null
  levels:      AppSpellLevel[]
  description?: string
}

// Script-internal types (not exported to spellLoaders.ts)
type RawBuff = { effectId: number; min: number; max: number; turns: number; elemental?: true }
type TrapRef = { spellId: number; grade: number; glyph: boolean }
export type AppSpellLevelInternal = AppSpellLevel & { _rawBuffs?: RawBuff[]; _trapRef?: TrapRef; _healElements?: AppSpellElement[] }

export type ClassSpells = {
  classSlug: string
  spells:    AppSpell[]
}

function parseRefs(raw: unknown): Map<number, Record<string, unknown>> {
  const result = new Map<number, Record<string, unknown>>()
  const refs = ((raw as Record<string, unknown>)?.references as Record<string, unknown>)?.RefIds as unknown[]
  if (!Array.isArray(refs)) return result
  for (const ref of refs) {
    const data = (ref as Record<string, unknown>)?.data as Record<string, unknown> | undefined
    if (data?.id != null) result.set(Number(data.id), data)
  }
  return result
}

async function download(url: string): Promise<unknown> {
  process.stdout.write(`  ↓ ${url.split('/').pop()} ... `)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed: ${url} → ${res.status}`)
  const data = await res.json()
  console.log('ok')
  return data
}

async function downloadBuffer(url: string): Promise<Buffer> {
  process.stdout.write(`  ↓ ${url.split('/').pop()} ... `)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed: ${url} → ${res.status}`)
  const data = Buffer.from(await res.arrayBuffer())
  console.log(`ok (${(data.length / 1024 / 1024).toFixed(1)}MB)`)
  return data
}

function t(entries: Record<string, string>, id: number | null | undefined): string {
  if (id == null) return ''
  return entries[String(id)] ?? ''
}

// A spell that only heals is filed under the element it heals in.
export function dominantElement({ effects, _healElements }: AppSpellLevelInternal): AppSpellElement {
  const deals = effects.some(e => DAMAGE_KINDS.has(e.kind))
  const elems = new Set(deals ? effects.map(e => e.element).filter(e => e !== 'neutral') : _healElements)
  if (elems.size === 0) return 'neutral'
  if (elems.size > 1)  return 'mixed'
  return [...elems][0]
}

// actionId constants (verified from dofus3-main Unity data, 2026-08-09; the raw
// JSON field itself was renamed from `effectId` to `actionId` as of game version
// 3.7.1.0 — same numeric ids, confirmed against effects.json's own `id` field,
// which was NOT renamed, so every id below is still correct as-is):
//   5    = push (diceNum = cells)
//   128  = steal/modify AP (diceNum = amount)
//   141  = steal/modify MP (diceNum = amount)
//   96-100 = elemental damage (elem=3,1,4,2,0 → water,earth,air,fire,neutral)
//   91-95  = elemental steal/lifesteal (same elem pattern)
//   1013,1016 = air / earth damage weighted by the caster's remaining MP
//   2822 = best-element damage (effectElement=-1, diceNum/diceSide = base dmg)
//   2828 = best-element steal, same layout
//   2832 = worst-element damage (effectElement=-1, diceNum/diceSide = base dmg)
//   Every other effect with an effectElement is NOT a hit, and only keeps the game's own
//   label: heals (108, 1109, 2998-3000), characteristic and resistance removals (152-157,
//   215-219) and damage worth a % of someone's HP (89, 279, 1092, 1118), which no
//   characteristic scales.
const PUSH_ID   = 5
// AP: 84=steal from enemy, 111=gain for caster
const AP_STEAL_IDS = new Set([84])
const AP_GAIN_IDS  = new Set([111])
// MP: 77/127/169=steal from enemy, 128=gain for caster
const MP_STEAL_IDS = new Set([77, 127, 169])
const MP_GAIN_IDS  = new Set([128])
// Best/worst element lines (effectElement=-1): the caster's stats decide the element
const OMNI_DMG_IDS = new Map<number, Pick<AppSpellEffect, 'best' | 'kind'>>([
  [2822, { best: 'best', kind: 'damage' }],
  [2828, { best: 'best', kind: 'steal' }],
  [2832, { best: 'worst', kind: 'damage' }],
])
const ELEMENT_DMG_IDS = new Set([91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 1013, 1016])
const HEAL_ELEMENT = new Map<number, AppSpellElement>([[108, 'fire'], [2998, 'water'], [2999, 'air'], [3000, 'earth']])
const DAMAGE_KINDS = new Set<AppSpellEffectKind>(['damage', 'steal', 'poison'])
// Elemental steal/lifesteal effectIds (same element pattern as 96-100 damage effectIds)
const STEAL_IDS = new Set([91, 92, 93, 94, 95])
// Special effect IDs
const EROSION_ID    = 776   // "#1~#2% Erosion" (incurable damage %)
const HEAL_MOD_ID   = 1159  // "Heals received x#1%"
const SPELL_BUFF_ID = 293   // "#1: +#3 base damage" stacking spell buff
// Trap/glyph placement — the visible spell (e.g. "Miry Trap") has NO damage effects of
// its own. diceNum = the id of a completely separate, hidden trigger spell (e.g. "Piège")
// that fires when the trap activates; diceSide = which grade of that trigger spell to use.
// Resolved to real damage in a second pass below, once every spell's levels are built.
const TRAP_PLACEMENT_ID = 400
// Glyphs work the same way, but hit whoever stands in them at the start (401) or the end
// (402) of their turn, never with the cast.
const GLYPH_PLACEMENT_IDS = new Set([401, 402])
// Internal counter/trigger — no display value (3793 = internal counter, silently ignored)
const COUNTER_IDS = new Set([3793])
void COUNTER_IDS

// All effectIds already handled by specific extraction logic — skip from generic buff pass
const SKIP_BUFF_IDS = new Set([
  5,                           // push
  84, 111,                     // AP steal/gain
  77, 127, 128, 169,           // MP steal/gain
  91, 92, 93, 94, 95,          // elemental steal (also caught by effectElement check)
  96, 97, 98, 99, 100,         // elemental damage (also caught by effectElement check)
  118, 119, 123, 126,          // lifesteal % modifiers — not damage values
  293,                         // spell_buff (stacking charge buff)
  776,                         // erosion
  1159,                        // heal_mod
  2822, 2828, 2832,            // omni damage
  3793,                        // internal counter
])

/** `twin`: the roll of the same line on a critical hit (or on a normal one, for a critical). */
type RawEffect = { effect: AppSpellEffect; mask: string; twin: string }

// Raw effect m_flags bit set on lines the client only displays (forClientOnly).
const CLIENT_ONLY_FLAG = 16
// Spell level m_flags bit set when the caster's Range extends the spell. Every spell that
// an item makes "modifiable range" (effect 204) lacks it.
const RANGE_MODIFIABLE_FLAG = 64

/** When and how a damage line lands, as the raw effect says: delayed, display-only, random. */
function landing(e: Record<string, unknown>): Pick<AppSpellEffect, 'delayed' | 'display' | 'chance'> {
  const delay  = Number(e.delay ?? 0)
  const random = Number(e.random ?? 0)
  return {
    ...(delay > 0 ? { delayed: delay } : {}),
    // A hit that lasts turns is a state's reaction (Chakra Concentration), not the cast's.
    ...(Number(e.m_flags ?? 0) & CLIENT_ONLY_FLAG || Number(e.duration ?? 0) > 0 ? { display: true as const } : {}),
    ...(random > 0 ? { chance: random } : {}),
  }
}

// Deduplicate effects that are mutually exclusive alternatives (each fires on one of
// several state conditions *e<id>/*E<id>). Keeps first representative per (element,min,max,kind)
// and twin, so the normal and critical lists drop the same lines and stay side by side.
function deduplicateConditional(items: RawEffect[]): AppSpellEffect[] {
  const keepIdx = new Set<number>(items.map((_, i) => i))
  const groups = new Map<string, number[]>()
  for (let i = 0; i < items.length; i++) {
    const e = items[i].effect
    const key = `${e.element}|${e.best ?? ''}|${e.min}|${e.max}|${e.kind}|${e.hits ?? 1}|${items[i].twin}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(i)
  }
  for (const [, indices] of groups) {
    if (indices.length <= 1) continue
    // Only deduplicate when ALL duplicates have explicit state conditions (*e or *E in mask)
    // — those are mutually exclusive, only one fires per cast. Multi-hits with no state
    // conditions (different AoE zones) are NOT deduplicated.
    const allStateConditional = indices.every(i => /\*[eE]\d/.test(items[i].mask))
    if (allStateConditional) {
      for (let j = 1; j < indices.length; j++) keepIdx.delete(indices[j])
    }
  }
  return items.filter((_, i) => keepIdx.has(i)).map(r => r.effect)
}

/**
 * Counts lines repeated on the very same target, cell and moment as one line hitting N
 * times (Cataract, Boomerang Daggers). Repeats that differ in mask, zone or trigger are
 * alternatives or areas and stay apart; display-only copies are never another hit.
 */
function mergeRepeatedHits(rawEffects: Record<string, unknown>[]): { raw: Record<string, unknown>; hits: number }[] {
  const merged = new Map<unknown, { raw: Record<string, unknown>; hits: number }>()
  for (const e of rawEffects) {
    const repeats = !(Number(e.m_flags ?? 0) & CLIENT_ONLY_FLAG) && !(Number(e.random ?? 0) > 0)
    const key = repeats
      ? JSON.stringify([e.actionId, e.diceNum, e.diceSide, e.targetMask, e.triggers, e.effectTriggerDuration, e.delay, e.zoneDescr])
      : e
    const held = merged.get(key)
    if (held) held.hits++
    else merged.set(key, { raw: e, hits: 1 })
  }
  return [...merged.values()]
}

function extractDamageEffects(rawEffects: Record<string, unknown>[], twinEffects: Record<string, unknown>[]): AppSpellEffect[] {
  const items: RawEffect[] = []
  const lines = mergeRepeatedHits(rawEffects)
  const twins = mergeRepeatedHits(twinEffects)
  const place = ({ raw: e }: { raw: Record<string, unknown> }) =>
    JSON.stringify([e.actionId, e.targetMask, e.triggers, e.effectTriggerDuration, e.delay, e.zoneDescr, Number(e.m_flags ?? 0) & CLIENT_ONLY_FLAG])
  const twinOf = (line: (typeof lines)[number]): string => {
    const key = place(line)
    const twin = twins.filter(l => place(l) === key)[lines.filter(l => place(l) === key).indexOf(line)]?.raw
    return twin ? `${twin.diceNum}-${twin.diceSide}` : ''
  }

  for (const line of lines) {
    const { raw: e, hits } = line
    const el   = Number(e.effectElement)
    const eid  = Number(e.actionId)
    const mask = String(e.targetMask ?? '')
    if (el >= 0 && el <= 4 && ELEMENT_DMG_IDS.has(eid)) {
      const triggerTurns = Number(e.effectTriggerDuration)
      const isDoT = !STEAL_IDS.has(eid) && triggerTurns > 0
      items.push({
        effect: {
          element: ELEMENT_OF[el] as Exclude<AppSpellElement, 'mixed'>,
          min:     Number(e.diceNum),
          max:     Number(e.diceSide),
          kind:    STEAL_IDS.has(eid) ? 'steal' : (isDoT ? 'poison' : 'damage'),
          ...(isDoT ? { turns: triggerTurns } : {}),
          ...landing(e),
          ...(hits > 1 ? { hits } : {}),
        },
        mask,
        twin: twinOf(line),
      })
    }
  }

  for (const line of lines) {
    const { raw: e, hits } = line
    const omni = OMNI_DMG_IDS.get(Number(e.actionId))
    const min  = Number(e.diceNum)
    if (!omni || min <= 0) continue
    const triggerTurns = Number(e.effectTriggerDuration)
    items.push({
      effect: {
        element: 'neutral', min, max: Number(e.diceSide), ...omni,
        ...(triggerTurns > 0 ? { kind: 'poison' as const, turns: triggerTurns } : {}),
        ...landing(e),
        ...(hits > 1 ? { hits } : {}),
      },
      mask: String(e.targetMask ?? ''),
      twin: twinOf(line),
    })
  }

  // One split per condition: Cerberus deals something else in each of three states.
  const branches: AppSpellEffect[] = []
  let base = items
  for (let split = detectConditionSplit(base); split; split = detectConditionSplit(base)) {
    const { condition } = split
    branches.push(...deduplicateConditional(split.trueItems).map(e => ({ ...e, condition })))
    base = split.falseItems
  }
  return [...deduplicateConditional(base), ...branches]
}

/**
 * Finds the one criterion (if any) that genuinely splits `items` into a "branch inactive" and
 * a "branch active" set with DIFFERENT effect values — i.e. the spell deals one thing normally
 * and something else under a condition, never both at once (see `AppSpellCondition`). Only
 * three criterion shapes are known to exist in the raw data; checked in this fixed order since
 * no spell has been found combining more than one. A pair with identical values on both
 * branches is intentionally left alone here — `deduplicateConditional` already collapses an
 * exact duplicate, and a state id with no real value difference isn't worth surfacing as a
 * labeled "condition" in the UI.
 */
function detectConditionSplit(items: RawEffect[]): { trueItems: RawEffect[]; falseItems: RawEffect[]; condition: AppSpellCondition } | null {
  // Shield (PB = "Protection Bouclier")
  const hasShield   = items.some(r => /\bPB\b/.test(r.mask))
  const hasNoShield = items.some(r => /\bpb\b/.test(r.mask))
  if (hasShield && hasNoShield) {
    return {
      trueItems:  items.filter(r =>  /\bPB\b/.test(r.mask)),
      falseItems: items.filter(r => !/\bPB\b/.test(r.mask)),
      condition:  { kind: 'shield' },
    }
  }

  // Target HP threshold (v<N> = below N% HP is false, V<N> = below N% HP is true — the
  // threshold N is the literal number in the token, not a ref to any table).
  for (const r of items) {
    const m = /\bV(\d+)\b/.exec(r.mask)
    if (!m) continue
    const threshold = Number(m[1])
    const trueRe  = new RegExp(`\\bV${threshold}\\b`)
    const falseRe = new RegExp(`\\bv${threshold}\\b`)
    if (items.some(x => trueRe.test(x.mask)) && items.some(x => falseRe.test(x.mask))) {
      return {
        trueItems:  items.filter(x => trueRe.test(x.mask)),
        falseItems: items.filter(x => !trueRe.test(x.mask)),
        condition:  { kind: 'low_target_hp', threshold },
      }
    }
  }

  // Named combat state (*e<id> = state inactive, *E<id> = state active). `id` is resolved to
  // a real label (e.g. "Tactic A", "Armed") from spell_states.json in the per-language pass
  // below — effects here only carry the numeric id.
  for (const r of items) {
    const m = /\*[eE](\d+)\b/.exec(r.mask)
    if (!m) continue
    const id = Number(m[1])
    const trueRe  = new RegExp(`\\*E${id}\\b`)
    const falseRe = new RegExp(`\\*e${id}\\b`)
    const trueItems  = items.filter(x => trueRe.test(x.mask))
    const falseItems = items.filter(x => !trueRe.test(x.mask) && falseRe.test(x.mask))
    if (trueItems.length === 0 || falseItems.length === 0) continue
    const sameValues = (a: RawEffect[], b: RawEffect[]) => {
      const key = (x: RawEffect) => `${x.effect.element}|${x.effect.best ?? ''}|${x.effect.kind}|${x.effect.min}|${x.effect.max}|${x.effect.hits ?? 1}`
      const as = new Set(a.map(key)), bs = new Set(b.map(key))
      return as.size === bs.size && [...as].every(k => bs.has(k))
    }
    if (sameValues(trueItems, falseItems)) continue
    return {
      trueItems,
      // Items with neither *e<id> nor *E<id> at all are not part of this split — leave them in
      // the base branch so an unrelated third effect on the same level isn't dropped.
      falseItems: items.filter(x => !trueRe.test(x.mask)),
      condition:  { kind: 'state', id, label: '' }, // label resolved per-language below
    }
  }

  return null
}

/** The most charges a spell's own text allows ("stackable 2 times"), read in English. */
export function stackLimit(description: string): number | undefined {
  const m = /stackable (\d+) times/i.exec(description)
  return m ? Number(m[1]) : undefined
}

export function buildLevels(raw: Record<string, unknown>, textStackLimit?: number): AppSpellLevelInternal {
  const rawEffects    = ((raw.effects        as Record<string, unknown>)?.Array ?? []) as Record<string, unknown>[]
  const rawCritEffs   = ((raw.criticalEffect as Record<string, unknown>)?.Array ?? []) as Record<string, unknown>[]

  const effects     = extractDamageEffects(rawEffects, rawCritEffs)
  // criticalEffect contains the COMPLETE crit-hit damage set (not additive bonus).
  // If empty, no crit display. extractDamageEffects filters to damage-only effects.
  const critEffects = extractDamageEffects(rawCritEffs, rawEffects)

  // Push effects (actionId=5, normal effects only)
  for (const e of rawEffects) {
    if (Number(e.actionId) === PUSH_ID) {
      const cells = Number(e.diceNum)
      if (cells > 0 && cells <= 20) {
        effects.push({ element: 'neutral', min: cells, max: cells, kind: 'push' })
        break
      }
    }
  }

  // AP/MP effects (steal vs gain distinguished by actionId)
  const seenAPSteal = new Set<number>(), seenAPGain = new Set<number>()
  const seenMPSteal = new Set<number>(), seenMPGain = new Set<number>()
  for (const e of rawEffects) {
    const eid = Number(e.actionId)
    const amt = Number(e.diceNum)
    if (AP_STEAL_IDS.has(eid) && amt > 0 && amt <= 20 && !seenAPSteal.has(amt)) {
      effects.push({ element: 'neutral', min: amt, max: amt, kind: 'ap' })
      seenAPSteal.add(amt)
    }
    if (AP_GAIN_IDS.has(eid) && amt > 0 && amt <= 20 && !seenAPGain.has(amt)) {
      effects.push({ element: 'neutral', min: amt, max: amt, kind: 'ap_gain' })
      seenAPGain.add(amt)
    }
    if (MP_STEAL_IDS.has(eid) && amt > 0 && amt <= 20 && !seenMPSteal.has(amt)) {
      effects.push({ element: 'neutral', min: amt, max: amt, kind: 'mp' })
      seenMPSteal.add(amt)
    }
    if (MP_GAIN_IDS.has(eid) && amt > 0 && amt <= 20 && !seenMPGain.has(amt)) {
      effects.push({ element: 'neutral', min: amt, max: amt, kind: 'mp_gain' })
      seenMPGain.add(amt)
    }
  }

  // Erosion (% incurable damage)
  for (const e of rawEffects) {
    if (Number(e.actionId) === EROSION_ID) {
      const pct   = Number(e.diceNum)
      const turns = Number(e.duration)
      if (pct > 0) effects.push({ element: 'neutral', min: pct, max: 0, kind: 'erosion', turns })
    }
  }

  // Heal modifier (heals received x%)
  for (const e of rawEffects) {
    if (Number(e.actionId) === HEAL_MOD_ID) {
      const pct = Number(e.diceNum)
      if (pct > 0) effects.push({ element: 'neutral', min: pct, max: 0, kind: 'heal_mod' })
    }
  }

  // Spell stacking buff (e.g. "Flecha Castigadora: +24 base dmg - 1t(on cast 1)")
  for (const e of rawEffects) {
    if (Number(e.actionId) === SPELL_BUFF_ID) {
      const spellId    = Number(e.diceNum)
      const buffAmount = Number(e.value)
      const stack      = Number(e.delay)
      const turns      = Number(e.duration)
      const deathReset = Number(e.dispellable) === 2
      // The raw field says 1 on spells whose text stacks more, so only a higher value counts.
      const rawStack   = Number(raw.maxStack ?? 0)
      const maxStack   = textStackLimit ?? (rawStack > 1 ? rawStack : undefined)
      if (spellId > 0 && buffAmount > 0) {
        effects.push({ element: 'neutral', min: buffAmount, max: 0, kind: 'spell_buff', spellId, stack, ...(maxStack ? { maxStack } : {}), turns, deathReset })
      }
    }
  }

  // Trap/glyph placement (see TRAP_PLACEMENT_ID comment above) — stash the reference,
  // resolved once every spell's levels have been built (see the pass right after
  // levelsBySpell is populated). Left in SKIP_BUFF_IDS's absence on purpose: it also
  // flows through the generic raw-buff pass below, keeping the "Places a trap" badge
  // alongside the real damage this adds.
  let trapRef: TrapRef | undefined
  for (const e of rawEffects) {
    const glyph = GLYPH_PLACEMENT_IDS.has(Number(e.actionId))
    if (Number(e.actionId) === TRAP_PLACEMENT_ID || glyph) {
      // A glyph that needs a state is a branch of the spell, not what it always places.
      if (glyph && /[eE]\d/.test(String(e.targetMask ?? ''))) continue
      const spellId = Number(e.diceNum)
      const grade   = Number(e.diceSide)
      if (spellId > 0 && grade > 0) trapRef = { spellId, grade, glyph }
      break
    }
  }

  // Collect unhandled effects as raw buffs for per-lang label rendering
  const rawBuffs: RawBuff[] = []
  for (const e of rawEffects) {
    const eid = Number(e.actionId)
    if (SKIP_BUFF_IDS.has(eid)) continue
    if (ELEMENT_DMG_IDS.has(eid)) continue
    const el = Number(e.effectElement)
    const elemental = el >= 0 && el <= 4
    const min   = Number(e.diceNum)
    const max   = Number(e.diceSide)
    const turns = Number(e.duration)
    if (min === 0 && max === 0) continue  // empty — no display value
    rawBuffs.push({ effectId: eid, min, max, turns, ...(elemental ? { elemental } : {}) })
  }

  const healElements = rawEffects.flatMap(e => HEAL_ELEMENT.get(Number(e.actionId)) ?? [])

  const level: AppSpellLevelInternal = {
    grade:      Number(raw.grade),
    minLevel:   Number(raw.minPlayerLevel) || 1,
    ap:         Number(raw.apCost),
    minRange:   Number(raw.minRange) || 0,
    maxRange:   Number(raw.range)    || 0,
    rangeModifiable: (Number(raw.m_flags ?? 0) & RANGE_MODIFIABLE_FLAG) !== 0,
    maxPerTurn: Number(raw.maxCastPerTurn) || 0,
    critChance: Number(raw.criticalHitProbability) || 0,
    effects,
    ...(trapRef ? { _trapRef: trapRef } : {}),
    ...(rawBuffs.length ? { _rawBuffs: rawBuffs } : {}),
    ...(healElements.length ? { _healElements: healElements } : {}),
  }
  if (critEffects.length > 0) level.critEffects = critEffects
  return level
}

/**
 * Resolves trap/glyph placement spells (see TRAP_PLACEMENT_ID) once every spell's levels
 * exist — merges the hidden trigger spell's damage/steal/poison/etc. effects into the
 * visible placement spell, so e.g. "Miry Trap" shows the water damage its "Piège" trigger
 * spell actually deals instead of just a "Places a trap" badge.
 */
export function resolvePlacements(levelsBySpell: Map<number, AppSpellLevelInternal[]>): number {
  let resolved = 0
  for (const [placementSpellId, grds] of levelsBySpell.entries()) {
    for (const lvl of grds) {
      const ref = lvl._trapRef
      if (!ref) continue
      const trapLvl = levelsBySpell.get(ref.spellId)?.find(l => l.grade === ref.grade)
      if (trapLvl) {
        // A trap's own charge buff (spell_buff) references the hidden trigger spell's
        // id, not the visible placement spell's — remap so SpellCard's "self-charge"
        // detection (spellId === spell.id) recognizes it as belonging to this spell.
        // A glyph hits at a turn start or end, so its lines land after the cast.
        const remap = (e: AppSpellEffect): AppSpellEffect =>
          e.kind === 'spell_buff' && e.spellId === ref.spellId ? { ...e, spellId: placementSpellId }
            : ref.glyph && DAMAGE_KINDS.has(e.kind) && !e.delayed ? { ...e, delayed: 1 }
              : e
        lvl.effects = [...lvl.effects, ...trapLvl.effects.map(remap)]
        if (trapLvl.critEffects?.length) {
          lvl.critEffects = [...(lvl.critEffects ?? []), ...trapLvl.critEffects.map(remap)]
        }
        const labels = trapLvl._rawBuffs?.filter(b => b.elemental) ?? []
        if (labels.length) lvl._rawBuffs = [...(lvl._rawBuffs ?? []), ...labels]
        resolved++
      }
      delete lvl._trapRef
    }
  }
  return resolved
}

// Decompress gzip buffer using Node's built-in zlib
async function gunzipBuffer(compressed: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const gunzip = createGunzip()
    const chunks: Buffer[] = []
    gunzip.on('data', (chunk: Buffer) => chunks.push(chunk))
    gunzip.on('end', () => resolve(Buffer.concat(chunks)))
    gunzip.on('error', reject)
    gunzip.end(compressed)
  })
}

// Extract specific files from a tar buffer
// Returns Map<basename, content>
function extractFromTar(tar: Buffer, filter: (name: string) => boolean): Map<string, Buffer> {
  const files = new Map<string, Buffer>()
  let offset = 0

  while (offset + 512 <= tar.length) {
    // Check for end-of-archive (two zero blocks)
    let allZero = true
    for (let i = offset; i < offset + 512; i++) {
      if (tar[i] !== 0) { allZero = false; break }
    }
    if (allZero) break

    // Parse header
    const nameBytes  = tar.slice(offset, offset + 100)
    const prefixBytes = tar.slice(offset + 345, offset + 500)
    const sizeStr    = tar.slice(offset + 124, offset + 136).toString('ascii').replace(/\0.*/, '').trim()
    const typeFlag   = String.fromCharCode(tar[offset + 156])

    const name   = nameBytes.toString('utf8').replace(/\0.*/, '')
    const prefix = prefixBytes.toString('utf8').replace(/\0.*/, '')
    const fullName = prefix ? `${prefix}/${name}` : name
    const size   = parseInt(sizeStr, 8) || 0

    offset += 512

    if (typeFlag !== '5' && fullName && filter(fullName)) {
      files.set(fullName, tar.slice(offset, offset + size))
    }

    offset += Math.ceil(size / 512) * 512
  }

  return files
}

async function extractSpellImages(tarGzUrl: string, neededIconIds: Set<number>, outDir: string) {
  console.log(`Downloading spell images for ${neededIconIds.size} spells...`)
  const compressed = await downloadBuffer(tarGzUrl)
  console.log('  Decompressing...')
  const tar = await gunzipBuffer(compressed)
  console.log(`  Parsing tar (${(tar.length / 1024 / 1024).toFixed(1)}MB uncompressed)...`)

  const files = extractFromTar(tar, (name) => {
    const match = name.match(/sort_(\d+)-48\.png$/)
    if (!match) return false
    return neededIconIds.has(Number(match[1]))
  })

  mkdirSync(outDir, { recursive: true })
  let written = 0
  for (const [fullPath, content] of files) {
    const basename = fullPath.split('/').pop()!
    writeFileSync(join(outDir, basename), content)
    written++
  }
  console.log(`  Extracted ${written}/${neededIconIds.size} spell images.`)
}

/** Resolves `condition: {kind:'state', id, label: ''}` placeholders to the state's real,
 * per-language name (e.g. "Tactic A"). Falls back to `#<id>` on a missing/unnamed state
 * rather than silently rendering a blank label. */
function resolveStateLabels(
  level: AppSpellLevel,
  entries: Record<string, string>,
  stateNameIdMap: Map<number, number>,
): AppSpellLevel {
  const resolve = (e: AppSpellEffect): AppSpellEffect => {
    if (e.condition?.kind !== 'state') return e
    const nameId = stateNameIdMap.get(e.condition.id)
    const label  = (nameId ? t(entries, nameId) : '') || `#${e.condition.id}`
    return { ...e, condition: { ...e.condition, label } }
  }
  return {
    ...level,
    effects: level.effects.map(resolve),
    ...(level.critEffects ? { critEffects: level.critEffects.map(resolve) } : {}),
  }
}

export function renderEffectLabel(
  rb: RawBuff,
  entries: Record<string, string>,
  effectDescMap: Map<number, number>,
): string | null {
  const descId = effectDescMap.get(rb.effectId)
  if (!descId) return null
  const raw = entries[String(descId)]
  if (!raw) return null
  const template = raw.replace(/<sprite[^<>]*>/g, '')

  const { min, max, turns } = rb
  const isRange = max > 0 && max !== min
  let s = template
  // {{~1~2 TEXT}} — include TEXT only when isRange
  s = s.replace(/\{\{~1~2([^}]*)\}\}/g, (_, txt: string) => isRange ? txt : '')
  // Remove all other conditional/pluralization tokens
  s = s.replace(/\{\{~[^}]*\}\}/g, '')
  // Substitute values
  s = s.replace(/#1/g, String(min))
  s = s.replace(/#2/g, isRange ? String(max) : '')
  s = s.trim().replace(/\s{2,}/g, ' ')
  if (!s) return null
  // Pure-number labels are internal IDs (e.g. state application IDs)
  if (/^-?\d+$/.test(s)) return null
  // Labels ending with a 3+-digit number are invocation/monster IDs (e.g. "Invoca: 7220")
  if (/\b\d{3,}$/.test(s)) return null
  // Unreplaced placeholders like #3, #4 (template uses values we don't have)
  if (/#\d/.test(s)) return null
  // State/spell IDs embedded in string (5+-digit numbers in the middle, e.g. "32455: +N Range")
  if (/\b\d{5,}\b/.test(s)) return null
  if (turns > 0) s += ` (${turns}T)`
  return s
}

async function main() {
  const versionFile      = join(DATA_DIR, 'version.json')
  const spellVersionFile = join(DATA_DIR, 'spells-version.json')
  const classCatalogFile = BETA ? join(DATA_DIR, 'classes.generated.ts') : join(process.cwd(), 'src/data/classes.generated.ts')

  let gameVersion: string
  if (existsSync(versionFile)) {
    gameVersion = checkedVersion((JSON.parse(readFileSync(versionFile, 'utf-8')) as { gameVersion: unknown }).gameVersion)
  } else {
    const meta = await fetch(`https://api.dofusdu.de/${BETA ? 'dofus3beta' : 'dofus3'}/v1/meta/version`).then(r => r.json()) as { version: string }
    gameVersion = checkedVersion(meta.version)
  }

  if (!FORCE && existsSync(classCatalogFile) && readFileSync(classCatalogFile, 'utf8').includes(`"schema":${CLASS_SCHEMA},"gameVersion":"${gameVersion}","channel":"${BETA ? 'dofus3beta' : 'dofus3'}"`) && existsSync(spellVersionFile) && (!BETA || LANGS.every(lang => existsSync(join(DATA_DIR, lang, 'bellaphone-rules.json'))))) {
    const sv = (JSON.parse(readFileSync(spellVersionFile, 'utf-8')) as { gameVersion: string }).gameVersion
    if (sv === gameVersion) {
      console.log(`Spell data up to date (${gameVersion}). Pass --force to refresh.`)
      process.exit(0)
    }
  }

  console.log(`Generating spell data for version ${gameVersion}...`)
  const base = `https://github.com/dofusdude/dofus3-${BETA ? 'beta' : 'main'}/releases/download/${gameVersion}`

  console.log('Downloading game data (spell_levels.json is large ~88MB):')
  const [breedsRaw, spellsRaw, levelsRaw, variantsRaw, effectsRaw, statesRaw] = await Promise.all([
    download(`${base}/breeds.json`),
    download(`${base}/spells.json`),
    download(`${base}/spell_levels.json`),
    download(`${base}/spell_variants.json`),
    download(`${base}/effects.json`),
    download(`${base}/spell_states.json`),
  ])

  const breeds      = parseRefs(breedsRaw)
  const spells      = parseRefs(spellsRaw)
  const levels      = parseRefs(levelsRaw)
  const variants    = parseRefs(variantsRaw)
  const effectsMeta = parseRefs(effectsRaw)
  const statesMeta  = parseRefs(statesRaw)
  console.log(`Parsed: ${breeds.size} breeds, ${spells.size} spells, ${levels.size} spell levels, ${variants.size} variant pairs, ${statesMeta.size} combat states`)

  // effectId → descriptionId (for buff label rendering per-lang)
  const effectDescMap = new Map<number, number>()
  for (const [, eff] of effectsMeta) {
    const descId = Number(eff.descriptionId)
    if (descId > 0) effectDescMap.set(Number(eff.id), descId)
  }

  // Named-state id → nameId (resolves `condition: {kind:'state', id}`'s real label per-lang,
  // e.g. id 441 -> "Tactic A"). `parseRefs` keys spell_states.json by its own `id` field already.
  const stateNameIdMap = new Map<number, number>()
  for (const [stateId, state] of statesMeta) {
    const nameId = Number(state.nameId)
    if (nameId > 0) stateNameIdMap.set(stateId, nameId)
  }

  // Build variant map: breedId -> Map<normalSpellId, variantSpellId>
  const variantsByBreed = new Map<number, Map<number, number>>()
  for (const [, v] of variants) {
    const breedId = Number(v.breedId)
    const pair    = ((v.spellIds as Record<string, unknown>)?.Array ?? []) as number[]
    if (pair.length >= 2) {
      if (!variantsByBreed.has(breedId)) variantsByBreed.set(breedId, new Map())
      variantsByBreed.get(breedId)!.set(pair[0], pair[1])
    }
  }
  console.log(`  ${variantsByBreed.size} breeds with variant spell data`)

  // Build iconId map: spellId -> iconId
  const iconIdMap = new Map<number, number>()
  for (const [spellId, spell] of spells) {
    const iconId = Number(spell.iconId)
    if (iconId > 0) iconIdMap.set(spellId, iconId)
  }

  // English names resolve the class slugs; English texts give the stack limits
  const enRaw     = await download(`${base}/en.json`)
  const enEntries = (enRaw as Record<string, unknown>).entries as Record<string, string>

  // Pre-index: spellId -> sorted AppSpellLevelInternal[]
  const levelsBySpell = new Map<number, AppSpellLevelInternal[]>()
  for (const [, sl] of levels) {
    const spellId = Number(sl.spellId)
    if (!levelsBySpell.has(spellId)) levelsBySpell.set(spellId, [])
    levelsBySpell.get(spellId)!.push(buildLevels(sl, stackLimit(t(enEntries, Number(spells.get(spellId)?.descriptionId)))))
  }
  for (const grds of levelsBySpell.values()) {
    grds.sort((a, b) => a.grade - b.grade)
  }

  const trapsResolved = resolvePlacements(levelsBySpell)
  console.log(`  ${trapsResolved} trap/glyph placement levels resolved to real damage`)

  // Resolve breed -> classSlug using English names
  const previousClasses = BETA && existsSync(classCatalogFile) ? (await import(pathToFileURL(classCatalogFile).href)).GAME_CLASSES : GAME_CLASSES
  const classes = gameClasses(breeds, enEntries, previousClasses)
  const breedSlugMap = new Map(classes.map(row => [row.breed, row.id]))

  // Collect all needed iconIds across all classes + common spells
  const neededIconIds = new Set<number>()
  const allClassSpells = new Map<number, { slug: string; spells: AppSpell[] }>()

  for (const [breedId, breed] of breeds) {
    const classSlug = breedSlugMap.get(breedId)
    if (!classSlug) continue

    const normalIds      = ((breed.breedSpellsId as Record<string, unknown>)?.Array ?? []) as number[]
    const breedVariants  = variantsByBreed.get(breedId) ?? new Map<number, number>()
    const classSpells: AppSpell[] = []

    for (const normalId of normalIds) {
      // Add normal spell
      const normalSpell = spells.get(normalId)
      if (normalSpell) {
        const lvls    = levelsBySpell.get(normalId) ?? []
        const grade1  = lvls.find(l => l.grade === 1) ?? lvls[0]
        const elem    = grade1 ? dominantElement(grade1) : 'neutral'
        const iconId  = iconIdMap.get(normalId) ?? 0
        if (iconId > 0) neededIconIds.add(iconId)
        classSpells.push({
          id: normalId, name: '', element: elem, is_variant: false,
          image_url: iconId > 0 ? `/data/spells/img/sort_${iconId}-48.png` : null,
          levels: lvls,
        })
      }

      // Add variant spell (if exists)
      const variantId = breedVariants.get(normalId)
      if (variantId) {
        const variantSpell = spells.get(variantId)
        if (variantSpell) {
          const lvls   = levelsBySpell.get(variantId) ?? []
          const grade1 = lvls.find(l => l.grade === 1) ?? lvls[0]
          const elem   = grade1 ? dominantElement(grade1) : 'neutral'
          const iconId = iconIdMap.get(variantId) ?? 0
          if (iconId > 0) neededIconIds.add(iconId)
          classSpells.push({
            id: variantId, name: '', element: elem, is_variant: true,
            image_url: iconId > 0 ? `/data/spells/img/sort_${iconId}-48.png` : null,
            levels: lvls,
          })
        }
      }
    }

    if (BETA && classSlug === 'bellaphone') for (const id of ULTIMATES) {
      const lvls = levelsBySpell.get(id) ?? []
      const iconId = iconIdMap.get(id) ?? 0
      if (!spells.has(id) || !lvls.length) throw new Error(`Missing beta ultimate ${id}`)
      if (iconId > 0) neededIconIds.add(iconId)
      classSpells.push({ id, name: '', element: 'mixed', is_variant: false, image_url: iconId > 0 ? `/data/spells/img/sort_${iconId}-48.png` : null, levels: lvls })
    }

    allClassSpells.set(breedId, { slug: classSlug, spells: classSpells })
  }

  // Common spells (breedId=19 in spell_variants.json — not in breeds.json)
  // Normal spell = pair[0], variant = pair[1]
  const commonSpells: AppSpell[] = []
  for (const [, v] of variants) {
    if (Number(v.breedId) !== 19) continue
    const pair = ((v.spellIds as Record<string, unknown>)?.Array ?? []) as number[]
    if (pair.length < 2) continue

    const normalId  = Number(pair[0])
    const variantId = Number(pair[1])

    for (const [spellId, isVariant] of [[normalId, false], [variantId, true]] as [number, boolean][]) {
      const spell = spells.get(spellId)
      if (!spell) continue
      const lvls   = levelsBySpell.get(spellId) ?? []
      const grade1 = lvls.find(l => l.grade === 1) ?? lvls[0]
      const elem   = grade1 ? dominantElement(grade1) : 'neutral'
      const iconId = iconIdMap.get(spellId) ?? 0
      if (iconId > 0) neededIconIds.add(iconId)
      commonSpells.push({
        id: spellId, name: '', element: elem, is_variant: isVariant,
        image_url: iconId > 0 ? `/data/spells/img/sort_${iconId}-48.png` : null,
        levels: lvls,
      })
    }
  }

  // Extract spell images
  const imgDir = join(DATA_DIR, 'spells', 'img')
  await extractSpellImages(
    `${base}/spell_images_48.tar.gz`,
    neededIconIds,
    imgDir,
  )

  // Class (breed) display names per language — official Ankama localization
  // (same shortNameId -> entries table lookup as spell names), so e.g.
  // Sacrier/Sacrieur or Rogue/Roublard resolve to the real in-game name
  // instead of guessing translations by hand.
  const classNames: Record<string, Record<string, string>> = {}

  // Write per-language JSON (names only differ by language)
  for (const lang of LANGS) {
    const langRaw = lang === 'en' ? enRaw : await download(`${base}/${lang}.json`)
    const entries = (langRaw as Record<string, unknown>).entries as Record<string, string>

    for (const [breedId, classSlug] of breedSlugMap) {
      const breed = breeds.get(breedId)
      if (!breed) continue
      const localizedName = t(entries, Number(breed.shortNameId as unknown))
      if (!localizedName) continue
      if (!classNames[classSlug]) classNames[classSlug] = {}
      classNames[classSlug][lang] = localizedName
    }

    let written = 0
    for (const [breedId, { slug: classSlug, spells: classSpells }] of allClassSpells) {
      const namedSpells: AppSpell[] = []

      for (const sp of classSpells) {
        const spell     = spells.get(sp.id)
        if (!spell) continue
        const spellName = t(entries, Number(spell.nameId))
        if (!spellName) continue
        const spellDesc = cleanFormattedText(t(entries, Number(spell.descriptionId))) || undefined

        const namedLevels: AppSpellLevel[] = (sp.levels as AppSpellLevelInternal[]).map(lvl => {
          const { _rawBuffs, _healElements: _, ...rest } = lvl
          const resolved = resolveStateLabels(rest, entries, stateNameIdMap)
          if (!_rawBuffs?.length) return resolved
          const seen = new Set<string>()
          const buffs = _rawBuffs
            .map(rb => renderEffectLabel(rb, entries, effectDescMap))
            .filter((s): s is string => s !== null && !seen.has(s) && seen.add(s) !== undefined)
          return { ...resolved, ...(buffs.length ? { buffs } : {}) }
        })

        namedSpells.push({ ...sp, name: spellName, ...(spellDesc ? { description: spellDesc } : {}), levels: namedLevels })
      }

      const dir = join(DATA_DIR, lang, 'spells')
      mkdirSync(dir, { recursive: true })
      const normalSpells = BETA && classSlug === 'bellaphone' ? namedSpells.filter(s => !ULTIMATES.includes(s.id as typeof ULTIMATES[number])) : namedSpells
      writeFileSync(join(dir, `${classSlug}.json`), JSON.stringify({ classSlug, spells: normalSpells }), 'utf-8')
      if (BETA && classSlug === 'bellaphone') {
        const rules = bellaphoneRules(gameVersion, spells, levels, statesMeta, entries, namedSpells.filter(s => ULTIMATES.includes(s.id as typeof ULTIMATES[number])), e => renderEffectLabel({ effectId: Number(e.actionId), min: Number(e.actionId) === 786 ? Number(e.value) : Number(e.diceNum), max: Number(e.diceSide), turns: Number(e.effectTriggerDuration ?? 0) === 63 ? 0 : Number(e.effectTriggerDuration ?? 0) }, entries, effectDescMap))
        writeFileSync(join(DATA_DIR, lang, 'bellaphone-rules.json'), JSON.stringify(rules), 'utf-8')
      }
      written++
      void breedId
    }

    // Write common spells
    const namedCommon: AppSpell[] = []
    for (const sp of commonSpells) {
      const spell     = spells.get(sp.id)
      if (!spell) continue
      const spellName = t(entries, Number(spell.nameId))
      if (!spellName) continue
      const spellDesc = cleanFormattedText(t(entries, Number(spell.descriptionId))) || undefined

      const namedLevels: AppSpellLevel[] = (sp.levels as AppSpellLevelInternal[]).map(lvl => {
        const { _rawBuffs, _healElements: _, ...rest } = lvl
        const resolved = resolveStateLabels(rest, entries, stateNameIdMap)
        if (!_rawBuffs?.length) return resolved
        const seen = new Set<string>()
        const buffs = _rawBuffs
          .map(rb => renderEffectLabel(rb, entries, effectDescMap))
          .filter((s): s is string => s !== null && !seen.has(s) && seen.add(s) !== undefined)
        return { ...resolved, ...(buffs.length ? { buffs } : {}) }
      })

      namedCommon.push({ ...sp, name: spellName, ...(spellDesc ? { description: spellDesc } : {}), levels: namedLevels })
    }
    const commonDir = join(DATA_DIR, lang, 'spells')
    mkdirSync(commonDir, { recursive: true })
    writeFileSync(join(commonDir, 'common.json'), JSON.stringify({ classSlug: 'common', spells: namedCommon }), 'utf-8')

    console.log(`  [${lang}] done — ${written} classes + ${namedCommon.length} common spells written`)
  }

  writeFileSync(join(DATA_DIR, 'class-names.json'), JSON.stringify(classNames, null, 2), 'utf-8')
  for (const row of classes) for (const lang of LANGS) if (!classNames[row.id]?.[lang]) throw new Error(`Missing class name: ${row.id}/${lang}`)
  writeFileSync(classCatalogFile, renderClasses(classes, gameVersion, BETA ? 'dofus3beta' : 'dofus3'), 'utf-8')
  console.log(`  class-names.json written — ${Object.keys(classNames).length} classes`)

  writeFileSync(spellVersionFile, JSON.stringify({ gameVersion, generatedAt: new Date().toISOString() }), 'utf-8')
  // The automatic combo reads class buffs by spell id from the English text.
  if (!BETA) writeSpellGrants(DATA_DIR)
  console.log(`Done. Spell data ${gameVersion} written.`)
}

if (process.argv[1]?.endsWith('fetch-spells.ts')) {
  main().catch(err => {
    console.error(err)
    process.exit(1)
  })
}
