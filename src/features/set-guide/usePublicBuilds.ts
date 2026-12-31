import { useEffect, useState } from 'react'
import type { GuideBuild, GuideElement } from '@/data/setGuide.ts'
import { ELEMENT_ICON } from './setGuideLinks.ts'

type Row = {
  id: string; name: string; class_slug: string; gender: GuideBuild['gender']; level: number
  avg_rating: number; like_count: number
  profiles: { username: string } | null
  build_tags: { tags: { name: string } | null }[]
}

const COLUMNS = 'id,name,class_slug,gender,level,avg_rating,like_count,profiles!builds_user_id_fkey(username),build_tags(tags(name))'

export const classBuilds = (classId: string) => `class_slug=eq.${classId}&limit=8`
/** Builds wearing at least one piece of a set. */
export const setBuilds = (itemIds: number[]) => `or=${encodeURIComponent(`(${itemIds.map(id => `snapshot->e.cs.[${id}]`).join(',')})`)}&limit=6`

/** Plain REST: these pages don't load supabase-js. */
async function fetchGuideBuilds(filter: string): Promise<GuideBuild[] | null> {
  const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return null
  try {
    const response = await fetch(`${url}/rest/v1/builds?select=${COLUMNS}&visibility=eq.public&order=rating_score.desc,rating_count.desc,id&${filter}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    })
    if (!response.ok) return null
    return ((await response.json()) as Row[]).map(row => ({
      id: row.id, name: row.name, classSlug: row.class_slug, gender: row.gender, level: row.level,
      rating: row.avg_rating, likes: row.like_count, author: row.profiles?.username ?? null,
      elements: (Object.keys(ELEMENT_ICON) as GuideElement[]).filter(el => row.build_tags.some(b => b.tags?.name === el)),
    }))
  } catch {
    return null
  }
}

/**
 * The public builds a guide page lists, best rated first: undefined while
 * they load, null when they could not. Read when the page opens, not
 * prerendered, so the list is the current one.
 */
export function usePublicBuilds(filter: string | null): GuideBuild[] | null | undefined {
  const [loaded, setLoaded] = useState<{ filter: string; builds: GuideBuild[] | null } | null>(null)
  useEffect(() => {
    if (!filter) return
    let cancelled = false
    fetchGuideBuilds(filter).then(builds => { if (!cancelled) setLoaded({ filter, builds }) })
    return () => { cancelled = true }
  }, [filter])
  return loaded?.filter === filter ? loaded.builds : undefined
}
