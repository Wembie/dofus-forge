import { describe, it, expect } from 'vitest'
import type { BuildResult, ForgeRequirement } from '../types.ts'
import { compareResults, fingerprint, formatCount, goalTier, keepBest, mergeResults, rankKept, ranksAbove, requirementChecks, surplusRows, targetValue, type KeptResult } from '../useForge.ts'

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

  it('treats swapped rings and Dofus as the same piece and keeps the best score', () => {
    const a = result({}, { ring1: 1, ring2: 2, dofus1: 7, dofus2: 8 }, 10)
    const b = result({}, { ring1: 2, ring2: 1, dofus1: 8, dofus2: 7 }, 12)
    expect(fingerprint(a)).toBe(fingerprint(b))
    const merged = mergeResults([{ generation: 1, evaluations: 1, bestScore: 10, results: [a] }, { generation: 1, evaluations: 1, bestScore: 12, results: [b] }])
    expect(merged).toHaveLength(1)
    expect(merged[0].result.score).toBe(12)
  })

  const build = (id: number, score: number, met: number, meetsRequired = false) =>
    ({ ...result({}, { hat: id }, score), requirementsMet: met, meetsRequired }) as BuildResult
  const report = (...results: BuildResult[]) => ({ generation: 1, evaluations: 1, bestScore: results[0]?.score ?? 0, results })
  const hats = (ranked: { result: BuildResult }[]) => ranked.map(r => r.result.equipped.hat)

  it('ranks the build meeting more goals above one with more quality', () => {
    // The owner's report: quality -20 meeting 1 goal sat above -200 meeting 2.
    expect(hats(mergeResults([report(build(1, -20, 1)), report(build(2, -200, 2))]))).toEqual([2, 1])
    // Every goal met outranks any count, and quality decides between equals.
    expect(hats(mergeResults([report(build(1, -5, 3), build(2, 10, 3, true), build(3, 40, 3, true), build(4, -1, 2))]))).toEqual([3, 2, 1, 4])
    expect(compareResults(build(1, -200, 2), build(2, -20, 1))).toBeLessThan(0)
    expect(compareResults(build(1, 5, 2), build(2, 5, 2))).toBe(0)
    expect(goalTier(build(1, 0, 4, true))).toBe(Infinity)
  })

  it('lets the turbo polisher\'s build in but never above one meeting more goals', () => {
    const search = report(build(1, -900, 9))
    expect(hats(mergeResults([search, report(build(2, -800, 7))]))).toEqual([1, 2])
    expect(hats(mergeResults([search, report(build(2, -800, 9))]))).toEqual([2, 1])
    expect(hats(mergeResults([search, report(build(2, 300, 11, true))]))).toEqual([2, 1])
  })

  it('keeps the best builds of a run when a later report leaves them out', () => {
    const kept = new Map<string, KeptResult>()
    keepBest(kept, [report(build(1, -200, 2)), report(build(2, -20, 1))])
    // Next round each Worker reports something else: the top stays.
    const ranked = rankKept(keepBest(kept, [report(build(3, -300, 1)), report(build(2, -10, 1))]))
    expect(hats(ranked)).toEqual([1, 2, 3])
    expect(ranked[1].result.score).toBe(-10)
    // A worse copy of a kept build does not replace it.
    expect(rankKept(keepBest(kept, [report(build(1, -900, 2))]))[0].result.score).toBe(-200)
  })

  it('keeps at most forty builds of a run', () => {
    const kept = keepBest(new Map(), [report(...Array.from({ length: 60 }, (_, i) => build(i + 1, i, 0)))])
    expect(rankKept(kept)).toHaveLength(40)
    expect(kept.size).toBe(40)
    expect(kept.has(fingerprint(build(1, 0, 0)))).toBe(false)
  })

  it('tells which build ranks above, any build above none', () => {
    expect(ranksAbove(build(1, -200, 2), build(2, -20, 1))).toBe(true)
    expect(ranksAbove(build(1, -20, 1), build(2, -200, 2))).toBe(false)
    expect(ranksAbove(build(1, -20, 1), null)).toBe(true)
  })

  it('shortens large counts', () => {
    expect([formatCount(950), formatCount(1500), formatCount(2_300_000), formatCount(4_100_000_000)]).toEqual(['950', '1.5k', '2.3M', '4.1B'])
  })
})
