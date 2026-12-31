import { VISUAL_REVISION } from '../data/visual.ts'
import { Suspense, memo, useEffect, useState, useCallback, useMemo, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useNavigate, Link, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { ArrowLeft, ArrowUpRight, Award, BarChart2, Bookmark, Compass, Eye, Flag, FolderPlus, GitFork, Heart, History, MessageSquare, RotateCcw, Share2, Star, Trash2, UploadCloud, WifiOff } from 'lucide-react'
import { ReportModal } from '@/features/moderation/ReportModal.tsx'
import type { ReportTarget } from '@/features/builds/api.ts'
import { Modal } from '@/ui'
import { SiteHeader } from '@/components/SiteHeader.tsx'
import { SiteFooter } from '@/components/SiteFooter.tsx'
import { StatsOverview } from '@/features/stats-panel/StatsOverview.tsx'
import { recompute, ALL_SLOTS, type SlotId, type RuneMap } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useAuthStore, isSafeImageUrl } from '@/store/authStore.ts'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { langFromPath, langPathPrefix, langPathRootSegment } from '@/i18n/langPath.ts'
import { useLoadGameData } from '@/data/useLoadGameData.ts'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { BuildCharacterView } from '@/features/builds/BuildCharacterView.tsx'
import { CommentForm } from '@/features/builds/CommentForm.tsx'
import { StarRating } from '@/features/builds/StarRating.tsx'
import { PassivesPanel } from '@/features/passives/PassivesPanel.tsx'
import { grantedPassiveIds, hasPassive } from '@/engine/passives.ts'
import { savedDracorunes } from '@/engine/dracorunes.ts'
import { legendaryBonusOf } from '@/engine/petLegendary.ts'
import { STAT_META, fmtValue, isIgnored, statIconUrl } from '@/features/equipment/statDisplay.ts'
import { computeActiveSets } from '@/features/equipment/SetBonusesPanel.tsx'
import { encodeSnapshot } from '@/features/share/codec.ts'
import { buildDetailUrl } from '@/features/share/buildLink.ts'
import { compareWithMyBuildPath } from '@/features/compare/compareLink.ts'
import { track } from '@/lib/analytics.ts'
import { requestSignIn } from '@/features/auth/requestSignIn.ts'
import { DOFUS_GAME_VERSION } from '@/data/gameVersion.ts'
import { BuildGameVersion } from '@/features/builds/BuildGameVersion.tsx'
import { BuildLanguageBadge } from '@/features/builds/BuildLanguageBadge.tsx'
import { ExploreReturnLink } from '@/features/builds/ExploreReturnLink.tsx'
import { CHARACTERISTICS, type DofusClass, type AllocatedCharacteristics, type ScrolledCharacteristics } from '@/engine/types.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import {
  fetchBuildById, recordBuildView, fetchViewerState, toggleBuildLike,
  toggleBuildBookmark,
  rateBuild, fetchRatingSummary, fetchComments,
  fetchBuildSummary, fetchForks, toggleCommentLike, deleteComment,
  fetchBuildHistory, fetchVersionSnapshot, publishedAt, HISTORY_LIMIT, updateBuild, setBuildFeatured, type BuildVersion,
  buildTags,
  type BuildDetailRow, type CommentRow, type BuildSummary, type BuildRow,
} from '@/features/builds/api.ts'
import { SENTINEL_BUILD_ID } from '@/data/prerenderSentinels.ts'
import { equippedCatalog } from '@/data/buildCatalog.server.ts'
import './build-detail.css'
import { useToastStore } from '@/store/toastStore.ts'
import { safeLazy } from '@/ui/safeLazy.ts'
import { useDateFormatter } from '@/ui/useDateFormatter.ts'
import { ChunkError } from '@/ui/ChunkError.tsx'
import { WindowLoading } from '@/ui/LoadingStatus.tsx'

const CollectionPicker = safeLazy(() => import('@/features/collections/Collections.tsx'), m => m.CollectionPicker, ChunkError)
// Owners only, so visitors never download it.
const PinnedBuildControls = safeLazy(() => import('@/features/profile/PinnedBuildControls.tsx'), m => m.default, ChunkError)
const BuildShareOptions = safeLazy(() => import('@/features/share/BuildShareOptions.tsx'), m => m.BuildShareOptions, ChunkError)
const SetDetailModal = safeLazy(() => import('@/features/equipment/SetDetailModal.tsx'), m => m.SetDetailModal, ChunkError)

// Read-only page: these never change, so the memoized panels see stable props.
const MemoStatsOverview = memo(StatsOverview)
const MemoPassivesPanel = memo(PassivesPanel)
const EMPTY_RUNES: Partial<Record<SlotId, RuneMap>> = Object.freeze({})
const EMPTY_PASSIVE_STATE: Record<string, number> = Object.freeze({})

// Runs only while prerendering public builds (react-router.config.ts), so
// crawlers get the build and its comments in the HTML. A build that stopped
// being public is never served from that file: the Worker checks first.
// The build's equipped items and sets come along too, so its stats, set
// bonuses and equipment are in the HTML instead of waiting for the ~5 MB
// item catalog to download.
export async function loader({ params, request }: LoaderFunctionArgs) {
  const id = params.id ?? ''
  if (id === SENTINEL_BUILD_ID) return { build: null, comments: [] as CommentRow[], catalog: null }
  const [{ data: build }, { data: comments }] = await Promise.all([fetchBuildById(id), fetchComments(id)])
  if (!build) return { build: null, comments: [] as CommentRow[], catalog: null }
  const catalog = await equippedCatalog(langFromPath(new URL(request.url).pathname), build.snapshot.e)
  return { build, comments, catalog }
}

// In the browser the page loads and refreshes its own data, as it always
// has (prerendered builds hydrate from the loader's data first). Builds
// published since the last deploy have no prerendered data to fetch.
export async function clientLoader() {
  return null
}


function Avatar({ name, url }: { name: string; url?: string | null }) {
  return isSafeImageUrl(url)
    ? <img className="detail-initial" src={url} alt="" width={24} height={24} />
    : <span className="detail-initial" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
}

function Section({ id, title, aside, children, className = '' }: { id: string; title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={className}>
      <div className="detail-section-head">
        <h2 id={`${id}-title`} tabIndex={-1}>{title}</h2>
        {aside != null && <span>{aside}</span>}
      </div>
      {children}
    </section>
  )
}

const WHEN_FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
const CREATED_FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }

function useWhen() {
  const formatDate = useDateFormatter()
  return useCallback((iso: string) => formatDate(iso, WHEN_FORMAT), [formatDate])
}

/** The build's sets under its gear: pieces worn or missing, each tier, the one in force. */
const ActiveSets = memo(function ActiveSets({ active, items, worn }: { active: { set: AppSet; count: number }[]; items: Map<number, AppItem>; worn: Set<number> }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<AppSet | null>(null)
  if (!active.length) return null
  return (
    <section aria-labelledby="detail-sets-title" className="detail-sets">
      <div className="detail-section-head">
        <h2 id="detail-sets-title">{t('active_sets')}</h2>
        <span>{t('build_sets_count', { count: active.length })}</span>
      </div>
      {active.map(({ set, count }) => {
        const pieces = set.items.flatMap(id => items.get(id) ?? [])
        const tiers = Object.keys(set.bonuses).map(Number).sort((a, b) => a - b)
        const inForce = tiers.filter(n => n <= count).at(-1)
        return (
          <article key={set.ankama_id}>
            <div className="detail-set-head">
              <h3>{set.name}</h3>
              <p>{t('build_set_pieces', { count, total: pieces.length })}</p>
              <button type="button" onClick={() => setOpen(set)}>
                {t('build_open_set')}
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            </div>
            <ul className="detail-set-pieces">
              {pieces.map(it => (
                <li key={it.ankama_id}>
                  <span className={worn.has(it.ankama_id) ? '' : 'is-missing'} title={it.name}>
                    {it.image_url && <img src={it.image_url} alt={`${it.name}, ${t(worn.has(it.ankama_id) ? 'build_worn_piece' : 'build_missing_piece')}`} loading="lazy" />}
                  </span>
                </li>
              ))}
            </ul>
            <ol className="detail-tiers">
              {tiers.map(n => (
                <li key={n} className={n === inForce ? 'is-reached' : n <= count ? 'is-passed' : ''}>
                  <span className="detail-tier-count">
                    {t('build_tier', { count: n })}
                    {n === inForce && <em>{t('build_tier_active')}</em>}
                  </span>
                  <span className="detail-tier-effects">
                    {set.bonuses[n].filter(e => !isIgnored(e.stat)).map((e, i) => {
                      const meta = STAT_META[e.stat]
                      return (
                        <span key={i}>
                          {meta?.icon && <img src={statIconUrl(meta.icon)} alt="" />}
                          <b>{fmtValue(e.min, e.max)}</b> {meta ? t(meta.tKey) : e.stat}
                        </span>
                      )
                    })}
                  </span>
                </li>
              ))}
            </ol>
          </article>
        )
      })}
      {open && <Suspense fallback={<WindowLoading />}><SetDetailModal set={open} onClose={() => setOpen(null)} /></Suspense>}
    </section>
  )
})

/** Restoring asks first, with which version and when; the current one is kept in the history. */
function RestoreDialog({ version, name, busy, onConfirm, onClose }: { version: BuildVersion; name: string; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  const { t } = useTranslation()
  const when = useWhen()
  return (
    <Modal open onClose={onClose} size="sm" title={t('build_restore_title')} className="detail-dialog">
      <div className="detail-restore">
        <div className="detail-restore-version">
          <History size={20} aria-hidden="true" />
          <span>
            <b>{version.label || name}</b>
            <small>{when(version.created_at)} · {t('level_short', { level: version.level })}</small>
          </span>
        </div>
        <p>{t('build_history_restore_confirm')}</p>
        <div className="detail-dialog-actions">
          <button type="button" onClick={onClose}>{t('report_cancel')}</button>
          <button type="button" className="site-primary" disabled={busy} onClick={onConfirm}>
            <RotateCcw size={15} aria-hidden="true" />
            {busy ? t('auth_loading') : t('build_restore_confirm')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** The comment and every reply under it: the parent_id cascade deletes them together. */
function commentWithReplies(all: CommentRow[], rootId: string): Set<string> {
  const ids = new Set([rootId])
  for (let grew = true; grew;) {
    grew = false
    for (const c of all) if (c.parent_id && ids.has(c.parent_id) && !ids.has(c.id)) { ids.add(c.id); grew = true }
  }
  return ids
}

/** Deleting a comment asks first, and says when its replies go with it. */
function DeleteCommentDialog({ comment, replies, busy, onConfirm, onClose }: { comment: CommentRow; replies: number; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Modal open onClose={onClose} size="sm" title={t('comment_delete_title')} className="detail-dialog">
      <div className="detail-restore">
        <blockquote className="detail-delete-quote">{comment.content}</blockquote>
        <p>{t('comment_delete_confirm')}</p>
        {replies > 0 && <p><strong>{t('comment_delete_replies', { count: replies })}</strong></p>}
        <div className="detail-dialog-actions">
          <button type="button" onClick={onClose}>{t('report_cancel')}</button>
          <button type="button" className="site-primary is-danger" disabled={busy} onClick={onConfirm}>
            <Trash2 size={15} aria-hidden="true" />
            {busy ? t('comment_deleting') : t('comment_delete')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function BuildDetailPage() {
  const { id }       = useParams<{ id: string }>()
  const { t, i18n }  = useTranslation()
  const navigate      = useNavigate()
  const session        = useAuthStore(s => s.session)
  const authLoading    = useAuthStore(s => s.loading)
  const isAdmin        = useAuthStore(s => s.profile?.role === 'admin')
  const [featureBusy, setFeatureBusy] = useState(false)
  const seed = useLoaderData<typeof loader | typeof clientLoader>()
  // A prerendered build carries its own items and sets until the full
  // catalog loads; both give the same stats.
  const seedCatalog    = seed?.catalog && seed.build?.id === id ? seed.catalog : null
  // The seed already renders the build, so the ~5 MB catalog parse waits for idle time.
  useLoadGameData({ idle: !!seedCatalog })
  // The build on screen; an await that resolves after leaving it must not act on it.
  const activeId = useRef<string | undefined>(id)
  useEffect(() => {
    activeId.current = id
    return () => { activeId.current = undefined }
  }, [id])
  const equipmentData  = useDataStore(s => s.equipment) ?? seedCatalog?.items ?? null
  const setsData       = useDataStore(s => s.sets) ?? seedCatalog?.sets ?? null

  // The first data load on mount refreshes a prerendered build in place
  // instead of blanking it, so the hydrated page doesn't flash to "loading".
  const seededId = useRef(seed ? id : null)

  const [build, setBuild]     = useState<BuildDetailRow | null>(seed?.build ?? null)
  const resolvedClassLabel    = useClassName(build?.class_slug)
  const [loading, setLoading] = useState(!seed)
  const [notFound, setNotFound] = useState(!!seed && !seed.build)
  // A failed request (offline, server error), told apart from a missing build.
  const [loadFailed, setLoadFailed] = useState(false)
  const [reloadKey, setReloadKey]   = useState(0)

  const [liked, setLiked]         = useState(false)
  const [likeCount, setLikeCount] = useState(seed?.build?.like_count ?? 0)
  const [bookmarked, setBookmarked] = useState(false)
  const [myRating, setMyRating]   = useState<number | null>(null)
  const [ratingBusy, setRatingBusy] = useState(false)
  const [ratingError, setRatingError] = useState(false)
  const ratingRequest = useRef(0)
  // What the player pressed before their saved state arrived: it wins over that answer.
  // A press that failed says nothing about what is saved, so it asks again.
  const touched = useRef({ like: false, bookmark: false, comments: new Set<string>() })
  const recheck = useRef(() => {})

  useEffect(() => {
    ratingRequest.current += 1
    setRatingBusy(false)
    setRatingError(false)
  }, [id, session?.user.id])

  const [comments, setComments]         = useState<CommentRow[]>(seed?.comments ?? [])
  const [commentsFailed, setCommentsFailed] = useState(false)
  const [likedComments, setLikedComments] = useState<Set<string>>(new Set())
  const [history, setHistory]           = useState<BuildVersion[]>([])
  const [collectOpen, setCollectOpen]   = useState(false)
  const [shareOpen, setShareOpen]       = useState(false)
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)
  const [restoring, setRestoring]       = useState<string | null>(null)
  const [restoreTarget, setRestoreTarget] = useState<BuildVersion | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CommentRow | null>(null)
  const [deletingComment, setDeletingComment] = useState(false)
  const when = useWhen()
  const prefix = langPathPrefix(i18n.language)
  // undefined = not loaded / not a remix, null = original no longer visible
  const [forkParent, setForkParent]     = useState<BuildSummary | null | undefined>(undefined)
  const [forks, setForks]               = useState<{ data: BuildRow[]; count: number }>({ data: [], count: 0 })
  const nf = useMemo(() => new Intl.NumberFormat(i18n.language === 'es' ? 'es-CO' : i18n.language), [i18n.language])
  const ratingFmt = useMemo(() => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), [i18n.language])
  const myRatingFmt = useMemo(() => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }), [i18n.language])
  const formatDate = useDateFormatter()

  const baseSeoTitle = build ? t('build_detail_seo_title', { class: resolvedClassLabel, level: build.level }) : undefined

  usePageSeo(i18n.language.slice(0, 2) as SeoLang, `build/${id ?? ''}`, {
    title: build ? (build.name ? `${build.name} | ${baseSeoTitle}` : baseSeoTitle) : undefined,
    description: build ? t('build_detail_seo_description', { class: resolvedClassLabel, level: build.level }) : undefined,
    // ?v= changes with every edit, so link previews (Discord, WhatsApp) that
    // cache by exact image URL pick up the new image; same as the Worker.
    image: build ? `https://dofusforge.com/og/${i18n.language.slice(0, 2)}/${id}.png?v=${Date.parse(build.updated_at) || 0}-${VISUAL_REVISION}` : undefined,
    noindex: notFound || (!!build && build.visibility !== 'public'),
  })

  useEffect(() => {
    if (!id) return
    let cancelled = false
    const fromSeed = seededId.current === id
    seededId.current = null
    setLoadFailed(false)
    setCommentsFailed(false)
    if (!fromSeed) {
      setLoading(true)
      setNotFound(false)
      // Build → build navigation (remix links) keeps this page mounted: drop
      // everything from the previous build so nothing of it (history with
      // Restore buttons, comments, remixes) shows under the new one.
      setBuild(null)
      setComments([])
      setForks({ data: [], count: 0 })
      setHistory([])
      setForkParent(undefined)
      setReportTarget(null)
      setDeleteTarget(null)
      setCollectOpen(false)
      setShareOpen(false)
      setRestoreTarget(null)
    }
    fetchBuildById(id).then(({ data, error }) => {
      if (cancelled) return
      if (error) {
        // A prerendered build stays on screen when only its refresh failed.
        if (!fromSeed || !seed?.build) { setBuild(null); setNotFound(false); setLoadFailed(true) }
        setLoading(false)
        return
      }
      if (!data) { setBuild(null); setNotFound(true); setLoading(false); return }
      setBuild(data)
      setLikeCount(data.like_count)
      setLoading(false)
      recordBuildView(id, session?.user.id ?? null)
      if (data.fork_of) fetchBuildSummary(data.fork_of, session?.user.id ?? null).then(parent => { if (!cancelled) setForkParent(parent) })
    })
    // A failed request keeps what is shown (the prerendered comments, say)
    // instead of replacing it with an empty list.
    fetchComments(id).then(({ data, error }) => {
      if (cancelled) return
      if (error) setCommentsFailed(true)
      else setComments(data)
    })
    fetchForks(id).then(({ data, count, error }) => { if (!cancelled && !error) setForks({ data, count }) })
    fetchBuildHistory(id).then(({ data, error }) => { if (!cancelled && !error) setHistory(data) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberately only re-fetch on id change (or a retry), not on every session refresh
  }, [id, reloadKey])

  // Signing in can reveal a private build, and signing out hides it. Only a
  // real change of account counts: the first session check is already in the
  // request above, and a token refresh keeps the same user.
  const viewer = authLoading ? undefined : session?.user.id ?? null
  const seenBy = useRef(viewer)
  useEffect(() => {
    if (viewer === undefined || loading) return
    const changed = seenBy.current !== undefined && seenBy.current !== viewer
    seenBy.current = viewer
    if (changed && (notFound || build?.visibility === 'private')) setReloadKey(k => k + 1)
  }, [viewer, loading, notFound, build?.visibility])

  useEffect(() => {
    setLiked(false)
    setBookmarked(false)
    setMyRating(null)
    setLikedComments(new Set())
    const pressed = touched.current = { like: false, bookmark: false, comments: new Set<string>() }
    if (!id || !session) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let request = 0
    const check = (retryIn: number) => {
      const mine = ++request
      const ratingVersion = ratingRequest.current
      void fetchViewerState(id, session.user.id).then(s => {
        if (cancelled || mine !== request) return
        if (!s) { timer = setTimeout(check, retryIn, Math.min(retryIn * 2, 30_000)); return }
        if (!pressed.like) setLiked(s.liked)
        if (!pressed.bookmark) setBookmarked(s.bookmarked)
        if (ratingVersion === ratingRequest.current) setMyRating(s.rating)
        setLikedComments(prev => {
          const next = new Set(s.commentLikes)
          for (const c of pressed.comments) if (prev.has(c)) next.add(c); else next.delete(c)
          return next
        })
      })
    }
    recheck.current = () => { clearTimeout(timer); check(2_000) }
    check(2_000)
    return () => { cancelled = true; clearTimeout(timer); recheck.current = () => {} }
  }, [id, session])

  const handleToggleCommentLike = useCallback(async (commentId: string) => {
    if (!session) return
    const wasLiked = likedComments.has(commentId)
    const count = (delta: number) => setComments(prev => prev.map(c => c.id === commentId ? { ...c, like_count: c.like_count + delta } : c))
    const apply = (liked: boolean) => {
      setLikedComments(prev => { const next = new Set(prev); if (liked) next.add(commentId); else next.delete(commentId); return next })
      count(liked ? 1 : -1)
    }
    touched.current.comments.add(commentId)
    apply(!wasLiked)
    const { error, already } = await toggleCommentLike(commentId, session.user.id, wasLiked)
    if (error) { apply(wasLiked); touched.current.comments.delete(commentId); recheck.current() }
    else if (already) count(-1)
  }, [session, likedComments])

  const handleToggleLike = useCallback(async () => {
    if (!session || !id) return
    const next = !liked
    touched.current.like = true
    setLiked(next)
    setLikeCount(c => c + (next ? 1 : -1))
    const { error, already } = await toggleBuildLike(id, session.user.id, liked)
    if (error) { setLiked(!next); touched.current.like = false; recheck.current() }
    // Already saved: the count from the server included it.
    if (error || already) setLikeCount(c => c + (next ? -1 : 1))
  }, [session, id, liked])

  const handleToggleBookmark = useCallback(async () => {
    if (!session || !id) return
    const next = !bookmarked
    touched.current.bookmark = true
    setBookmarked(next)
    const { error } = await toggleBuildBookmark(id, session.user.id, bookmarked)
    if (error) { setBookmarked(!next); touched.current.bookmark = false; recheck.current() }
  }, [session, id, bookmarked])

  const handleRate = useCallback(async (rating: number) => {
    if (!session || !id || ratingBusy) return
    const request = ++ratingRequest.current
    const previous = myRating
    setMyRating(rating)
    setRatingBusy(true)
    setRatingError(false)
    const { error } = await rateBuild(id, session.user.id, rating)
    if (request !== ratingRequest.current) return
    setRatingBusy(false)
    if (error) {
      setMyRating(previous)
      setRatingError(true)
      recheck.current()
      return
    }
    setMyRating(rating)
    const summaryVersion = ++ratingRequest.current
    const summary = await fetchRatingSummary(id)
    if (summaryVersion === ratingRequest.current && summary) {
      setBuild(current => current?.id === id ? { ...current, ...summary } : current)
    }
  }, [session, id, ratingBusy, myRating])

  const handleToggleFeatured = useCallback(async () => {
    if (!build) return
    const next = !build.is_featured
    setFeatureBusy(true)
    const { error } = await setBuildFeatured(build.id, next)
    setFeatureBusy(false)
    if (!error) setBuild(prev => (prev && prev.id === build.id ? { ...prev, is_featured: next } : prev))
  }, [build])

  async function openVersion(version: BuildVersion) {
    if (!build) return
    const snap = await fetchVersionSnapshot(build.id, version.id)
    if (activeId.current !== build.id) return
    if (!snap) { useToastStore.getState().addToast(t('build_version_open_error'), '!'); return }
    const lang = langPathRootSegment(i18n.language.slice(0, 2))
    const linkParam = session?.user.id === build.user_id ? `&edit=${build.id}` : build.visibility === 'public' ? `&fork=${build.id}` : ''
    navigate(`/${lang}?b=${encodeSnapshot({ ...snap, n: version.label || build.name || undefined })}${linkParam}`)
  }

  // Restoring updates the build to that version; updateBuild archives the
  // current one first, so a restore can itself be undone from the history.
  async function restoreVersion(version: BuildVersion): Promise<boolean> {
    if (!build || session?.user.id !== build.user_id) return false
    const buildId = build.id
    const stillHere = () => activeId.current === buildId
    setRestoring(version.id)
    const snap = await fetchVersionSnapshot(buildId, version.id)
    if (!stillHere()) { setRestoring(null); return false }
    if (!snap) { setRestoring(null); useToastStore.getState().addToast(t('build_restore_error'), '!'); return false }
    const { error } = await updateBuild(buildId, {
      name:        build.name,
      visibility:  build.visibility,
      classSlug:   snap.c || build.class_slug,
      gender:      snap.g === 'f' ? 'female' : 'male',
      level:       snap.l || build.level,
      gameVersion: DOFUS_GAME_VERSION,
      snapshot:    snap,
    })
    // The update itself went through even if the page has moved on; only
    // its refresh and messages belong to this build's page.
    if (!stillHere()) { setRestoring(null); return !error }
    if (!error) {
      const [{ data: fresh }, { data: versions, error: historyError }] = await Promise.all([fetchBuildById(buildId), fetchBuildHistory(buildId)])
      if (!stillHere()) { setRestoring(null); return true }
      if (fresh) setBuild(fresh)
      if (!historyError) setHistory(versions)
    }
    setRestoring(null)
    if (error) useToastStore.getState().addToast(t('build_restore_error'), '!')
    return !error
  }

  function handleLoadIntoPlanner() {
    if (!build) return
    // Routed through ?b=/?edit= (same mechanism a shared build link already
    // restores from, see useBuildUrl.ts) instead of mutating the store and
    // navigating to a bare path — that left a refresh with nothing to
    // recover `linkedBuildId` from, so hitting Update post-refresh silently
    // published a duplicate instead of updating this build. build.name (the
    // real DB column) overrides the snapshot's own `n`, which can be stale
    // for builds saved before that name was synced back on publish.
    const snapshot = { ...build.snapshot, n: build.name || undefined }
    const encoded  = encodeSnapshot(snapshot)
    const lang     = i18n.language.slice(0, 2)
    const langPath = langPathRootSegment(lang)
    // Your own build: carry the edit link so publishing updates it. Someone
    // else's: a remix — publishing creates your copy, linked back via fork_of,
    // and never touches theirs.
    const linkParam = session?.user.id === build.user_id ? `&edit=${build.id}` : build.visibility === 'public' ? `&fork=${build.id}` : ''
    navigate(`/${langPath}?b=${encoded}${linkParam}`)
  }

  // Used after posting and by the retry: a failed fetch keeps the list on
  // screen and offers the retry instead of emptying it.
  const reloadComments = useCallback(async () => {
    if (!id) return
    setCommentsFailed(false)
    const { data, error } = await fetchComments(id)
    if (activeId.current !== id) return
    if (error) setCommentsFailed(true)
    else setComments(data)
  }, [id])
  const handleCommentPosted = useCallback(() => { void reloadComments() }, [reloadComments])

  // Removed from the page only once the server confirms, so a failure never
  // shows a comment as gone that is still there for everyone else.
  async function handleDeleteComment(target: CommentRow) {
    if (!session || session.user.id !== target.user_id || deletingComment) return
    setDeletingComment(true)
    const { error } = await deleteComment(target.id, session.user.id)
    setDeletingComment(false)
    if (error) { useToastStore.getState().addToast(t('comment_delete_error'), '!'); return }
    const gone = commentWithReplies(comments, target.id)
    setComments(prev => prev.filter(c => !gone.has(c.id)))
    setLikedComments(prev => new Set([...prev].filter(cid => !gone.has(cid))))
    setBuild(prev => prev && prev.id === id ? { ...prev, comment_count: Math.max(0, prev.comment_count - gone.size) } : prev)
    setDeleteTarget(null)
    useToastStore.getState().addToast(t('comment_deleted'))
    // The delete button is gone with its comment: focus lands on the section.
    setTimeout(() => document.getElementById('comments-title')?.focus(), 0)
  }

  function handleCompareWithMine() {
    if (!build) return
    const { path } = compareWithMyBuildPath({ ...build.snapshot, n: build.name || undefined }, i18n.language)
    navigate(path)
  }

  // Separate from computedStats below: this only needs the snapshot's bitmask
  // (not equipment/sets data), so the scroll badges can render before game
  // data finishes loading, and so the read-only characteristics grid can show
  // which stats the build's author scrolled — that's otherwise only visible
  // in the editable planner's own ScrollToggles, with no equivalent here.
  const scrolledMap = useMemo(() => {
    if (!build) return null
    const snap = build.snapshot
    return Object.fromEntries(CHARACTERISTICS.map((c, i) => [c, Boolean(snap.s & (1 << i))])) as ScrolledCharacteristics
  }, [build])

  const itemsById = useMemo(() => new Map((equipmentData ?? []).map(it => [it.ankama_id, it])), [equipmentData])

  const computedStats = useMemo(() => {
    if (!build || !equipmentData || !setsData || !scrolledMap) return null
    const snap      = build.snapshot
    const allocated = Object.fromEntries(CHARACTERISTICS.map((c, i) => [c, snap.a[i] ?? 0])) as AllocatedCharacteristics
    const equipped  = Object.fromEntries(
      ALL_SLOTS.map((slot, i) => [slot, snap.e[i] ?? undefined]).filter(([, v]) => v != null)
    ) as Partial<Record<SlotId, number>>
    const runes = (snap.r ?? EMPTY_RUNES) as Partial<Record<SlotId, RuneMap>>
    // The build's own Dracorunes, not whatever the planner has staged.
    const dracorunes = savedDracorunes(snap.dr, equipped, id => itemsById.get(id))
    return recompute(snap.c as DofusClass, snap.l, allocated, scrolledMap, equipped, equipmentData, setsData, runes, dracorunes)
  }, [build, equipmentData, setsData, scrolledMap, itemsById])

  const activeSets = useMemo(() => {
    if (!build || !equipmentData || !setsData) return []
    const equipped = Object.fromEntries(
      ALL_SLOTS.map((slot, i) => [slot, build.snapshot.e[i] ?? undefined]).filter(([, v]) => v != null)
    ) as Partial<Record<SlotId, number>>
    return computeActiveSets(equipped, equipmentData, setsData)
  }, [build, equipmentData, setsData])

  // Equipped items with a combat passive, in slot order (read-only panel).
  const passiveItems = useMemo(() => {
    if (!build) return []
    return build.snapshot.e.flatMap(id => (id != null && hasPassive(id) && itemsById.has(id) ? [itemsById.get(id)!] : []))
  }, [build, itemsById])

  const grantedItems = useMemo(() => {
    if (!build || !setsData) return []
    return grantedPassiveIds(build.snapshot.e, setsData).flatMap(id => itemsById.get(id) ?? [])
  }, [build, itemsById, setsData])

  // The companion's legendary bonus, only shown when a companion is actually equipped.
  const legendaryPick = useMemo(() => {
    if (!build) return null
    const companionEquipped = build.snapshot.e[ALL_SLOTS.indexOf('companion')] != null
    return companionEquipped && build.snapshot.lb && legendaryBonusOf(build.snapshot.lb.id) ? build.snapshot.lb : null
  }, [build])

  const snapshot = build?.snapshot
  const worn = useMemo(() => new Set((snapshot?.e ?? []).filter((id): id is number => id != null)), [snapshot])
  const runesForDisplay = (snapshot?.r ?? EMPTY_RUNES) as Partial<Record<SlotId, RuneMap>>
  const classInfo = useMemo(() => (build ? CLASS_DATA.find(c => c.id === build.class_slug) : undefined), [build])
  const breed = classInfo?.breed
  const gender = build?.gender
  const stage = useMemo(() => (breed != null && gender ? { breed, gender } : undefined), [breed, gender])


  if (loading) {
    return (
      <div className="min-h-screen bg-forge-bg text-forge-text">
        <SiteHeader />
        <main id="main-content" className="detail-page">
          <div className="detail-study" aria-busy="true">
            <div className="detail-loading" role="status">
              <span className="sr-only">{t('auth_loading')}</span>
              <div className="detail-skel detail-skel-hero" />
              <div className="detail-skel-body">
                <div className="detail-skel detail-skel-stage" />
                <div className="detail-skel detail-skel-stats" />
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (loadFailed && !build) {
    return (
      <div className="min-h-screen bg-forge-bg text-forge-text">
        <SiteHeader />
        <main id="main-content" className="detail-page">
          <div className="detail-study">
            <div className="detail-missing" role="alert">
              <WifiOff size={32} aria-hidden="true" />
              <h1>{t('load_failed_title')}</h1>
              <p>{t('load_failed_hint')}</p>
              <button type="button" className="site-primary" onClick={() => setReloadKey(k => k + 1)}>
                <RotateCcw size={16} aria-hidden="true" />
                {t('explore_retry')}
              </button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    )
  }

  if (notFound || !build) {
    return (
      <div className="min-h-screen bg-forge-bg text-forge-text">
        <SiteHeader />
        <main id="main-content" className="detail-page">
          <div className="detail-study">
            <div className="detail-missing">
              <Compass size={32} aria-hidden="true" />
              <h1>{t('build_missing_title')}</h1>
              <p>{t('build_detail_not_found')}</p>
              <ExploreReturnLink className="site-primary" prefix={prefix}>
                <ArrowLeft size={16} aria-hidden="true" />
                {t('explore_title')}
              </ExploreReturnLink>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    )
  }

  const portrait  = classInfo ? (build.gender === 'female' ? classInfo.imageFUrl : classInfo.imageUrl) : undefined
  // Always the username, never display_name — see BuildCard.tsx for why.
  const ownerLabel = build.profiles?.username || ''
  const own        = session?.user.id === build.user_id
  const nonPublic  = build.visibility !== 'public'
  const tags       = buildTags(build)
  const published  = publishedAt(build)
  // Actions that need an account ask for it instead of doing nothing.
  const gated = (action: () => void) => (session ? action() : requestSignIn())

  // The device's own share sheet, offered inside the share menu where the
  // browser has one (phones, tablets, some desktops).
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  async function handleNativeShare() {
    if (!build) return
    try {
      await navigator.share({
        title: `${build.name} · ${resolvedClassLabel} ${t('level_short', { level: build.level })}`,
        text: t('build_share_text'),
        url: buildDetailUrl(build.id, i18n.language),
      })
      track('share_link', { from: 'build_detail', format: 'native' })
    } catch (e) {
      if ((e as { name?: string } | null)?.name !== 'AbortError') useToastStore.getState().addToast(t('build_share_copy_error'), '!')
    }
  }

  return (
    <div className="min-h-screen bg-forge-bg text-forge-text">
      <SiteHeader />

      <main id="main-content" className="detail-page">
        <div className="detail-study">
          <nav className="detail-crumbs" aria-label={t('build_breadcrumb')}>
            <ExploreReturnLink prefix={prefix}>
              <ArrowLeft size={16} aria-hidden="true" />
              {t('explore_title')}
            </ExploreReturnLink>
          </nav>

          <div className="detail-hero">
            {portrait && <img className="detail-portrait" src={portrait} alt="" />}
            <div className="detail-identity">
              <p className="detail-kicker">
                {resolvedClassLabel}
                <span>{t('level_short', { level: build.level })}</span>
                <BuildLanguageBadge language={build.language} />
                {build.is_featured && (
                  <span className="detail-featured"><Award size={14} aria-hidden="true" />{t('build_featured')}</span>
                )}
                {nonPublic && <span className="detail-visibility">{t(`publish_visibility_${build.visibility}`)}</span>}
              </p>
              <h1>{build.name}</h1>
              <p className="detail-byline">
                {ownerLabel ? (
                  <Link to={`/${prefix}u/${ownerLabel}`}>
                    <Avatar name={ownerLabel} url={build.profiles?.avatar_url} />
                    {ownerLabel}
                  </Link>
                ) : <span />}
                <span aria-hidden="true">·</span>
                <time dateTime={published}>{t('build_published', { date: formatDate(published, CREATED_FORMAT) })}</time>
              </p>
              <BuildGameVersion build={build} />
              {build.fork_of && forkParent !== undefined && (
                <p className="detail-parent">
                  <GitFork size={14} aria-hidden="true" />
                  {forkParent ? (
                    <>
                      {t('build_detail_remix_of')}{' '}
                      <Link to={`/${prefix}build/${forkParent.id}`}>{forkParent.name}</Link>{' '}
                      {forkParent.profiles?.username && t('build_detail_remix_by', { author: forkParent.profiles.username })}
                    </>
                  ) : t('build_detail_remix_unavailable')}
                </p>
              )}
              {tags.length > 0 && (
                <ul className="detail-tags" aria-label={t('publish_tags_label')}>
                  {tags.map(tag => (
                    <li key={tag.id}><Link to={`/${prefix}explore?tag=${tag.name}`}>{t(`tag_${tag.name}`)}</Link></li>
                  ))}
                </ul>
              )}
            </div>
            <div className="detail-cta">
              <button type="button" className="site-primary" onClick={handleLoadIntoPlanner}>
                {own || nonPublic ? <UploadCloud size={18} aria-hidden="true" /> : <GitFork size={18} aria-hidden="true" />}
                {t(own || nonPublic ? 'build_load' : 'build_remix')}
              </button>
              <p>{t(own ? 'build_load_own_hint' : nonPublic ? 'build_load_hint' : 'build_remix_hint')}</p>
            </div>
          </div>

          <div className="detail-bar">
            <div className="detail-social" role="group" aria-label={t('build_actions')}>
              <button type="button" onClick={() => gated(handleToggleLike)} aria-pressed={session ? liked : undefined}
                aria-label={t('a11y_like_build', { count: likeCount })} className={liked ? 'is-on is-like' : ''}>
                <Heart size={17} aria-hidden="true" />
                <b>{nf.format(likeCount)}</b>
                <span aria-hidden="true">{t('build_like')}</span>
              </button>
              <button type="button" onClick={() => gated(handleToggleBookmark)} aria-pressed={session ? bookmarked : undefined} className={bookmarked ? 'is-on' : ''}>
                <Bookmark size={17} aria-hidden="true" />
                <span>{t(bookmarked ? 'build_bookmarked_label' : 'build_detail_bookmark')}</span>
              </button>
              {(build.visibility !== 'private' || own) && (
                <button type="button" onClick={() => setShareOpen(true)} aria-haspopup="dialog">
                  <Share2 size={17} aria-hidden="true" />
                  <span>{t('build_share')}</span>
                </button>
              )}
              <button type="button" onClick={handleCompareWithMine} title={t('build_compare_mine_hint')}>
                <BarChart2 size={17} aria-hidden="true" />
                <span>{t('build_compare_mine')}</span>
              </button>
              {(build.visibility !== 'private' || own) && (
                <button type="button" onClick={() => gated(() => setCollectOpen(true))}>
                  <FolderPlus size={17} aria-hidden="true" />
                  <span>{t('collections_save')}</span>
                </button>
              )}
              {!own && (
                <button type="button" className="is-quiet" onClick={() => gated(() => setReportTarget({ kind: 'build', id: build.id }))}>
                  <Flag size={16} aria-hidden="true" />
                  <span>{t('build_report')}</span>
                </button>
              )}
              {isAdmin && (build.visibility === 'public' || build.is_featured) && (
                <button type="button" onClick={handleToggleFeatured} disabled={featureBusy} aria-pressed={Boolean(build.is_featured)}
                  className={'is-admin' + (build.is_featured ? ' is-on' : '')}>
                  <Award size={17} aria-hidden="true" />
                  <span>{t(build.is_featured ? 'build_feature_off' : 'build_feature_on')}</span>
                </button>
              )}
            </div>
            <dl className="detail-numbers">
              <div>
                <dt>{t('build_rating')}</dt>
                <dd>
                  <Star size={15} aria-hidden="true" />
                  {build.rating_count ? (
                    <><b>{ratingFmt.format(build.avg_rating)}</b><small>{t('build_ratings', { count: build.rating_count })}</small></>
                  ) : <small>{t('build_no_ratings')}</small>}
                </dd>
              </div>
              <div>
                <dt>{t('build_views')}</dt>
                <dd><Eye size={15} aria-hidden="true" /><b>{nf.format(build.view_count)}</b></dd>
              </div>
              <div>
                <dt>{t('build_remixes')}</dt>
                <dd>
                  <GitFork size={15} aria-hidden="true" />
                  {forks.count ? <a href="#remixes">{nf.format(forks.count)}</a> : <b>0</b>}
                </dd>
              </div>
              <div>
                <dt>{t('build_detail_comments')}</dt>
                <dd><MessageSquare size={15} aria-hidden="true" /><a href="#comments">{nf.format(comments.length)}</a></dd>
              </div>
            </dl>
            <div className="detail-rate">
              <span>{t('build_detail_your_rating')}{myRating != null && <b className="detail-rating-selected">{myRatingFmt.format(myRating)}</b>}</span>
              <StarRating value={myRating ?? 0} disabled={ratingBusy} onRate={n => gated(() => handleRate(n))} />
            </div>
            {ratingError && <p role="alert" className="detail-rating-error">{t('build_rating_save_error')}</p>}
            {!session && (
              <p className="detail-signin-note">
                {t('build_signin_note')}{' '}
                <button type="button" onClick={requestSignIn}>{t('auth_signin_btn')}</button>
              </p>
            )}
          </div>

          {own && (
            <Suspense fallback={null}>
              <PinnedBuildControls buildId={build.id} visibility={build.visibility} />
            </Suspense>
          )}

          <div className="detail-body">
            <div className="detail-column">
              <BuildCharacterView
                snapshot={build.snapshot}
                equipment={equipmentData}
                itemsById={itemsById}
                sets={setsData}
                portrait={portrait}
                classLabel={resolvedClassLabel}
                level={build.level}
                stage={stage}
              />
              <ActiveSets active={activeSets} items={itemsById} worn={worn} />
            </div>
            <div className="detail-column">
              {computedStats && (
                <aside className="detail-stats" aria-labelledby="detail-stats-title">
                  <div className="detail-section-head">
                    <h2 id="detail-stats-title">{t('build_stats')}</h2>
                    <span>{t('build_stats_hint')}</span>
                  </div>
                  <MemoStatsOverview s={computedStats} runes={runesForDisplay} inCombat={false} />
                </aside>
              )}
            </div>
          </div>

          {(passiveItems.length > 0 || grantedItems.length > 0 || legendaryPick) && (
            <div className="detail-passives-panel">
              <MemoPassivesPanel items={passiveItems} granted={grantedItems} state={build.snapshot.p ?? EMPTY_PASSIVE_STATE} legendary={legendaryPick} />
            </div>
          )}

          <div className="detail-community">
            <Section id="comments" className="detail-comments" title={t('build_detail_comments')} aside={nf.format(comments.length)}>
              {session ? (
                <CommentForm key={id} buildId={build.id} userId={session.user.id} onPosted={handleCommentPosted} />
              ) : (
                <div className="detail-comment-signin">
                  <p>{t('build_comment_signin')}</p>
                  <button type="button" onClick={requestSignIn}>{t('auth_signin_btn')}</button>
                </div>
              )}
              {commentsFailed && (
                <div className="detail-comments-failed" role="alert">
                  <p className="detail-comment-error">{t('build_comments_load_error')}</p>
                  <button type="button" onClick={() => void reloadComments()}>
                    <RotateCcw size={14} aria-hidden="true" />
                    {t('explore_retry')}
                  </button>
                </div>
              )}
              {comments.length ? (
                <ul className="detail-comment-list">
                  {comments.map(c => {
                    const author = c.profiles?.username ?? ''
                    const mine = session?.user.id === c.user_id
                    const likedIt = likedComments.has(c.id)
                    return (
                      <li key={c.id} className="detail-comment">
                        <Avatar name={author || '?'} url={c.profiles?.avatar_url} />
                        <div>
                          <p className="detail-comment-meta">
                            {author ? <Link to={`/${prefix}u/${author}`}>{author}</Link> : <span />}
                            {mine && <span className="detail-you">{t('build_you')}</span>}
                            <time dateTime={c.created_at}>{when(c.created_at)}</time>
                          </p>
                          <p className="detail-comment-text">{c.content}</p>
                          <div className="detail-comment-actions">
                            <button type="button" onClick={() => gated(() => handleToggleCommentLike(c.id))} aria-pressed={likedIt}
                              aria-label={t('comment_like') + (c.like_count ? ` (${c.like_count})` : '')} className={likedIt ? 'is-on' : ''}>
                              <Heart size={14} aria-hidden="true" />
                              {c.like_count > 0 && <span>{c.like_count}</span>}
                            </button>
                            {!mine && (
                              <button type="button" onClick={() => gated(() => setReportTarget({ kind: 'comment', id: c.id }))}
                                aria-label={t('build_report_comment_of', { name: author })}>
                                <Flag size={13} aria-hidden="true" />
                                {t('comment_report')}
                              </button>
                            )}
                            {mine && (
                              <button type="button" onClick={() => setDeleteTarget(c)} aria-haspopup="dialog"
                                aria-label={t('comment_delete_yours')}>
                                <Trash2 size={13} aria-hidden="true" />
                                {t('comment_delete')}
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              ) : !commentsFailed && <p className="detail-empty">{t('build_detail_no_comments')}</p>}
            </Section>
            <div className="detail-side">
              {history.length > 0 && (
                <Section id="history" className="detail-history"
                  title={<><History size={15} aria-hidden="true" />{t('build_history')}</>} aside={nf.format(history.length)}>
                  <p className="detail-muted">{t('build_history_hint', { max: HISTORY_LIMIT })}</p>
                  <ol>
                    {history.map(v => (
                      <li key={v.id} onPointerEnter={() => void fetchVersionSnapshot(build.id, v.id)} onFocusCapture={() => void fetchVersionSnapshot(build.id, v.id)}>
                        <span>
                          <b>{v.label || build.name}</b>
                          <small>
                            <time dateTime={v.created_at}>{when(v.created_at)}</time>
                            {' · '}{t('level_short', { level: v.level })}
                          </small>
                        </span>
                        <button type="button" onClick={() => openVersion(v)}>
                          <UploadCloud size={14} aria-hidden="true" />
                          {t('build_history_open')}
                        </button>
                        {own && (
                          <button type="button" onClick={() => setRestoreTarget(v)} disabled={restoring != null}>
                            <RotateCcw size={14} aria-hidden="true" />
                            {t('build_history_restore')}
                          </button>
                        )}
                      </li>
                    ))}
                  </ol>
                </Section>
              )}
              {forks.count > 0 && (
                <Section id="remixes" className="detail-remixes"
                  title={<><GitFork size={15} aria-hidden="true" />{t('build_remixes')}</>} aside={nf.format(forks.count)}>
                  <ul>
                    {forks.data.map(f => {
                      const info = CLASS_DATA.find(c => c.id === f.class_slug)
                      const img  = info ? (f.gender === 'female' ? info.imageFUrl : info.imageUrl) : undefined
                      return (
                        <li key={f.id}>
                          <Link to={`/${prefix}build/${f.id}`}>
                            {img && <img src={img} alt="" loading="lazy" />}
                            <span>
                              <b>{f.name}</b>
                              <small>{f.profiles?.username ?? ''} · {t('level_short', { level: f.level })}</small>
                            </span>
                            <span className="detail-fork-likes">
                              <Heart size={13} aria-hidden="true" />
                              <span className="sr-only">{t('build_like')}: </span>
                              {nf.format(f.like_count)}
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </Section>
              )}
            </div>
          </div>
        </div>

        {session && (
          <>
            {collectOpen && <Suspense fallback={<WindowLoading />}><CollectionPicker open onClose={() => setCollectOpen(false)} userId={session.user.id} buildId={build.id} /></Suspense>}
            <ReportModal target={reportTarget} reporterId={session.user.id} onClose={() => setReportTarget(null)} />
          </>
        )}
        {deleteTarget && (
          <DeleteCommentDialog comment={deleteTarget} busy={deletingComment}
            replies={commentWithReplies(comments, deleteTarget.id).size - 1}
            onClose={() => { if (!deletingComment) setDeleteTarget(null) }}
            onConfirm={() => void handleDeleteComment(deleteTarget)} />
        )}
        <Modal open={shareOpen} onClose={() => setShareOpen(false)} title={t('build_share')} size="lg">
          {shareOpen && (
            <div className="share-options-dialog">
              <Suspense fallback={<p className="text-forge-muted">{t('share_links_loading')}</p>}>
                <BuildShareOptions buildId={build.id} from="build_detail"
                  initial={{ id: build.id, name: build.name, class_slug: build.class_slug, level: build.level, visibility: build.visibility, updated_at: build.updated_at }}
                  onNativeShare={canNativeShare ? () => void handleNativeShare() : undefined} />
              </Suspense>
            </div>
          )}
        </Modal>
        {restoreTarget && (
          <RestoreDialog version={restoreTarget} name={build.name} busy={restoring != null}
            onClose={() => setRestoreTarget(null)}
            onConfirm={async () => { if (await restoreVersion(restoreTarget)) setRestoreTarget(null) }} />
        )}
      </main>

      <SiteFooter />
    </div>
  )
}

export default BuildDetailPage
