import { memo, useState, useMemo, useCallback, useRef, useEffect, useLayoutEffect, useSyncExternalStore, Suspense, type CSSProperties } from 'react'
import { ArrowLeftRight, Pin, X } from 'lucide-react'
import { useForgePicks } from '@/features/optimizer/forgePicks.ts'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { useBuildStore, useDracorunes, ALL_SLOTS, PRYSMA_SLOT } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { SLOT_CONFIGS, type SlotConfig } from './slotConfig.ts'
import { SetBonusesPanel } from './SetBonusesPanel.tsx'
import { ItemSheet } from './ItemSheet.tsx'
import { OPEN_SLOT_EVENT } from './openSlot.ts'
import { ItemCard } from './ItemCard.tsx'
import { isExoticKey } from '@/engine/runes.ts'
import { legendaryBonusOf, legendaryEligible } from '@/engine/petLegendary.ts'
import { dracoforgeGateOpen } from '@/data/versionGate.ts'
import { combinedEffects, DRACORUNE_IDS, dracoDisplayEffects, dracoruneShownKind, transformDracorune } from '@/engine/dracorunes.ts'
import { FORGEABLE_SLOTS } from './transcendence.ts'
import { slotTooltipShift } from './tooltipPlacement.ts'
import { itemIndex } from '@/engine/itemIndex.ts'

// Lazy: these only mount once the user opens them (catalog, runes, set
// detail), so they don't need to be in the eager bundle — combined
// ~90 KB moved out of the initial payload.
const ItemCatalog    = safeLazy(() => import('./ItemCatalog.tsx'), m => m.ItemCatalog, ChunkError)
const RuneModal      = safeLazy(() => import('./RuneModal.tsx'), m => m.RuneModal, ChunkError)
const DracorunesTab  = safeLazy(() => import('./DracorunesTab.tsx'), m => m.DracorunesTab, ChunkError)
const SetDetailModal = safeLazy(() => import('./SetDetailModal.tsx'), m => m.SetDetailModal, ChunkError)
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { ClassGrid, GenderToggle, LevelStepper } from '@/features/class-picker/ClassPicker.tsx'
import type { SlotId } from '@/store/buildStore.ts'
import type { AppItem } from '@/data/loaders.ts'
import { runeKeyIconUrl, runeIconFallback } from './statDisplay.ts'
import { Modal, SlotIcon } from '@/ui'
import { ChunkError } from '@/ui/ChunkError.tsx'
import { safeLazy } from '@/ui/safeLazy.ts'
import { playUnequip, playEquip } from '@/lib/sound.ts'
import { LazyCharacterStage, useCharacterStage } from '@/components/useCharacterStage.ts'
import { PassivesPanel } from '@/features/passives/PassivesPanel.tsx'
import { grantedPassiveIds } from '@/engine/passives.ts'

// ── Layout groups — exported so read-only build views can mirror this exact
// character-centered arrangement instead of a generic list/grid ───────────
export const LEFT_SLOTS:   SlotId[] = ['hat', 'cape', 'weapon', 'shield', 'companion']
export const RIGHT_SLOTS:  SlotId[] = ['amulet', 'ring1', 'ring2', 'belt', 'boots']
export const EXTRAS_SLOTS: SlotId[] = ['sidekick']
export const DOFUS_SLOTS:  SlotId[] = ['dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6']

const NO_RUNE_SLOTS = new Set<SlotId>(['dofus1','dofus2','dofus3','dofus4','dofus5','dofus6','sidekick'])

/** Companion's "rune" action is the legendary bonus picker — only a real
 * use for a Pet/Petsmount companion; a Dragoturkey/Seemyool/Rhineetle mount
 * can't go legendary at all. */
function noRuneAction(id: SlotId, item: AppItem | null | undefined): boolean {
  if (NO_RUNE_SLOTS.has(id)) return true
  return id === 'companion' && !legendaryEligible(item?.type)
}

const NO_ITEMS: AppItem[] = []

type SlotSetProps = { setId: number; setName: string; setCount: number; setMax: number; nextBonus: string | undefined }

const SLOT_MAP = Object.fromEntries(SLOT_CONFIGS.map(s => [s.id, s])) as Record<SlotId, SlotConfig>

/** The companion's picked legendary bonus, resolved to display text — stands
 * in for `item.ability`, which fetched companion data never carries. */
function legendaryAbility(t: (key: string) => string, pick: { id: string; value: number } | null): { name: string; text: string } | null {
  const bonus = pick && legendaryBonusOf(pick.id)
  return bonus ? { name: t(bonus.nameKey), text: t(bonus.textKey) } : null
}

function slotTKey(id: SlotId): string {
  if (id.startsWith('ring'))  return 'slot_ring'
  if (id.startsWith('dofus')) return 'slot_dofus'
  return `slot_${id}`
}

// ── Slot button ──────────────────────────────────────────────────────────────
type SlotDragHandler = (e: React.DragEvent<HTMLDivElement>, id: SlotId) => void

// Every callback takes the slot id and stays the same function across
// renders, so memo() keeps an untouched slot from re-rendering on each edit.
type SlotButtonProps = {
  slotId:       SlotId
  item:         AppItem | undefined
  onOpen:       (id: SlotId) => void
  onUnequip:    (id: SlotId) => void
  /** Straight to the catalog (double click, C). */
  onChangeItem?: (id: SlotId) => void
  /** Magesmithy (R); absent where runes don't apply. */
  onRune?:      (id: SlotId) => void
  slotRunes?:   Record<string, number>
  small?:       boolean
  size?:        number   // explicit pixel override (bypasses small ? 62 : 80)
  /** Tile width: the slot shows its art, the slot name and the item name side by side. */
  wide?:        number
  setName?:     string
  setCount?:    number
  setMax?:      number
  nextBonus?:   string
  tooltipSide?: 'right' | 'left' | 'top'
  isDragOver?:  boolean
  /** A compatible drop target for the piece being dragged. */
  dropTarget?:  boolean
  onDragStart?: SlotDragHandler
  onDragEnd?:   () => void
  onDragOver?:  SlotDragHandler
  onDragLeave?: (id: SlotId) => void
  onDrop?:      SlotDragHandler
}

/** Item art that falls back to the slot's own icon when the image is missing or fails to load. */
function SlotArt({ slotId, src, className, lazyLoad }: { slotId: SlotId; src: string | null | undefined; className?: string; lazyLoad?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return <span className="slot-icon"><SlotIcon slot={slotId} /></span>
  return <img src={src} alt="" className={className} loading={lazyLoad ? 'lazy' : undefined} onError={() => setFailed(src)} />
}

type SlotTransition = {
  item: AppItem | undefined
  outgoing?: AppItem
  kind?: 'equip' | 'replace' | 'remove'
  sequence: number
}

const SlotButton = memo(function SlotButton({ slotId, item, onOpen, onUnequip, onChangeItem, onRune, slotRunes, small, size: sizeProp, wide, setName, setCount, setMax, nextBonus, tooltipSide = 'top', isDragOver, dropTarget, onDragStart, onDragEnd, onDragOver, onDragLeave, onDrop }: SlotButtonProps) {
  const { t }         = useTranslation()
  const forjamagoName   = useBuildStore(s => s.forjamagoNames[slotId] ?? '')
  const weaponTransform = useBuildStore(s => s.weaponTransforms[slotId] ?? null)
  const legendaryBonus  = useBuildStore(s => slotId === 'companion' ? s.legendaryBonus : null)
  const legendary       = useMemo(() => legendaryAbility(t, legendaryBonus), [t, legendaryBonus])
  const forgePinned     = useForgePicks(s => item != null && s.required.includes(item.ankama_id))
  const dracoApplied    = useDracorunes(s => s.applied[slotId])
  const dracorunes      = useDataStore(s => s.dracorunes)
  const dracoActive     = dracoforgeGateOpen() && item != null && dracoApplied?.itemId === item.ankama_id
  const dracoIcon       = dracoActive ? dracorunes.get(DRACORUNE_IDS[dracoruneShownKind(dracoApplied!.rune)])?.image_url : undefined
  const dracoEffects    = dracoActive ? transformDracorune(item!, slotRunes ?? {}, dracoApplied!.rune) : null
  const dracoOriginal   = dracoEffects ? combinedEffects(item!, slotRunes ?? {}) : undefined
  const cardItem        = dracoEffects ? { ...item!, effects: dracoDisplayEffects(item!, slotRunes ?? {}, dracoEffects) } : item

  const [hovered, setHovered]   = useState(false)
  const [transition, setTransition] = useState<SlotTransition>({ item, sequence: 0 })
  const leaveRef                = useRef<ReturnType<typeof setTimeout>>(undefined)
  const enter = () => { clearTimeout(leaveRef.current); setHovered(true) }
  const wrapRef = useRef<HTMLDivElement>(null)
  const tipRef  = useRef<HTMLDivElement>(null)
  const [tipShift, setTipShift] = useState({ x: 0, y: 0 })
  useLayoutEffect(() => {
    if (!hovered) return
    const place = () => {
      const wrap = wrapRef.current, tip = tipRef.current
      if (!wrap || !tip) return
      const next = slotTooltipShift(wrap.getBoundingClientRect(),
        { width: tip.offsetWidth, height: tip.offsetHeight }, tooltipSide,
        { width: document.documentElement.clientWidth, height: window.innerHeight })
      setTipShift(prev => prev.x === next.x && prev.y === next.y ? prev : next)
    }
    place()
    window.addEventListener('scroll', place, { capture: true, passive: true })
    return () => window.removeEventListener('scroll', place, { capture: true })
  }, [hovered, tooltipSide])

  // Capture both images before the next paint; data reloads of the same item stay still.
  if (transition.item?.ankama_id !== item?.ankama_id) {
    setTransition({
      item, outgoing: transition.item,
      kind: item ? (transition.item ? 'replace' : 'equip') : 'remove',
      sequence: transition.sequence + 1,
    })
  }

  const { kind, sequence } = transition
  useEffect(() => {
    if (!kind) return
    const timer = setTimeout(() => {
      setTransition(current => current.sequence === sequence
        ? { item: current.item, sequence }
        : current)
    }, kind === 'remove' ? 180 : 600)
    return () => clearTimeout(timer)
  }, [kind, sequence])

  // Shortcuts on a worn piece, with the pointer on it or the slot focused:
  // C change, R magesmithy, P pin for The Forger, Delete/Backspace remove.
  const shortcut = useRef<(e: KeyboardEvent | React.KeyboardEvent) => void>(() => {})
  shortcut.current = e => {
    if (!item || e.ctrlKey || e.metaKey || e.altKey) return
    const key = e.key.toLowerCase()
    if (key === 'c' && onChangeItem) onChangeItem(slotId)
    else if (key === 'r' && onRune) onRune(slotId)
    else if (key === 'p') useForgePicks.getState().toggleRequired(item.ankama_id)
    else if (key === 'delete' || key === 'backspace') onUnequip(slotId)
    else return
    e.preventDefault()
  }
  useEffect(() => {
    if (!hovered || !item) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role="dialog"]')) return
      if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable="true"]')) return
      shortcut.current(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hovered, item])

  // A single click opens the item sheet a beat later, so a double click can go
  // straight to the catalog instead.
  const clickTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(clickTimer.current), [])
  const click = () => {
    if (!item || !onChangeItem) return onOpen(slotId)
    clearTimeout(clickTimer.current)
    clickTimer.current = setTimeout(() => onOpen(slotId), 220)
  }
  const doubleClick = () => {
    if (!item || !onChangeItem) return
    clearTimeout(clickTimer.current)
    onChangeItem(slotId)
  }
  const leave = () => { clearTimeout(leaveRef.current); setHovered(false) }
  const px      = sizeProp ?? (small ? 62 : 80)
  const activeRunes = Object.entries(slotRunes ?? {}).filter(([, v]) => v > 0).sort(([a], [b]) => Number(isExoticKey(b)) - Number(isExoticKey(a)))
  const slotLabel = t(slotTKey(slotId))

  return (
    <div
      ref={wrapRef}
      className="relative flex flex-col items-center gap-0.5"
      onMouseEnter={enter} onMouseLeave={leave}
      draggable={!!item && !!onDragStart}
      onDragStart={item && onDragStart ? e => onDragStart(e, slotId) : undefined}
      onDragEnd={item && onDragEnd ? onDragEnd : undefined}
      onDragOver={dropTarget && onDragOver ? e => onDragOver(e, slotId) : undefined}
      onDragLeave={dropTarget && onDragLeave ? () => onDragLeave(slotId) : undefined}
      onDrop={dropTarget && onDrop ? e => onDrop(e, slotId) : undefined}
      style={{ cursor: item && onDragStart ? 'grab' : undefined }}
    >
      <button
        onClick={click}
        onDoubleClick={doubleClick}
        onKeyDown={e => shortcut.current(e)}
        onContextMenu={e => {
          if (!item) return
          e.preventDefault()
          useForgePicks.getState().toggleRequired(item.ankama_id)
        }}
        aria-label={`${slotLabel}${item ? `: ${item.name}` : ` (${t('empty_slot')})`}`}
        className={['workshop-slot', wide && 'is-wide', item ? 'has-item' : 'is-empty', item && setName && 'in-set', isDragOver && 'is-dragover'].filter(Boolean).join(' ')}
        data-change={kind}
        style={{ width: wide ?? px, height: px }}
      >
        {kind && kind !== 'remove' && <span key={`edge-${sequence}`} className="slot-change-edge" aria-hidden="true" />}
        <span className="slot-art" style={wide ? { width: px - 14, height: px - 14 } : undefined} aria-hidden="true">
          {transition.outgoing && (
            <span key={`out-${sequence}`} className="slot-art-layer is-leaving">
              <SlotArt slotId={slotId} src={transition.outgoing.image_url} className={wide ? undefined : 'p-1.5'} />
            </span>
          )}
          <span key={`in-${sequence}`} className="slot-art-layer is-current">
            <SlotArt slotId={slotId} src={item?.image_url} className={wide ? undefined : 'p-1.5'} lazyLoad />
          </span>
        </span>
        {wide && (
          <span className="slot-copy">
            <small>{slotLabel}</small>
            <span className={(activeRunes.length > 0 || dracoActive) ? 'has-runes' : undefined}>{item ? item.name : t('empty_slot')}</span>
            {item && (activeRunes.length > 0 || dracoActive) && (
              <span className="slot-runes" aria-hidden="true">
                {dracoActive && dracoIcon && <img src={dracoIcon} alt="" width={14} height={14} className="is-draco" />}
                {activeRunes.slice(0, 5).map(([stat]) => {
                  const url = runeKeyIconUrl(stat)
                  return url ? <img key={stat} src={url} onError={runeIconFallback(stat)} alt="" width={14} height={14} className={isExoticKey(stat) ? 'is-exotic' : undefined} /> : null
                })}
                {activeRunes.length > 5 && <em>+{activeRunes.length - 5}</em>}
              </span>
            )}
          </span>
        )}
      </button>

      {!small && !wide && <span className="slot-under">{slotLabel}</span>}

      {/* Quick actions in the tile's corners: unequip on hover or keyboard
          focus, the pin only while pinned. Everything else is in the item sheet. */}
      {item && (
        <div className={'slot-actions' + (hovered ? ' is-open' : '')} style={{ width: wide ?? px, height: px }}>
          {forgePinned && <button type="button" className="slot-action is-pin is-on"
            onClick={e => { e.stopPropagation(); useForgePicks.getState().toggleRequired(item.ankama_id) }}
            aria-pressed={forgePinned}
            aria-label={`${t(forgePinned ? 'slot_unpin_forge' : 'slot_pin_forge')}: ${item.name}`}
            title={t(forgePinned ? 'slot_unpin_forge' : 'slot_pin_forge')}>
            <Pin size={11} aria-hidden="true" />
          </button>}
          <button type="button" className="slot-action is-remove"
            onClick={e => { e.stopPropagation(); onUnequip(slotId) }}
            aria-label={t('unequip', { name: item.name })} title={t('unequip', { name: item.name })}>
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Tooltip — game-faithful style, side chosen per column, shifted to stay on screen.
          Mounted only on hover: a full ItemCard per worn slot is costly to keep rendered. */}
      {item && hovered && (
        <div
          ref={tipRef}
          data-testid="slot-tooltip"
          className="absolute z-30 pointer-events-none"
          style={{
            width: 288,
            maxWidth: 'calc(100vw - 16px)',
            translate: `${tipShift.x}px ${tipShift.y}px`,
            animation: 'tooltip-in 140ms var(--ease-out) forwards',
            ...(tooltipSide === 'right'
              ? { left: '100%', marginLeft: 8, top: 0 }
              : tooltipSide === 'left'
              ? { right: '100%', marginRight: 8, top: 0 }
              : { left: '50%', bottom: '100%', marginBottom: 8 })
          }}
        >
          <ItemCard item={cardItem!} runes={slotRunes} forjamagoName={forjamagoName} weaponTransform={weaponTransform}
            set={setName ? { name: setName, count: setCount ?? 0, max: setMax ?? 0, nextBonus } : undefined}
            legendary={legendary} dracoApplied={dracoActive ? (dracoIcon ?? null) : undefined} dracoOriginal={dracoOriginal} dracoTransformed={dracoEffects ?? undefined} />
        </div>
      )}
    </div>
  )
})

// ── Character center ─────────────────────────────────────────────────────────

const DESKTOP_QUERY       = '(min-width: 1024px)' // Tailwind lg

function subscribeDesktop(onChange: () => void) {
  const mq = window.matchMedia(DESKTOP_QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

// The prerendered page assumes desktop; on a phone React re-renders with the
// real value right after hydrating.
function useIsDesktop() {
  return useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => true)
}

// One stage for both layouts, so a single WebGL context runs.
function CharacterCenter({ compact, stage }: { compact: boolean; stage: ReturnType<typeof useCharacterStage> }) {
  const { t } = useTranslation()
  const companion = useBuildStore(s => s.equipped.companion)
  const hat = useBuildStore(s => s.equipped.hat)
  const cape = useBuildStore(s => s.equipped.cape)
  const shield = useBuildStore(s => s.equipped.shield)
  const gear = useMemo(() => [hat, cape, shield].filter((id): id is number => id != null), [hat, cape, shield])
  const selectedClass = useBuildStore(s => s.selectedClass)
  const gender = useBuildStore(s => s.gender)
  const [picking, setPicking] = useState(false)
  const info = CLASS_DATA.find(c => c.id === selectedClass)
  const name = useClassName(selectedClass)
  const width = compact ? 150 : 220
  const height = compact ? 230 : 320
  return (
    <div className="workshop-character" style={{ width }}>
      <div className="workshop-figure" style={{ minHeight: height + 28 }}>
        <div className="workshop-arch" aria-hidden="true"
          style={info ? ({ '--logo': `url(${info.logoUrl})` } as CSSProperties) : undefined} />
        {stage.show && info ? (
          <Suspense fallback={<div style={{ width, height: height + 28 }} />}>
            <LazyCharacterStage breed={info.breed} gender={gender} companion={companion} gear={gear}
              width={width} height={height} onError={stage.fail} />
          </Suspense>
        ) : info ? (
          <img className="workshop-portrait" src={gender === 'female' ? info.imageFUrl : info.imageUrl} alt={name} draggable={false} />
        ) : (
          <p className="workshop-character-prompt">{t('select_class_prompt')}</p>
        )}
      </div>
      {info && (
        <div className="workshop-character-controls">
          <button type="button" className="workshop-class-button" onClick={() => setPicking(true)}>
            <span className="workshop-class-name">{name}</span>
            <span className="workshop-class-change"><ArrowLeftRight size={13} aria-hidden="true" />{t('change')}</span>
          </button>
          <div className="workshop-character-row">
            <GenderToggle iconOnly />
            <LevelStepper />
          </div>
        </div>
      )}
      {picking && (
        <Modal open onClose={() => setPicking(false)} title={t('class_pick_title')} size="3xl">
          <div className="cp-modal"><ClassGrid onPicked={() => setPicking(false)} /></div>
        </Modal>
      )}
    </div>
  )
}

/** `layout` pins the slot sizes for the copy a page renders inside a mobile- or
 * desktop-only container. Prerendered HTML carries both copies before the
 * width is known; without it both used the desktop sizes, so the mobile copy
 * overflowed a phone screen by ~190 px until hydration. */
export function EquipmentGrid({ layout }: { layout?: 'desktop' | 'mobile' } = {}) {
  const { t }       = useTranslation()
  const character   = useBuildStore(s => s.selectedClass ? `${s.selectedClass}-${s.gender}` : undefined)
  const stage       = useCharacterStage(character)
  const mediaDesktop = useIsDesktop()
  const isDesktop   = layout ? layout === 'desktop' : mediaDesktop
  const equipped    = useBuildStore(s => s.equipped)
  const legendaryBonus = useBuildStore(s => s.legendaryBonus)
  const _sets       = useBuildStore(s => s._sets)
  const runes       = useBuildStore(s => s.runes)
  const unequipItem = useBuildStore(s => s.unequipItem)
  const swapSlots   = useBuildStore(s => s.swapSlots)
  const equipment   = useDataStore(s => s.equipment)
  const dracorunes  = useDataStore(s => s.dracorunes)
  const loading     = useDataStore(s => s.loading)

  const [openSlot, setOpenSlot] = useState<{ config: SlotConfig; id: SlotId } | null>(null)
  const [runeSlot, setRuneSlot] = useState<SlotId | null>(null)
  const dracoApplied = useDracorunes(s => runeSlot ? s.applied[runeSlot] : undefined)
  const [sheetSlot, setSheetSlot] = useState<SlotId | null>(null)
  // A slot opened from outside (number keys): its sheet, or the catalog when empty.
  const openRef = useRef<(id: SlotId) => void>(() => {})
  useEffect(() => {
    const onOpen = (e: Event) => openRef.current((e as CustomEvent<SlotId>).detail)
    window.addEventListener(OPEN_SLOT_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_SLOT_EVENT, onOpen)
  }, [])
  const [openSetId, setOpenSetId] = useState<number | null>(null)
  const [dragSlot, setDragSlot]         = useState<SlotId | null>(null)
  const [dragOverSlot, setDragOverSlot] = useState<SlotId | null>(null)

  const equipMap = itemIndex(equipment ?? NO_ITEMS)

  // Set count map: setId → number of pieces equipped
  const setCountMap = useMemo(() => {
    const m = new Map<number, number>()
    for (const id of new Set(Object.values(equipped))) {
      if (id == null) continue
      const it = equipMap.get(id)
      if (it?.set_id != null) m.set(it.set_id, (m.get(it.set_id) ?? 0) + 1)
    }
    return m
  }, [equipped, equipMap])

  const setDataMap = useMemo(
    () => new Map(_sets.map(s => [s.ankama_id, s])),
    [_sets],
  )

  const getItem = useCallback((id: SlotId) => {
    const ankId = equipped[id]
    return ankId != null ? equipMap.get(ankId) : undefined
  }, [equipped, equipMap])

  const setPropsMap = useMemo(() => {
    const m = new Map<SlotId, SlotSetProps>()
    for (const id of ALL_SLOTS) {
      const ankId = equipped[id]
      const item = ankId != null ? equipMap.get(ankId) : undefined
      if (!item?.set_id) continue
      const s = setDataMap.get(item.set_id)
      if (!s) continue
      const count = setCountMap.get(s.ankama_id) ?? 0
      const tiers = Object.keys(s.bonuses).map(Number).sort((a, b) => a - b)
      const nextTier = tiers.find(t => t > count)
      m.set(id, { setId: s.ankama_id, setName: s.name, setCount: count, setMax: tiers.at(-1) ?? 0, nextBonus: nextTier != null ? `${nextTier}pc` : undefined })
    }
    return m
  }, [equipped, equipMap, setDataMap, setCountMap])

  const openCatalog = useCallback((id: SlotId) => {
    setOpenSlot({ config: SLOT_MAP[id], id })
  }, [])
  openRef.current = id => (getItem(id) ? setSheetSlot(id) : openCatalog(id))

  const dragSlotRef = useRef<SlotId | null>(null)
  dragSlotRef.current = dragSlot
  const slotHandlers = useMemo(() => ({
    onOpen: (id: SlotId) => openRef.current(id),
    onChangeItem: (id: SlotId) => openCatalog(id),
    onRune: (id: SlotId) => setRuneSlot(id),
    onUnequip: (id: SlotId) => { unequipItem(id); playUnequip() },
    onDragStart: ((e, id) => { e.dataTransfer.effectAllowed = 'move'; setDragSlot(id) }) as SlotDragHandler,
    onDragEnd: () => { setDragSlot(null); setDragOverSlot(null) },
    onDragOver: ((e, id) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDragOverSlot(id) }) as SlotDragHandler,
    onDragLeave: (id: SlotId) => setDragOverSlot(s => s === id ? null : s),
    onDrop: ((e, id) => {
      e.preventDefault()
      const from = dragSlotRef.current
      if (from) { swapSlots(from, id); playEquip() }
      setDragSlot(null); setDragOverSlot(null)
    }) as SlotDragHandler,
  }), [openCatalog, unequipItem, swapSlots])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-80 text-sm font-display tracking-widest"
        style={{ background: 'var(--surface-void)', color: 'var(--ink-faint)' }}>
        {t('loading_data')}
      </div>
    )
  }

  function slotsCompatible(a: SlotId, b: SlotId): boolean {
    if (a === b) return false
    // A Prysmaradite only lives in the first Dofus slot.
    const prysma = (id: SlotId) => getItem(id)?.type === 'Prysmaradite'
    if ((prysma(a) && b !== PRYSMA_SLOT) || (prysma(b) && a !== PRYSMA_SLOT)) return false
    return a.replace(/\d+$/, '') === b.replace(/\d+$/, '')
  }

  // Helper to render a SlotButton with shared handlers
  const makeSlot = (id: SlotId, extraProps: Partial<SlotButtonProps> = {}) => {
    const item = getItem(id)
    const isValidTarget = dragSlot !== null && dragSlot !== id && slotsCompatible(dragSlot, id)
    const setProps = setPropsMap.get(id)
    return (
      <SlotButton
        key={id} slotId={id}
        item={item}
        onOpen={slotHandlers.onOpen}
        onChangeItem={slotHandlers.onChangeItem}
        onRune={noRuneAction(id, item) ? undefined : slotHandlers.onRune}
        onUnequip={slotHandlers.onUnequip}
        slotRunes={runes[id]}
        isDragOver={dragOverSlot === id && isValidTarget}
        dropTarget={isValidTarget}
        onDragStart={slotHandlers.onDragStart}
        onDragEnd={slotHandlers.onDragEnd}
        onDragOver={slotHandlers.onDragOver}
        onDragLeave={slotHandlers.onDragLeave}
        onDrop={slotHandlers.onDrop}
        setName={setProps?.setName}
        setCount={setProps?.setCount}
        setMax={setProps?.setMax}
        nextBonus={setProps?.nextBonus}
        {...extraProps}
      />
    )
  }

  const dofusWorn = DOFUS_SLOTS.filter(id => equipped[id] != null).length
  const worn = ALL_SLOTS.filter(id => equipped[id] != null).length
  const gear = (id: SlotId, side: 'right' | 'left') =>
    makeSlot(id, isDesktop ? { size: 64, wide: 156, tooltipSide: side } : { small: true, size: 48, tooltipSide: side })

  return (
    <div className="workshop-equipment-surface">
      <header className="workshop-panel-head">
        <h2>{t('equipment')}</h2>
        <span>{t('workshop_slots_count', { worn, total: ALL_SLOTS.length })}</span>
      </header>
      <div className="workshop-gear-stage">
        <div className="workshop-gear-column">{LEFT_SLOTS.map(id => gear(id, 'right'))}</div>
        <CharacterCenter compact={!isDesktop} stage={stage} />
        <div className="workshop-gear-column">{RIGHT_SLOTS.map(id => gear(id, 'left'))}</div>
      </div>
      <section className="workshop-dofus" aria-labelledby="workshop-dofus-title">
        <header>
          <h3 id="workshop-dofus-title">{t('dofus_trophies')}</h3>
          <span>{t('dofus_trophies_count', { worn: dofusWorn, total: DOFUS_SLOTS.length })}</span>
        </header>
        <div className="workshop-dofus-row">
          {DOFUS_SLOTS.map(id => makeSlot(id, { small: true, size: isDesktop ? 76 : 44, tooltipSide: 'top' }))}
        </div>
      </section>
      <div className="workshop-gear-footer">
        {EXTRAS_SLOTS.map(id => makeSlot(id, isDesktop ? { size: 48, wide: 210, tooltipSide: 'top' } : { size: 48, wide: 190, tooltipSide: 'top' }))}
        <span className="workshop-stage-state"><i aria-hidden="true" />{t(stage.show ? 'workshop_animation_on' : 'workshop_animation_off')}</span>
      </div>

      <div data-tool="bonuses"><SetBonusesPanel /></div>
      <BuilderPassivesPanel />

      {openSlot && createPortal(
        <Suspense fallback={null}>
          <ItemCatalog
            slot={openSlot.config}
            slotId={openSlot.id}
            onClose={() => setOpenSlot(null)}
            onAfterEquip={(slotId) => {
              const at = DOFUS_SLOTS.indexOf(slotId)
              const next = at < 0 ? undefined : DOFUS_SLOTS.slice(at + 1).find(id => equipped[id] == null)
              if (next) setOpenSlot({ config: SLOT_MAP[next], id: next })
              else setOpenSlot(null)
            }}
          />
        </Suspense>,
        document.body
      )}

      {sheetSlot && getItem(sheetSlot) && (() => {
        const id = sheetSlot
        const set = setPropsMap.get(id)
        return (
          <ItemSheet
            slotId={id}
            slotLabel={t(slotTKey(id))}
            slotRunes={runes[id]}
            item={getItem(id)!}
            set={set?.setName ? { name: set.setName, count: set.setCount, max: set.setMax } : undefined}
            onClose={() => setSheetSlot(null)}
            onChange={() => { setSheetSlot(null); openCatalog(id) }}
            onRunes={noRuneAction(id, getItem(id)) ? undefined : () => { setSheetSlot(null); setRuneSlot(id) }}
            isCompanion={id === 'companion' && legendaryEligible(getItem(id)?.type)}
            legendary={id === 'companion' ? legendaryAbility(t, legendaryBonus) : null}
            onViewSet={set ? () => { setSheetSlot(null); setOpenSetId(set.setId) } : undefined}
            onUnequip={() => { setSheetSlot(null); unequipItem(id); playUnequip() }}
          />
        )
      })()}

      {runeSlot && getItem(runeSlot) && (
        <Suspense fallback={null}>
          <RuneModal
            slotId={runeSlot}
            item={getItem(runeSlot)!}
            onClose={() => setRuneSlot(null)}
            extraTab={dracoforgeGateOpen() && FORGEABLE_SLOTS.has(runeSlot) ? {
              label: t('beta_tab_dracorunes'),
              locked: dracoApplied?.itemId === getItem(runeSlot)!.ankama_id,
              icon: dracoApplied?.itemId === getItem(runeSlot)!.ankama_id
                ? dracorunes.get(DRACORUNE_IDS[dracoruneShownKind(dracoApplied.rune)])?.image_url
                : undefined,
              content: (
                <Suspense fallback={null}>
                  <DracorunesTab slotId={runeSlot} />
                </Suspense>
              ),
            } : undefined}
          />
        </Suspense>
      )}

      {openSetId != null && setDataMap.get(openSetId) && (
        <Suspense fallback={null}>
          <SetDetailModal
            set={setDataMap.get(openSetId)!}
            onClose={() => setOpenSetId(null)}
          />
        </Suspense>
      )}
    </div>
  )
}

/** Combat passives of the equipped items, wired to the build store. */
function BuilderPassivesPanel() {
  const equipped   = useBuildStore(s => s.equipped)
  const equipment  = useBuildStore(s => s._equipment)
  const sets       = useBuildStore(s => s._sets)
  const passives   = useBuildStore(s => s.passives)
  const setPassive = useBuildStore(s => s.setPassive)
  const legendary  = useBuildStore(s => s.legendaryBonus)
  const setLegendaryBonus = useBuildStore(s => s.setLegendaryBonus)
  const items = useMemo(() => {
    const byId = itemIndex(equipment)
    return ALL_SLOTS.flatMap(slot => {
      const item = equipped[slot] != null ? byId.get(equipped[slot]!) : undefined
      return item ? [item] : []
    })
  }, [equipped, equipment])
  const granted = useMemo(() => {
    const byId = itemIndex(equipment)
    return grantedPassiveIds(Object.values(equipped), sets).flatMap(id => byId.get(id) ?? [])
  }, [equipped, equipment, sets])
  // One store update, so turning everything off is a single undo step.
  const reset = () => useBuildStore.setState({ passives: {} })
  return (
    <div className="px-3 pb-4" data-tool="passives">
      <PassivesPanel
        items={items} granted={granted} state={passives} onChange={setPassive} onReset={reset}
        legendary={equipped.companion ? legendary : null}
        onLegendaryChange={(id, value) => setLegendaryBonus(id, value)}
      />
    </div>
  )
}
