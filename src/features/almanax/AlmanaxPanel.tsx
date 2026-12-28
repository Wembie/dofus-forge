import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { CalendarDays, ChevronRight, RotateCw } from 'lucide-react'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { useAlmanax, useDayFormat, useNow } from './useAlmanax.ts'
import { Countdown, OfferingIcon } from './AlmanaxParts.tsx'
import './almanax.css'

/**
 * Today's offering on the home page, below the equipment grid. Lazy and
 * mounted on idle by the page, so it costs the planner nothing up front.
 */
export function AlmanaxPanel() {
  const { t, i18n } = useTranslation()
  const headingId = useId()
  const now = useNow(30_000)
  const state = useAlmanax(i18n.language, now)
  const dayLabel = useDayFormat({ weekday: 'long', day: 'numeric', month: 'long' })
  const pageLink = `/${langPathPrefix(i18n.language)}almanax`
  const today = state.status === 'ready' ? state.days[0] : null

  return (
    <section className="alx-panel" aria-labelledby={headingId} aria-busy={state.status === 'loading'}>
      <header className="alx-panel-head">
        <h2 id={headingId} className="account-eyebrow">
          <CalendarDays size={13} aria-hidden="true" />
          {t('almanax_today')}
          {today && <span className="alx-panel-date"> · {dayLabel(today.date)}</span>}
        </h2>
        {today && now !== null && <Countdown now={now} />}
      </header>

      {state.status === 'loading' && (
        <div className="alx-panel-body" aria-hidden="true">
          <span className="alx-icon alx-skeleton" style={{ width: 52, height: 52 }} />
          <div className="alx-panel-text">
            <span className="alx-skeleton alx-skeleton-line" style={{ width: '45%' }} />
            <span className="alx-skeleton alx-skeleton-line" style={{ width: '80%' }} />
          </div>
          <span className="sr-only">{t('almanax_loading')}</span>
        </div>
      )}

      {state.status === 'error' && (
        <div className="alx-panel-body alx-panel-error">
          <p>{t('almanax_unavailable')}</p>
          <button type="button" className="alx-button" onClick={state.retry}>
            <RotateCw size={15} aria-hidden="true" />{t('almanax_retry')}
          </button>
        </div>
      )}

      {today && (
        <div className="alx-panel-body">
          <OfferingIcon icon={today.item.icon} size={52} />
          <div className="alx-panel-text">
            <p className="alx-offering">
              <span className="alx-qty">{t('almanax_quantity', { count: today.quantity })}</span>
              <span className="alx-item-name">{today.item.name}</span>
            </p>
            <p className="alx-bonus">
              <span className="alx-bonus-name">{today.bonus.name}</span>
              <span className="alx-bonus-desc">{today.bonus.description}</span>
            </p>
          </div>
          <Link to={pageLink} className="alx-panel-link">
            <span>{t('almanax_see_days')}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}
    </section>
  )
}

export default AlmanaxPanel
