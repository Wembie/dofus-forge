import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, CalendarCheck, ChevronDown, Clock, Compass, Crown, Eye, Flame, GitFork, Heart, Loader2, MessageSquare, Search, Star, UserRound, Users, WifiOff, X } from 'lucide-react'
import { SiteHeader } from '@/components/SiteHeader.tsx'
import { SiteFooter } from '@/components/SiteFooter.tsx'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { formatTimeLeft } from '@/features/cosmetics/api.ts'
import { fetchCommunityWeek, searchCommunityProfiles, searchableQuery, type CommunityMember, type CommunityWeek } from '@/features/community/api.ts'
import { CREATOR_POINTS, weekBounds } from '@/features/community/rules.ts'
import { MemberAvatar } from '@/features/community/MemberAvatar.tsx'
import { CommunityPodium, type RankedMember } from '@/features/community/CommunityPodium.tsx'
import { landscapeStyle, pickPodiumLandscape } from '@/features/community/landscape.ts'
import { PlayerDirectory } from '@/features/community/PlayerDirectory.tsx'
import '@/features/account/account.css'
import '@/features/community/community.css'

type Board = 'creators' | 'streaks' | 'players'
type Search = { query: string; status: 'loading' | 'done' | 'failed'; results: CommunityMember[] }

const SEARCH_DELAY_MS = 300

export function CommunityPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.slice(0, 2)
  const prefix = langPathPrefix(i18n.language)
  const [board, setBoard] = useState<Board>('creators')
  const streaksTab = useRef<HTMLButtonElement>(null)
  // A different location behind the podium on each visit; kept while switching boards.
  const [landscape] = useState(() => pickPodiumLandscape())
  const [week, setWeek] = useState<CommunityWeek | null>(null)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState<Search | null>(null)
  usePageSeo(lang as SeoLang, 'community', { title: `${t('community_title')} · Dofus Forge`, description: t('community_intro') })

  useEffect(() => {
    let alive = true
    setFailed(false)
    fetchCommunityWeek()
      .then(data => { if (alive) setWeek(data) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [reloadKey])

  const term = searchableQuery(query)
  useEffect(() => {
    if (term.length < 2) { setSearch(null); return }
    const controller = new AbortController()
    setSearch(prev => ({ query: term, status: 'loading', results: prev?.results ?? [] }))
    const timer = setTimeout(() => {
      searchCommunityProfiles(term, fetch, controller.signal)
        .then(results => setSearch({ query: term, status: 'done', results }))
        .catch(() => { if (!controller.signal.aborted) setSearch({ query: term, status: 'failed', results: [] }) })
    }, SEARCH_DELAY_MS)
    return () => { clearTimeout(timer); controller.abort() }
  }, [term])

  const rows: RankedMember[] = useMemo(() => {
    if (!week) return []
    const list = board === 'creators'
      ? week.creators.map(member => ({ member, value: member.score }))
      : week.streaks.map(member => ({ member, value: member.streak }))
    return list.map((r, i) => ({ ...r, rank: i + 1 }))
  }, [week, board])

  const now = Date.now()
  const { start, end } = weekBounds(now)
  const day = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' })
  const closes = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' }).format(end)
  const unit = (value: number) => t(board === 'creators' ? 'community_points' : 'community_day_unit', { count: value })
  const searching = query.trim().length > 0

  return (
    <div className="min-h-screen bg-forge-bg text-forge-text flex flex-col">
      <SiteHeader />
      <main id="main-content" className="community-page flex-1">
        <header className="community-heading">
          <div>
            <p className="account-eyebrow"><Users size={14} aria-hidden="true" />{t('community_eyebrow')}</p>
            <h1>{t('community_title')}</h1>
            <p>{t('community_intro')}</p>
          </div>
          <Link to={`/${prefix}explore`} className="community-heading-link">
            <Compass size={16} aria-hidden="true" />
            {t('community_explore_link')}
          </Link>
        </header>

        <div className="community-toolbar">
          <nav className="events-filters community-tabs" aria-label={t('community_boards_label')}>
            <button type="button" aria-current={board === 'creators' ? 'page' : undefined} onClick={() => setBoard('creators')}><Crown size={15} aria-hidden="true" />{t('community_board_creators')}</button>
            <button ref={streaksTab} type="button" aria-current={board === 'streaks' ? 'page' : undefined} onClick={() => setBoard('streaks')}><Flame size={15} aria-hidden="true" />{t('community_board_streaks')}</button>
            <button type="button" aria-current={board === 'players' ? 'page' : undefined} onClick={() => setBoard('players')}><UserRound size={15} aria-hidden="true" />{t('community_board_players')}</button>
          </nav>
          <label className="community-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">{t('community_search_label')}</span>
            <input type="search" value={query} maxLength={30} placeholder={t('community_search_placeholder')} onChange={e => setQuery(e.target.value)} />
            {query && <button type="button" aria-label={t('community_search_clear')} onClick={() => setQuery('')}><X size={15} aria-hidden="true" /></button>}
          </label>
        </div>

        {searching ? (
          <SearchResults search={search} tooShort={term.length < 2} prefix={prefix} />
        ) : board === 'players' ? (
          <PlayerDirectory prefix={prefix} />
        ) : failed ? (
          <div className="account-empty community-empty" role="alert">
            <WifiOff size={30} aria-hidden="true" />
            <h2>{t('load_failed_title')}</h2>
            <p>{t('load_failed_hint')}</p>
            <button type="button" className="site-primary" onClick={() => setReloadKey(k => k + 1)}>{t('explore_retry')}</button>
          </div>
        ) : !week ? (
          <p className="community-loading" role="status"><Loader2 size={18} className="animate-spin" aria-hidden="true" />{t('community_loading')}</p>
        ) : (
          <>
            <div className="community-week">
              <span>{t('community_week', { start: day.format(start), end: day.format(end - 1) })}</span>
              <span className="cosmetic-countdown"><Clock size={14} aria-hidden="true" />{t('community_week_closes', { time: formatTimeLeft(end - now, i18n.language), when: closes })}</span>
            </div>

            {rows.length ? (
              <CommunityPodium rows={rows} board={board} prefix={prefix} landscape={landscape} />
            ) : (
              <section className="community-stage community-stage-empty" style={landscapeStyle(landscape)}>
                <div>
                  <h2>{t(board === 'creators' ? 'community_podium_empty_title' : 'community_board_streaks')}</h2>
                  <p>{t(board === 'creators' ? 'community_podium_empty' : 'community_streaks_empty')}</p>
                  {board === 'creators' && week.streaks.length > 0 && (
                    <button type="button" className="podium-show-streaks" onClick={() => {
                      setBoard('streaks')
                      streaksTab.current?.focus()
                    }}>{t('community_show_streaks')}<ArrowRight size={16} aria-hidden="true" /></button>
                  )}
                </div>
              </section>
            )}

            {rows.length > 3 && (
              <section className="community-panel" aria-labelledby="community-rest-title">
                <h2 id="community-rest-title" className="community-panel-title">{t('community_rest_title')}</h2>
                <ol className="community-table">
                  {rows.slice(3).map(r => (
                    <li key={r.member.username} value={r.rank}>
                      <span className="community-rank">{r.rank}</span>
                      <Link to={`/${prefix}u/${r.member.username}`} className="community-row-person">
                        <MemberAvatar member={r.member} />
                        <span className="community-person"><strong>{r.member.username}</strong><small>{t('community_public_builds', { count: r.member.publicBuilds })}</small></span>
                      </Link>
                      <span className="community-bar" aria-hidden="true"><span style={{ width: `${Math.max(6, (r.value / rows[0].value) * 100)}%` }} /></span>
                      <span className="community-row-value"><strong>{r.value.toLocaleString(i18n.language)}</strong> {unit(r.value)}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <details className="community-rules">
              <summary>{t('community_rules_title')}<ChevronDown size={16} aria-hidden="true" /></summary>
              {board === 'creators' ? (
                <>
                  <p className="community-rule-public">{t('community_rule_public_only')}</p>
                  <ul>
                    <li><Eye size={14} aria-hidden="true" />{t('community_rule_views', { count: CREATOR_POINTS.view })}</li>
                    <li><MessageSquare size={14} aria-hidden="true" />{t('community_rule_comments', { count: CREATOR_POINTS.comment })}</li>
                    <li><Heart size={14} aria-hidden="true" />{t('community_rule_likes', { count: CREATOR_POINTS.like })}</li>
                    <li><GitFork size={14} aria-hidden="true" />{t('community_rule_remixes', { count: CREATOR_POINTS.remix })}</li>
                    <li><Star size={14} aria-hidden="true" />{t('community_rule_ratings', { count: CREATOR_POINTS.rating })}</li>
                    <li><CalendarCheck size={14} aria-hidden="true" />{t('community_rule_active_days', { count: CREATOR_POINTS.activeDay, max: CREATOR_POINTS.activeDaysMax })}</li>
                  </ul>
                </>
              ) : <p>{t('community_rule_streaks')}</p>}
              <p>{t('community_rule_fair')}</p>
            </details>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}

function SearchResults({ search, tooShort, prefix }: { search: Search | null; tooShort: boolean; prefix: string }) {
  const { t } = useTranslation()
  if (tooShort) return <p className="community-empty-line community-search-note">{t('community_search_hint')}</p>
  if (!search || (search.status === 'loading' && !search.results.length)) {
    return <p className="community-loading" role="status"><Loader2 size={18} className="animate-spin" aria-hidden="true" />{t('community_searching')}</p>
  }
  if (search.status === 'failed') return <p className="community-empty-line community-search-note" role="alert">{t('community_search_error')}</p>
  return (
    <section className="community-panel" aria-labelledby="community-search-title" aria-busy={search.status === 'loading'}>
      <h2 id="community-search-title" className="community-panel-title">{t('community_search_results', { count: search.results.length })}</h2>
      {search.results.length ? (
        <ul className="community-people">
          {search.results.map(m => (
            <li key={m.username}>
              <Link to={`/${prefix}u/${m.username}`}>
                <MemberAvatar member={m} />
                <span className="community-person">
                  <strong>{m.username}</strong>
                  <small>{t('community_public_builds', { count: m.publicBuilds })}</small>
                </span>
                {m.streak > 0 && <span className="community-person-streak"><Flame size={14} aria-hidden="true" />{t('community_days', { count: m.streak })}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="community-empty-line">{t('community_search_empty')}</p>}
    </section>
  )
}

export default CommunityPage
