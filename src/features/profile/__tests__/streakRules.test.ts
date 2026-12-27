import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BASE_BUILD_LIMIT, STREAK_DAYS_PER_BUILD_SLOT, buildLimitWithStreak, daysToNextBuildSlot, streakBuildBonus } from '../streakRules.ts'

const MIGRATIONS = join(__dirname, '..', '..', '..', '..', 'supabase', 'migrations')

/** Body of the newest migration that (re)defines the function, so a later change is what gets compared. */
function latestDefinition(fn: string): string {
  const start = new RegExp(`create (?:or replace )?function public\\.${fn}\\(`, 'i')
  const files = readdirSync(MIGRATIONS).filter(f => f.endsWith('.sql')).sort()
  for (const file of files.reverse()) {
    const sql = readFileSync(join(MIGRATIONS, file), 'utf8')
    const match = start.exec(sql)
    if (!match) continue
    const body = sql.slice(match.index)
    const end = body.indexOf('$$;', body.indexOf('$$') + 2)
    return body.slice(0, end).replace(/\s+/g, ' ')
  }
  throw new Error(`no migration defines public.${fn}`)
}

describe('streak build slots', () => {
  it('adds one slot per full block of active streak days, with no cap', () => {
    expect([0, 1, 4, 5, 7, 9, 10, 30, 100, 365].map(streakBuildBonus)).toEqual([0, 0, 0, 1, 1, 1, 2, 6, 20, 73])
    expect(buildLimitWithStreak(0)).toBe(50)
    expect(buildLimitWithStreak(37)).toBe(57)
    expect(buildLimitWithStreak(365)).toBe(123)
    expect(buildLimitWithStreak(5000)).toBe(1050)
    expect(buildLimitWithStreak(10, 200)).toBe(202)
    expect(streakBuildBonus(-3)).toBe(0)
  })

  it('counts the days left to the next slot', () => {
    expect([0, 1, 4, 5, 9].map(daysToNextBuildSlot)).toEqual([5, 4, 1, 5, 1])
  })

  it('matches the server allowance in public.build_quota_for', () => {
    const sql = latestDefinition('build_quota_for')
    expect(sql).toContain(`'streak_bonus', account.active_streak / ${STREAK_DAYS_PER_BUILD_SLOT}`)
    expect(sql).toContain(`greatest(${BASE_BUILD_LIMIT}, benefits.rank_limit) + account.active_streak / ${STREAK_DAYS_PER_BUILD_SLOT}`)
    // Active means a visit today or yesterday (UTC); older streaks give no bonus.
    expect(sql).toContain("p.last_active_date between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date")
  })

  it('matches the daily rule the guide describes: UTC days, reset after one missed day, no grace', () => {
    const sql = latestDefinition('bump_login_streak')
    expect(sql).toContain("v_today date := (now() at time zone 'utc')::date")
    expect(sql).toContain('if v_last is null or v_last < v_today - 1 then v_current := 1')
    expect(sql).toContain('elsif v_last = v_today - 1 then v_current := v_current + 1')
    expect(sql).toContain('v_best := greatest(v_best, v_current)')
  })
})
