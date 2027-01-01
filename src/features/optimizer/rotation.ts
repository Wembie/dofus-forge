import type { AppEffect } from '@/data/loaders.ts'
import type { AppSpell } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { castLevel } from '@/features/spells/itemSpellModifiers.ts'
import { damageSpell, spellHits, type DamageSpell } from './forgeDamage.ts'
import type { TargetResistances } from '@/features/spells/spellDamage.ts'
import type { DamageHit } from './types.ts'
import { buffSpell, comboDamage, type ComboCast, type ComboNote, type ComboResult, type ComboSpell } from './comboSim.ts'
import { spellGrants } from './classBuffs.ts'

export type ComboDamageFn = (casts: ComboCast[], stats: StatBlock, hit: DamageHit) => ComboResult
export type { ComboCast, ComboResult, ComboNote }

/** Every cast hits on its own, nothing a cast does changes the next one. */
export function independentDamage(casts: ComboCast[], stats: StatBlock, hit: DamageHit): ComboResult {
  const perCast = casts.map(c => ({ spellId: c.spell.spell.id, damage: Math.round(spellHits(c.spell, stats, hit).average * c.times) }))
  return { total: perCast.reduce((t, c) => t + c.damage, 0), perCast, notes: [] }
}

export type RotationCast = { spell: DamageSpell; times: number; damage: number }
export type Rotation = { casts: RotationCast[]; ap: number; total: number; notes: ComboNote[] }
export type RotationOptions = {
  ap: number
  damage?: ComboDamageFn
  limit?: number
  /** Spells that change later casts (buffs), tried on top of the plain hits; the rest go by their own gain. */
  maxBuffs?: number
  buffs?: boolean
  resistances?: TargetResistances
}

/** Casts a spell fits in the turn: its per-turn limit (0 = none) within the AP. */
export const castsPerTurn = (s: DamageSpell, ap: number) =>
  s.ap <= 0 ? 0 : Math.min(Math.floor(ap / s.ap), s.maxPerTurn > 0 ? s.maxPerTurn : Infinity)

// A boost to the caster or a weakness on the target; a hit's own description, a debuff on
// the enemy's power, a heal or a shield leave later casts alone.
const BOOST = /\b(power|damage)\b/i
const NOT_BOOST = /^-|heal|pushback|shield|damage:/i

/** The spell changes what later casts deal (Weapon Skill, a power boost, a spell buff on another spell). */
export function changesLaterCasts(spell: AppSpell): boolean {
  return spell.levels.some(l =>
    l.effects.some(e => e.kind === 'spell_buff' && e.spellId != null && e.spellId !== spell.id)
    || (l.buffs ?? []).some(b => BOOST.test(b) && !NOT_BOOST.test(b)))
}

/** The spell leaves a class buff for the later casts (read from its text). */
export const grantsOf = (s: DamageSpell) => (s as ComboSpell).grants ?? null

/**
 * The class's spells a rotation can cast: its damage spells, and the buffs that deal
 * nothing themselves but raise later casts (their hit is empty). A class buff read from
 * the spell's text rides along as `grants`, on a hit or on an empty one, assuming it
 * targets the caster.
 */
export function rotationSpells(spells: AppSpell[], level: number, itemEffects: AppEffect[] = []): DamageSpell[] {
  return spells.flatMap((spell): DamageSpell[] => {
    const lvl = castLevel(spell, level, itemEffects)
    const grants = lvl ? spellGrants(spell, lvl) : null
    const withGrants = (s: DamageSpell): ComboSpell => (grants ? { ...s, grants } : s)
    const hit = damageSpell(spell, level, itemEffects)
    if (hit) return [withGrants(hit)]
    const weaponBuff = buffSpell(spell, level, itemEffects)
    if (weaponBuff) return [weaponBuff]
    if (!lvl || (!grants && (spell.element === 'mixed' || !changesLaterCasts(spell)))) return []
    return [withGrants({
      spell, elements: [], ap: lvl.ap, maxPerTurn: lvl.maxPerTurn, critChance: 0, minRange: lvl.minRange, maxRange: lvl.maxRange,
      normal: [], crit: [], source: 'direct' as const, extras: [],
    })]
  })
}

// A multiset of casts, shared between DP cells as a linked list.
type Pick = { idx: number; times: number; prev: Pick | null }
type Cell = { value: number; picks: Pick | null }

const MAX_EVALS = 3000
// Every candidate tries each order of up to this many buffs; only the finalists go up to MAX.
const EAGER_PERMUTED_BUFFS = 3
const MAX_PERMUTED_BUFFS = 4

function picksOf(p: Pick | null): [number, number][] {
  const out: [number, number][] = []
  for (; p; p = p.prev) out.push([p.idx, p.times])
  return out
}

/**
 * Group knapsack over AP: each spell is a group whose options are 0..n casts at the value
 * `curve[i][n]`. Keeps the `k` best multisets for every exact AP cost, then for every budget.
 */
function topKnapsack(items: number[], spells: DamageSpell[], curve: number[][], budget: number, k: number): Cell[][] {
  let cells: Cell[][] = Array.from({ length: budget + 1 }, (_, c) => (c === 0 ? [{ value: 0, picks: null }] : []))
  for (const i of items) {
    const s = spells[i]
    const next: Cell[][] = Array.from({ length: budget + 1 }, () => [])
    for (let c = 0; c <= budget; c++) {
      const merged: Cell[] = []
      for (let n = 0; n < curve[i].length && n * s.ap <= c; n++) {
        for (const cell of cells[c - n * s.ap]) {
          merged.push(n ? { value: cell.value + curve[i][n], picks: { idx: i, times: n, prev: cell.picks } } : cell)
        }
      }
      merged.sort((a, b) => b.value - a.value)
      next[c] = merged.slice(0, k)
    }
    cells = next
  }
  // Best within each budget, not only at its exact cost.
  const within: Cell[][] = []
  for (let c = 0; c <= budget; c++) {
    within[c] = [...(within[c - 1] ?? []), ...cells[c]].sort((a, b) => b.value - a.value).slice(0, k)
  }
  return within
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs]
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map(rest => [x, ...rest]))
}

/**
 * The rotations that deal the most damage this turn with `opts.ap` AP, best first.
 *
 * Bounded search: each spell's value for 1..n casts on its own (n within its per-turn limit
 * and the AP) feeds a top-k knapsack over AP; buffs are then forced in, a few at a time, with
 * the best plain hits filling the AP they leave; only the buffs of the finalists are permuted.
 */
export function bestRotations(spells: DamageSpell[], stats: StatBlock, hit: DamageHit, opts: RotationOptions): Rotation[] {
  const budget = Math.max(0, Math.floor(opts.ap))
  const limit = Math.max(1, opts.limit ?? 3)
  const k = Math.max(8, limit * 3)
  const seen = new Set<number>()
  const usable = spells.filter(s => {
    if (s.ap <= 0 || s.ap > budget || seen.has(s.spell.id)) return false
    seen.add(s.spell.id)
    return true
  })
  if (!usable.length) return []

  let evals = 0
  const run = (casts: ComboCast[]) => {
    evals++
    return opts.damage ? opts.damage(casts, stats, hit) : comboDamage(casts, stats, hit, opts)
  }
  const buff = usable.map(s => opts.buffs !== false && (grantsOf(s) != null || changesLaterCasts(s.spell)))
  const curve = usable.map(s => {
    const values = [0]
    for (let n = 1; n <= castsPerTurn(s, budget); n++) values.push(run([{ spell: s, times: n }]).total)
    return values
  })
  const all = usable.map((_, i) => i)
  const hitters = all.filter(i => !buff[i] && curve[i][1] > 0)
  const anyKnap = topKnapsack(all.filter(i => curve[i].some(v => v > 0)), usable, curve, budget, k)
  const hitKnap = topKnapsack(hitters, usable, curve, budget, k)

  // Buffs first, in the given order; the plain hits after, hardest first.
  const order = (counts: [number, number][], buffOrder?: number[]): ComboCast[] => {
    const byIdx = new Map(counts)
    const buffs = buffOrder ?? counts.filter(([i]) => buff[i]).map(([i]) => i).sort((a, b) => a - b)
    const rest = counts.filter(([i]) => !buff[i]).sort((a, b) => curve[b[0]][1] - curve[a[0]][1] || a[0] - b[0]).map(([i]) => i)
    return [...buffs, ...rest].map(i => ({ spell: usable[i], times: byIdx.get(i)! }))
  }
  const keyOf = (counts: [number, number][]) => counts.map(([i, n]) => `${i}x${n}`).sort().join(',')

  type Candidate = { counts: [number, number][]; casts: ComboCast[]; result: ComboResult }
  const candidates = new Map<string, Candidate>()
  const consider = (counts: [number, number][]) => {
    if (!counts.length || evals >= MAX_EVALS) return
    const key = keyOf(counts)
    if (candidates.has(key)) return
    const buffs = counts.filter(([i]) => buff[i]).map(([i]) => i)
    let best: Candidate | null = null
    for (const perm of buffs.length <= EAGER_PERMUTED_BUFFS ? permutations(buffs) : [undefined]) {
      if (best && evals >= MAX_EVALS) break
      const casts = order(counts, perm)
      const result = run(casts)
      if (!best || result.total > best.result.total) best = { counts, casts, result }
    }
    candidates.set(key, best!)
  }

  for (const cell of anyKnap[budget]) consider(picksOf(cell.picks))

  const buffIdx = all.filter(i => buff[i])
  if (buffIdx.length) {
    const fills = (ap: number, n: number) => hitKnap[ap].slice(0, n).map(c => picksOf(c.picks))
    const plain = fills(budget, 1)[0] ?? []
    const base = plain.length ? run(order(plain)).total : 0
    // Each buff's best gain over the plain hits decides which few are combined; a buff that
    // gains nothing alone may still pay off with another one.
    const gain = buffIdx.map(i => {
      let best = -Infinity
      for (let n = 1; n < curve[i].length; n++) {
        const fill = fills(budget - n * usable[i].ap, 1)[0] ?? []
        best = Math.max(best, run(order([[i, n], ...fill])).total - base)
      }
      return { i, gain: best }
    })
    const chosen = gain.filter(g => g.gain >= 0).sort((a, b) => b.gain - a.gain).slice(0, opts.maxBuffs ?? 6).map(g => g.i)
    const walk = (at: number, counts: [number, number][], left: number) => {
      if (at === chosen.length) {
        if (counts.length) for (const fill of fills(left, 4)) consider([...counts, ...fill])
        return
      }
      const i = chosen[at]
      for (let n = 0; n < curve[i].length && n * usable[i].ap <= left; n++) {
        walk(at + 1, n ? [...counts, [i, n]] : counts, left - n * usable[i].ap)
      }
    }
    walk(0, [], budget)
  }

  const ranked = [...candidates.values()].sort((a, b) => b.result.total - a.result.total)
  // Only the finalists' buff order is worth trying.
  for (const c of ranked.slice(0, limit * 2)) {
    const buffs = c.counts.filter(([i]) => buff[i]).map(([i]) => i)
    if (buffs.length <= EAGER_PERMUTED_BUFFS || buffs.length > MAX_PERMUTED_BUFFS) continue
    for (const perm of permutations(buffs).slice(1)) {
      if (evals >= MAX_EVALS) break
      const casts = order(c.counts, perm)
      const result = run(casts)
      if (result.total > c.result.total) Object.assign(c, { casts, result })
    }
  }

  const apOf = (casts: ComboCast[]) => casts.reduce((t, c) => t + c.spell.ap * c.times, 0)
  return ranked
    .filter(c => c.result.total > 0)
    .sort((a, b) => b.result.total - a.result.total || apOf(a.casts) - apOf(b.casts) || a.casts.length - b.casts.length)
    .slice(0, limit)
    .map(({ casts, result }) => ({
      casts: casts.map(c => ({
        spell: c.spell,
        times: c.times,
        damage: result.perCast.filter(p => p.spellId === c.spell.spell.id).reduce((t, p) => t + p.damage, 0),
      })),
      ap: apOf(casts),
      total: result.total,
      notes: result.notes,
    }))
}
