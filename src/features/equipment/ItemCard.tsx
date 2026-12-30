import { useTranslation } from 'react-i18next'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import type { AppEffect, AppItem, AppCondition } from '@/data/loaders.ts'
import { WEAPON_ATTACK_IDS, IGNORED_EFFECT_IDS } from '@/engine/statMap.ts'
import { isExoticKey, runeStat } from '@/engine/runes.ts'
import { WEAPON_ATTACK_STAT, IS_STEAL } from '@/features/spells/spellCalc.ts'
import { STAT_META, WEAPON_MOVES, isIgnored, fmtValue, statIconUrl, runeKeyIconUrl, runeIconFallback } from './statDisplay.ts'
import { ItemSpellEffects } from './ItemSpellEffects.tsx'
import './item-card.css'

type Line = { stat: string; min: number; max: number; transformed?: boolean }

export interface ItemCardProps {
  item: AppItem
  runes?: Record<string, number>
  forjamagoName?: string
  /** A transformed weapon's neutral attack, shown in the chosen element. */
  weaponTransform?: { element: string; ratio: number } | null
  set?: { name: string; count: number; max: number; nextBonus?: string }
  /** The companion's chosen legendary bonus: shown as the item's own ability
   * (it isn't one — fetched item data never carries it), same spot the game
   * shows a legendary pet's spell right in its own tooltip. */
  legendary?: { name: string; text: string } | null
  /** Set when `item.effects` already reflects an applied Dracorune conversion;
   * its icon when the catalog has it, null once applied but still unresolved. */
  dracoApplied?: string | null
  /** The piece's effects (magesmithy runes included) before that conversion,
   * so the card can show exactly what the Dracorune changed. */
  dracoOriginal?: AppEffect[]
  /** The raw, unfiltered conversion result: `item.effects` itself may have
   * dropped an unchanged, rune-only stat (so it isn't duplicated against
   * Forjamagia) — this is what the Dracorunas diff must compare against,
   * or an untouched stat like it would wrongly look zeroed by the rune. */
  dracoTransformed?: AppEffect[]
}

/**
 * Everything about one item, as the hover card shows it on the workshop's
 * slots and on a published build: name, ability, attack, effects, spell
 * effects, magesmithy, set, conditions and lore. Flat and quiet; each section
 * is separated by a thin rule.
 */
export function ItemCard({ item, runes, forjamagoName, weaponTransform, set, legendary, dracoApplied, dracoOriginal, dracoTransformed }: ItemCardProps) {
  const { t } = useTranslation()
  const isWeapon = item.slot === 'weapon' || item.ap_cost != null
  const all = item.effects.filter(e => (!isIgnored(e.stat) || (isWeapon && e.stat in WEAPON_MOVES)) && (e.effect_id == null || !IGNORED_EFFECT_IDS.has(e.effect_id)))
  const dracoValue = (rows: AppEffect[], stat: string) => rows.filter(e => e.stat === stat).map(e => fmtValue(e.min, e.max)).join(' · ') || '0'
  const dracoChanged = dracoOriginal && dracoTransformed
    ? [...new Set([...dracoOriginal, ...dracoTransformed].map(e => e.stat))].filter(stat => !isIgnored(stat) && dracoValue(dracoOriginal, stat) !== dracoValue(dracoTransformed, stat))
    : []
  const isAttack = (e: (typeof all)[number]) => e.effect_id != null && WEAPON_ATTACK_IDS.has(e.effect_id)
  const rawAttack = isWeapon ? all.filter(isAttack) : []
  const stats = isWeapon ? all.filter(e => !isAttack(e)) : all
  const attack: Line[] = weaponTransform && isWeapon
    ? rawAttack.map(e => {
        if (WEAPON_ATTACK_STAT[e.stat] !== 'neutral') return e
        const element = weaponTransform.element.charAt(0).toUpperCase() + weaponTransform.element.slice(1)
        const r = weaponTransform.ratio / 100
        // Neutral damage or steal alike; the game rounds transformed damage down.
        return { ...e, stat: `${element} ${IS_STEAL(e.stat) ? 'steal' : 'damage'}`, min: Math.floor(e.min * r), max: e.max > 0 ? Math.floor(e.max * r) : 0, transformed: true }
      })
    : rawAttack
  const activeRunes = Object.entries(runes ?? {}).filter(([, v]) => v > 0).sort(([a], [b]) => Number(isExoticKey(b)) - Number(isExoticKey(a)))
  const ability = item.ability?.split('\n').filter(Boolean)
    ?? (legendary ? [legendary.name, legendary.text] : [])

  const line = (e: Line, i: number, kind: 'attack' | 'stat') => {
    const move = WEAPON_MOVES[e.stat]
    const meta = STAT_META[e.stat]
    const icon = (move ?? meta)?.icon
    const value = kind === 'attack'
      ? (e.min === e.max || e.max === 0 ? String(e.min) : `${e.min} ${t('range_sep_neg')} ${e.max}`)
      : fmtValue(e.min, e.max, t('range_sep_neg'))
    return (
      <li key={i} className={e.min < 0 && kind === 'stat' ? 'is-negative' : undefined} style={meta?.color ? { color: meta.color } : undefined}>
        {icon ? <img src={statIconUrl(icon)} alt="" width={13} height={13} /> : <i />}
        {move
          ? <span>{t(move.tKey, { cells: e.min })}</span>
          : <><b>{value}</b><span>{meta ? t(meta.tKey) : e.stat}</span>{e.transformed && <small>{weaponTransform!.ratio}%</small>}</>}
      </li>
    )
  }

  return (
    <div className="item-card">
      <header className="item-card-head">
        <p className="item-card-name">{item.name}</p>
        <p className="item-card-meta">{t('level')} {item.level} · {item.type}</p>
        {set && <p className="item-card-set">{set.name} <span>{set.count}/{set.max}</span></p>}
        {dracoApplied !== undefined && (
          <p className="item-card-draco">
            {dracoApplied ? <img src={dracoApplied} alt="" /> : <LockKeyhole size={12} aria-hidden="true" />}
            <span>{t('beta_tab_dracorunes')}</span>
          </p>
        )}
      </header>

      {ability.length > 0 && (
        <section className="item-card-ability">
          {ability.map((text, i) => <p key={i} className={i === 0 ? 'is-title' : undefined}>{text}</p>)}
        </section>
      )}

      {attack.length > 0 && (
        <section>
          <h4>{t('weapon_attack')}</h4>
          <ul className="item-card-lines">{attack.map((e, i) => line(e, i, 'attack'))}</ul>
        </section>
      )}

      {stats.length > 0 && (
        <section>
          <h4>{t('effects')}</h4>
          <ul className="item-card-lines">{stats.map((e, i) => line(e, i, 'stat'))}</ul>
        </section>
      )}

      <ItemSpellEffects effects={item.effects} />

      {activeRunes.length > 0 && (
        <section>
          <h4>{t('magesmithy')}</h4>
          <ul className="item-card-lines is-runes">
            {activeRunes.map(([stat, value]) => {
              const meta = STAT_META[runeStat(stat)]
              const url = runeKeyIconUrl(stat)
              return (
                <li key={stat}>
                  {url ? <img src={url} onError={runeIconFallback(stat)} alt="" width={15} height={15} /> : <i />}
                  <b>+{value}</b>
                  <span>{meta ? t(meta.tKey) : runeStat(stat)}</span>
                  {isExoticKey(stat) && <small>{t('rune_tr_tag')}</small>}
                </li>
              )
            })}
          </ul>
          {forjamagoName && <p className="item-card-note">{t('modified_by')}: {forjamagoName}</p>}
        </section>
      )}

      {dracoChanged.length > 0 && (
        <section>
          <h4>{t('beta_tab_dracorunes')}</h4>
          <ul className="item-card-lines is-dracorunes">
            {dracoChanged.map(stat => {
              const meta = STAT_META[stat]
              return (
                <li key={stat}>
                  {meta?.icon ? <img src={statIconUrl(meta.icon)} alt="" width={13} height={13} /> : <i />}
                  <span className="is-before">{dracoValue(dracoOriginal!, stat)}</span>
                  <ArrowRight size={11} aria-hidden="true" />
                  <b>{dracoValue(dracoTransformed!, stat)}</b>
                  <span>{meta ? t(meta.tKey) : stat}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {set?.nextBonus && <p className="item-card-note is-section">{t('next_bonus')}: {set.nextBonus}</p>}

      {item.conditions && item.conditions.length > 0 && (
        <section>
          <h4>{t('conditions')}</h4>
          <ul className="item-card-lines">
            {item.conditions.map((c: AppCondition, i: number) => {
              const meta = STAT_META[c.stat]
              return (
                <li key={i}>
                  {meta?.icon ? <img src={statIconUrl(meta.icon)} alt="" width={13} height={13} /> : <i />}
                  <span>{meta ? t(meta.tKey) : c.stat} {c.operator} {c.value}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {item.description && <p className="item-card-lore">{item.description}</p>}
    </div>
  )
}
