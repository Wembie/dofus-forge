import { useTranslation } from 'react-i18next'
import { ArrowRight } from 'lucide-react'
import { useBuildStore } from '@/store/buildStore.ts'
import type { StatBlock } from '@/engine/types.ts'
import { STAT_FIELDS, statIconUrl } from './statDisplay.ts'

// Apart from ItemFacts so the prerendered set pages that list item facts do not
// pull the build store and engine into their bundle.
const DELTA_KEYS = ['maxHp', 'ap', 'mp', 'range', 'strength', 'intelligence', 'chance', 'agility', 'power', 'critChance'] as const

/** Current build → build with the change, the same ten totals in every picker. */
export function ImpactDeltas({ preview }: { preview: StatBlock }) {
  const { t } = useTranslation()
  const stats = useBuildStore(s => s.stats)
  return (
    <dl className="catalog-deltas">
      {DELTA_KEYS.map(key => {
        const before = stats?.[key] ?? 0
        const after = preview[key] ?? 0
        const diff = after - before
        return (
          <div key={key} className={diff ? 'has-change' : undefined}>
            <dt><img src={statIconUrl(STAT_FIELDS[key].icon)} alt="" width={14} height={14} />{t(STAT_FIELDS[key].tKey)}</dt>
            <dd>
              {before} <ArrowRight size={12} aria-hidden="true" /> <b>{after}</b>
              <em className={diff < 0 ? 'negative' : diff > 0 ? 'positive' : ''}>{diff > 0 ? '+' : ''}{diff}</em>
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
