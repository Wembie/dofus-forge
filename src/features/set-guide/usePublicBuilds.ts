import { useEffect, useState } from 'react'
import type { GuideBuild } from '@/data/setGuide.ts'

/** The ids that are public now, or null when it could not be checked. Plain REST: these pages don't load supabase-js. */
async function fetchPublicIds(ids: string[]): Promise<Set<string> | null> {
  const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return null
  try {
    const response = await fetch(`${url}/rest/v1/builds?id=in.(${ids.join(',')})&visibility=eq.public&select=id`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    })
    if (!response.ok) return null
    return new Set(((await response.json()) as { id: string }[]).map(row => row.id))
  } catch {
    return null
  }
}

/** A prerendered page's builds, without the ones that stopped being public since the last deploy. */
export function usePublicBuilds(builds: GuideBuild[] | undefined): GuideBuild[] {
  const [checked, setChecked] = useState<{ ids: string; found: Set<string> | null } | null>(null)
  const ids = (builds ?? []).map(b => b.id).join(',')
  useEffect(() => {
    if (!ids) return
    let cancelled = false
    fetchPublicIds(ids.split(',')).then(found => { if (!cancelled) setChecked({ ids, found }) })
    return () => { cancelled = true }
  }, [ids])
  const found = checked?.ids === ids ? checked.found : null
  return (builds ?? []).filter(b => !found || found.has(b.id))
}
