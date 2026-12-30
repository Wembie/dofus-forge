import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Activity, ShieldCheck } from 'lucide-react'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { resolveClassName } from '@/features/class-picker/useClassName.ts'
import {
  DAY_KEYS, FUNNEL_KEYS, INSIGHTS_RANGES, STREAK_BANDS, fetchSiteInsights,
  type Change, type DayKey, type Funnel, type InsightsRange, type Share, type SiteInsights as Insights, type TopBuild, type TotalKey,
} from './insightsApi.ts'
import './buildStats.css'
import './insights.css'

const TILE_KEYS: TotalKey[] = ['signups', 'active', 'builds', 'public_builds', 'forks', 'likes', 'ratings', 'comments', 'follows', 'bookmarks', 'forge_runs']
const PROVIDERS = new Set(['email', 'google', 'discord', 'github', 'apple', 'twitch'])
const INTENSITIES = ['quick', 'standard', 'master', 'eternal']
const REASONS = ['spam', 'incorrect_data', 'inappropriate', 'other']

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0)

/** Growth, funnel, retention, engagement, composition, Forge and moderation over 7/30/90 days: aggregates only. */
export function SiteInsights({ fetcher = fetchSiteInsights }: { fetcher?: typeof fetchSiteInsights }) {
  const { t, i18n } = useTranslation(), id = useId(), prefix = langPathPrefix(i18n.language)
  const [days, setDays] = useState<InsightsRange>(30), [attempt, setAttempt] = useState(0)
  const [data, setData] = useState<Insights | null>(null)
  const [status, setStatus] = useState<'loading' | 'done' | 'failed'>('loading')
  const [metric, setMetric] = useState<DayKey>('active')
  const request = useRef(0)

  useEffect(() => {
    const current = ++request.current
    setStatus('loading')
    fetcher(days).then(next => {
      if (current !== request.current) return
      setData(next)
      setStatus('done')
    }, () => { if (current === request.current) setStatus('failed') })
  }, [days, attempt, fetcher])

  const lang = i18n.language.slice(0, 2)
  const nf = new Intl.NumberFormat(i18n.language)
  const dec = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 })
  const pf = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 0 })
  const signed = new Intl.NumberFormat(i18n.language, { style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' })
  const date = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const fmtDay = (d: string) => date.format(new Date(`${d}T00:00:00Z`))
  const retry = () => setAttempt(a => a + 1)

  const delta = ({ current, previous }: Change) => {
    if (previous === 0) return { trend: current > 0 ? 'up' : 'flat', label: t(current > 0 ? 'admin_insights_delta_new' : 'admin_insights_delta_flat', { previous: nf.format(previous) }) }
    const change = (current - previous) / previous
    const trend = Math.abs(change) < 0.005 ? 'flat' : change > 0 ? 'up' : 'down'
    return { trend, label: trend === 'flat' ? t('admin_insights_delta_flat', { previous: nf.format(previous) }) : t('admin_insights_delta', { pct: signed.format(change), previous: nf.format(previous) }) }
  }

  const rangeSwitch = (
    <div className="site-insights-range" role="group" aria-label={t('admin_insights_range')}>
      {INSIGHTS_RANGES.map(r => (
        <button key={r} type="button" aria-pressed={days === r} disabled={status === 'loading' && days === r} onClick={() => setDays(r)}>
          {t('admin_insights_range_days', { count: r })}
        </button>
      ))}
    </div>
  )

  return (
    <section className="build-stats site-insights" aria-labelledby={`${id}-title`} aria-busy={status === 'loading'}>
      <header className="site-insights-head">
        <div>
          <p className="admin-eyebrow"><Activity size={12} aria-hidden="true" />{t('admin_insights_eyebrow')}</p>
          <h2 id={`${id}-title`}>{t('admin_insights_title')}</h2>
          <p className="build-stats-privacy"><ShieldCheck size={14} aria-hidden="true" />{t('admin_insights_privacy')}</p>
        </div>
        {rangeSwitch}
      </header>

      {!data && status === 'loading' ? <p role="status">{t('admin_insights_loading')}</p> : !data || status === 'failed' ? (
        <div role="alert" className="build-stats-failed"><p>{t('admin_insights_error')}</p><button type="button" onClick={retry}>{t('admin_insights_retry')}</button></div>
      ) : <div className="site-insights-body" data-stale={status === 'loading' || undefined}>
        {data.range.start && data.range.end && (
          <p className="build-stats-hint">{t('admin_insights_range_caption', { start: fmtDay(data.range.start), end: fmtDay(data.range.end), count: data.days })}</p>
        )}

        <dl className="build-stats-tiles site-insights-tiles">
          {TILE_KEYS.map(k => {
            const d = delta(data.totals[k])
            return (
              <div key={k} data-kind={k === 'active' ? 'total' : undefined}>
                <dt>{t(`admin_insights_total_${k}`)}</dt>
                <dd>{nf.format(data.totals[k].current)}</dd>
                <small data-trend={d.trend}>{d.label}</small>
              </div>
            )
          })}
          <div>
            <dt>{t('admin_insights_avg_rating')}</dt>
            <dd>{data.avgRating.current === null ? '-' : dec.format(data.avgRating.current)}</dd>
            <small>{t('admin_insights_avg_rating_before', { value: data.avgRating.previous === null ? '-' : dec.format(data.avgRating.previous) })}</small>
          </div>
          <div>
            <dt>{t('admin_insights_views')}</dt>
            <dd>{nf.format(data.views.current)}</dd>
            <small>{data.views.since ? t('admin_insights_views_since', { day: fmtDay(data.views.since) }) : t('admin_insights_views_hint')}</small>
          </div>
        </dl>

        <div className="build-stats-panels site-insights-split">
          <Panel id={`${id}-trend`} title={t('admin_insights_trend')}>
            <label className="build-stats-sort site-insights-metric">
              <span>{t('admin_insights_metric')}</span>
              <select value={metric} onChange={e => setMetric(e.target.value as DayKey)}>
                {DAY_KEYS.map(k => <option key={k} value={k}>{t(`admin_insights_day_${k}`)}</option>)}
              </select>
            </label>
            <Trend rows={data.perDay} metric={metric} metricLabel={t(`admin_insights_day_${metric}`)} fmtDay={fmtDay} nf={nf} />
          </Panel>
          <Panel id={`${id}-seen`} title={t('admin_insights_seen')}>
            <ul className="site-insights-bars">
              {([['today', data.seen.today], ['last_7', data.seen.last7], ['last_30', data.seen.last30]] as const).map(([k, n]) => (
                <Bar key={k} label={t(`admin_insights_seen_${k}`)} value={n} share={ratio(n, data.seen.accounts)}
                  note={t('admin_insights_of_accounts', { pct: pf.format(ratio(n, data.seen.accounts)), accounts: nf.format(data.seen.accounts) })} nf={nf} />
              ))}
            </ul>
            <h4>{t('admin_insights_streaks')}</h4>
            <p className="build-stats-hint">{t('admin_insights_streaks_summary', {
              count: data.seen.streaksActive, n: nf.format(data.seen.streaksActive), avg: dec.format(data.seen.streakAvg), best: nf.format(data.seen.streakBest),
            })}</p>
            <ul className="site-insights-bars">
              {STREAK_BANDS.map(b => (
                <Bar key={b} label={t(`admin_insights_streak_band_${b}`)} value={data.seen.streakBands[b]}
                  share={ratio(data.seen.streakBands[b], Math.max(1, ...Object.values(data.seen.streakBands)))} nf={nf} />
              ))}
            </ul>
            <p className="build-stats-hint">{t('admin_insights_seen_hint')}</p>
          </Panel>
        </div>

        <Panel id={`${id}-funnel`} title={t('admin_insights_funnel')}>
          <div className="site-insights-funnels">
            <FunnelSteps title={t('admin_insights_funnel_all')} funnel={data.funnel.all} nf={nf} pf={pf} />
            <FunnelSteps title={t('admin_insights_funnel_range', { count: data.days })} funnel={data.funnel.range} nf={nf} pf={pf} />
          </div>
          <p className="build-stats-hint">{t('admin_insights_funnel_hint')}</p>
        </Panel>

        <Panel id={`${id}-cohorts`} title={t('admin_insights_cohorts')}>
          {data.cohorts.length ? (
            <div className="build-stats-table-wrap">
              <table className="build-stats-table site-insights-cohorts">
                <caption className="sr-only">{t('admin_insights_cohorts_caption')}</caption>
                <thead><tr>
                  <th scope="col">{t('admin_insights_col_week')}</th>
                  <th scope="col">{t('admin_insights_col_size')}</th>
                  <th scope="col">{t('admin_insights_col_returned')}</th>
                  <th scope="col">{t('admin_insights_col_seen_7')}</th>
                  {Array.from({ length: Math.max(0, ...data.cohorts.map(c => c.weeks.length)) }, (_, i) => (
                    <th scope="col" key={i}>{t('admin_insights_col_week_n', { n: i + 1 })}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {data.cohorts.map(c => {
                    const width = Math.max(0, ...data.cohorts.map(x => x.weeks.length))
                    return (
                      <tr key={c.week}>
                        <th scope="row">{fmtDay(c.week)}</th>
                        <td>{nf.format(c.size)}</td>
                        <HeatCell n={c.returned} size={c.size} pf={pf} nf={nf} />
                        <HeatCell n={c.seen7} size={c.size} pf={pf} nf={nf} />
                        {Array.from({ length: width }, (_, i) => i < c.weeks.length
                          ? <HeatCell key={i} n={c.weeks[i]} size={c.size} pf={pf} nf={nf} />
                          : <td key={i} aria-label={t('admin_insights_not_yet')} />)}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="build-stats-hint">{t('admin_insights_empty')}</p>}
          <p className="build-stats-hint">{t('admin_insights_cohorts_hint')}</p>
        </Panel>

        <div className="build-stats-panels site-insights-even">
          <Panel id={`${id}-liked`} title={t('admin_insights_top_liked')}>
            <TopBuilds rows={data.topLiked} countLabel={t('admin_insights_col_likes_range')} prefix={prefix} lang={lang} nf={nf} dec={dec} />
          </Panel>
          <Panel id={`${id}-viewed`} title={t('admin_insights_top_viewed')}>
            <TopBuilds rows={data.topViewed} countLabel={t('admin_insights_col_views_range')} prefix={prefix} lang={lang} nf={nf} dec={dec} />
            {data.views.since && <p className="build-stats-hint">{t('admin_insights_views_since', { day: fmtDay(data.views.since) })}</p>}
          </Panel>
        </div>

        <Panel id={`${id}-creators`} title={t('admin_insights_top_creators')}>
          {data.topCreators.length ? (
            <div className="build-stats-table-wrap">
              <table className="build-stats-table">
                <thead><tr>
                  <th scope="col">{t('admin_insights_col_player')}</th>
                  <th scope="col">{t('admin_insights_col_likes')}</th>
                  <th scope="col">{t('admin_insights_col_ratings')}</th>
                  <th scope="col">{t('admin_insights_col_comments')}</th>
                  <th scope="col">{t('admin_insights_col_new_builds')}</th>
                </tr></thead>
                <tbody>
                  {data.topCreators.map(c => (
                    <tr key={c.username}>
                      <td>
                        <Link to={`/${prefix}u/${c.username}`}>{c.username}</Link>
                        {c.displayName && c.displayName !== c.username && <small>{c.displayName}</small>}
                      </td>
                      <td>{nf.format(c.likes)}</td>
                      <td>{nf.format(c.ratings)}</td>
                      <td>{nf.format(c.comments)}</td>
                      <td>{nf.format(c.builds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="build-stats-hint">{t('admin_insights_empty')}</p>}
          <p className="build-stats-hint">{t('admin_insights_top_hint')}</p>
        </Panel>

        <Panel id={`${id}-composition`} title={t('admin_insights_composition')}>
          <p className="build-stats-hint">{t('admin_insights_composition_hint', { count: data.days })}</p>
          <div className="site-insights-shares">
            <ShareList title={t('admin_insights_classes')} rows={data.composition.classes} name={k => resolveClassName(k, lang, null)} nf={nf} pf={pf} />
            <div>
              <ShareList title={t('admin_insights_levels')} rows={data.composition.levels}
                name={k => t('admin_insights_level_band', { band: k === '200' ? '200' : k.split('_').map(Number).join('-') })} nf={nf} pf={pf} />
              <ShareList title={t('admin_insights_genders')} rows={data.composition.genders}
                name={k => (k === 'male' || k === 'female' ? t(`admin_insights_gender_${k}`) : k)} nf={nf} pf={pf} />
            </div>
            <div>
              <ShareList title={t('admin_insights_versions')} rows={data.composition.gameVersions} name={k => k} nf={nf} pf={pf} />
              <ShareList title={t('admin_insights_providers')} rows={data.composition.providers}
                name={k => (PROVIDERS.has(k) ? t(`admin_insights_provider_${k}`) : k)} nf={nf} pf={pf} />
            </div>
          </div>
        </Panel>

        <div className="build-stats-panels site-insights-even">
          <Panel id={`${id}-forge`} title={t('admin_insights_forge')}>
            <dl className="site-insights-facts">
              <Fact label={t('admin_insights_forge_all_time')} value={nf.format(data.forge.allTimeRuns)} />
              <Fact label={t('admin_insights_forge_all_time_finished')} value={nf.format(data.forge.allTimeFinished)} />
              <Fact label={t('admin_insights_forge_runs')} value={nf.format(data.forge.runs)} />
              <Fact label={t('admin_insights_forge_players')} value={nf.format(data.forge.players)} />
              <Fact label={t('admin_insights_forge_signed_in')} value={pf.format(ratio(data.forge.signedIn, data.forge.runs))} />
              <Fact label={t('admin_insights_forge_finished')} value={pf.format(ratio(data.forge.finished, data.forge.runs))} />
              <Fact label={t('admin_insights_forge_all_met')} value={pf.format(ratio(data.forge.allMet, data.forge.finished))} />
              <Fact label={t('admin_insights_forge_transcendence')} value={pf.format(ratio(data.forge.transcendence, data.forge.runs))} />
              <Fact label={t('admin_insights_forge_median')}
                value={data.forge.medianSeconds === null ? '-' : t('admin_insights_seconds', { value: dec.format(data.forge.medianSeconds) })} />
            </dl>
            <ul className="site-insights-bars">
              {INTENSITIES.map(k => (
                <Bar key={k} label={t(`optimizer_intensity_${k}`)} value={data.forge.intensities[k] ?? 0}
                  share={ratio(data.forge.intensities[k] ?? 0, data.forge.runs)} note={pf.format(ratio(data.forge.intensities[k] ?? 0, data.forge.runs))} nf={nf} />
              ))}
            </ul>
          </Panel>
          <Panel id={`${id}-moderation`} title={t('admin_insights_moderation')}>
            <dl className="site-insights-facts">
              <Fact label={t('admin_insights_mod_open_builds')} value={nf.format(data.moderation.openBuilds)} alert={data.moderation.openBuilds > 0} />
              <Fact label={t('admin_insights_mod_open_comments')} value={nf.format(data.moderation.openComments)} alert={data.moderation.openComments > 0} />
              <Fact label={t('admin_insights_mod_new')} value={nf.format(data.moderation.created)} />
              <Fact label={t('admin_insights_mod_reviewed')} value={nf.format(data.moderation.reviewed)} />
              <Fact label={t('admin_insights_mod_median')}
                value={data.moderation.medianReviewHours === null ? '-' : t('admin_insights_hours', { value: dec.format(data.moderation.medianReviewHours) })} />
              <Fact label={t('admin_insights_mod_hidden')} value={nf.format(data.moderation.hiddenBuilds)} />
            </dl>
            <ul className="site-insights-bars">
              {REASONS.map(k => (
                <Bar key={k} label={t(`admin_insights_reason_${k}`)} value={data.moderation.reasons[k] ?? 0}
                  share={ratio(data.moderation.reasons[k] ?? 0, data.moderation.created)} nf={nf} />
              ))}
            </ul>
          </Panel>
        </div>

        <p className="build-stats-hint site-insights-limits">{t('admin_insights_not_measured')}</p>
      </div>}
    </section>
  )
}

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section className="site-insights-panel" aria-labelledby={id}><h3 id={id}>{title}</h3>{children}</section>
}

function Fact({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return <div data-alert={alert || undefined}><dt>{label}</dt><dd>{value}</dd></div>
}

function Bar({ label, value, share, note, nf }: { label: string; value: number; share: number; note?: string; nf: Intl.NumberFormat }) {
  return (
    <li>
      <span className="site-insights-bar-name">{label}</span>
      <span className="site-insights-bar" aria-hidden="true"><i style={{ width: `${Math.round(Math.min(1, share) * 100)}%` }} /></span>
      <b>{nf.format(value)}</b>
      {note && <small>{note}</small>}
    </li>
  )
}

function Trend({ rows, metric, metricLabel, fmtDay, nf }: {
  rows: Insights['perDay']; metric: DayKey; metricLabel: string; fmtDay: (d: string) => string; nf: Intl.NumberFormat
}) {
  const { t } = useTranslation()
  if (!rows.length) return <p className="build-stats-hint">{t('admin_insights_empty')}</p>
  const max = Math.max(1, ...rows.map(r => r[metric]))
  const total = rows.reduce((sum, r) => sum + r[metric], 0)
  const peak = rows.reduce((best, r) => (r[metric] > best[metric] ? r : best), rows[0])
  return <>
    <ol className="build-stats-days site-insights-days" data-dense={rows.length > 40 || undefined}>
      {rows.map(r => {
        const label = t('admin_insights_day_label', { day: fmtDay(r.day), metric: metricLabel, n: nf.format(r[metric]) })
        return (
          <li key={r.day} title={label}>
            <i style={{ height: r[metric] ? `max(3px, ${Math.round(r[metric] / max * 100)}%)` : 0 }} aria-hidden="true" />
            <span className="sr-only">{label}</span>
          </li>
        )
      })}
    </ol>
    <p className="build-stats-days-axis" aria-hidden="true"><span>{fmtDay(rows[0].day)}</span><span>{fmtDay(rows[rows.length - 1].day)}</span></p>
    <p className="build-stats-hint">{t('admin_insights_trend_summary', {
      total: nf.format(total), peak: nf.format(peak[metric]), day: fmtDay(peak.day), avg: nf.format(Math.round(total / rows.length * 10) / 10),
    })}</p>
  </>
}

function FunnelSteps({ title, funnel, nf, pf }: { title: string; funnel: Funnel; nf: Intl.NumberFormat; pf: Intl.NumberFormat }) {
  const { t } = useTranslation()
  return (
    <div>
      <h4>{title}</h4>
      <ol className="site-insights-funnel">
        {FUNNEL_KEYS.map((k, i) => {
          const value = funnel[k], prev = i ? funnel[FUNNEL_KEYS[i - 1]] : value
          return (
            <li key={k}>
              <span className="site-insights-bar-name">{t(`admin_insights_funnel_${k}`)}</span>
              <span className="site-insights-bar" aria-hidden="true"><i style={{ width: `${Math.round(ratio(value, funnel.accounts) * 100)}%` }} /></span>
              <b>{nf.format(value)}</b>
              {i > 0 && <small>{t('admin_insights_funnel_step', { pct: pf.format(ratio(value, funnel.accounts)), step: pf.format(ratio(value, prev)) })}</small>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function HeatCell({ n, size, pf, nf }: { n: number; size: number; pf: Intl.NumberFormat; nf: Intl.NumberFormat }) {
  const share = ratio(n, size)
  return (
    <td className="site-insights-heat" style={{ '--heat': share.toFixed(3) } as CSSProperties} title={nf.format(n)}>
      {size ? pf.format(share) : '-'}<span className="sr-only"> ({nf.format(n)})</span>
    </td>
  )
}

function TopBuilds({ rows, countLabel, prefix, lang, nf, dec }: {
  rows: TopBuild[]; countLabel: string; prefix: string; lang: string; nf: Intl.NumberFormat; dec: Intl.NumberFormat
}) {
  const { t } = useTranslation()
  if (!rows.length) return <p className="build-stats-hint">{t('admin_insights_empty')}</p>
  return (
    <div className="build-stats-table-wrap">
      <table className="build-stats-table site-insights-top">
        <thead><tr>
          <th scope="col">{t('admin_insights_col_build')}</th>
          <th scope="col">{countLabel}</th>
          <th scope="col">{t('admin_insights_col_rating')}</th>
        </tr></thead>
        <tbody>
          {rows.map(b => (
            <tr key={b.id}>
              <td>
                <Link to={`/${prefix}build/${b.id}`}>{b.name}</Link>
                <small>{[resolveClassName(b.classSlug, lang, null), b.username].filter(Boolean).join(' · ')}</small>
              </td>
              <td>{nf.format(b.count)}</td>
              <td>{b.ratingCount ? t('admin_insights_rating_value', { value: dec.format(b.avgRating), count: b.ratingCount, n: nf.format(b.ratingCount) }) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ShareList({ title, rows, name, nf, pf }: { title: string; rows: Share[]; name: (key: string) => string; nf: Intl.NumberFormat; pf: Intl.NumberFormat }) {
  const { t } = useTranslation()
  const all = rows.reduce((sum, r) => sum + r.all, 0)
  return (
    <div className="site-insights-share">
      <h4>{title}</h4>
      {rows.length ? (
        <ul className="site-insights-bars">
          {rows.map(r => (
            <Bar key={r.key} label={name(r.key)} value={r.all} share={ratio(r.all, Math.max(...rows.map(x => x.all)))}
              note={t('admin_insights_share_note', { pct: pf.format(ratio(r.all, all)), range: nf.format(r.range) })} nf={nf} />
          ))}
        </ul>
      ) : <p className="build-stats-hint">{t('admin_insights_empty')}</p>}
    </div>
  )
}
