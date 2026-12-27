// Mirrors public.build_quota_for (supabase/migrations); streakRules.test.ts
// reads the latest SQL definition so a server change breaks the build.
export const BASE_BUILD_LIMIT = 50
export const STREAK_DAYS_PER_BUILD_SLOT = 5

/** Extra build slots granted by the current (active) streak. No upper bound. */
export function streakBuildBonus(activeStreak: number): number {
  return Math.floor(Math.max(0, activeStreak) / STREAK_DAYS_PER_BUILD_SLOT)
}

export function buildLimitWithStreak(activeStreak: number, baseLimit = BASE_BUILD_LIMIT): number {
  return baseLimit + streakBuildBonus(activeStreak)
}

/** Active days still needed for the next extra slot (1..STREAK_DAYS_PER_BUILD_SLOT). */
export function daysToNextBuildSlot(activeStreak: number): number {
  return STREAK_DAYS_PER_BUILD_SLOT - (Math.max(0, activeStreak) % STREAK_DAYS_PER_BUILD_SLOT)
}
