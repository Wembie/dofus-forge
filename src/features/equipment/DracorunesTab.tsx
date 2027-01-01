import { useId, useState } from 'react'
import { ArrowRight, BookOpen, LockKeyhole, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { STAT_META, fmtValue, isIgnored, statIconUrl } from './statDisplay.ts'
import { canTransformWeapon } from './runeRules.ts'
import { WeaponTransformControls } from './RuneModal.tsx'
import { useShallow } from 'zustand/react/shallow'
import { useDataStore } from '@/store/dataStore.ts'
import { applyDracorune, useBuildStore, useDracorunes, type SlotId } from '@/store/buildStore.ts'
import {
  combinedEffects,
  dracoruneIssue,
  ELEMENTS,
  DRACORUNE_IDS,
  transformDracorune,
  type Element,
  type ResistanceElement,
  type Dracorune,
} from '@/engine/dracorunes.ts'

const KINDS = [...ELEMENTS, 'ivory', 'ebony'] as const
type Kind = typeof KINDS[number]

/**
 * Dracorunas (Dofus 3.8) tab inside the magesmithy modal: pick a forging
 * conversion for the equipped piece, preview its effect, apply or remove it.
 * Only rendered for forgeable slots once src/data/versionGate.ts opens.
 */
export function DracorunesTab({ slotId: slot }: { slotId: SlotId }) {
  const { t } = useTranslation()
  const id = useId()
  const b = useBuildStore(useShallow(s => ({ _equipment: s._equipment, equipped: s.equipped, runes: s.runes })))
  const applied = useDracorunes(s => s.applied)
  const dracorunes = useDataStore(s => s.dracorunes)
  const [kind, setKind] = useState<Kind>('air')
  const [from, setFrom] = useState<ResistanceElement>('earth')
  const [to, setTo] = useState<ResistanceElement>('fire')
  const item = b._equipment.find(it => it.ankama_id === b.equipped[slot])
  const selection = applied[slot]?.itemId === item?.ankama_id ? applied[slot] : undefined
  const rune: Dracorune = selection?.rune ?? (kind === 'ebony' ? { kind } : kind === 'ivory' ? { kind, from, to } : { kind: 'element', from: from === 'neutral' ? 'earth' : from, to: kind })
  const shownKind = rune.kind === 'element' ? rune.to : rune.kind
  const original = item ? combinedEffects(item, b.runes[slot] ?? {}) : []
  const fixed = item?.enhanceable === false && !selection
  const effects = item && !fixed ? transformDracorune(item, b.runes[slot] ?? {}, rune) : null
  const issue = item ? dracoruneIssue(item, b.runes[slot] ?? {}, rune) : null
  const stats = [...new Set([...original, ...(effects ?? [])].map(e => e.stat))].filter(stat => !isIgnored(stat) && (original.some(e => e.stat === stat && (e.min || e.max)) || effects?.some(e => e.stat === stat && (e.min || e.max))))
  const label = (stat: string) => STAT_META[stat] ? t(STAT_META[stat].tKey) : stat
  const value = (rows: typeof original, stat: string) => rows.filter(e => e.stat === stat).map(e => fmtValue(e.min, e.max)).join(' · ') || '0'
  const changed = stats.filter(stat => effects && value(original, stat) !== value(effects, stat))
  const unchanged = stats.filter(stat => !changed.includes(stat))
  // The 6 Dracorune items themselves (names/icons/flavor text) are resources,
  // not equipment: scripts/fetch-dracorunes.ts ships them on their own.
  const dracoItem = (k: Kind) => dracorunes.get(DRACORUNE_IDS[k])
  const description = dracoItem(shownKind)
  const name = (k: Kind) => dracoItem(k)?.name ?? t(k === 'air' ? 'beta_draco_air' : k === 'water' ? 'beta_draco_water' : k === 'earth' ? 'beta_draco_earth' : k === 'fire' ? 'beta_draco_fire' : k === 'ivory' ? 'beta_draco_ivory' : 'beta_draco_ebony')
  const elemLabel = (el: Element | 'neutral') => t(el === 'air' ? 'elem_air' : el === 'water' ? 'elem_water' : el === 'earth' ? 'elem_earth' : el === 'fire' ? 'elem_fire' : 'elem_neutral')
  const elemIcon = (el: Element | 'neutral') => el === 'air' ? 'agility' : el === 'water' ? 'chance' : el === 'earth' ? 'strength' : el === 'fire' ? 'intelligence' : 'neutral_resistance'
  const elemPicker = (options: readonly ResistanceElement[], value: ResistanceElement, onChange: (el: ResistanceElement) => void, ariaLabel: string) => (
    <div className="runes-elements" role="group" aria-label={ariaLabel}>
      {options.map(el => {
        const icon = elemIcon(el)
        return <button key={el} type="button" aria-pressed={value === el} onClick={() => onChange(el)}>
          {icon && <img src={statIconUrl(icon)} alt="" />}
          {elemLabel(el)}
        </button>
      })}
    </div>
  )
  function chooseKind(next: Kind) {
    setKind(next)
    if (!item || next === 'ebony') return
    const elements = next === 'ivory' ? [...ELEMENTS, 'neutral'] as const : ELEMENTS
    for (const source of elements) for (const target of next === 'ivory' ? elements : [next]) {
      const candidate: Dracorune = next === 'ivory' ? { kind: 'ivory', from: source, to: target } : { kind: 'element', from: source as Element, to: next }
      if (transformDracorune(item, b.runes[slot] ?? {}, candidate)) { setFrom(source); setTo(target); return }
    }
  }
  const rows = (names: string[]) => names.map(stat => {
    const icon = STAT_META[stat]?.icon
    return <tr key={stat}><th scope="row">{icon && <img className="rune-art is-stat" src={statIconUrl(icon)} alt="" />}{label(stat)}</th><td>{value(original, stat)}</td><td>{value(effects!, stat)}</td></tr>
  })
  return <section className="beta-dracos" aria-labelledby={id + '-title'}>
    <h3 className="sr-only" id={id + '-title'}>{t('beta_tab_dracorunes')}</h3><p className="beta-draco-intro">{t('beta_draco_intro')}</p>
    <details className="beta-draco-help"><summary><BookOpen size={16} aria-hidden="true" />{t('beta_draco_how')}</summary><ol>{['prepare', 'choose', 'preview', 'apply'].map(step => <li key={step}>{t(step === 'prepare' ? 'beta_draco_help_prepare' : step === 'choose' ? 'beta_draco_help_choose' : step === 'preview' ? 'beta_draco_help_preview' : 'beta_draco_help_apply')}</li>)}</ol><p className="beta-notice">{t('beta_draco_local_reversal')}</p><p>{t('beta_draco_weapon_exception')}</p></details>
    {!item ? <p>{t('beta_draco_equip_first')}</p> : <div className="runes-layout">
      <div className="runes-pick">
        <p className="beta-draco-piece-note">{t('beta_draco_preview_runes')}</p>
        {selection ? <div className="beta-draco-applied" role="status"><LockKeyhole size={18} aria-hidden="true" /><div><strong>{t('beta_draco_applied', { name: name(shownKind) })}</strong><p>{t('beta_draco_locked')}</p></div></div> : <fieldset className="beta-draco-step"><legend>{t('beta_draco_step_rune')}</legend><div className="beta-draco-choices">{KINDS.map(k => {
          const d = dracoItem(k)
          return <label key={k} className={'beta-draco-choice' + (kind === k ? ' is-selected' : '')}><input type="radio" name={id + '-kind'} value={k} checked={kind === k} onChange={() => chooseKind(k)} />{d?.image_url && <img src={d.image_url} width="36" height="36" alt="" />}<span><strong>{name(k)}</strong><small>{t(k === 'ivory' ? 'beta_draco_family_resistance' : k === 'ebony' ? 'beta_draco_family_power' : 'beta_draco_family_element', { element: elemLabel(k === 'ivory' || k === 'ebony' ? 'neutral' : k) })}</small></span></label>
        })}</div>{kind !== 'ebony' && <div className="beta-controls">
          <div className="beta-controls-group">
            <span className="beta-controls-label">{t('beta_from')}</span>
            {elemPicker(kind === 'ivory' ? [...ELEMENTS, 'neutral'] : ELEMENTS, from === 'neutral' && kind !== 'ivory' ? 'earth' : from, setFrom, t('beta_from'))}
          </div>
          <ArrowRight size={18} aria-hidden="true" className="beta-controls-arrow" />
          {kind === 'ivory'
            ? <div className="beta-controls-group"><span className="beta-controls-label">{t('beta_to')}</span>{elemPicker([...ELEMENTS, 'neutral'], to, setTo, t('beta_to'))}</div>
            : <div className="beta-controls-group"><span className="beta-controls-label">{t('beta_to')}</span><span className="beta-draco-fixed-elem">{elemIcon(kind as Element) && <img src={statIconUrl(elemIcon(kind as Element)!)} alt="" />}{elemLabel(kind as Element)}</span></div>}
        </div>}</fieldset>}
        {description?.description && <details className="beta-rune-description"><summary>{t('beta_draco_game_description')}</summary><p>{description.description}</p></details>}
        {shownKind === 'ebony' && <p className="beta-notice">{t('beta_ebony_assumptions')}</p>}
        {slot === 'weapon' && canTransformWeapon(item) && <div className="beta-draco-weapon"><p>{t('beta_draco_weapon_exception')}</p><WeaponTransformControls slotId={slot} item={item} /></div>}
      </div>
      <div className="runes-piece">
        <section className="beta-draco-preview" aria-labelledby={id + '-preview'}><h3 id={id + '-preview'}>{t('beta_draco_step_preview')}</h3>{!effects ? <p className="beta-draco-incompatible" id={id + '-issue'} role="status">{t(fixed ? 'runes_block_fixed' : issue === 'slot' ? 'beta_draco_issue_slot' : issue === 'forbidden' ? 'beta_draco_issue_forbidden' : issue === 'same' ? 'beta_draco_issue_same' : issue === 'target' ? 'beta_draco_issue_target' : issue === 'target_rune' ? 'beta_draco_issue_target_rune' : 'beta_draco_issue_source')}</p> : <><p className="beta-draco-summary">{rune.kind !== 'ebony' && <strong>{elemLabel(rune.from)} → {elemLabel(rune.to)} · </strong>}{t('beta_draco_changed', { count: changed.length })}</p><div className="beta-table-scroll"><table><caption className="sr-only">{t('beta_draco_comparison', { name: item.name })}</caption><thead><tr><th scope="col">{t('beta_stat')}</th><th scope="col">{t('beta_before')}</th><th scope="col">{t('beta_after')}</th></tr></thead><tbody>{rows(changed)}</tbody></table></div>{unchanged.length > 0 && <details><summary>{t('beta_draco_unchanged', { count: unchanged.length })}</summary><div className="beta-table-scroll"><table><thead className="sr-only"><tr><th scope="col">{t('beta_stat')}</th><th scope="col">{t('beta_before')}</th><th scope="col">{t('beta_after')}</th></tr></thead><tbody>{rows(unchanged)}</tbody></table></div></details>}</>}</section>
        <div className="beta-draco-actions">{selection ? <button type="button" onClick={() => applyDracorune(slot, null)}><RotateCcw size={16} aria-hidden="true" />{t('beta_draco_remove')}</button> : <button type="button" className="beta-draco-apply site-primary" disabled={!effects} aria-describedby={!effects ? id + '-issue' : undefined} onClick={() => applyDracorune(slot, rune)}>{t('beta_draco_apply_named', { name: name(shownKind) })}</button>}<p>{t(selection ? 'beta_draco_restore_hint' : 'beta_draco_apply_hint')}</p></div>
      </div>
    </div>}
  </section>
}
