import { describe, it, expect } from 'vitest'
import type { BuildResult, ForgeRequirement } from '../types.ts'
import type { AppCondition, AppItem } from '@/data/loaders.ts'
import { DEFAULT_CANDIDATES, buildFaults, clampCandidates, compareResults, fingerprint, formatCount, goalTier, keepBest, mergeResults, rankKept, ranksAbove, requirementChecks, seedWithPins, surplusRows, targetValue, topCandidates, type KeptResult } from '../useForge.ts'

const req = (stat: string, over: Partial<ForgeRequirement> = {}) =>
  ({ stat, minimum: 0, weight: 0, cap: null, strictCap: false, ...over }) as ForgeRequirement
const result = (stats: Record<string, number>, equipped: BuildResult['equipped'] = {}, score = 0) =>
  ({ stats: { power: 0, ...stats }, equipped, score } as unknown as BuildResult)

describe('useForge helpers', () => {
  it('adds power to the stats it boosts', () => {
    const r = result({ strength: 500, power: 100, ap: 11 })
    expect(targetValue(r, 'strength')).toBe(600)
    expect(targetValue(r, 'ap')).toBe(11)
  })

  it('checks every minimum and skips requirements without one', () => {
    const checks = requirementChecks([req('ap', { minimum: 11 }), req('mp', { minimum: 6 }), req('range', { weight: 3 })], result({ ap: 11, mp: 5 }))
    expect(checks.map(c => [c.requirement.stat, c.value, c.ok])).toEqual([['ap', 11, true], ['mp', 5, false]])
  })

  it('values the surplus over each minimum, counting no further than the cap', () => {
    const { rows, total } = surplusRows(
      [req('vitality', { minimum: 3000, weight: 2, cap: 4000 }), req('ap', { minimum: 11, weight: 500 })],
      result({ vitality: 4500, ap: 12 }),
    )
    expect(rows.map(r => [r.r.stat, r.extra, r.worth, r.capped])).toEqual([['vitality', 1000, 2000, true], ['ap', 1, 500, false]])
    expect(total).toBe(2500)
  })

  it('takes off a stat asked for without a minimum that ends up below 0', () => {
    const { rows, total } = surplusRows(
      [req('ap', { minimum: 11, weight: 500 }), req('range', { weight: 250 }), req('dodge', { minimum: 40, weight: 10 })],
      result({ ap: 12, range: -3, dodge: 20 }),
    )
    // A missed minimum is no surplus: the checklist shows it.
    expect(rows.map(r => [r.r.stat, r.extra, r.worth])).toEqual([['ap', 1, 500], ['range', -3, -750]])
    expect(total).toBe(-250)
  })

  it('names the condition a build fails on its gear, whatever its combat passives add', () => {
    const trophy = { name: 'Trophy', set_id: null, conditions: [{ stat: 'AP', operator: '<', value: 12 }, { stat: 'Agility', operator: '>', value: 299 }] } as unknown as AppItem
    const r = { ...result({ ap: 12, agility: 300 }), conditionsOk: false }
    const failed = (...args: Parameters<typeof buildFaults>) => buildFaults(...args).conditions.map(c => c.condition.stat)
    expect(failed([], r, [trophy], 200)).toEqual(['AP'])
    expect(failed([], r, [trophy], 200, { ap: 1, agility: 100 })).toEqual(['Agility'])
  })

  it('treats swapped rings and Dofus as the same piece and keeps the best score', () => {
    const a = result({}, { ring1: 1, ring2: 2, dofus1: 7, dofus2: 8 }, 10)
    const b = result({}, { ring1: 2, ring2: 1, dofus1: 8, dofus2: 7 }, 12)
    expect(fingerprint(a)).toBe(fingerprint(b))
    const merged = mergeResults([{ generation: 1, evaluations: 1, bestScore: 10, results: [a] }, { generation: 1, evaluations: 1, bestScore: 12, results: [b] }])
    expect(merged).toHaveLength(1)
    expect(merged[0].result.score).toBe(12)
  })

  it('moves a pinned ring or Dofus of a seed to the slot the engine gives it', () => {
    const worn = { hat: 9, ring1: 1, ring2: 2, dofus1: 3, dofus2: 4 }
    expect(seedWithPins(worn, [{ id: 2, slot: 'ring1' }, { id: 3, slot: 'dofus6' }, { id: 4, slot: 'dofus5' }])).toEqual({ hat: 9, ring1: 2, ring2: 1, dofus6: 3, dofus5: 4 })
    // Already there, or not worn: the build stays as it is.
    expect(seedWithPins(worn, [{ id: 1, slot: 'ring1' }, { id: 7, slot: 'dofus6' }])).toEqual(worn)
    // A Dracorune copy (id 100) counts as the item it is a copy of.
    expect(seedWithPins({ ring1: 1, ring2: 100 }, [{ id: 2, slot: 'ring1' }], id => (id === 100 ? 2 : id))).toEqual({ ring1: 100, ring2: 1 })
  })

  it('offers at most twenty distinct builds as candidates, skipping a repeated one', () => {
    const swapped = result({}, { ring1: 2, ring2: 1 }, 99)
    const list = [result({}, { ring1: 1, ring2: 2 }, 100), swapped, ...Array.from({ length: 24 }, (_, i) => result({}, { hat: i + 10 }, 90 - i))]
    const top = topCandidates(list)
    expect(top).toHaveLength(20)
    expect(top).not.toContain(swapped)
    expect(top.slice(0, 4).map(r => r.score)).toEqual([100, 90, 89, 88])
    expect(topCandidates(list.slice(0, 3))).toHaveLength(2)
    // The player's own count, snapped to a choice.
    expect(topCandidates(list, 5).map(r => r.score)).toEqual([100, 90, 89, 88, 87])
    expect(topCandidates(list, 10)).toHaveLength(10)
    expect(topCandidates(list, 1)).toHaveLength(1)
    expect(topCandidates(list, 0)).toHaveLength(1)
    expect(topCandidates(list, 40)).toHaveLength(20)
  })

  it('snaps the candidate count to 1, 3, 5, 10 or 20, five by default', () => {
    expect(DEFAULT_CANDIDATES).toBe(5)
    expect(clampCandidates(null)).toBe(5)
    expect(clampCandidates('')).toBe(5)
    expect(clampCandidates('abc')).toBe(5)
    expect(clampCandidates('3')).toBe(3)
    expect(clampCandidates(0)).toBe(1)
    expect(clampCandidates(-4)).toBe(1)
    expect(clampCandidates(2)).toBe(1)
    expect(clampCandidates(9)).toBe(10)
    expect(clampCandidates(16)).toBe(20)
    expect(clampCandidates(99)).toBe(20)
    expect(clampCandidates(6.6)).toBe(5)
  })

  const build = (id: number, score: number, met: number, meetsRequired = false) =>
    ({ ...result({}, { hat: id }, score), requirementsMet: met, meetsRequired }) as BuildResult
  const report = (...results: BuildResult[]) => ({ generation: 1, evaluations: 1, bestScore: results[0]?.score ?? 0, results })
  const hats = (ranked: { result: BuildResult }[]) => ranked.map(r => r.result.equipped.hat)

  it('ranks by quality, a build meeting every goal first', () => {
    // The owner prefers quality -20 missing a goal by a little over -200 meeting one more.
    expect(hats(mergeResults([report(build(1, -20, 1)), report(build(2, -200, 2))]))).toEqual([1, 2])
    // Every goal met outranks any other build; quality decides between the rest.
    expect(hats(mergeResults([report(build(1, -5, 3), build(2, 10, 3, true), build(3, 40, 3, true), build(4, -1, 2))]))).toEqual([3, 2, 4, 1])
    expect(compareResults(build(1, -20, 1), build(2, -200, 2))).toBeLessThan(0)
    expect(compareResults(build(1, 0, 1, true), build(2, 0, 4))).toBeLessThan(0)
    // Same quality: the build meeting more goals goes first.
    expect(compareResults(build(1, -5, 3), build(2, -5, 2))).toBeLessThan(0)
    expect(compareResults(build(1, 5, 2), build(2, 5, 2))).toBe(0)
    expect(goalTier(build(1, 0, 4, true))).toBe(Infinity)
  })

  it('puts the turbo polisher\'s build on top when its quality is higher', () => {
    const search = report(build(1, -900, 9))
    expect(hats(mergeResults([search, report(build(2, -800, 7))]))).toEqual([2, 1])
    expect(hats(mergeResults([search, report(build(2, -950, 10))]))).toEqual([1, 2])
    expect(hats(mergeResults([search, report(build(2, 300, 11, true))]))).toEqual([2, 1])
  })

  it('keeps the best builds of a run when a later report leaves them out', () => {
    const kept = new Map<string, KeptResult>()
    keepBest(kept, [report(build(1, -20, 1)), report(build(2, -200, 2))])
    // Next round each Worker reports something else: the top stays.
    const ranked = rankKept(keepBest(kept, [report(build(3, -300, 1)), report(build(2, -100, 2))]))
    expect(hats(ranked)).toEqual([1, 2, 3])
    expect(ranked[1].result.score).toBe(-100)
    // A worse copy of a kept build does not replace it.
    expect(rankKept(keepBest(kept, [report(build(1, -900, 1))]))[0].result.score).toBe(-20)
  })

  it('keeps at most forty builds of a run', () => {
    const kept = keepBest(new Map(), [report(...Array.from({ length: 60 }, (_, i) => build(i + 1, i, 0)))])
    expect(rankKept(kept)).toHaveLength(40)
    expect(kept.size).toBe(40)
    expect(kept.has(fingerprint(build(1, 0, 0)))).toBe(false)
  })

  it('tells which build ranks above, any build above none', () => {
    expect(ranksAbove(build(1, -20, 1), build(2, -200, 2))).toBe(true)
    expect(ranksAbove(build(1, -200, 2), build(2, -20, 1))).toBe(false)
    expect(ranksAbove(build(1, -20, 1), null)).toBe(true)
  })

  it('shortens large counts', () => {
    expect([950, 1500, 2_300_000, 4_100_000_000].map(n => formatCount(n, 'en'))).toEqual(['950', '1.5k', '2.3M', '4.1B'])
    expect(formatCount(2_300_000, 'fr')).toBe('2,3M')
  })
})

describe('why a build cannot be worn', () => {
  const piece = (ankama_id: number, set_id: number | null = null, conditions?: AppCondition[]) =>
    ({ ankama_id, set_id, conditions, name: `Item ${ankama_id}`, effects: [] }) as unknown as AppItem
  const faults = (pieces: AppItem[], stats: Record<string, number> = {}) =>
    buildFaults([], { ...result(stats), conditionsOk: false }, pieces, 200).conditions.map(f => f.item.ankama_id)

  it('counts sets with an active bonus, not pieces, for "Set bonus < 2"', () => {
    const trophy = piece(9, null, [{ stat: 'Set bonus', operator: '<', value: 2 }])
    expect(faults([trophy, piece(1, 5), piece(2, 5), piece(3, 5), piece(4, 6)])).toEqual([])
    expect(faults([trophy, piece(1, 5), piece(2, 5), piece(3, 6), piece(4, 6)])).toEqual([9])
    // The same set ring twice is one piece.
    expect(faults([trophy, piece(1, 5), piece(2, 5), piece(3, 6), piece(3, 6)])).toEqual([])
  })

  it('names the piece no player can equip', () => {
    const named = (restriction?: AppItem['restriction']) => buildFaults([], { ...result({}), conditionsOk: false }, [piece(1), { ...piece(2), restriction }], 200).unequippable?.ankama_id
    expect([named(), named('temporary'), named('unequippable')]).toEqual([undefined, undefined, 2])
  })

  it('names the piece that only goes with its own set', () => {
    const alone = (pieces: AppItem[]) => buildFaults([], { ...result({}), conditionsOk: false }, pieces, 200).alone?.ankama_id
    const ring = { ...piece(1, 505), only_set: 505 }
    expect(alone([ring, piece(2, 505)])).toBeUndefined()
    expect(alone([ring, piece(3)])).toBe(1)
  })

  it('takes any alternative of an "or" condition', () => {
    const hat = piece(9, null, [{ stat: 'AP', operator: '<', value: 12, or: [{ stat: 'MP', operator: '<', value: 6 }] }])
    expect(faults([hat], { ap: 12, mp: 5 })).toEqual([])
    expect(faults([hat], { ap: 11, mp: 6 })).toEqual([])
    expect(faults([hat], { ap: 12, mp: 6 })).toEqual([9])
  })
})
