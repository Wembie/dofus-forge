import { getSupabase } from '@/lib/supabase.ts'

export type BuildQuota = {
  used: number
  active_streak: number
  streak_bonus: number
  base_limit: number | null
  limit: number | null
}

/** The signed-in account's own builds by visibility. Never shown to visitors. */
export type BuildBreakdown = {
  public: number
  unlisted: number
  private: number
  quota: BuildQuota | null
}

const isCount = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0

export function parseBuildQuota(data: unknown): BuildQuota | null {
  if (!data || typeof data !== 'object') return null
  const raw = data as Record<string, unknown>
  if (!['used', 'active_streak', 'streak_bonus'].every(key => isCount(raw[key]))) return null
  if (![raw.base_limit, raw.limit].every(value => value === null || typeof value === 'number' && Number.isInteger(value) && value >= 50)) return null
  return data as BuildQuota
}

export function parseBuildBreakdown(data: unknown): BuildBreakdown | null {
  if (!data || typeof data !== 'object') return null
  const raw = data as Record<string, unknown>
  if (!['public', 'unlisted', 'private'].every(key => isCount(raw[key]))) return null
  return { public: raw.public as number, unlisted: raw.unlisted as number, private: raw.private as number, quota: parseBuildQuota(raw.quota) }
}

export async function fetchMyBuildQuota(): Promise<BuildQuota | null> {
  try {
    const supabase = await getSupabase()
    const { data, error } = await supabase.rpc('get_my_build_quota')
    return error ? null : parseBuildQuota(data)
  } catch { return null }
}

/** Null when signed out, on failure, or before get_my_build_breakdown is deployed. */
export async function fetchMyBuildBreakdown(): Promise<BuildBreakdown | null> {
  try {
    const supabase = await getSupabase()
    const { data, error } = await supabase.rpc('get_my_build_breakdown')
    return error ? null : parseBuildBreakdown(data)
  } catch { return null }
}
