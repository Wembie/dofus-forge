import { getSupabase } from '@/lib/supabase.ts'
import { BUILD_LINK_HEADER } from '@/features/builds/api.ts'
import type { BuildVisibility } from '@/features/builds/api.ts'
import { SHORT_CODE } from './shareText.ts'

/** What the share options need about a saved build. */
export type ShareTarget = {
  id: string
  name: string
  class_slug: string
  level: number
  visibility: BuildVisibility
  updated_at: string
  /** Null when the build has none yet (a deploy ahead of its migration). */
  short_code: string | null
}

const COLUMNS = 'id, name, class_slug, level, visibility, updated_at'

/** The saved build behind a share menu, or null when it cannot be read. */
export async function fetchShareTarget(buildId: string): Promise<ShareTarget | null> {
  try {
    const supabase = await getSupabase()
    const read = (columns: string) => supabase.from('builds').select(columns).eq('id', buildId).setHeader(BUILD_LINK_HEADER, buildId).maybeSingle()
    let { data, error } = await read(`${COLUMNS}, short_code`)
    if (error?.code === '42703') ({ data, error } = await read(COLUMNS))
    if (error || !data) return null
    const row = data as unknown as Omit<ShareTarget, 'short_code'> & { short_code?: unknown }
    const code = typeof row.short_code === 'string' && SHORT_CODE.test(row.short_code) ? row.short_code : null
    return { ...row, short_code: code }
  } catch {
    return null
  }
}
