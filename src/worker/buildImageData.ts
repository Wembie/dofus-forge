import { computeStats } from '../engine/stats.ts'
import { countedRunes, runeEffectsForSlots } from '../engine/runes.ts'
import { sanitizeSnapshot } from '../engine/snapshot.ts'
import { savedDracorunes, transformDracorune } from '../engine/dracorunes.ts'
import { dracoforgeGateOpen } from '../data/versionGate.ts'
import type { AppItem } from '../data/loaders.ts'
import { CHARACTERISTICS } from '../engine/types.ts'
import type { AllocatedCharacteristics, DofusClass, ScrolledCharacteristics, StatBlock } from '../engine/types.ts'
import type { BuildMeta } from './supabase.ts'
import type { Lang, WorkerAppItem, WorkerAppSet } from './data.ts'
import type { OgBadge, OgCharRow, OgItemRow } from './ogImage.ts'
import { statIconDataUri, toDataUri } from './data.ts'
import { cardText } from './cardText.ts'

// Mirrors store/buildStore.ts's ALL_SLOTS — duplicated (not imported) so this
// Worker bundle never has to resolve that module's own '@/engine/...' path
// aliases, which wrangler's bundler isn't configured to follow.
const ALL_SLOTS = [
  'hat', 'cape', 'amulet', 'ring1', 'ring2',
  'belt', 'boots', 'weapon', 'shield', 'companion',
  'sidekick',
  'dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6',
] as const

const CHAR_COLOR: Record<string, string> = {
  vitality: '#e05252', wisdom: '#9b6dff', strength: '#c49a2a',
  intelligence: '#dc4e22', chance: '#2a8fd4', agility: '#6ab04c',
}

// The publish form caps names at 60 chars, but the database doesn't, and the
// render runs unauthenticated: a name sent straight to the API must not make
// satori lay out an arbitrarily long string.
const TITLE_MAX = 60

function truncate(text: string, max: number): string {
  const chars = Array.from(text)
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : text
}

function decodeSnapshot(build: BuildMeta) {
  const snap = sanitizeSnapshot(build.snapshot) ?? sanitizeSnapshot({ v: 1 })!
  const allocated = Object.fromEntries(
    CHARACTERISTICS.map((c, i) => [c, snap.a[i] ?? 0]),
  ) as AllocatedCharacteristics
  const scrolled = Object.fromEntries(
    CHARACTERISTICS.map((c, i) => [c, Boolean(snap.s & (1 << i))]),
  ) as ScrolledCharacteristics
  const equipped = Object.fromEntries(
    ALL_SLOTS.map((slot, i) => [slot, snap.e[i] ?? undefined]).filter(([, v]) => v != null),
  ) as Partial<Record<string, number>>

  return { allocated, scrolled, equipped, runes: snap.r, dr: snap.dr }
}

function computeBuildStats(build: BuildMeta, equipment: WorkerAppItem[], sets: WorkerAppSet[]): { stats: StatBlock | null; equippedItems: WorkerAppItem[] } {
  const { allocated, scrolled, equipped, runes, dr } = decodeSnapshot(build)
  const equipMap = new Map(equipment.map(it => [it.ankama_id, it]))
  const counted = countedRunes(runes, slot => equipMap.has(equipped[slot] ?? -1))
  // The build's Dracorunes, as the planner applies them: a converted slot
  // carries its transformed effects, which already fold in that slot's runes.
  const dracorunes = dracoforgeGateOpen() ? savedDracorunes(dr, equipped, id => equipMap.get(id)) : {}
  const converted = new Map<string, AppItem['effects']>()
  for (const [slot, { itemId, rune }] of Object.entries(dracorunes)) {
    const effects = transformDracorune(equipMap.get(itemId) as unknown as AppItem, counted[slot] ?? {}, rune)
    if (effects) converted.set(slot, effects)
  }
  const runeEffects = runeEffectsForSlots(counted, slot => !converted.has(slot))
  const equippedItems = ALL_SLOTS
    .map(slot => {
      const id = equipped[slot]
      if (id == null) return null
      return equipMap.get(id) ?? null
    })
    .filter((x): x is WorkerAppItem => x !== null)

  const dofusClass = (build.class_slug || null) as DofusClass | null
  if (!dofusClass) return { stats: null, equippedItems }

  const items = ALL_SLOTS.flatMap(slot => {
    const it = equipMap.get(equipped[slot] ?? -1)
    return it ? [{ ankama_id: it.ankama_id, effects: converted.get(slot) ?? it.effects, set_id: it.set_id, slot: it.slot }] : []
  })
  const stats = computeStats({ class: dofusClass, level: build.level, allocated, scrolled, items, sets, runeEffects })
  return { stats, equippedItems }
}

/** What a build's link preview text says about it, kept with its stored card. */
export type BuildSummary = {
  ap: number
  mp: number
  range: number
  hp: number
  elements: Element[]
  set?: string
}

type Element = 'earth' | 'fire' | 'water' | 'air'
const ELEMENT_CHAR: [Element, 'strength' | 'intelligence' | 'chance' | 'agility'][] =
  [['earth', 'strength'], ['fire', 'intelligence'], ['water', 'chance'], ['air', 'agility']]
// An element counts as a main one when its characteristic is within this
// share of the highest: a 900 Int / 850 Agi build reads as Fire and Air.
const MAIN_ELEMENT_SHARE = 0.6

export function summarizeBuild(stats: StatBlock | null, equippedItems: WorkerAppItem[], sets: WorkerAppSet[]): BuildSummary | null {
  if (!stats) return null
  const top = Math.max(...ELEMENT_CHAR.map(([, c]) => stats[c]))
  const elements = top > 0 ? ELEMENT_CHAR.filter(([, c]) => stats[c] >= top * MAIN_ELEMENT_SHARE).map(([e]) => e) : []

  const counts = new Map<number, number>()
  for (const it of new Set(equippedItems)) if (it.set_id != null) counts.set(it.set_id, (counts.get(it.set_id) ?? 0) + 1)
  let setId: number | undefined
  let best = 1
  for (const [id, n] of counts) if (n > best) { best = n; setId = id }
  const set = setId == null ? undefined : sets.find(s => s.ankama_id === setId)?.name

  return { ap: stats.ap, mp: stats.mp, range: stats.range, hp: stats.maxHp, elements, ...(set ? { set: truncate(set, TITLE_MAX) } : {}) }
}

export async function buildOgImageData(
  assets: Fetcher,
  origin: string,
  build: BuildMeta,
  equipment: WorkerAppItem[],
  sets: WorkerAppSet[],
  classLabel: string,
  labels: Record<string, string>,  // translation.json in the card's language
  itemBucket?: R2Bucket,
) {
  const { stats, equippedItems } = computeBuildStats(build, equipment, sets)
  const { equipped } = decodeSnapshot(build)

  const itemRows: OgItemRow[] = await Promise.all(
    ALL_SLOTS
      .map(slot => ({ slot: slot as string, id: equipped[slot] }))
      .filter((x): x is { slot: string; id: number } => x.id != null)
      .map(async ({ slot, id }) => {
        const item = equippedItems.find(it => it.ankama_id === id)
        return {
          label: labels[`slot_${slot}`] ?? slot,
          name: item?.name ?? '?',
          iconUri: item?.image_url ? await toDataUri(assets, origin, item.image_url, itemBucket) : undefined,
        }
      }),
  )

  const badgeDefs = stats
    ? [
        { icon: 'ap', label: labels.stat_ap ?? 'AP', value: stats.ap, color: stats.ap < 0 ? '#e05252' : '#f5c518' },
        { icon: 'mp', label: labels.stat_mp ?? 'MP', value: stats.mp, color: stats.mp < 0 ? '#e05252' : '#6ab04c' },
        { icon: 'vitality', label: labels.growth_build_seo_hp ?? 'HP', value: stats.maxHp, color: '#e05252' },
        // A weapon/item penalty can push Range below 0 — used to only show
        // the badge when > 0, silently hiding a real penalty instead of
        // warning about it.
        ...(stats.range !== 0 ? [{ icon: 'range', label: labels.stat_range ?? 'Range', value: stats.range, color: stats.range < 0 ? '#e05252' : '#2a8fd4' }] : []),
      ]
    : []
  const badges: OgBadge[] = await Promise.all(
    badgeDefs.map(async b => ({ ...b, iconUri: await statIconDataUri(assets, origin, b.icon) })),
  )

  const charDefs = stats
    ? (['vitality', 'wisdom', 'strength', 'intelligence', 'chance', 'agility'] as const)
        .map(key => ({ icon: key, label: labels[`char_${key}`] ?? key, value: stats[key], color: CHAR_COLOR[key] }))
        .filter(c => c.value !== 0)
    : []
  const chars: OgCharRow[] = await Promise.all(
    charDefs.map(async c => ({ ...c, iconUri: await statIconDataUri(assets, origin, c.icon) })),
  )

  return {
    title: cardText(build.name, TITLE_MAX) || classLabel,
    classLabel,
    levelLabel: (labels.sets_card_level ?? 'Lvl {{level}}').replace('{{level}}', String(build.level)),
    gender: build.gender === 'female' ? 'female' as const : 'male' as const,
    ownerLabel: build.profiles?.username ? (labels.build_detail_remix_by ?? 'by {{author}}').replace('{{author}}', build.profiles.username) : undefined,
    equipmentTitle: labels.equipment ?? 'Equipment',
    noItemsLabel: labels.export_no_equipment ?? 'No equipment',
    charsTitle: labels.characteristics ?? 'Characteristics',
    items: itemRows,
    badges,
    chars,
    footerText: 'dofusforge.com',
    summary: summarizeBuild(stats, equippedItems, sets),
  }
}

export type { Lang }
