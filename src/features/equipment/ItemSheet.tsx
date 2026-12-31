import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeftRight, ArrowRight, Gem, Layers, LockKeyhole, Pin, Sparkles, Trash2 } from 'lucide-react'
import { Modal } from '@/ui'
import type { AppItem } from '@/data/loaders.ts'
import { isExoticKey, runeStat } from '@/engine/runes.ts'
import { useForgePicks } from '@/features/optimizer/forgePicks.ts'
import { useBuildStore, useDracorunes, type SlotId } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { dracoforgeGateOpen } from '@/data/versionGate.ts'
import { combinedEffects, DRACORUNE_IDS, dracoDisplayEffects, dracoruneShownKind, transformDracorune } from '@/engine/dracorunes.ts'
import { ItemFactsList } from './ItemFacts.tsx'
import { STAT_META, conditionLines, fmtValue, isIgnored, runeIconFallback, runeKeyIconUrl, statIconUrl } from './statDisplay.ts'
import './item-sheet.css'

interface ItemSheetProps {
  slotLabel: string
  item: AppItem
  slotId?: SlotId
  slotRunes?: Record<string, number>
  set?: { name: string; count: number; max: number }
  onClose: () => void
  onChange: () => void
  onRunes?: () => void
  onViewSet?: () => void
  onUnequip: () => void
  /** The companion slot: its "rune" action is the legendary bonus picker, not magesmithing. */
  isCompanion?: boolean
  /** The companion's chosen legendary bonus, standing in for `item.ability`. */
  legendary?: { name: string; text: string } | null
}

// Shared so the selector returns a stable value for a slot without runes.
const NO_RUNES: Readonly<Record<string, number>> = Object.freeze({})

/** An equipped piece: what it does, its runes and conditions, and every
 * action on it with its name written out. */
export function ItemSheet({ slotLabel, item, slotId, slotRunes, set, onClose, onChange, onRunes, onViewSet, onUnequip, isCompanion, legendary }: ItemSheetProps) {
  const { t } = useTranslation()
  const pinned = useForgePicks(s => s.required.includes(item.ankama_id))
  const togglePin = () => useForgePicks.getState().toggleRequired(item.ankama_id)
  const dracoApplied = useDracorunes(s => slotId ? s.applied[slotId] : undefined)
  const dracoActive = slotId != null && dracoforgeGateOpen() && dracoApplied?.itemId === item.ankama_id
  const runesForSlot = useBuildStore(s => (slotId && s.runes[slotId]) || NO_RUNES)
  const weaponTransform = useBuildStore(s => slotId && s.weaponTransforms[slotId])
  const dracoEffects = dracoActive ? transformDracorune(item, runesForSlot, dracoApplied!.rune) : null
  const effectiveItem = dracoEffects ? { ...item, effects: dracoDisplayEffects(item, runesForSlot, dracoEffects) } : item
  const dracorunes = useDataStore(s => s.dracorunes)
  const dracoIcon = dracoActive ? dracorunes.get(DRACORUNE_IDS[dracoruneShownKind(dracoApplied!.rune)])?.image_url : undefined
  const dracoOriginal = dracoActive ? combinedEffects(item, runesForSlot) : null
  const dracoValue = (rows: typeof dracoOriginal, stat: string) => (rows ?? []).filter(e => e.stat === stat).map(e => fmtValue(e.min, e.max)).join(' · ') || '0'
  const dracoChanged = dracoEffects && dracoOriginal
    ? [...new Set([...dracoOriginal, ...dracoEffects].map(e => e.stat))].filter(stat => !isIgnored(stat) && dracoValue(dracoOriginal, stat) !== dracoValue(dracoEffects, stat))
    : []

  // The slot's shortcuts work here too: C, R, P, Delete.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input, textarea, select')) return
    const key = e.key.toLowerCase()
    if (key === 'c') onChange()
    else if (key === 'r' && onRunes) onRunes()
    else if (key === 'p') togglePin()
    else if (key === 'delete' || key === 'backspace') onUnequip()
    else return
    e.preventDefault()
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const conditions = conditionLines(item, t)
  const runes = Object.entries(slotRunes ?? {}).filter(([, v]) => v > 0).sort(([a], [b]) => Number(isExoticKey(b)) - Number(isExoticKey(a)))

  return (
    <Modal open onClose={onClose} title={slotLabel} size="lg">
      <div className="item-sheet">
        <div className="item-sheet-head">
          <span className="item-sheet-art">{item.image_url && <img src={item.image_url} alt="" />}</span>
          <div>
            <h3>{item.name}</h3>
            <p>{t('level')} {item.level} · {t(`item_type_${item.type}`, { defaultValue: item.type })}</p>
            {set && (
              <p className="item-sheet-set">
                <Layers size={13} aria-hidden="true" />
                <span>{set.name} ({set.count}/{set.max})</span>
                {onViewSet && <button type="button" onClick={onViewSet}>{t('view_set')}</button>}
              </p>
            )}
            {dracoActive && (
              <p className="item-sheet-draco">
                {dracoIcon ? <img src={dracoIcon} alt="" /> : <LockKeyhole size={13} aria-hidden="true" />}
                <span>{t('beta_tab_dracorunes')}</span>
              </p>
            )}
          </div>
        </div>

        <div className="item-sheet-body">
          <ItemFactsList item={effectiveItem} lore={false} legendary={legendary} weaponTransform={weaponTransform} />

          {runes.length > 0 && (
            <div role="group" className="item-sheet-section" aria-label={t('magesmithy')}>
              <h4><Sparkles size={12} aria-hidden="true" />{t('magesmithy')}</h4>
              <ul className="item-sheet-runes">
                {runes.map(([stat, value]) => {
                  const meta = STAT_META[runeStat(stat)]
                  const url = runeKeyIconUrl(stat)
                  return (
                    <li key={stat} className={isExoticKey(stat) ? 'is-exotic' : undefined}>
                      {url && <img src={url} onError={runeIconFallback(stat)} alt="" width={16} height={16} />}
                      <b>+{value}</b>
                      <span>{meta ? t(meta.tKey) : runeStat(stat)}</span>
                    </li>
                  )
                })}
              </ul>
              {item.enhanceable === false && <p className="item-sheet-warning">{t('runes_fixed_carried')}</p>}
            </div>
          )}

          {dracoChanged.length > 0 && (
            <div role="group" className="item-sheet-section" aria-label={t('beta_tab_dracorunes')}>
              <h4>{dracoIcon ? <img src={dracoIcon} alt="" width={12} height={12} /> : <LockKeyhole size={12} aria-hidden="true" />}{t('beta_tab_dracorunes')}</h4>
              <ul className="item-sheet-runes item-sheet-dracorunes">
                {dracoChanged.map(stat => {
                  const meta = STAT_META[stat]
                  return (
                    <li key={stat}>
                      {meta?.icon && <img src={statIconUrl(meta.icon)} alt="" width={16} height={16} />}
                      <span className="item-sheet-draco-before">{dracoValue(dracoOriginal, stat)}</span>
                      <ArrowRight size={12} aria-hidden="true" />
                      <b>{dracoValue(dracoEffects, stat)}</b>
                      <span>{meta ? t(meta.tKey) : stat}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          {conditions.length > 0 && (
            <div role="group" className="item-sheet-section" aria-label={t('conditions')}>
              <h4>{t('conditions')}</h4>
              <ul className="item-sheet-conditions">
                {conditions.map(({ icon, text }) => (
                  <li key={text}>
                    {icon && <img src={statIconUrl(icon)} alt="" width={14} height={14} />}
                    {text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="item-sheet-actions">
          <button type="button" onClick={onChange} aria-keyshortcuts="C">
            <ArrowLeftRight size={15} aria-hidden="true" />{t('item_sheet_change')}<kbd aria-hidden="true">C</kbd>
          </button>
          {onRunes && (
            <button type="button" onClick={onRunes} aria-keyshortcuts="R">
              {isCompanion ? <Gem size={15} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
              {t(isCompanion ? 'legendary_title' : 'magesmithy')}<kbd aria-hidden="true">R</kbd>
            </button>
          )}
          <button type="button" aria-pressed={pinned} onClick={togglePin} aria-keyshortcuts="P">
            <Pin size={15} aria-hidden="true" />{t(pinned ? 'slot_unpin_forge' : 'slot_pin_forge')}<kbd aria-hidden="true">P</kbd>
          </button>
          <button type="button" className="is-danger" onClick={onUnequip} aria-keyshortcuts="Delete">
            <Trash2 size={15} aria-hidden="true" />{t('item_sheet_remove')}<kbd aria-hidden="true">{t('key_delete')}</kbd>
          </button>
        </div>
      </div>
    </Modal>
  )
}
