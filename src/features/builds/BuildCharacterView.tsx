import { memo, useEffect, useMemo, useState, Suspense, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import type { SlotId, BuildSnapshot } from '@/store/buildStore.ts'
import { ALL_SLOTS } from '@/store/buildStore.ts'
import { SlotIcon } from '@/ui'
import { ItemHoverTooltip } from '@/features/equipment/ItemHoverTooltip.tsx'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import { LazyCharacterStage, useCharacterStage } from '@/components/useCharacterStage.ts'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { combinedEffects, DRACORUNE_IDS, dracoDisplayEffects, dracoruneShownKind, transformDracorune, type Dracorune } from '@/engine/dracorunes.ts'

const LEFT: SlotId[] = ['hat', 'cape', 'weapon', 'shield', 'companion']
const GEAR_SLOTS: SlotId[] = ['hat', 'cape', 'shield']
const RIGHT: SlotId[] = ['amulet', 'ring1', 'ring2', 'belt', 'boots']
const DOFUS: SlotId[] = ['dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6']

/** The animated character of the build: its class, gender and companion. */
export type BuildStage = { breed: number; gender: 'male' | 'female' }

type Hovered = { item: AppItem; slot: SlotId; rect: DOMRect }

function useNarrow() {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const q = matchMedia('(max-width: 700px)')
    const on = () => setNarrow(q.matches)
    on()
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  return narrow
}

/** A published build's gear around its character, as in the workshop: five
 * slots each side, the Dofus row below, the sidekick by the stage. Hovering
 * or focusing a piece shows its tooltip with the build's magesmithy. */
export const BuildCharacterView = memo(function BuildCharacterView({ snapshot, equipment, itemsById, sets, portrait, classLabel, level, stage }: {
  snapshot:   BuildSnapshot
  equipment:  AppItem[] | null
  /** The caller's id → item map of `equipment`, when it already has one. */
  itemsById?: Map<number, AppItem>
  /** The game's sets, so a piece's tooltip says which set it belongs to and how many of it are worn. */
  sets?:      AppSet[] | null
  portrait?:  string
  classLabel: string
  level:      number
  /** Animated character in the middle (when the player has 3D on); the portrait otherwise. */
  stage?:     BuildStage
}) {
  const { t } = useTranslation()
  const [hovered, setHovered] = useState<Hovered | null>(null)
  const characterStage = useCharacterStage(stage ? `${stage.breed}-${stage.gender}` : undefined)
  const narrow = useNarrow()
  const showStage = Boolean(stage) && characterStage.show
  const companionId = snapshot.e[ALL_SLOTS.indexOf('companion')] ?? undefined
  const map = useMemo(() => itemsById ?? new Map((equipment ?? []).map(it => [it.ankama_id, it])), [itemsById, equipment])
  const dracorunes = useDataStore(s => s.dracorunes)
  const setFor = useMemo(() => {
    const byId = new Map((sets ?? []).map(set => [set.ankama_id, set]))
    const worn = new Map<number, number>()
    for (const id of new Set(snapshot.e)) {
      const setId = id != null ? map.get(id)?.set_id : null
      if (setId != null) worn.set(setId, (worn.get(setId) ?? 0) + 1)
    }
    return (item: AppItem) => {
      const set = item.set_id != null ? byId.get(item.set_id) : undefined
      if (!set) return undefined
      const tiers = Object.keys(set.bonuses).map(Number).sort((a, b) => a - b)
      return { name: set.name, count: worn.get(set.ankama_id) ?? 0, max: tiers.at(-1) ?? 0 }
    }
  }, [sets, snapshot.e, map])
  const itemFor = (slot: SlotId) => {
    const id = snapshot.e[ALL_SLOTS.indexOf(slot)]
    return id != null ? map.get(id) : undefined
  }
  const slotName = (slot: SlotId) => t(`slot_${slot}`)
  const dracoRune = (slot: SlotId, item: AppItem): Dracorune | null => {
    const entry = snapshot.dr?.[slot]
    if (!entry || entry.i !== item.ankama_id) return null
    return (entry.k === 'ebony' ? { kind: 'ebony' } : { kind: entry.k, from: entry.f, to: entry.t }) as Dracorune
  }
  const show = (slot: SlotId, item: AppItem) => (e: { currentTarget: HTMLElement }) =>
    setHovered({ item, slot, rect: e.currentTarget.getBoundingClientRect() })
  const hide = () => setHovered(null)

  const tile = (slot: SlotId) => {
    const item = itemFor(slot)
    if (!item) {
      return (
        <span key={slot} className="detail-tile is-empty" role="img" aria-label={t('build_slot_empty', { slot: slotName(slot) })}>
          <SlotIcon slot={slot} />
        </span>
      )
    }
    return (
      <span key={slot} className={'detail-tile' + (item.set_id != null ? ' is-set' : '')} tabIndex={0}
        onMouseEnter={show(slot, item)} onMouseLeave={hide} onFocus={show(slot, item)} onBlur={hide}>
        {item.image_url
          ? <img src={item.image_url} alt={`${slotName(slot)}: ${item.name}`} loading="lazy" />
          : <span role="img" aria-label={`${slotName(slot)}: ${item.name}`}><SlotIcon slot={slot} /></span>}
      </span>
    )
  }
  const worn = [...LEFT, ...RIGHT, ...DOFUS].filter(slot => itemFor(slot)).length
  const sidekick = itemFor('sidekick')
  const portraitImage = <img className="detail-stage-portrait" src={portrait} alt={classLabel} />
  const logoUrl = stage ? CLASS_DATA.find(c => c.breed === stage.breed)?.logoUrl : undefined

  return (
    <section className="detail-gear" aria-labelledby="detail-gear-title">
      <div className="detail-section-head">
        <h2 id="detail-gear-title">{t('build_gear')}</h2>
        <span>{t('build_worn', { count: worn, total: 16 })}</span>
      </div>
      <div className="detail-stage-grid">
        <div className="detail-slots">{LEFT.map(tile)}</div>
        <div className="detail-stage" style={logoUrl ? ({ '--logo': `url(${logoUrl})` } as CSSProperties) : undefined}>
          {showStage && stage ? (
            <Suspense fallback={portraitImage}>
              <LazyCharacterStage
                breed={stage.breed}
                gender={stage.gender}
                companion={companionId}
                gear={GEAR_SLOTS.map(slot => snapshot.e[ALL_SLOTS.indexOf(slot)]).filter((id): id is number => id != null)}
                width={narrow ? 150 : 240}
                height={narrow ? 236 : 330}
                onError={characterStage.fail}
              />
            </Suspense>
          ) : portraitImage}
          <p>
            {classLabel}
            <span>{t('level_short', { level })}</span>
          </p>
          {sidekick && <span className="detail-sidekick">{tile('sidekick')}</span>}
        </div>
        <div className="detail-slots">{RIGHT.map(tile)}</div>
        <div className="detail-dofus">{DOFUS.map(tile)}</div>
      </div>
      <p className="detail-gear-hint">{t('build_gear_hint')}</p>
      {hovered && (() => {
        const rune = dracoRune(hovered.slot, hovered.item)
        const effects = rune ? transformDracorune(hovered.item, snapshot.r?.[hovered.slot] ?? {}, rune) : null
        const effectiveItem = effects ? { ...hovered.item, effects: dracoDisplayEffects(hovered.item, snapshot.r?.[hovered.slot] ?? {}, effects) } : hovered.item
        const dracoIcon = rune ? dracorunes.get(DRACORUNE_IDS[dracoruneShownKind(rune)])?.image_url : undefined
        const dracoOriginal = effects ? combinedEffects(hovered.item, snapshot.r?.[hovered.slot] ?? {}) : undefined
        const transform = snapshot.wt?.[hovered.slot]
        return (
          <ItemHoverTooltip
            item={effectiveItem}
            anchor={hovered.rect}
            runes={snapshot.r?.[hovered.slot]}
            forjamagoName={snapshot.fn?.[hovered.slot]}
            weaponTransform={transform ? { element: transform.el, ratio: transform.r } : null}
            set={setFor(hovered.item)}
            dracoApplied={rune ? (dracoIcon ?? null) : undefined}
            dracoOriginal={dracoOriginal}
            dracoTransformed={effects ?? undefined}
          />
        )
      })()}
    </section>
  )
})
