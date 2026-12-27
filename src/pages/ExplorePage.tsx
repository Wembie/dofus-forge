import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useLoaderData, useLocation, useNavigationType, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, ArrowUpRight, ChevronDown, Compass, Search, SlidersHorizontal, Users, X } from 'lucide-react'
import { Modal } from '@/ui'
import { SiteHeader } from '@/components/SiteHeader.tsx'
import { SiteFooter } from '@/components/SiteFooter.tsx'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { BuildCard } from '@/features/builds/BuildCard.tsx'
import { fetchPublicBuilds, fetchCommunityStats, fetchTags, type BuildRow, type ExploreSort, type CommunityStats, type Tag } from '@/features/builds/api.ts'
import { useTags } from '@/features/builds/TagChips.tsx'
import { useLoadGameData } from '@/data/useLoadGameData.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { catalogCounts } from '@/data/buildCatalog.server.ts'
import {
  MAX_LEVEL, MIN_LEVEL, normalizeLevelRange, parseLevel, rememberExploreScroll, rememberExploreSearch, savedExploreScroll,
} from '@/features/builds/exploreReturn.ts'
import './explore.css'
import './explore-level.css'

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
const TAG_CATEGORIES = ['playstyle', 'element', 'general'] as const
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

type Filters = { search: string; classId: string; tag: string; sort: ExploreSort; minLevel: string; maxLevel: string }
const EMPTY_FILTERS: Filters = { search: '', classId: '', tag: '', sort: 'recent', minLevel: '', maxLevel: '' }
const FILTER_PARAMS: [keyof Filters, string][] = [
  ['search', 'q'], ['classId', 'class'], ['tag', 'tag'], ['sort', 'sort'], ['minLevel', 'level_min'], ['maxLevel', 'level_max'],
]
const PAGE_SIZE = 24
// Coming back to a deep "Load more" refetches it in one request; past this
// many pages the list restarts shorter instead of asking for hundreds of rows.
const MAX_RESTORED_PAGES = 10

/** `?page=` counts the pages on screen (1 = the first); returns the last page index, 0-based. */
function pageFromParam(value: string | null): number {
  const n = Number(value)
  return Number.isInteger(n) && n > 1 ? Math.min(n, MAX_RESTORED_PAGES) - 1 : 0
}

function clampLevelInput(value: string): number | null {
  if (value.trim() === '') return null
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return null
  return Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, n))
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
    <section className="explore-community" aria-label={t('explore_community')}>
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

function ClassOptions() {
  return CLASS_DATA.map(c => <ClassOption key={c.id} id={c.id} />)
}
function ClassOption({ id }: { id: string }) {
  return <option value={id}>{useClassName(id)}</option>
}

function ClassChoice({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  return (
    <div className="explore-select">
      <label htmlFor={id}>{t('class')}</label>
      <select id={id} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">{t('explore_all_classes')}</option>
        <ClassOptions />
      </select>
    </div>
  )
}

/** Class and tag, chosen together and applied at once (phones read the list behind it). */
function FilterDialog({ filters, tags, onApply, onClose }: { filters: Filters; tags: Tag[] | null; onApply: (next: Partial<Filters>) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [classId, setClassId] = useState(filters.classId)
  const [tag, setTag] = useState(filters.tag)
  const [minLevel, setMinLevel] = useState(filters.minLevel)
  const [maxLevel, setMaxLevel] = useState(filters.maxLevel)
  function apply() {
    const range = normalizeLevelRange(clampLevelInput(minLevel), clampLevelInput(maxLevel))
    onApply({ classId, tag, minLevel: range.min == null ? '' : String(range.min), maxLevel: range.max == null ? '' : String(range.max) })
    onClose()
  }
  return (
    <Modal open onClose={onClose} title={t('explore_filter_title')} size="lg" className="explore-filter-dialog">
      <form onSubmit={e => { e.preventDefault(); apply() }}>
        <div className="explore-filter-scroll">
          <ClassChoice id={`${id}-class`} value={classId} onChange={setClassId} />
          <fieldset className="explore-level">
            <legend>{t('explore_level_label')}</legend>
            <p id={`${id}-level-hint`} className="explore-level-hint">{t('explore_level_hint', { min: MIN_LEVEL, max: MAX_LEVEL })}</p>
            <div className="explore-level-inputs">
              <div className="explore-select">
                <label htmlFor={`${id}-level-min`}>{t('explore_level_min')}</label>
                <input
                  id={`${id}-level-min`} type="number" inputMode="numeric" min={MIN_LEVEL} max={MAX_LEVEL} step={1}
                  placeholder={String(MIN_LEVEL)} value={minLevel} onChange={e => setMinLevel(e.target.value)} aria-describedby={`${id}-level-hint`}
                />
              </div>
              <div className="explore-select">
                <label htmlFor={`${id}-level-max`}>{t('explore_level_max')}</label>
                <input
                  id={`${id}-level-max`} type="number" inputMode="numeric" min={MIN_LEVEL} max={MAX_LEVEL} step={1}
                  placeholder={String(MAX_LEVEL)} value={maxLevel} onChange={e => setMaxLevel(e.target.value)} aria-describedby={`${id}-level-hint`}
                />
              </div>
            </div>
          </fieldset>
          <p className="explore-filter-hint">{t('explore_filter_hint')}</p>
          {tags == null ? (
            <p role="status">{t('explore_tags_loading')}</p>
          ) : tags.length === 0 ? (
            <p className="explore-inline-error">{t('explore_tags_error')}</p>
          ) : (
            <fieldset className="explore-tag-options">
              <legend>{t('explore_tags_label')}</legend>
              <label className={!tag ? 'is-selected' : ''}>
                <input type="radio" name={`${id}-tag`} checked={!tag} onChange={() => setTag('')} />
                <span>{t('explore_tag_all')}</span>
              </label>
              {TAG_CATEGORIES.map(category => (
                <div key={category}>
                  <p className="explore-tag-category">{t(`tag_category_${category}`)}</p>
                  <div>
                    {tags.filter(option => option.category === category).map(option => (
                      <label key={option.id} className={tag === option.name ? 'is-selected' : ''}>
                        <input type="radio" name={`${id}-tag`} checked={tag === option.name} onChange={() => setTag(option.name)} />
                        <span>{t(`tag_${option.name}`)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </fieldset>
          )}
        </div>
        <div className="explore-filter-actions">
          <button type="button" onClick={() => { setClassId(''); setTag(''); setMinLevel(''); setMaxLevel('') }}>{t('explore_clear_selection')}</button>
          <button type="submit" className="site-primary">{t('explore_apply')}<ArrowRight size={16} aria-hidden="true" /></button>
        </div>
      </form>
    </Modal>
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
  useLoadGameData()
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
  } : EMPTY_FILTERS
  const urlPage = hydrated ? pageFromParam(params.get('page')) : 0
  // Any filter change starts the list over, so it drops the page too.
  const setFilters = useCallback((next: Partial<Filters>) => {
    setParams(prev => {
      const out = new URLSearchParams(prev)
      for (const [key, param] of FILTER_PARAMS) {
        if (!(key in next)) continue
        const value = next[key]
        if (value && !(key === 'sort' && value === 'recent')) out.set(param, value)
        else out.delete(param)
      }
      out.delete('page')
      return out
    }, { replace: true, preventScrollReset: true })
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
  useEffect(() => {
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
  useEffect(() => { if (hydrated) setSearch(params.get('q') ?? '') }, [hydrated]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (search === filters.search) return
    const timer = setTimeout(() => setFilters({ search }), 350)
    return () => clearTimeout(timer)
  }, [search]) // eslint-disable-line react-hooks/exhaustive-deps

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
  const unknownTag = !!filters.tag && tagList != null && tagList.length > 0 && tagId == null
  // A ?tag= link waits for the tag catalog, so it doesn't first list everything.
  const tagPending = !hydrated || (!!filters.tag && tagList == null)

  // Only the latest request may update the list: changing filters quickly
  // must not leave an older, slower result set on screen.
  const requestRef = useRef(0)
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
    setLoading(true)
    setError(null)
    const minLevel = filters.minLevel ? Number(filters.minLevel) : null
    const maxLevel = filters.maxLevel ? Number(filters.maxLevel) : null
    const base = { classSlug: filters.classId || null, tagId: unknownTag ? null : tagId, sort: filters.sort, search: filters.search, minLevel, maxLevel }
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
    firstNew.current = !restore && nextPage > 0 ? data[0]?.id ?? null : null
    setBuilds(prev => (restore || nextPage === 0 ? data : [...prev, ...data]))
    setShownKey(filterKey)
    if (restore && restoreScroll.current != null) setScrollPending(true)
    if (!restore && nextPage > 0) {
      setParamsRef.current(prev => {
        const out = new URLSearchParams(prev)
        out.set('page', String(nextPage + 1))
        return out
      }, { replace: true, preventScrollReset: true })
    }
  }, [filters.classId, filters.sort, filters.search, filters.minLevel, filters.maxLevel, filterKey, tagId, unknownTag])

  // The prerendered first page is a build-time snapshot (it only reflects
  // builds that existed at the last deploy), so it always gets replaced with
  // a live fetch once mounted. `builds.length` already being set keeps the
  // loading skeleton from flashing, so this swap is silent. The page in the
  // URL is read once per filter set: "Load more" writing it must not refetch.
  const urlPageRef = useRef(urlPage)
  urlPageRef.current = urlPage
  useEffect(() => {
    if (tagPending) return
    load(urlPageRef.current, true)
  }, [load, tagPending])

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
    setFilters({ search: '', classId: '', tag: '', minLevel: '', maxLevel: '' })
  }
  const hasLevel = !!filters.minLevel || !!filters.maxLevel
  const active = !!filters.search || !!filters.classId || !!filters.tag || hasLevel
  const filterCount = Number(!!filters.classId) + Number(!!filters.tag) + Number(hasLevel)
  const searchPending = search !== filters.search
  // A failed refresh keeps the builds already on screen.
  const stale = error === 'initial' && builds.length > 0
  const showing = t('explore_showing', { shown: nf.format(builds.length), total: nf.format(total) })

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
                <button type="button" className="explore-clear" onClick={clear}>{t('lib_reset')}</button>
              </div>
            )}
          </section>
          {unknownTag && <p className="explore-inline-notice" role="status">{t('explore_unknown_tag', { tag: filters.tag })}</p>}
          <div className="explore-results-heading">
            <h2>{t('explore_results')}</h2>
            <p role="status" aria-live="polite">
              {(loading && !builds.length) || searchPending ? t('explore_searching')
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
            {loading && !builds.length ? (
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
            ) : !builds.length ? (
              <ExploreEmpty title={t(active ? 'explore_no_results' : 'explore_no_builds')} body={t(active ? 'explore_no_results_hint' : 'explore_no_builds_hint')}>
                {active
                  ? <button type="button" onClick={clear}>{t('lib_reset')}</button>
                  : <Link className="site-primary" to={`/${prefix}`}>{t('lib_workshop')}<ArrowRight size={16} aria-hidden="true" /></Link>}
              </ExploreEmpty>
            ) : (
              <div className="build-grid explore-grid">
                {builds.map(build => (
                  <BuildCard key={build.id} build={build} activeTag={filters.tag || null} onTag={tag => setFilters({ tag })} />
                ))}
              </div>
            )}
          </div>
          {!stale && builds.length > 0 && builds.length < total && (
            <div className="explore-pagination">
              {error === 'more' && <p role="alert">{t('explore_more_error')}</p>}
              <button type="button" className="explore-more" disabled={loading} onClick={() => load(page + 1)}>
                {t(loading ? 'auth_loading' : error === 'more' ? 'explore_retry_more' : 'explore_load_more')}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
              <span>{showing}</span>
            </div>
          )}
          {!stale && builds.length > 0 && builds.length >= total && !loading && <p className="explore-end">{t('explore_end')}</p>}
        </div>
      </main>
      {filtersOpen && <FilterDialog filters={filters} tags={tagList} onApply={setFilters} onClose={() => setFiltersOpen(false)} />}
      <SiteFooter />
    </div>
  )
}

export default ExplorePage
