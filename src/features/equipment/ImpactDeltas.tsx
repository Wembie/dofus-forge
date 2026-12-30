import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRight } from 'lucide-react'
import { useBuildStore } from '@/store/buildStore.ts'
import type { StatBlock } from '@/engine/types.ts'
import { STAT_FIELDS, statIconUrl } from './statDisplay.ts'

// Apart from ItemFacts so the prerendered set pages that list item facts do not
// pull the build store and engine into their bundle.
const DELTA_KEYS = ['maxHp', 'ap', 'mp', 'range', 'strength', 'intelligence', 'chance', 'agility', 'power', 'critChance'] as const

interface ImpactRow { key: typeof DELTA_KEYS[number]; before: number; after: number; diff: number }

/** The single delta computation shared by the full list and the touch summary. */
function impactRows(stats: Partial<StatBlock> | null | undefined, preview: StatBlock): ImpactRow[] {
  return DELTA_KEYS.map(key => {
    const before = stats?.[key] ?? 0
    const after = preview[key] ?? 0
    return { key, before, after, diff: after - before }
  })
}

const signed = (n: number) => (n > 0 ? '+' : '') + n
const tone = (n: number) => n < 0 ? 'negative' : n > 0 ? 'positive' : ''

/** Current build → build with the change, the same ten totals in every picker. */
export function ImpactDeltas({ preview }: { preview: StatBlock }) {
  const { t } = useTranslation()
  const stats = useBuildStore(s => s.stats)
  return (
    <dl className="catalog-deltas">
      {impactRows(stats, preview).map(({ key, before, after, diff }) => (
        <div key={key} className={diff ? 'has-change' : undefined}>
          <dt><img src={statIconUrl(STAT_FIELDS[key].icon)} alt="" width={14} height={14} />{t(STAT_FIELDS[key].tKey)}</dt>
          <dd>
            {before} <ArrowRight size={12} aria-hidden="true" /> <b>{after}</b>
            <em className={tone(diff)}>{signed(diff)}</em>
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Touch inspection: only the totals that change, shown right under the item name. */
export function ImpactSummary({ preview }: { preview: StatBlock }) {
  const { t } = useTranslation()
  const stats = useBuildStore(s => s.stats)
  const titleId = useId()
  const changed = impactRows(stats, preview).filter(r => r.diff)
  return (
    <section className="catalog-impact-summary" aria-labelledby={titleId}>
      <h4 id={titleId}>{t('catalog_impact_summary')}</h4>
      {changed.length ? (
        <ul>
          {changed.map(({ key, diff }) => (
            <li key={key} className={tone(diff)}>
              <img src={statIconUrl(STAT_FIELDS[key].icon)} alt="" width={14} height={14} />
              <b>{signed(diff)}</b> {t(STAT_FIELDS[key].tKey)}
            </li>
          ))}
        </ul>
      ) : <p>{t('catalog_impact_none')}</p>}
    </section>
  )
}
