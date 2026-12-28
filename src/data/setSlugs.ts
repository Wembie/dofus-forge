// Apart from setGuide.ts so the data store, loaded on every page, takes the
// slugs without the stats engine that file needs. Relative imports only and
// no browser code, like setGuide.ts: react-router.config.ts reads it too.
/** ASCII, lowercase, dash-separated: "Panoplie du Bouftou Royal" -> "panoplie-du-bouftou-royal". */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * One URL slug per set that has at least one known item, from its English
 * name so a set keeps the same path in every language. Two sets with the
 * same name (the game has a few) are told apart by id; sets are walked in id
 * order so the older one keeps the bare slug across data updates.
 */
export function setSlugs(sets: readonly { ankama_id: number; name: string; items: readonly number[] }[], knownItemIds: ReadonlySet<number>): Map<number, string> {
  const slugs = new Map<number, string>()
  const taken = new Set<string>()
  for (const set of [...sets].sort((a, b) => a.ankama_id - b.ankama_id)) {
    if (!set.items.some(id => knownItemIds.has(id))) continue
    const base = slugify(set.name) || 'set'
    const slug = taken.has(base) ? `${base}-${set.ankama_id}` : base
    taken.add(slug)
    slugs.set(set.ankama_id, slug)
  }
  return slugs
}
