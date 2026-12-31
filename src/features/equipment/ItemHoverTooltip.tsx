import { createPortal } from 'react-dom'
import type { AppEffect, AppItem } from '@/data/loaders.ts'
import { ItemCard, type ItemCardProps } from './ItemCard.tsx'

// Full item tooltip — portal, fixed position so it escapes any
// overflow-y:auto ancestor (modals, scrollable card grids, etc).
// Shared by SetDetailModal, SetsCatalog, BuildCharacterView (read-only
// build views) and the Forge's result pieces so they all show identical, complete item info (effects,
// weapon attack, magesmithy, conditions, lore) on hover. `runes`/
// `forjamagoName` are optional — omit them for a plain catalog item with no
// forgemagie.
export function ItemHoverTooltip({ item, anchor, runes, forjamagoName, weaponTransform, set, dracoApplied, dracoOriginal, dracoTransformed, legendary }: {
  item: AppItem
  anchor: DOMRect
  runes?: Record<string, number>
  forjamagoName?: string
  weaponTransform?: ItemCardProps['weaponTransform']
  set?: ItemCardProps['set']
  dracoApplied?: string | null
  dracoOriginal?: AppEffect[]
  dracoTransformed?: AppEffect[]
  legendary?: { name: string; text: string } | null
}) {
  const TW     = Math.min(288, window.innerWidth - 16)
  const left   = Math.max(8, Math.min(window.innerWidth - anchor.right - 12 >= TW
    ? anchor.right + 8
    : anchor.left  - TW - 8, window.innerWidth - TW - 8))
  const top    = Math.max(8, Math.min(anchor.top, window.innerHeight - 560))

  return createPortal(
    <div className="fixed z-[9999] pointer-events-none" style={{ left, top, width: TW }}>
      <ItemCard item={item} runes={runes} forjamagoName={forjamagoName} weaponTransform={weaponTransform} set={set} dracoApplied={dracoApplied} dracoOriginal={dracoOriginal} dracoTransformed={dracoTransformed} legendary={legendary} />
    </div>,
    document.body,
  )
}
