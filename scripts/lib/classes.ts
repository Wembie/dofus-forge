export type GameClass = { id: string; name: string; breed: number }
export type ClassChannel = 'dofus3' | 'dofus3beta'
export type GameClassCatalog = { GAME_CLASSES: readonly GameClass[]; GAME_CLASSES_VERSION: { schema: number; gameVersion: string; channel: ClassChannel } }
export const CLASS_SCHEMA = 1
const SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

export function validateClasses(classes: readonly GameClass[]): void {
  if (!classes.length) throw new Error('Empty game class catalog')
  const slugs = new Set<string>(), ids = new Set<number>()
  for (const row of classes) {
    if (!SLUG.test(row.id) || row.id.length > 64 || !row.name.trim() || !Number.isSafeInteger(row.breed) || row.breed <= 0 || row.breed > 9999) throw new Error(`Invalid game class: ${JSON.stringify(row)}`)
    if (slugs.has(row.id) || ids.has(row.breed)) throw new Error(`Duplicate game class: ${row.id}/${row.breed}`)
    slugs.add(row.id); ids.add(row.breed)
  }
}

export function gameClasses(breeds: ReadonlyMap<number, Record<string, unknown>>, texts: Record<string, string>, previous: readonly GameClass[]): GameClass[] {
  if (previous.length) validateClasses(previous)
  const known = new Map(previous.map(row => [row.breed, row]))
  const rows: GameClass[] = []
  for (const [breed, data] of breeds) {
    if (breed <= 0) continue
    const name = texts[String(data.shortNameId)]?.trim()
    const spells = (data.breedSpellsId as { Array?: unknown[] } | undefined)?.Array
    if (!name || !spells?.length || spells.some(id => !Number.isSafeInteger(id) || Number(id) <= 0)) throw new Error(`Incomplete playable breed ${breed}`)
    const id = known.get(breed)?.id ?? name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    rows.push({ id, name, breed })
  }
  validateClasses(rows)
  for (const row of previous) if (!rows.some(next => next.breed === row.breed)) throw new Error(`Game class disappeared: ${row.id}; review before replacing the catalog`)
  const order = new Map(previous.map((row, i) => [row.breed, i]))
  return rows.sort((a, b) => (order.get(a.breed) ?? previous.length + a.breed) - (order.get(b.breed) ?? previous.length + b.breed))
}

export function renderClasses(classes: readonly GameClass[], gameVersion: string, channel: ClassChannel): string {
  validateClasses(classes)
  return '// Generated from game breeds by scripts/fetch-spells.ts. Do not edit.\n' +
    `export const GAME_CLASSES_VERSION = ${JSON.stringify({ schema: CLASS_SCHEMA, gameVersion, channel })} as const\n` +
    `export const GAME_CLASSES = ${JSON.stringify(classes, null, 2)} as const\n`
}

export function classPortraitFiles(classes: readonly GameClass[]): { headId: number; slug: string }[] {
  validateClasses(classes)
  return classes.flatMap(row => [{ headId: row.breed * 10, slug: row.id }, { headId: row.breed * 10 + 1, slug: row.id + '-f' }])
}
