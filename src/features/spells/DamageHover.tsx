import { createContext, useContext, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { StatBlock } from '@/engine/types.ts'
import { useBreakdownToggle } from '@/ui/useBreakdownToggle.ts'
import { damageBreakdown, type DamageMods, type ElemKey } from './spellDamage.ts'
import { fmtRange } from './spellCalc.ts'
import './damage-hover.css'

const CHAR_KEY: Record<ElemKey, string> = {
  neutral: 'char_strength', earth: 'char_strength', fire: 'char_intelligence', water: 'char_chance', air: 'char_agility',
}

const WIDTH = 300
const TRIGGER = '[data-dmg-trigger]'

const GroupLabel = createContext<string | null>(null)

/**
 * Names the spell or weapon whose values sit inside, and makes them one tab
 * stop: Tab reaches the first value, arrow keys move between the rest.
 */
export function DamageHoverGroup({ label, children }: { label: string; children: ReactNode }) {
  return <GroupLabel.Provider value={label}>{children}</GroupLabel.Provider>
}

type Props = {
  /** Roll range before any bonus (a weapon crit roll already includes its crit bonus). */
  roll:       [number, number]
  elem:       ElemKey | null
  stats:      StatBlock | null
  mods:       DamageMods
  /** Critical Damage on a crit, 0 otherwise. */
  extraFlat?: number
  kind:       'spell' | 'weapon'
  crit?:      boolean
  children:   ReactNode
}

/** A damage value that explains how it was computed: on hover, click, tap or Enter/Space. */
export function DamageHover({ roll, elem, stats, mods, extraFlat = 0, kind, crit = false, children }: Props) {
  const { t } = useTranslation()
  const group = useContext(GroupLabel)
  const toggle = useBreakdownToggle<HTMLButtonElement>({ closeOnScroll: true })
  const { open, pinned, triggerRef } = toggle
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const explained = !!stats && !!elem

  useLayoutEffect(() => {
    setAnchor(open ? triggerRef.current?.getBoundingClientRect() ?? null : null)
  }, [open, triggerRef])

  // Only the first value of a spell is in the tab order.
  useLayoutEffect(() => {
    const el = triggerRef.current
    if (!el) return
    const scope = el.closest('[data-dmg-group]')
    el.tabIndex = !scope || scope.querySelector(TRIGGER) === el ? 0 : -1
  })

  if (!explained) return <>{children}</>

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const scope = e.currentTarget.closest('[data-dmg-group]')
    if (!scope) return
    const all = Array.from(scope.querySelectorAll<HTMLElement>(TRIGGER))
    const at = all.indexOf(e.currentTarget)
    const next =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? all[at + 1]
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? all[at - 1]
      : e.key === 'Home' ? all[0]
      : e.key === 'End' ? all[all.length - 1]
      : undefined
    if (!next) return
    e.preventDefault()
    toggle.close()
    next.focus()
  }

  const kindLabel = `${t(crit ? 'dmg_bd_crit_title' : 'dmg_bd_title')} · ${t(`elem_${elem}`)}`
  // The card is portaled beside the button, not inside it, so clicks within it don't toggle it.
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="dmg-trigger"
        data-testid="damage-hover"
        data-dmg-trigger=""
        onKeyDown={onKeyDown}
        {...toggle.triggerProps}
      >
        <span className="sr-only">{group ? `${group} · ${kindLabel}: ` : `${kindLabel}: `}</span>
        {children}
      </button>
      {anchor && createPortal(
        <BreakdownCard
          panelRef={toggle.panelRef} id={toggle.panelId} pinned={pinned}
          anchor={anchor} roll={roll} elem={elem} stats={stats} mods={mods} extraFlat={extraFlat} kind={kind} crit={crit}
        />,
        document.body,
      )}
    </>
  )
}

type Row = { label: string; factor: string; value: string }

function BreakdownCard({ panelRef, id, pinned, anchor, roll, elem, stats, mods, extraFlat, kind, crit }: {
  panelRef: RefObject<HTMLElement | null>; id: string; pinned: boolean
  anchor: DOMRect; roll: [number, number]; elem: ElemKey; stats: StatBlock; mods: DamageMods
  extraFlat: number; kind: 'spell' | 'weapon'; crit: boolean
}) {
  const { t, i18n } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState<number | null>(null)
  const lo = damageBreakdown(roll[0], elem, stats, mods, extraFlat)
  const hi = damageBreakdown(roll[1], elem, stats, mods, extraFlat)
  const mult   = (pct: number) => `×${(pct / 100).toLocaleString(i18n.language, { maximumFractionDigits: 2 })}`
  const signed = (n: number) => (n < 0 ? `${n}` : `+${n}`)

  const scaleParts = [`${t(CHAR_KEY[elem])} ${lo.characteristic}`, `${t('stat_power')} ${lo.power}`]
  if (lo.extraPower) scaleParts.push(`${t('weapon_mastery')} ${lo.extraPower}`)

  const rows: Row[] = [
    { label: t('dmg_bd_base'), factor: '', value: fmtRange(lo.roll, hi.roll) },
    { label: scaleParts.join(' + '), factor: mult(100 + lo.characteristic + lo.power + lo.extraPower), value: fmtRange(lo.scaled, hi.scaled) },
  ]
  if (lo.fixed !== 0) {
    rows.push({ label: t('dmg_bd_fixed'), factor: signed(lo.fixed), value: fmtRange(lo.scaled + lo.fixed, hi.scaled + hi.fixed) })
  }
  if (lo.critDamage !== 0) {
    rows.push({ label: t('stat_crit_damage'), factor: signed(lo.critDamage), value: fmtRange(lo.beforePct, hi.beforePct) })
  }
  if (mods.rangePct !== 0 && mods.range) {
    rows.push({ label: t(mods.range === 'melee' ? 'stat_melee_dmg' : 'stat_ranged_dmg'), factor: mult(100 + mods.rangePct), value: fmtRange(lo.afterRange, hi.afterRange) })
  }
  if (mods.kindPct !== 0) {
    rows.push({ label: t(kind === 'spell' ? 'stat_spell_dmg' : 'stat_weapon_dmg'), factor: mult(100 + mods.kindPct), value: fmtRange(lo.afterKind, hi.afterKind) })
  }
  if (lo.finalPct !== 0) {
    rows.push({ label: t('stat_final_dmg'), factor: mult(100 + lo.finalPct), value: fmtRange(lo.afterFinal, hi.afterFinal) })
  }
  if (lo.vulnerabilityPct !== 0) {
    rows.push({ label: t('stat_target_vulnerability'), factor: mult(100 + lo.vulnerabilityPct), value: fmtRange(lo.total, hi.total) })
  }

  const width = Math.min(WIDTH, window.innerWidth - 16)
  const left = Math.max(8, Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - width - 8))

  // Position against the card's real height (not a guess) so it never runs off
  // either edge of a short mobile viewport — the bug report (ROADMAP #281).
  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight ?? 0
    const below = anchor.bottom + h + 6 <= window.innerHeight - 8
    setTop(below ? Math.min(anchor.bottom + 6, window.innerHeight - h - 8) : Math.max(anchor.top - h - 6, 8))
  }, [anchor])

  return (
    <div
      ref={node => { ref.current = node; panelRef.current = node }}
      id={id}
      role="tooltip"
      className={'dmg-breakdown' + (pinned ? ' is-pinned' : '')}
      style={{
        left, width,
        top:         top ?? anchor.bottom + 6,
        visibility:  top === null ? 'hidden' : 'visible',
      }}
    >
      <p className={'dmg-breakdown-title' + (crit ? ' is-crit' : '')}>{t(crit ? 'dmg_bd_crit_title' : 'dmg_bd_title')} · {t(`elem_${elem}`)}</p>
      <div className="dmg-breakdown-rows">
        {rows.map(r => (
          <div key={r.label} className="contents">
            <span className="dmg-breakdown-label">{r.label}</span>
            <span className="dmg-breakdown-factor">{r.factor}</span>
            <span className="dmg-breakdown-value">{r.value}</span>
          </div>
        ))}
        <i className="dmg-breakdown-rule" aria-hidden="true" />
        <span className="dmg-breakdown-total">{t('dmg_bd_total')}</span>
        <span className={'dmg-breakdown-value is-total' + (crit ? ' is-crit' : '')}>{fmtRange(lo.total, hi.total)}</span>
      </div>
      <p className="dmg-breakdown-note">{t('dmg_bd_note')}</p>
    </div>
  )
}
