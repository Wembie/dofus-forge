import { Suspense, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useLoaderData, useLocation, useNavigationType, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, ArrowUpRight, ChevronDown, Compass, LogIn, Search, SlidersHorizontal, Users, X } from 'lucide-react'
import { SiteHeader } from '@/components/SiteHeader.tsx'
import { SiteFooter } from '@/components/SiteFooter.tsx'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { BuildGrid } from '@/features/builds/BuildGrid.tsx'
import { fetchPublicBuilds, fetchCommunityStats, fetchTags, type BuildRow, type ExploreSort, type CommunityStats } from '@/features/builds/publicBuilds.ts'
import { ClassChoice } from '@/features/builds/ExploreClassChoice.tsx'
import type { BuildLanguage } from '@/features/builds/buildLanguage.ts'
import { useTags } from '@/features/builds/TagChips.tsx'
import { useLoadGameData } from '@/data/useLoadGameData.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { requestSignIn } from '@/features/auth/requestSignIn.ts'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { catalogCounts } from '@/data/buildCatalog.server.ts'
import {
  normalizeLevelRange, parseLevel, rememberExploreScroll, rememberExploreSearch, savedExploreScroll,
} from '@/features/builds/exploreReturn.ts'
import './explore.css'
import './explore-level.css'
import { safeLazy } from '@/ui/safeLazy.ts'
import { ChunkError } from '@/ui/ChunkError.tsx'
import { WindowLoading } from '@/ui/LoadingStatus.tsx'

// Only opens on a click, so its form (level, language, tags) stays out of the page's startup code.
const ExploreFilterDialog = safeLazy(() => import('@/features/builds/ExploreFilterDialog.tsx'), m => m.default, ChunkError)

// Runs while prerendering: crawlers get the community builds (first page,
// default order) and the stats in the HTML. The tag catalog and the catalog
// count are in it too, so nothing shifts when they load.
export async function loader() {
  const [builds, stats, tags, catalog] = await Promise.all([
    fetchPublicBuilds({ sort: 'recent', page: 0 }), fetchCommunityStats(), fetchTags(), catalogCounts(),
  ])
  return {
    builds: builds.error ? [] : builds.data,
    total: builds.error ? 0 : builds.count ?? 0,
    stats: stats.error ? null : stats.data,
    tags: tags.length > 0 ? tags : null,
    catalog,
  }
}

// In the browser the page loads and refreshes its own data, as it always has.
export async function clientLoader() {
  return null
}

const noSubscription = () => () => {}
const SORTS: ExploreSort[] = ['rating', 'likes', 'recent', 'views']
const STAT_ROWS: [keyof CommunityStats, string][] = [
  ['usersCount', 'explore_stat_players'],
  ['publicBuildsCount', 'explore_stat_public'],
  ['viewsCount', 'explore_stat_seen'],
  ['forgeFinishedCount', 'explore_stat_forged'],
  ['buildsCount', 'explore_stat_all_builds'],
  ['likesCount', 'explore_stat_liked'],
  ['buildsThisWeek', 'explore_stat_this_week'],
  ['forgeRunsCount', 'explore_stat_forge_lit'],
]

// feed: '' lists every public build, 'following' only those of the creators the reader follows.
type Filters = { search: string; classId: string; tag: string; sort: ExploreSort; minLevel: string; maxLevel: string; buildLang: string; feed: string }
const EMPTY_FILTERS: Filters = { search: '', classId: '', tag: '', sort: 'recent', minLevel: '', maxLevel: '', buildLang: '', feed: '' }
// build_lang, not lang: the site language already lives in the path (/es, /fr...).
const FILTER_PARAMS: [keyof Filters, string][] = [
  ['search', 'q'], ['classId', 'class'], ['tag', 'tag'], ['sort', 'sort'], ['minLevel', 'level_min'], ['maxLevel', 'level_max'], ['buildLang', 'build_lang'], ['feed', 'feed'],
]
const PAGE_SIZE = 24
// Coming back to a deep "Load more" refetches it in one request. Capped at 120
// builds: each card carries about 23 images, too heavy for phones beyond that.
const MAX_RESTORED_PAGES = 5

/** `?page=` counts the pages on screen (1 = the first); returns the last page index, 0-based. */
function pageFromParam(value: string | null): number {
  const n = Number(value)
  return Number.isInteger(n) && n > 1 ? Math.min(n, MAX_RESTORED_PAGES) - 1 : 0
}

function levelRangeFromParams(params: URLSearchParams) {
  return normalizeLevelRange(parseLevel(params.get('level_min')), parseLevel(params.get('level_max')))
}

function LevelLabel({ min, max }: { min: string; max: string }) {
  const { t } = useTranslation()
  if (min && max) return <>{t('explore_level_range', { min, max })}</>
  if (min) return <>{t('explore_level_from', { min })}</>
  return <>{t('explore_level_up_to', { max })}</>
}

function useHydrated() {
  return useSyncExternalStore(noSubscription, () => true, () => false)
}

/** The community at a glance: open on wide screens, a one-line summary on phones. */
function CommunitySummary({ initial, catalog }: { initial: CommunityStats | null; catalog: { items: number; sets: number } | null }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const hydrated = useHydrated()
  const [stats, setStats] = useState<CommunityStats | null>(initial)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(initial ? 'ready' : 'loading')
  const [open, setOpen] = useState<boolean | null>(null)
  const itemCount = useDataStore(s => s.index?.length ?? 0) || (catalog?.items ?? 0)
  const setCount  = useDataStore(s => s.sets?.length ?? 0) || (catalog?.sets ?? 0)
  const nf = new Intl.NumberFormat(i18n.language)
  const expanded = open ?? (hydrated ? matchMedia('(min-width: 1000px)').matches : true)

  const load = useCallback(() => {
    setState(s => (s === 'ready' ? s : 'loading'))
    fetchCommunityStats().then(({ data, error }) => {
      if (error || !data) setState(s => (s === 'ready' ? s : 'error'))
      else { setStats(data); setState('ready') }
    })
  }, [])
  useEffect(load, [load])

  return (
    // Prerendered open; on phones CSS keeps it closed until hydration decides,
    // so the feed below does not jump up on a slow network (CLS).
    <section className="explore-community" aria-label={t('explore_community')} data-auto-collapse={open === null && !hydrated ? '' : undefined}>
      <button type="button" className="explore-community-toggle" aria-expanded={expanded} aria-controls={id} onClick={() => setOpen(!expanded)}>
        <span>
          <b>{t('explore_community')}</b>
          <small>{t('explore_community_hint')}</small>
        </span>
        <span>
          {state === 'ready' && stats && t('explore_community_short', { players: nf.format(stats.usersCount ?? 0), builds: nf.format(stats.publicBuildsCount ?? 0) })}
          <ChevronDown size={17} className={expanded ? 'is-open' : ''} aria-hidden="true" />
        </span>
      </button>
      <div id={id} hidden={!expanded}>
        {state === 'loading' ? (
          <p className="explore-community-state" role="status">{t('explore_stats_loading')}</p>
        ) : state === 'error' || !stats ? (
          <div className="explore-community-state">
            <p>{t('explore_stats_error')}</p>
            <button type="button" onClick={load}>{t('explore_retry')}</button>
          </div>
        ) : (
          <>
            <dl>
              {STAT_ROWS.filter(([key]) => stats[key] != null).map(([key, label]) => (
                <div key={key}>
                  <dt>{t(label)}</dt>
                  <dd>{nf.format(stats[key] as number)}</dd>
                </div>
              ))}
            </dl>
            {itemCount > 0 && setCount > 0 && (
              <p className="explore-catalog-count">{t('explore_stat_catalog', { items: nf.format(itemCount), sets: nf.format(setCount) })}</p>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function ExploreEmpty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="explore-empty">
      <Compass size={30} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{body}</p>
      {children}
    </div>
  )
}

function ActiveClass({ id }: { id: string }) {
  return <>{useClassName(id)}</>
}

export function ExplorePage() {
  const { t, i18n } = useTranslation()
  const seed = useLoaderData<typeof loader | typeof clientLoader>()
  useLoadGameData({ idle: true })
  usePageSeo(i18n.language.slice(0, 2) as SeoLang, 'explore', {
    title: t('explore_seo_title'),
    description: t('explore_seo_description'),
  })
  const id = useId()
  const prefix = langPathPrefix(i18n.language)
  const nf = new Intl.NumberFormat(i18n.language)
  const tagList = useTags(seed?.tags ?? null)
  // The prerendered HTML has no query string, so the filters in the URL
  // apply right after hydration rather than during it.
  const hydrated = useHydrated()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigationType = useNavigationType()
  const levelRange = levelRangeFromParams(params)
  const filters: Filters = hydrated ? {
    search: params.get('q') ?? '',
    classId: params.get('class') ?? '',
    tag: params.get('tag') ?? '',
    sort: SORTS.includes(params.get('sort') as ExploreSort) ? params.get('sort') as ExploreSort : 'recent',
    minLevel: levelRange.min == null ? '' : String(levelRange.min),
    maxLevel: levelRange.max == null ? '' : String(levelRange.max),
    buildLang: /^(es|en|fr|pt)$/.test(params.get('build_lang') ?? '') ? params.get('build_lang')! : '',
    feed: params.get('feed') === 'following' ? 'following' : '',
  } : EMPTY_FILTERS
  const following = filters.feed === 'following'
  const userId = useAuthStore(s => s.session?.user.id ?? null)
  const authLoading = useAuthStore(s => s.loading)
  const followingCount = useAuthStore(s => s.profile?.following_count ?? null)
  const urlPage = hydrated ? pageFromParam(params.get('page')) : 0
  // The last text the search box sent to the URL; any other `q` came from a link.
  const sentSearch = useRef('')
  // The filters asked for last: the router can take a moment to apply them,
  // and a second change made meanwhile must add to the first, not undo it.
  const latestParams = useRef(params)
  useEffect(() => { latestParams.current = params }, [params, location])
  // Any filter change starts the list over, so it drops the page too.
  const setFilters = useCallback((next: Partial<Filters>) => {
    if (next.search != null) sentSearch.current = next.search
    const out = new URLSearchParams(latestParams.current)
    for (const [key, param] of FILTER_PARAMS) {
      if (!(key in next)) continue
      const value = next[key]
      if (value && !(key === 'sort' && value === 'recent')) out.set(param, value)
      else out.delete(param)
    }
    out.delete('page')
    latestParams.current = out
    setParams(out, { replace: true, preventScrollReset: true })
  }, [setParams])

  const searchKey = params.toString()
  useEffect(() => { if (hydrated) rememberExploreSearch(searchKey) }, [hydrated, searchKey])

  // Back from a build (or its "Explore" link): the list comes back from the
  // network after the router has already tried to restore the scroll, so the
  // offset is kept here and applied once the cards are on screen again.
  const restoreScroll = useRef<{ key: string; y: number } | null | undefined>(undefined)
  if (hydrated && restoreScroll.current === undefined) {
    const returning = navigationType === 'POP' || (location.state as { exploreReturn?: boolean } | null)?.exploreReturn === true
    const y = returning ? savedExploreScroll(searchKey) : null
    restoreScroll.current = y == null ? null : { key: searchKey, y }
  }
  const searchKeyRef = useRef(searchKey)
  searchKeyRef.current = searchKey
  // A layout effect so it detaches inside the commit that leaves Explore:
  // ScrollRestoration resets the next page to the top in that same commit, and
  // a passive cleanup ran too late, after the scroll event had saved y = 0
  // over the reader's place.
  useLayoutEffect(() => {
    if (!hydrated) return
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => rememberExploreScroll(searchKeyRef.current, window.scrollY))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', onScroll) }
  }, [hydrated])

  const [search, setSearch] = useState('')
  useEffect(() => {
    if (filters.search === sentSearch.current) return
    sentSearch.current = filters.search
    setSearch(filters.search)
  }, [filters.search])
  useEffect(() => {
    if (search === filters.search) return
    const timer = setTimeout(() => setFilters({ search }), 350)
    return () => clearTimeout(timer)
  }, [search, filters.search, setFilters])

  const [filtersOpen, setFiltersOpen] = useState(false)
  const [builds, setBuilds] = useState<BuildRow[]>(seed?.builds ?? [])
  const [page, setPage]     = useState(0)
  const [total, setTotal]   = useState(seed?.total ?? 0)
  const [loading, setLoading] = useState(!seed)
  const [error, setError]   = useState<'initial' | 'more' | null>(null)

  // Which filters the builds on screen belong to: after a failed load they can
  // be the previous search's, and the page says so instead of mixing them up.
  const filterKey = JSON.stringify(filters)
  const [shownKey, setShownKey] = useState(seed?.builds.length ? JSON.stringify(EMPTY_FILTERS) : '')

  const tagId = tagList?.find(tag => tag.name === filters.tag)?.id ?? null
  // Also when the tag list failed to load ([]): the builds shown are not that tag's, and the page says so.
  const unknownTag = !!filters.tag && tagList != null && tagId == null
  // A ?tag= link waits for the tag catalog, so it doesn't first list everything.
  const tagPending = !hydrated || (!!filters.tag && tagList == null)

  // Only the latest request may update the list: changing filters quickly
  // must not leave an older, slower result set on screen.
  const requestRef = useRef(0)
  const buildsRef = useRef(builds)
  buildsRef.current = builds
  const firstNew = useRef<string | null>(null)
  const [scrollPending, setScrollPending] = useState(false)
  // setParams changes identity with every URL change; "Load more" writing
  // ?page= through it must not rebuild `load` and refetch the list.
  const setParamsRef = useRef(setParams)
  setParamsRef.current = setParams
  // `restore` brings back every page up to `nextPage` at once (the `?page=` a
  // returning reader left with); otherwise `nextPage` is appended or, at 0, replaces.
  const load = useCallback(async (nextPage: number, restore = false) => {
    const request = ++requestRef.current
    setError(null)
    if (following && !userId) {
      setLoading(false)
      setBuilds([])
      setTotal(0)
      setShownKey(filterKey)
      restoreScroll.current = null
      return
    }
    setLoading(true)
    const minLevel = filters.minLevel ? Number(filters.minLevel) : null
    const maxLevel = filters.maxLevel ? Number(filters.maxLevel) : null
    const language = (filters.buildLang || null) as BuildLanguage | null
    const base = { classSlug: filters.classId || null, tagId: unknownTag ? null : tagId, sort: filters.sort, search: filters.search, minLevel, maxLevel, language, following }
    const { data, error: err, count } = await fetchPublicBuilds(restore
      ? { ...base, page: 0, pageSize: PAGE_SIZE * (nextPage + 1) }
      : { ...base, page: nextPage, pageSize: PAGE_SIZE })
    if (request !== requestRef.current) return
    setLoading(false)
    if (err) {
      if (restore) restoreScroll.current = null
      setError(restore || nextPage === 0 ? 'initial' : 'more')
      return
    }
    if (count != null) setTotal(count)
    setPage(nextPage)
    // A build published meanwhile pushes the pages down: the next one starts with cards already shown.
    const append = !restore && nextPage > 0
    const fresh = append ? data.filter(b => !buildsRef.current.some(shown => shown.id === b.id)) : data
    firstNew.current = append ? fresh[0]?.id ?? null : null
    setBuilds(prev => (append ? [...prev, ...fresh] : data))
    setShownKey(filterKey)
    if (restore && restoreScroll.current != null) setScrollPending(true)
    if (!restore && nextPage > 0) {
      setParamsRef.current(prev => {
        const out = new URLSearchParams(prev)
        out.set('page', String(nextPage + 1))
        return out
      }, { replace: true, preventScrollReset: true })
    }
  }, [filters.classId, filters.sort, filters.search, filters.minLevel, filters.maxLevel, filters.buildLang, filterKey, tagId, unknownTag, following, userId])

  // The prerendered first page is a build-time snapshot (it only reflects
  // builds that existed at the last deploy), so it always gets replaced with
  // a live fetch once mounted. `builds.length` already being set keeps the
  // loading skeleton from flashing, so this swap is silent. The page in the
  // URL is read once per filter set: "Load more" writing it must not refetch.
  const urlPageRef = useRef(urlPage)
  urlPageRef.current = urlPage
  // The people-I-follow feed waits for the session check to know who is reading.
  const feedPending = following && authLoading
  useEffect(() => {
    if (tagPending || feedPending) return
    load(urlPageRef.current, true)
  }, [load, tagPending, feedPending])

  useEffect(() => {
    if (!scrollPending) return
    setScrollPending(false)
    const saved = restoreScroll.current
    restoreScroll.current = null
    if (saved && saved.key === searchKeyRef.current) window.scrollTo({ top: saved.y, behavior: 'instant' })
  }, [scrollPending])

  // After "load more", the first new card takes focus so the keyboard continues there.
  useEffect(() => {
    if (!firstNew.current) return
    document.getElementById(`card-${firstNew.current}`)?.focus({ preventScroll: true })
    firstNew.current = null
  }, [builds])

  function clear() {
    setSearch('')
    setFilters({ search: '', classId: '', tag: '', minLevel: '', maxLevel: '', buildLang: '' })
  }
  const hasLevel = !!filters.minLevel || !!filters.maxLevel
  const active = !!filters.search || !!filters.classId || !!filters.tag || hasLevel || !!filters.buildLang
  const filterCount = Number(!!filters.classId) + Number(!!filters.tag) + Number(hasLevel) + Number(!!filters.buildLang)
  const searchPending = search !== filters.search
  // A failed refresh keeps the builds already on screen.
  const stale = error === 'initial' && builds.length > 0
  const hasMore = (page + 1) * PAGE_SIZE < total
  const showing = t('explore_showing', { shown: nf.format(builds.length), total: nf.format(total) })
  // Switching between all builds and the followed feed never shows one list under the other's tab.
  const feedSwitching = !error && (feedPending || following !== shownKey.includes('"feed":"following"'))
  const waiting = (loading && !builds.length) || feedSwitching
  const signedOutFeed = following && !userId && !authLoading
  function chooseFeed(feed: string) {
    if (feed && !userId && !authLoading) requestSignIn()
    setFilters({ feed })
  }

  return (
    <div className="min-h-screen bg-forge-bg text-forge-text">
      <SiteHeader />
      <main id="main-content" className="explore-page">
        <div className="explore-study">
          <div className="explore-heading">
            <div>
              <p className="account-eyebrow">{t('explore_eyebrow')}</p>
              <h1>{t('explore_title')}</h1>
              <p>{t('explore_intro')}</p>
            </div>
            <div className="explore-heading-links">
              <Link to={`/${prefix}community`}>
                <Users size={16} aria-hidden="true" />
                {t('explore_community_link')}
              </Link>
              <Link to={`/${prefix}`}>
                {t('lib_workshop')}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <CommunitySummary initial={seed?.stats ?? null} catalog={seed?.catalog ?? null} />
          <div className="explore-feed" role="group" aria-label={t('explore_feed')}>
            {['', 'following'].map(feed => (
              <button key={feed} type="button" aria-pressed={filters.feed === feed} onClick={() => chooseFeed(feed)}>
                {t(feed ? 'explore_feed_following' : 'explore_feed_all')}
              </button>
            ))}
          </div>
          <section className="explore-controls" aria-label={t('explore_controls')}>
            <div className="explore-toolbar">
              <form className="explore-search" role="search" onSubmit={e => { e.preventDefault(); setFilters({ search }) }}>
                <Search size={18} aria-hidden="true" />
                <label className="sr-only" htmlFor={`${id}-search`}>{t('explore_search_placeholder')}</label>
                <input id={`${id}-search`} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('explore_search_placeholder')} />
                {search && (
                  <button type="button" aria-label={t('lib_clear')} onClick={() => { setSearch(''); setFilters({ search: '' }) }}>
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </form>
              <div className="explore-desktop-class">
                <ClassChoice id={`${id}-class`} value={filters.classId} onChange={classId => setFilters({ classId })} />
              </div>
              <div className="explore-select explore-sort">
                <label htmlFor={`${id}-sort`}>{t('lib_sort')}</label>
                <select id={`${id}-sort`} value={filters.sort} onChange={e => setFilters({ sort: e.target.value as ExploreSort })}>
                  {SORTS.map(sort => <option key={sort} value={sort}>{t(`sort_${sort}`)}</option>)}
                </select>
              </div>
              <button type="button" className="explore-filter-trigger" aria-haspopup="dialog" onClick={() => setFiltersOpen(true)}>
                <SlidersHorizontal size={17} aria-hidden="true" />
                {t('explore_filters')}
                {filterCount > 0 && <span>{filterCount}</span>}
              </button>
            </div>
            {active && (
              <div className="explore-active-filters" role="group" aria-label={t('explore_active')}>
                {filters.search && (
                  <button type="button" onClick={() => { setSearch(''); setFilters({ search: '' }) }} aria-label={t('explore_remove_search')}>
                    <span>“{filters.search}”</span><X size={13} aria-hidden="true" />
                  </button>
                )}
                {filters.classId && (
                  <button type="button" onClick={() => setFilters({ classId: '' })} aria-label={t('explore_remove_class')}>
                    <span><ActiveClass id={filters.classId} /></span><X size={13} aria-hidden="true" />
                  </button>
                )}
                {filters.tag && (
                  <button type="button" onClick={() => setFilters({ tag: '' })} aria-label={t('explore_remove_tag')}>
                    <span>{unknownTag ? filters.tag : t(`tag_${filters.tag}`)}</span><X size={13} aria-hidden="true" />
                  </button>
                )}
                {hasLevel && (
                  <button type="button" onClick={() => setFilters({ minLevel: '', maxLevel: '' })} aria-label={t('explore_level_remove')}>
                    <span><LevelLabel min={filters.minLevel} max={filters.maxLevel} /></span><X size={13} aria-hidden="true" />
                  </button>
                )}
                {filters.buildLang && (
                  <button type="button" onClick={() => setFilters({ buildLang: '' })} aria-label={t('build_lang_remove')}>
                    <span>{t(`build_lang_name_${filters.buildLang}`)}</span><X size={13} aria-hidden="true" />
                  </button>
                )}
                <button type="button" className="explore-clear" onClick={clear}>{t('lib_reset')}</button>
              </div>
            )}
          </section>
          {unknownTag && <p className="explore-inline-notice" role="status">{t('explore_unknown_tag', { tag: filters.tag })}</p>}
          <div className="explore-results-heading">
            <h2>{t(following ? 'explore_following_results' : 'explore_results')}</h2>
            <p role="status" aria-live="polite">
              {signedOutFeed ? null : waiting || searchPending ? t('explore_searching')
                : error === 'initial' && !stale ? t('explore_load_error') : showing}
            </p>
          </div>
          {stale && (
            <div className="explore-inline-error" role="alert">
              <p>{t(shownKey === filterKey ? 'explore_stale' : 'explore_stale_filters')}</p>
              <button type="button" onClick={() => load(urlPageRef.current, true)}>{t('explore_retry')}</button>
            </div>
          )}
          <div className="explore-results" aria-busy={loading || searchPending}>
            {signedOutFeed ? (
              <ExploreEmpty title={t('explore_following_signin_title')} body={t('explore_following_signin_body')}>
                <button type="button" className="site-primary" onClick={requestSignIn}><LogIn size={16} aria-hidden="true" />{t('explore_following_signin')}</button>
              </ExploreEmpty>
            ) : waiting ? (
              <div className="explore-loading" role="status">
                <span>{t('auth_loading')}</span>
                <div className="build-grid" aria-hidden="true">
                  {[0, 1, 2].map(i => <div key={i} className="explore-skeleton"><span /><span /><span /></div>)}
                </div>
              </div>
            ) : error === 'initial' && !stale ? (
              <ExploreEmpty title={t('explore_load_error')} body={t('explore_load_error_hint')}>
                <button type="button" onClick={() => load(0)}>{t('explore_retry')}</button>
              </ExploreEmpty>
            ) : !builds.length && following && !active ? (
              <ExploreEmpty
                title={t(followingCount === 0 ? 'explore_following_none_title' : 'explore_following_empty_title')}
                body={t(followingCount === 0 ? 'explore_following_none_body' : 'explore_following_empty_body')}
              >
                <Link className="site-primary" to={`/${prefix}community`}><Users size={16} aria-hidden="true" />{t('explore_following_find')}</Link>
                <button type="button" onClick={() => setFilters({ feed: '' })}>{t('explore_feed_all')}</button>
              </ExploreEmpty>
            ) : !builds.length ? (
              <ExploreEmpty title={t(active ? 'explore_no_results' : 'explore_no_builds')} body={t(active ? 'explore_no_results_hint' : 'explore_no_builds_hint')}>
                {active
                  ? <button type="button" onClick={clear}>{t('lib_reset')}</button>
                  : <Link className="site-primary" to={`/${prefix}`}>{t('lib_workshop')}<ArrowRight size={16} aria-hidden="true" /></Link>}
              </ExploreEmpty>
            ) : (
              <BuildGrid className="build-grid explore-grid" builds={builds} activeTag={filters.tag || null} onTag={tag => setFilters({ tag })} />
            )}
          </div>
          {!stale && !waiting && !signedOutFeed && builds.length > 0 && hasMore && (
            <div className="explore-pagination">
              {error === 'more' && <p role="alert">{t('explore_more_error')}</p>}
              <button type="button" className="explore-more" disabled={loading} onClick={() => load(page + 1)}>
                {t(loading ? 'auth_loading' : error === 'more' ? 'explore_retry_more' : 'explore_load_more')}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
              <span>{showing}</span>
            </div>
          )}
          {!stale && !waiting && !signedOutFeed && builds.length > 0 && !hasMore && !loading && <p className="explore-end">{t('explore_end')}</p>}
        </div>
      </main>
      {filtersOpen && (
        <Suspense fallback={<WindowLoading />}>
          <ExploreFilterDialog filters={filters} tags={tagList} onApply={setFilters} onClose={() => setFiltersOpen(false)} />
        </Suspense>
      )}
      <SiteFooter />
    </div>
  )
}

export default ExplorePage
