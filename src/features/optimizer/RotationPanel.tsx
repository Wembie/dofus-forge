import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { StatBlock } from '@/engine/types.ts'
import type { DamageSpell } from './forgeDamage.ts'
import { bestRotations, type ComboDamageFn, type RotationOptions } from './rotation.ts'
import type { DamageHit } from './types.ts'
import './rotation.css'

type Props = {
  spells: DamageSpell[]
  stats: StatBlock
  hit: DamageHit
  ap: number
  damage?: ComboDamageFn
  buffs?: boolean
  resistances?: RotationOptions['resistances']
  /** Rotations listed: the best and the alternatives. */
  limit?: number
}

/** The class's best spell rotation for the turn's AP, and the next best ones with what they lose. */
export function RotationPanel({ spells, stats, hit, ap, damage, buffs, resistances, limit = 3 }: Props) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const rotations = useMemo(() => bestRotations(spells, stats, hit, { ap, damage, buffs, resistances, limit }), [spells, stats, hit, ap, damage, buffs, resistances, limit])
  const fmt = (n: number) => Math.round(n).toLocaleString(i18n.language)
  const best = rotations[0]?.total ?? 0

  return (
    <section className="fg-rotation" aria-labelledby={titleId}>
      <h4 id={titleId}>{t('optimizer_rotation_title', { ap })}</h4>
      {rotations.length === 0 ? (
        <p className="fg-rotation-empty">{t('optimizer_rotation_empty', { ap })}</p>
      ) : (
        <>
          <p className="fg-rotation-hint">{t('optimizer_rotation_hint')}</p>
          <ol className="fg-rotation-list" aria-label={t('optimizer_rotation_label')}>
            {rotations.map((r, i) => {
              const gap = best - r.total
              return (
                <li key={r.casts.map(c => `${c.spell.spell.id}x${c.times}`).join('-')} className={i === 0 ? 'fg-rotation-item is-best' : 'fg-rotation-item'}>
                  <div className="fg-rotation-head">
                    <span className="fg-rotation-rank">{i === 0 ? t('optimizer_rotation_best') : t('optimizer_rotation_alt', { n: i })}</span>
                    <span className="fg-rotation-ap">{t('optimizer_rotation_ap', { used: r.ap, ap })}</span>
                    <b className="fg-rotation-total">{t('optimizer_rotation_total', { value: fmt(r.total) })}</b>
                    {i > 0 && (
                      <span className="fg-rotation-gap">
                        {t('optimizer_rotation_gap', { value: fmt(gap), pct: best > 0 ? Math.round((gap / best) * 100) : 0 })}
                      </span>
                    )}
                  </div>
                  <ol className="fg-rotation-casts">
                    {r.casts.map(c => (
                      <li key={c.spell.spell.id}>
                        {c.spell.spell.image_url ? <img className="fg-damage-icon" src={c.spell.spell.image_url} alt="" loading="lazy" /> : <span className="fg-damage-icon" aria-hidden="true" />}
                        <span className="fg-rotation-name">
                          <b>{c.spell.spell.name}</b>
                          <span className="fg-rotation-times">{t('optimizer_rotation_times', { count: c.times })}</span>
                        </span>
                        <span className="fg-rotation-cast-ap">{t('optimizer_rotation_cast_ap', { ap: c.spell.ap * c.times })}</span>
                        <span className="fg-rotation-dmg">{fmt(c.damage)}</span>
                      </li>
                    ))}
                  </ol>
                  {r.notes.length > 0 && (
                    <ul className="fg-rotation-notes">
                      {r.notes.map(note => <li key={note.key + JSON.stringify(note.values)}>{t(note.key, note.values)}</li>)}
                    </ul>
                  )}
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}
