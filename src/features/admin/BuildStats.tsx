import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { BarChart3, Search, ShieldCheck } from 'lucide-react'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { resolveClassName } from '@/features/class-picker/useClassName.ts'
import { BUILD_STATS_PAGE_SIZE, fetchBuildStats, type BuildStats as Stats, type BuildStatsCreator, type BuildStatsSort, type VisibilityCounts } from './buildStatsApi.ts'
import './buildStats.css'

const SEARCH_DELAY_MS = 300
const SORTS: BuildStatsSort[] = ['total', 'private', 'recent']

/** How many builds exist, by visibility, class, day and creator: counts only, never a build's contents. */
export function BuildStats({ fetcher = fetchBuildStats }: { fetcher?: typeof fetchBuildStats }) {
  const { t, i18n } = useTranslation(), id = useId(), prefix = langPathPrefix(i18n.language)
  const [input, setInput] = useState(''), [query, setQuery] = useState('')
  const [sort, setSort] = useState<BuildStatsSort>('total')
  const [page, setPage] = useState(0), [attempt, setAttempt] = useState(0)
  const [stats, setStats] = useState<Stats | null>(null), [rows, setRows] = useState<BuildStatsCreator[]>([])
  const [status, setStatus] = useState<'loading' | 'done' | 'failed'>('loading')
  const request = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => { setQuery(input.trim()); setPage(0) }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [input])

  useEffect(() => {
    // Only the latest request lands: a slow answer for an older search or sort is dropped.
    const current = ++request.current
    setStatus('loading')
    fetcher(page, query, sort).then(data => {
      if (current !== request.current) return
      setStats(data)
      setRows(previous => {
        if (page === 0) return data.creators
        const seen = new Set(previous.map(r => r.username))
        return [...previous, ...data.creators.filter(r => !seen.has(r.username))]
      })
      setStatus('done')
    }, () => { if (current === request.current) setStatus('failed') })
  }, [page, query, sort, attempt, fetcher])

  const lang = i18n.language.slice(0, 2)
  const nf = new Intl.NumberFormat(i18n.language)
  const avg = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 })
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeZone: 'UTC' })
  const day = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const split = (c: VisibilityCounts) => t('admin_build_stats_split', { public: nf.format(c.public), unlisted: nf.format(c.unlisted), private: nf.format(c.private) })
  const retry = () => setAttempt(a => a + 1)
  const changeSort = (next: BuildStatsSort) => { setSort(next); setPage(0) }

  const firstLoad = !stats && status === 'loading'
  const maxClass = stats ? Math.max(1, ...stats.byClass.map(c => c.total)) : 1
  const maxDay = stats ? Math.max(1, ...stats.perDay.map(d => d.count)) : 1
  const pct = (part: number, whole: number) => `${whole ? Math.round(part / whole * 100) : 0}%`

  return (
    <section className="build-stats" aria-labelledby={`${id}-title`}>
      <header>
        <p className="admin-eyebrow"><BarChart3 size={12} aria-hidden="true" />{t('admin_build_stats_eyebrow')}</p>
        <h2 id={`${id}-title`}>{t('admin_build_stats_title')}</h2>
        <p className="build-stats-privacy"><ShieldCheck size={14} aria-hidden="true" />{t('admin_build_stats_privacy')}</p>
      </header>

      {firstLoad ? <p role="status">{t('admin_build_stats_loading')}</p> : !stats ? (
        <div role="alert" className="build-stats-failed"><p>{t('admin_build_stats_error')}</p><button type="button" onClick={retry}>{t('admin_build_stats_retry')}</button></div>
      ) : <>
        <dl className="build-stats-tiles">
          <div data-kind="total"><dt>{t('admin_build_stats_total')}</dt><dd>{nf.format(stats.totals.total)}</dd></div>
          <div><dt>{t('admin_build_stats_public')}</dt><dd>{nf.format(stats.totals.public)}</dd><small>{pct(stats.totals.public, stats.totals.total)}</small></div>
          <div><dt>{t('admin_build_stats_unlisted')}</dt><dd>{nf.format(stats.totals.unlisted)}</dd><small>{pct(stats.totals.unlisted, stats.totals.total)}</small></div>
          <div><dt>{t('admin_build_stats_private')}</dt><dd>{nf.format(stats.totals.private)}</dd><small>{pct(stats.totals.private, stats.totals.total)}</small></div>
          <div><dt>{t('admin_build_stats_creators')}</dt><dd>{nf.format(stats.totals.creators)}</dd>
            <small>{t('admin_build_stats_avg', { value: avg.format(stats.totals.avgPerCreator), accounts: nf.format(stats.totals.accounts) })}</small></div>
          <div><dt>{t('admin_build_stats_last_7')}</dt><dd>{nf.format(stats.totals.last7.total)}</dd><small>{split(stats.totals.last7)}</small></div>
          <div><dt>{t('admin_build_stats_last_30')}</dt><dd>{nf.format(stats.totals.last30.total)}</dd><small>{split(stats.totals.last30)}</small></div>
        </dl>

        <div className="build-stats-panels">
          <section aria-labelledby={`${id}-classes`}>
            <h3 id={`${id}-classes`}>{t('admin_build_stats_by_class')}</h3>
            {stats.byClass.length ? (
              <ul className="build-stats-classes">
                {stats.byClass.map(c => (
                  <li key={c.classSlug}>
                    <span className="build-stats-class-name">{resolveClassName(c.classSlug, lang, null)}</span>
                    <span className="build-stats-stack" aria-hidden="true" style={{ width: pct(c.total, maxClass) }}>
                      <i data-kind="public" style={{ flexGrow: c.public }} />
                      <i data-kind="unlisted" style={{ flexGrow: c.unlisted }} />
                      <i data-kind="private" style={{ flexGrow: c.private }} />
                    </span>
                    <b>{nf.format(c.total)}</b>
                    <small>{split(c)}</small>
                  </li>
                ))}
              </ul>
            ) : <p className="build-stats-hint">{t('admin_build_stats_empty')}</p>}
            <p className="build-stats-legend" aria-hidden="true">
              <span data-kind="public">{t('admin_build_stats_public')}</span>
              <span data-kind="unlisted">{t('admin_build_stats_unlisted')}</span>
              <span data-kind="private">{t('admin_build_stats_private')}</span>
            </p>
          </section>
          <section aria-labelledby={`${id}-days`}>
            <h3 id={`${id}-days`}>{t('admin_build_stats_per_day')}</h3>
            {stats.perDay.length ? <>
              <ol className="build-stats-days">
                {stats.perDay.map(d => {
                  const label = t('admin_build_stats_day', { day: day.format(new Date(`${d.day}T00:00:00Z`)), count: d.count, n: nf.format(d.count) })
                  return (
                    <li key={d.day} title={label}>
                      <i style={{ height: d.count ? `max(3px, ${Math.round(d.count / maxDay * 100)}%)` : 0 }} aria-hidden="true" />
                      <span className="sr-only">{label}</span>
                    </li>
                  )
                })}
              </ol>
              <p className="build-stats-days-axis" aria-hidden="true">
                <span>{day.format(new Date(`${stats.perDay[0].day}T00:00:00Z`))}</span>
                <span>{day.format(new Date(`${stats.perDay[stats.perDay.length - 1].day}T00:00:00Z`))}</span>
              </p>
            </> : <p className="build-stats-hint">{t('admin_build_stats_empty')}</p>}
          </section>
        </div>

        <div className="build-stats-toolbar">
          <h3>{t('admin_build_stats_creators_heading', { count: stats.rowTotal })}</h3>
          <div className="build-stats-controls">
            <label className="build-stats-search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">{t('admin_build_stats_search')}</span>
              <input type="search" value={input} placeholder={t('admin_build_stats_search')} maxLength={30} autoComplete="off" onChange={e => setInput(e.target.value)} />
            </label>
            <label className="build-stats-sort">
              <span>{t('admin_build_stats_sort')}</span>
              <select value={sort} onChange={e => changeSort(e.target.value as BuildStatsSort)}>
                {SORTS.map(s => <option key={s} value={s}>{t(`admin_build_stats_sort_${s}`)}</option>)}
              </select>
            </label>
          </div>
        </div>

        {status === 'failed' ? (
          <div role="alert" className="build-stats-failed"><p>{t('admin_build_stats_error')}</p><button type="button" onClick={retry}>{t('admin_build_stats_retry')}</button></div>
        ) : rows.length === 0 && status === 'done' ? (
          <p className="build-stats-hint">{t(query ? 'admin_build_stats_no_match' : 'admin_build_stats_empty')}</p>
        ) : (
          <div className="build-stats-table-wrap">
            <table className="build-stats-table">
              <thead><tr>
                <th scope="col">{t('admin_build_stats_col_player')}</th>
                <th scope="col">{t('admin_build_stats_total')}</th>
                <th scope="col">{t('admin_build_stats_public')}</th>
                <th scope="col">{t('admin_build_stats_unlisted')}</th>
                <th scope="col">{t('admin_build_stats_private')}</th>
                <th scope="col">{t('admin_build_stats_col_last')}</th>
                <th scope="col">{t('admin_build_stats_col_quota')}</th>
              </tr></thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.username}>
                    <td>
                      <Link to={`/${prefix}u/${row.username}`}>{row.username}</Link>
                      {row.displayName && row.displayName !== row.username && <small>{row.displayName}</small>}
                    </td>
                    <td>{nf.format(row.total)}</td>
                    <td>{nf.format(row.public)}</td>
                    <td>{nf.format(row.unlisted)}</td>
                    <td>{nf.format(row.private)}</td>
                    <td>{row.lastCreatedAt ? date.format(new Date(row.lastCreatedAt)) : '—'}</td>
                    <td>{row.quotaLimit === null ? t('admin_build_stats_unlimited') : row.quotaLimit === undefined ? '—' : `${nf.format(row.total)} / ${nf.format(row.quotaLimit)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {status !== 'failed' && rows.length < stats.rowTotal && (
          <button type="button" className="build-stats-more" disabled={status === 'loading'} onClick={() => setPage(p => p + 1)}>
            {t(status === 'loading' ? 'admin_build_stats_loading' : 'admin_build_stats_more')}
          </button>
        )}
        <p className="build-stats-hint">{t('admin_build_stats_page_hint', { count: BUILD_STATS_PAGE_SIZE })}</p>
      </>}
    </section>
  )
}
