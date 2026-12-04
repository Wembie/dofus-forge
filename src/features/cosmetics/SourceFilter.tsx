import { useId } from 'react'
import { useTranslation } from 'react-i18next'
export type CosmeticSource = 'all' | 'streak' | 'event'
export function SourceFilter({ value, onChange, counts }: { value: CosmeticSource; onChange: (source: CosmeticSource) => void; counts: Record<CosmeticSource, number> }) {
  const { t } = useTranslation(), id = useId()
  return <div className="cosmetic-source-filter" role="group" aria-label={t('cosmetic_source_filter')}>
    {(['all', 'streak', 'event'] as const).map(source => <label key={source} className={value === source ? 'is-selected' : ''}>
      <input className="sr-only" type="radio" name={`${id}-source`} aria-label={t(`cosmetic_source_${source}`)} checked={value === source} onChange={() => onChange(source)} />
      <span>{t(`cosmetic_source_${source}`)}</span><small>{counts[source]}</small>
    </label>)}
  </div>
}
