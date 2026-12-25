import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ArrowLeft, Search } from 'lucide-react'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { localizedText, type CosmeticAsset } from './assets.ts'
import { EVENT_REPORT_PAGE_SIZE, fetchEventReport, type AdminEvent, type EventReport as Report, type EventReportList, type EventReportRow } from './adminApi.ts'

const SEARCH_DELAY_MS = 300

/** Who could claim an event, who did, who never did and what they picked. */
export function EventReport({ event, items, onClose, fetcher = fetchEventReport }: {
  event: AdminEvent
  items: CosmeticAsset[]
  onClose: () => void
  fetcher?: typeof fetchEventReport
}) {
  const { t, i18n } = useTranslation(), id = useId(), prefix = langPathPrefix(i18n.language)
  const [list, setList] = useState<EventReportList>('claimed')
  const [input, setInput] = useState(''), [query, setQuery] = useState('')
  const [page, setPage] = useState(0), [attempt, setAttempt] = useState(0)
  const [report, setReport] = useState<Report | null>(null), [rows, setRows] = useState<EventReportRow[]>([])
  const [status, setStatus] = useState<'loading' | 'done' | 'failed'>('loading')
  const request = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => { setQuery(input.trim()); setPage(0) }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [input])

  useEffect(() => {
    // Only the latest request lands: switching list or typing never shows an older answer.
    const current = ++request.current
    setStatus('loading')
    fetcher(event.slug, list, page, query).then(data => {
      if (current !== request.current) return
      setReport(data)
      setRows(previous => page === 0 ? data.rows : [...previous, ...data.rows])
      setStatus('done')
    }, () => { if (current === request.current) setStatus('failed') })
  }, [event.slug, list, page, query, attempt, fetcher])

  const title = localizedText(event.title, i18n.language) || event.slug
  const nf = new Intl.NumberFormat(i18n.language)
  const pct = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 1 })
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
  const day = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const groupName = (slug: string) => localizedText(event.groups.find(g => g.slug === slug)?.title ?? {}, i18n.language) || slug
  const optionName = (option: string) => {
    const item = items.find(i => i.id === option)
    if (item) return localizedText(item.name, i18n.language) || option
    const bundle = event.groups.flatMap(g => g.bundles ?? []).find(b => b.slug === option)
    return (bundle && localizedText(bundle.title, i18n.language)) || option
  }
  const switchList = (next: EventReportList) => { if (next !== list) { setList(next); setPage(0); setRows([]) } }

  const choiceGroups = report ? [...new Set(report.choices.map(c => c.group))] : []
  const maxDay = report ? Math.max(1, ...report.days.map(d => d.count)) : 1
  const firstLoad = !report && status === 'loading'

  return (
    <section className="cosmetic-report" aria-labelledby={`${id}-title`}>
      <button type="button" className="cosmetic-report-back" onClick={onClose}><ArrowLeft size={15} aria-hidden="true" />{t('cosmetic_report_back')}</button>
      <header>
        <p className="admin-eyebrow">{t('cosmetic_report_title')}</p>
        <h2 id={`${id}-title`}>{title}</h2>
        {report?.firstClaim && report.lastClaim && (
          <p>{t('cosmetic_report_first_last', { first: date.format(new Date(report.firstClaim)), last: date.format(new Date(report.lastClaim)) })} UTC</p>
        )}
      </header>

      {firstLoad ? <p role="status">{t('cosmetic_admin_loading')}</p> : !report ? (
        <div role="alert" className="cosmetic-report-failed"><p>{t('cosmetic_report_load_error')}</p><button type="button" onClick={() => setAttempt(a => a + 1)}>{t('cosmetic_admin_refresh')}</button></div>
      ) : <>
        <dl className="cosmetic-report-stats">
          <div><dt>{t('cosmetic_report_eligible')}</dt><dd>{nf.format(report.eligible)}</dd><small>{t(event.audience === 'selected' ? 'cosmetic_report_eligible_selected' : 'cosmetic_report_eligible_everyone')}</small></div>
          <div data-kind="claimed"><dt>{t('cosmetic_report_claimed')}</dt><dd>{nf.format(report.claimed)}</dd></div>
          <div><dt>{t('cosmetic_report_pending')}</dt><dd>{nf.format(report.pending)}</dd></div>
          <div><dt>{t('cosmetic_report_rate')}</dt><dd>{report.eligible ? pct.format(report.claimed / report.eligible) : '—'}</dd></div>
        </dl>

        <div className="cosmetic-report-panels">
          <section aria-labelledby={`${id}-choices`}>
            <h3 id={`${id}-choices`}>{t('cosmetic_report_choices')}</h3>
            {choiceGroups.length ? choiceGroups.map(group => (
              <div key={group} className="cosmetic-report-group">
                <h4>{groupName(group)}</h4>
                <ul>
                  {report.choices.filter(c => c.group === group).map(c => (
                    <li key={c.option}>
                      <span>{optionName(c.option)}</span>
                      <span className="cosmetic-report-bar" aria-hidden="true"><i style={{ width: `${report.claimed ? Math.round(c.count / report.claimed * 100) : 0}%` }} /></span>
                      <b>{nf.format(c.count)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            )) : <p className="cosmetic-admin-hint">{t('cosmetic_report_choices_empty')}</p>}
          </section>
          <section aria-labelledby={`${id}-days`}>
            <h3 id={`${id}-days`}>{t('cosmetic_report_days')}</h3>
            {report.days.length ? (
              <ul className="cosmetic-report-days">
                {report.days.map(d => (
                  <li key={d.day}>
                    <span>{day.format(new Date(`${d.day}T00:00:00Z`))}</span>
                    <span className="cosmetic-report-bar" aria-hidden="true"><i style={{ width: `${Math.round(d.count / maxDay * 100)}%` }} /></span>
                    <b>{nf.format(d.count)}</b>
                  </li>
                ))}
              </ul>
            ) : <p className="cosmetic-admin-hint">{t('cosmetic_report_days_empty')}</p>}
          </section>
        </div>

        <div className="cosmetic-report-toolbar">
          <nav className="admin-tabs" aria-label={t('cosmetic_report_lists')}>
            <button type="button" aria-current={list === 'claimed' ? 'page' : undefined} onClick={() => switchList('claimed')}>{t('cosmetic_report_tab_claimed', { count: report.claimed })}</button>
            <button type="button" aria-current={list === 'pending' ? 'page' : undefined} onClick={() => switchList('pending')}>{t('cosmetic_report_tab_pending', { count: report.pending })}</button>
          </nav>
          <label className="cosmetic-report-search">
            <Search size={15} aria-hidden="true" />
            <span className="sr-only">{t('cosmetic_report_search')}</span>
            <input type="search" value={input} placeholder={t('cosmetic_report_search')} maxLength={30} autoComplete="off" onChange={e => setInput(e.target.value)} />
          </label>
        </div>

        {status === 'failed' ? (
          <div role="alert" className="cosmetic-report-failed"><p>{t('cosmetic_report_load_error')}</p><button type="button" onClick={() => setAttempt(a => a + 1)}>{t('cosmetic_admin_refresh')}</button></div>
        ) : rows.length === 0 && status === 'done' ? (
          <p className="cosmetic-admin-hint">{t(query ? 'cosmetic_report_no_match' : list === 'claimed' ? 'cosmetic_report_empty_claimed' : 'cosmetic_report_empty_pending')}</p>
        ) : (
          <div className="cosmetic-report-table-wrap">
            <table className="cosmetic-report-table">
              <thead><tr>
                <th scope="col">{t('cosmetic_report_col_player')}</th>
                <th scope="col">{t(list === 'claimed' ? 'cosmetic_report_col_claimed_at' : 'cosmetic_report_col_joined')}</th>
                {list === 'claimed' && <th scope="col">{t('cosmetic_report_col_choices')}</th>}
              </tr></thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.username}>
                    <td><Link to={`/${prefix}u/${row.username}`}>{row.username}</Link></td>
                    <td>{row.at ? `${date.format(new Date(row.at))} UTC` : '—'}</td>
                    {list === 'claimed' && <td>{Object.values(row.choices).map(optionName).join(' · ') || '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {status !== 'failed' && rows.length < report.rowTotal && (
          <button type="button" className="cosmetic-report-more" disabled={status === 'loading'} onClick={() => setPage(p => p + 1)}>
            {t(status === 'loading' ? 'cosmetic_admin_loading' : 'explore_load_more')}
          </button>
        )}
        <p className="cosmetic-admin-hint">{t('cosmetic_report_page_hint', { count: EVENT_REPORT_PAGE_SIZE })}</p>
      </>}
    </section>
  )
}
