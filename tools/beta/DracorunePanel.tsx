import { useId, useState } from 'react'
import { ArrowRight, BookOpen, LockKeyhole, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FORGEABLE_SLOTS } from '../../src/features/equipment/transcendence.ts'
import { STAT_META, fmtValue, isIgnored } from '../../src/features/equipment/statDisplay.ts'
import { ALL_SLOTS, type SlotId } from '../../src/store/buildStore.ts'
import { applyDracorune, useBuildStore, useDracorunes } from './buildStore.ts'
import { combinedEffects, dracoruneIssue, ELEMENTS, DRACORUNE_IDS, transformDracorune, type Element, type ResistanceElement, type Dracorune } from './dracorunes.ts'

export type RuneDescription = { ankama_id: number; name: string; description: string; image_urls?: { icon?: string } }
const KINDS = [...ELEMENTS, 'ivory', 'ebony'] as const
type Kind = typeof KINDS[number]

export function DracorunePanel({ descriptions, onChooseEquipment }: { descriptions: RuneDescription[]; onChooseEquipment: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const b = useBuildStore()
  const applied = useDracorunes(s => s.applied)
  const slots = ALL_SLOTS.filter(slot => FORGEABLE_SLOTS.has(slot) && b.equipped[slot] != null)
  const [chosenSlot, setSlot] = useState<SlotId>('hat')
  const slot = slots.includes(chosenSlot) ? chosenSlot : slots[0]
  const [kind, setKind] = useState<Kind>('air')
  const [from, setFrom] = useState<ResistanceElement>('earth')
  const [to, setTo] = useState<ResistanceElement>('fire')
  const item = slot ? b._equipment.find(it => it.ankama_id === b.equipped[slot]) : undefined
  const selection = slot && applied[slot]?.itemId === item?.ankama_id ? applied[slot] : undefined
  const rune: Dracorune = selection?.rune ?? (kind === 'ebony' ? { kind } : kind === 'ivory' ? { kind, from, to } : { kind: 'element', from: from === 'neutral' ? 'earth' : from, to: kind })
  const shownKind = rune.kind === 'element' ? rune.to : rune.kind
  const original = item ? combinedEffects(item, b.runes[slot] ?? {}) : []
  const effects = item ? transformDracorune(item, b.runes[slot] ?? {}, rune) : null
  const issue = item ? dracoruneIssue(item, b.runes[slot] ?? {}, rune) : null
  const stats = [...new Set([...original, ...(effects ?? [])].map(e => e.stat))].filter(stat => !isIgnored(stat) && (original.some(e => e.stat === stat && (e.min || e.max)) || effects?.some(e => e.stat === stat && (e.min || e.max))))
  const label = (stat: string) => STAT_META[stat] ? t(STAT_META[stat].tKey) : stat
  const value = (rows: typeof original, stat: string) => rows.filter(e => e.stat === stat).map(e => fmtValue(e.min, e.max)).join(' · ') || '0'
  const changed = stats.filter(stat => effects && value(original, stat) !== value(effects, stat))
  const unchanged = stats.filter(stat => !changed.includes(stat))
  const description = descriptions.find(d => d.ankama_id === DRACORUNE_IDS[shownKind])
  const name = (k: Kind) => descriptions.find(d => d.ankama_id === DRACORUNE_IDS[k])?.name ?? t('beta_draco_' + k)
  function chooseKind(next: Kind) {
    setKind(next)
    if (!item || next === 'ebony') return
    const elements = next === 'ivory' ? [...ELEMENTS, 'neutral'] as const : ELEMENTS
    for (const source of elements) for (const target of next === 'ivory' ? elements : [next]) {
      const candidate: Dracorune = next === 'ivory' ? { kind: 'ivory', from: source, to: target } : { kind: 'element', from: source as Element, to: next }
      if (transformDracorune(item, b.runes[slot] ?? {}, candidate)) { setFrom(source); setTo(target); return }
    }
  }
  const rows = (names: string[]) => names.map(stat => <tr key={stat}><th scope="row">{label(stat)}</th><td>{value(original, stat)}</td><td>{value(effects!, stat)}</td></tr>)
  return <section className="beta-dracos" aria-labelledby={id + '-title'}>
    <header className="beta-draco-heading"><div><p className="beta-eyebrow">{t('beta_draco_lab')}</p><h2 id={id + '-title'}>{t('beta_dracorunes')}</h2><p>{t('beta_draco_intro')}</p></div></header>
    <details className="beta-draco-help"><summary><BookOpen size={16} aria-hidden="true" />{t('beta_draco_how')}</summary><ol>{['prepare', 'choose', 'preview', 'apply'].map(step => <li key={step}>{t('beta_draco_help_' + step)}</li>)}</ol><p className="beta-notice">{t('beta_draco_local_reversal')}</p><p>{t('beta_draco_weapon_exception')}</p></details>
    {!item ? <div className="beta-draco-empty"><h3>{t('beta_draco_equip_first')}</h3><p>{t('beta_draco_empty_hint')}</p><button type="button" onClick={onChooseEquipment}>{t('beta_tab_equipment')}</button></div> : <>
      <fieldset className="beta-draco-step"><legend>{t('beta_draco_step_piece')}</legend><label htmlFor={id + '-piece'}>{t('beta_piece')}</label><select id={id + '-piece'} value={slot} onChange={e => setSlot(e.target.value as SlotId)}>{slots.map(s => <option key={s} value={s}>{t('slot_' + s)}: {b._equipment.find(it => it.ankama_id === b.equipped[s])?.name}</option>)}</select><div className="beta-draco-item">{item.image_url && <img src={item.image_url} width="48" height="48" alt="" />}<div><strong>{item.name}</strong><p>{t('beta_draco_preview_runes')}</p></div></div></fieldset>
      {selection ? <div className="beta-draco-applied" role="status"><LockKeyhole size={18} aria-hidden="true" /><div><strong>{t('beta_draco_applied', { name: name(shownKind) })}</strong><p>{t('beta_draco_locked')}</p></div></div> : <fieldset className="beta-draco-step"><legend>{t('beta_draco_step_rune')}</legend><div className="beta-draco-choices">{KINDS.map(k => {
        const d = descriptions.find(row => row.ankama_id === DRACORUNE_IDS[k])
        return <label key={k} className={'beta-draco-choice' + (kind === k ? ' is-selected' : '')}><input type="radio" name={id + '-kind'} value={k} checked={kind === k} onChange={() => chooseKind(k)} />{d?.image_urls?.icon && <img src={d.image_urls.icon} width="36" height="36" alt="" />}<span><strong>{name(k)}</strong><small>{t(k === 'ivory' ? 'beta_draco_family_resistance' : k === 'ebony' ? 'beta_draco_family_power' : 'beta_draco_family_element', { element: t('elem_' + k) })}</small></span></label>
      })}</div>{kind !== 'ebony' && <div className="beta-controls"><label>{t('beta_from')}<select value={from === 'neutral' && kind !== 'ivory' ? 'earth' : from} onChange={e => setFrom(e.target.value as ResistanceElement)}>{(kind === 'ivory' ? [...ELEMENTS, 'neutral'] : ELEMENTS).map(el => <option key={el} value={el}>{t('elem_' + el)}</option>)}</select></label><ArrowRight size={18} aria-hidden="true" />{kind === 'ivory' ? <label>{t('beta_to')}<select value={to} onChange={e => setTo(e.target.value as ResistanceElement)}>{[...ELEMENTS, 'neutral'].map(el => <option key={el} value={el}>{t('elem_' + el)}</option>)}</select></label> : <p>{t('elem_' + kind)}</p>}</div>}</fieldset>}
      {description && <details className="beta-rune-description"><summary>{t('beta_draco_game_description')}</summary><p>{description.description}</p></details>}
      {shownKind === 'ebony' && <p className="beta-notice">{t('beta_ebony_assumptions')}</p>}
      <section className="beta-draco-preview" aria-labelledby={id + '-preview'}><h3 id={id + '-preview'}>{t('beta_draco_step_preview')}</h3>{!effects ? <p className="beta-draco-incompatible" id={id + '-issue'} role="status">{t('beta_draco_issue_' + (issue ?? 'source'))}</p> : <><p className="beta-draco-summary">{rune.kind !== 'ebony' && <strong>{t('elem_' + rune.from)} → {t('elem_' + rune.to)} · </strong>}{t('beta_draco_changed', { count: changed.length })}</p><div className="beta-table-scroll"><table><caption className="sr-only">{t('beta_draco_comparison', { name: item.name })}</caption><thead><tr><th scope="col">{t('beta_stat')}</th><th scope="col">{t('beta_before')}</th><th scope="col">{t('beta_after')}</th></tr></thead><tbody>{rows(changed)}</tbody></table></div>{unchanged.length > 0 && <details><summary>{t('beta_draco_unchanged', { count: unchanged.length })}</summary><div className="beta-table-scroll"><table><thead className="sr-only"><tr><th scope="col">{t('beta_stat')}</th><th scope="col">{t('beta_before')}</th><th scope="col">{t('beta_after')}</th></tr></thead><tbody>{rows(unchanged)}</tbody></table></div></details>}</>}</section>
      <div className="beta-draco-actions">{selection ? <button type="button" onClick={() => applyDracorune(slot, null)}><RotateCcw size={16} aria-hidden="true" />{t('beta_draco_remove')}</button> : <button type="button" className="beta-draco-apply" disabled={!effects} aria-describedby={!effects ? id + '-issue' : undefined} onClick={() => applyDracorune(slot, rune)}>{t('beta_draco_apply_named', { name: name(shownKind) })}</button>}<p>{t(selection ? 'beta_draco_restore_hint' : 'beta_draco_apply_hint')}</p></div>
    </>}
  </section>
}
