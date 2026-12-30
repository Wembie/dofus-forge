import { useEffect, useState, useCallback, useRef, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, Link, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { ArrowRight, User, UserPlus, UserCheck, WifiOff } from 'lucide-react'
import { SiteHeader } from '@/components/SiteHeader.tsx'
import { SiteFooter } from '@/components/SiteFooter.tsx'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { requestSignIn } from '@/features/auth/requestSignIn.ts'
import { FollowListModal } from '@/features/builds/FollowListModal.tsx'
import { PublicProfileAvatar } from '@/features/account/PublicProfileAvatar.tsx'
import { ProfileBanner } from '@/features/account/ProfileBanner.tsx'
import { isProfileBannerUrl } from '@/features/account/profileBanners.ts'
import { usePageSeo, type SeoLang } from '@/seo/useSeoMeta.ts'
import { useLoadGameData } from '@/data/useLoadGameData.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { BuildGrid } from '@/features/builds/BuildGrid.tsx'
import { useIsFollowing } from '@/features/builds/useIsFollowing.ts'
import { CollectionRowLink } from '@/features/library/LibraryParts.tsx'
import { CustomRankBadge } from '@/features/ranks/CustomRankBadge.tsx'
import { fetchPublicCustomRanks, parsePublicCustomRanks } from '@/features/ranks/api.ts'
import type { PublicCustomRank } from '@/features/ranks/catalog.tsx'
import { streakFrameTier } from '@/features/profile/milestones.ts'
import { StreakChip } from '@/features/profile/StreakChip.tsx'
import { OwnerBuildBreakdown } from '@/features/profile/OwnerBuildBreakdown.tsx'
import { PinnedBuildFeature, PinnedBuildPlaceholder } from '@/features/profile/PinnedBuildFeature.tsx'
import { effectiveAvatarUrl, effectiveBannerUrl } from '@/features/profile/exclusiveRewards.ts'
import {
  type ExploreSort, fetchProfileByUsername, fetchPinnedBuild, fetchPublicBuilds, fetchProfileSummary, fetchUserCollections, type CollectionRow,
  followUser, unfollowUser,
  type PublicProfile, type BuildRow,
} from '@/features/builds/api.ts'
import { SENTINEL_USERNAME } from '@/data/prerenderSentinels.ts'
import { useDateFormatter } from '@/ui/useDateFormatter.ts'

// Runs only while prerendering the authors of public builds
// (react-router.config.ts). A profile that no longer exists is never served
// from that file: the Worker checks first.
// Newest first by default: a visitor sees what the player is working on now.
const PROFILE_BUILD_SORT = 'recent' as const
const PROFILE_PAGE_SIZE = 24
const PROFILE_BUILD_SORTS: ExploreSort[] = ['recent', 'likes', 'rating', 'views']
const NO_PROFILE = { profile: null, summary: null, builds: [] as BuildRow[], total: 0, collections: [] as CollectionRow[], pinned: null as BuildRow | null }

export async function loader({ params }: LoaderFunctionArgs) {
  const username = params.username ?? ''
  if (username === SENTINEL_USERNAME) return NO_PROFILE
  const { data: profile } = await fetchProfileByUsername(username)
  if (!profile) return NO_PROFILE
  const [summary, builds, collections, pinned] = await Promise.all([
    fetchProfileSummary(profile.id),
    fetchPublicBuilds({ userId: profile.id, sort: PROFILE_BUILD_SORT, page: 0 }),
    fetchUserCollections(profile.id, true, null),
    profile.pinned_build_id ? fetchPinnedBuild(profile.pinned_build_id, profile.id) : null,
  ])
  return { profile, summary, builds: builds.data, total: builds.count ?? 0, collections: collections.data, pinned }
}

// In the browser the page loads its own data, as it always has.
export async function clientLoader() {
  return null
}

/**
 * Public profile page, routed by USERNAME, never the internal uuid
 * (/u/:username, not /u/:id) — keeps the id out of the URL entirely, even
 * though `profiles` is already publicly readable. Shows only what the
 * user created themselves (public builds, comments on public builds) —
 * deliberately excludes anything about their activity on OTHER people's
 * content (likes/ratings given), since that's browsing behavior, not
 * something they published.
 */
export function UserProfilePage() {
  const { username } = useParams<{ username: string }>()
  const { t, i18n } = useTranslation()
  const prefix = langPathPrefix(i18n.language)
  const lang = i18n.language.slice(0, 2)

  useLoadGameData()
  const session = useAuthStore(s => s.session)
  const formatDate = useDateFormatter()
  const seed = useLoaderData<typeof loader | typeof clientLoader>()
  const summary = seed?.summary ?? null
  // The first load on mount refreshes a prerendered profile in place
  // instead of blanking it, so the hydrated page doesn't flash to "loading".
  const seededUsername = useRef(seed ? username : null)

  const [profile, setProfile]   = useState<PublicProfile | null>(seed?.profile ?? null)
  const [loading, setLoading]   = useState(!seed)
  const [notFound, setNotFound] = useState(!!seed && !seed.profile)
  // A failed request (offline, server error), told apart from an unknown user.
  const [loadFailed, setLoadFailed] = useState(false)
  const [reloadKey, setReloadKey]   = useState(0)
  // The page that failed to load, asked for again by the retry button.
  const [failedPage, setFailedPage] = useState<number | null>(null)
  const [customRanks, setCustomRanks] = useState<PublicCustomRank[]>(summary?.combined ? parsePublicCustomRanks(summary.ranks) : [])
  const [loginStreakBest, setLoginStreakBest] = useState(summary?.loginStreakBest ?? 0)
  const [exclusiveAvatarSlug, setExclusiveAvatarSlug] = useState(summary?.exclusiveAvatarSlug ?? null)
  const [frameMode, setFrameMode] = useState(summary?.frameMode ?? 'auto')
  const [frameCosmeticId, setFrameCosmeticId] = useState(summary?.frameCosmeticId ?? null)
  const [exclusiveBannerSlug, setExclusiveBannerSlug] = useState(summary?.exclusiveBannerSlug ?? null)

  const [stats, setStats] = useState(summary?.stats ?? { buildCount: 0, likeCount: 0 })
  const [commentCount, setCommentCount] = useState(summary?.commentCount ?? 0)
  const [viewCount, setViewCount] = useState<number | null>(summary?.viewCount ?? null)
  const [remixCount, setRemixCount] = useState<number | null>(summary?.remixCount ?? null)

  const [isFollowing, setIsFollowing] = useIsFollowing(session?.user.id ?? null, profile?.id ?? null)
  const [followerCount, setFollowerCount] = useState(seed?.profile?.followers_count ?? 0)
  const [followPending, setFollowPending] = useState(false)
  const followInFlight = useRef(false)
  const isOwnProfile = session?.user.id === profile?.id

  const [builds, setBuilds]         = useState<BuildRow[]>(seed?.builds ?? [])
  const [collections, setCollections] = useState<CollectionRow[]>(seed?.collections ?? [])
  const [pinned, setPinned] = useState<BuildRow | null>(seed?.pinned ?? null)
  const [pinnedPending, setPinnedPending] = useState(false)
  const [page, setPage]             = useState(0)
  const [total, setTotal]           = useState(seed?.total ?? 0)
  const [buildsLoading, setBuildsLoading] = useState(false)
  const [buildSort, setBuildSort] = useState<ExploreSort>(PROFILE_BUILD_SORT)
  const buildsRequest = useRef(0)
  const sortId = useId()
  const [tab, setTab]         = useState<'builds' | 'collections'>('builds')
  const [people, setPeople]   = useState<'followers' | 'following' | null>(null)
  const [copied, setCopied]   = useState('')
  useEffect(() => { setTab('builds'); setCopied(''); setBuildSort(PROFILE_BUILD_SORT) }, [username])

  useEffect(() => {
    if (!username) return
    let cancelled = false
    const fromSeed = seededUsername.current === username
    seededUsername.current = null
    setLoadFailed(false)
    if (!fromSeed) {
      setLoading(true)
      setNotFound(false)
      setCustomRanks([])
      setLoginStreakBest(0)
      setExclusiveAvatarSlug(null)
      setExclusiveBannerSlug(null)
      setPinned(null)
      setPinnedPending(false)
      // Another player's numbers and lists never linger while this one loads,
      // and clearing the profile makes the builds load again even for the same id.
      setProfile(null)
      buildsRequest.current++
      setBuilds([])
      setTotal(0)
      setPage(0)
      setBuildsLoading(false)
      setFailedPage(null)
      setCollections([])
      setStats({ buildCount: 0, likeCount: 0 })
      setCommentCount(0)
      setViewCount(null)
      setRemixCount(null)
      setFollowerCount(0)
      setFrameMode('auto')
      setFrameCosmeticId(null)
    }
    fetchProfileByUsername(username).then(({ data, error }) => {
      if (cancelled) return
      if (error) {
        // A prerendered profile stays on screen when only its refresh failed.
        if (!fromSeed || !seed?.profile) { setProfile(null); setNotFound(false); setLoadFailed(true) }
        setLoading(false)
        return
      }
      if (!data) { setProfile(null); setNotFound(true); setLoading(false); return }
      setProfile(data)
      setFollowerCount(data.followers_count)
      setLoading(false)
      if (data.pinned_build_id) {
        setPinnedPending(true)
        fetchPinnedBuild(data.pinned_build_id, data.id).then(build => {
          if (!cancelled) { setPinned(build); setPinnedPending(false) }
        })
      } else setPinned(null)
      fetchProfileSummary(data.id).then(s => {
        if (cancelled) return
        setStats(s.stats)
        setCommentCount(s.commentCount)
        setViewCount(s.viewCount)
        setRemixCount(s.remixCount)
        setLoginStreakBest(s.loginStreakBest)
        setExclusiveAvatarSlug(s.exclusiveAvatarSlug)
        setFrameMode(s.frameMode ?? 'auto')
        setFrameCosmeticId(s.frameCosmeticId ?? null)
        setExclusiveBannerSlug(s.exclusiveBannerSlug)
        if (s.combined) setCustomRanks(parsePublicCustomRanks(s.ranks))
        else fetchPublicCustomRanks(data.id).then(ranks => { if (!cancelled) setCustomRanks(ranks) })
      })
      fetchUserCollections(data.id, true, session?.user.id ?? null).then(({ data: list }) => { if (!cancelled) setCollections(list) })
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-fetching on session change would race the optimistic toggle below; session is read fresh inside, just not a re-trigger
  }, [username, reloadKey])

  const handleToggleFollow = useCallback(async () => {
    // A double click would otherwise send follow and unfollow out of order.
    if (!session || !profile || isFollowing === null || followInFlight.current) return
    followInFlight.current = true
    setFollowPending(true)
    const next = !isFollowing
    setIsFollowing(next)
    setFollowerCount(c => c + (next ? 1 : -1))
    const { error, already } = next
      ? await followUser(session.user.id, profile.id)
      : await unfollowUser(session.user.id, profile.id)
    if (error) setIsFollowing(!next)
    // Already followed from another tab: the counts included it.
    if (error || already) setFollowerCount(c => c + (next ? -1 : 1))
    else {
      useAuthStore.setState(({ profile: me }) => me?.id === session.user.id
        ? { profile: { ...me, following_count: Math.max(0, me.following_count + (next ? 1 : -1)) } } : {})
    }
    followInFlight.current = false
    setFollowPending(false)
  }, [session, profile, isFollowing, setIsFollowing])

  const loadBuilds = useCallback(async (userId: string, nextPage: number, reset: boolean, sort: ExploreSort) => {
    // Only the latest request lands: a slow page of the previous order never overwrites the new one.
    const request = ++buildsRequest.current
    setBuildsLoading(true)
    setFailedPage(null)
    const { data, count, error } = await fetchPublicBuilds({ userId, sort, page: nextPage, pageSize: PROFILE_PAGE_SIZE })
    if (request !== buildsRequest.current) return
    setBuildsLoading(false)
    if (error) { setFailedPage(nextPage); return }
    if (count != null) setTotal(count)
    setPage(nextPage)
    // A build published meanwhile pushes the pages down: the next one starts with cards already shown.
    setBuilds(prev => reset ? data : [...prev, ...data.filter(b => !prev.some(p => p.id === b.id))])
  }, [])

  // The prerendered first page dates from the last deploy: it stays on screen
  // while the current one loads. Keyed on the id, so refreshing the same profile
  // in place does not fetch its builds twice.
  const profileId = profile?.id ?? null
  useEffect(() => {
    if (!profileId) return
    loadBuilds(profileId, 0, true, buildSort)
  }, [profileId, buildSort, loadBuilds])

  usePageSeo(lang as SeoLang, `u/${username ?? ''}`, {
    title: profile ? t('profile_seo_title', { username: profile.username }) : undefined,
    description: profile ? t('profile_seo_description', { username: profile.username }) : undefined,
    noindex: !profile,
  })

  if (loading) {
    return (
      <div className="min-h-screen bg-forge-bg text-forge-text">
        <SiteHeader />
        <main id="main-content" className="account-page">
          <div className="account-study"><p role="status" className="account-list-state">{t('auth_loading')}</p></div>
        </main>
      </div>
    )
  }

  if (loadFailed && !profile) {
    return (
      <div className="min-h-screen bg-forge-bg text-forge-text">
        <SiteHeader />
        <main id="main-content" className="account-page">
          <div className="account-study">
            <div className="account-empty" role="alert">
              <WifiOff size={30} aria-hidden="true" />
              <h1>{t('load_failed_title')}</h1>
              <p>{t('load_failed_hint')}</p>
              <button type="button" className="site-primary" onClick={() => setReloadKey(k => k + 1)}>{t('explore_retry')}</button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    )
  }

  if (notFound || !profile) {
    return (
      <div className="min-h-screen bg-forge-bg text-forge-text">
        <SiteHeader />
        <main id="main-content" className="account-page">
          <div className="account-study">
            <div className="account-empty">
              <User size={30} aria-hidden="true" />
              <h1>{t('account_unknown')}</h1>
              <p>{t('profile_not_found')}</p>
              <Link className="site-primary" to={`/${prefix}explore`}>{t('explore_title')}</Link>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    )
  }

  // Always the username, never display_name — same rule as build/comment
  // attribution and the account menu: the nickname is the identity shown
  // everywhere, display_name is just optional flavor text underneath it.
  const name = profile.username
  const joinedDate = formatDate(profile.created_at)
  const avatarUrl = effectiveAvatarUrl(profile.avatar_url, exclusiveAvatarSlug)
  const bannerUrl = effectiveBannerUrl(profile.banner_url, exclusiveBannerSlug)
  const hasBanner = isProfileBannerUrl(profile.banner_url) || !!exclusiveBannerSlug
  const frameTier = streakFrameTier(loginStreakBest)
  // Views and remixes appear once the server returns them (older deployments don't).
  const metrics: [number, string][] = [
    [stats.buildCount, 'profile_public_builds'],
    [stats.likeCount, 'profile_likes_received'],
    ...(viewCount === null ? [] : [[viewCount, 'profile_views_received'] as [number, string]]),
    ...(remixCount === null ? [] : [[remixCount, 'profile_remixes_received'] as [number, string]]),
    [commentCount, 'profile_comments_posted'],
  ]
  const formatMetric = (value: number) => new Intl.NumberFormat(lang, value >= 10_000 ? { notation: 'compact', maximumFractionDigits: 1 } : {}).format(value)


  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${location.origin}${import.meta.env.BASE_URL}${prefix}u/${encodeURIComponent(name)}`)
      setCopied(t('lib_copied'))
    } catch {
      setCopied(t('share_copy_error'))
    }
  }

  return (
    <div className="min-h-screen bg-forge-bg text-forge-text">
      <SiteHeader />

      <main id="main-content" className="account-page">
        <div className="account-study">
          <ProfileBanner key={`${profile.id}:${bannerUrl}`} username={name} url={bannerUrl} />
          <div className={'public-profile-heading' + (hasBanner ? ' has-banner' : '')}>
            <PublicProfileAvatar key={`${profile.id}:${avatarUrl}`} username={name} url={avatarUrl} streakTier={frameTier} frameMode={frameMode} frameCosmeticId={frameCosmeticId} />
            <div>
              <p className="account-eyebrow">{t('account_public_identity')}</p>
              <h1>{name}</h1>
              {customRanks.length > 0 && (
                <div className="public-ranks">
                  {customRanks.map(rank => <CustomRankBadge key={rank.name} rank={rank} />)}
                </div>
              )}
              {profile.display_name && <p className="public-display-name">{profile.display_name}</p>}
              <p className="public-biography">{profile.bio?.trim() || t('account_no_bio')}</p>
              <small>{t('profile_joined', { date: joinedDate })}</small>
            </div>
            <div className="public-profile-actions">
              {isOwnProfile ? (
                <Link className="site-primary" to={`/${prefix}account`}>
                  {t('account_edit')}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              ) : session ? (
                <button type="button" className={isFollowing ? '' : 'site-primary'} onClick={handleToggleFollow}
                  disabled={isFollowing === null || followPending} aria-busy={isFollowing === null || followPending}>
                  {isFollowing ? <UserCheck size={17} aria-hidden="true" /> : <UserPlus size={17} aria-hidden="true" />}
                  {t(isFollowing ? 'profile_unfollow' : 'profile_follow')}
                </button>
              ) : (
                <button type="button" onClick={requestSignIn} title={t('profile_signin_to_follow')}>
                  <UserPlus size={17} aria-hidden="true" />
                  {t('profile_follow')}
                </button>
              )}
              <button type="button" onClick={() => void copyLink()}>{t('account_copy_link')}</button>
            </div>
          </div>
          {copied && <p role="status" className="account-copy-status">{copied}</p>}

          <nav className="public-social-counts" aria-label={t('account_counts')}>
            <button type="button" onClick={() => setPeople('followers')}>
              <b>{followerCount}</b>
              {t('auth_stat_followers')}
            </button>
            <button type="button" onClick={() => setPeople('following')}>
              <b>{profile.following_count}</b>
              {t('auth_stat_following')}
            </button>
          </nav>
          <section className="public-profile-metrics" aria-label={t('account_counts')}>
            {metrics.map(([value, key]) => (
              <div key={key}>
                <strong title={String(value)}>{formatMetric(value)}</strong>
                <span>{t(key)}</span>
              </div>
            ))}
            <StreakChip best={loginStreakBest} metric guideHref={`/${prefix}streaks`} />
          </section>
          {isOwnProfile && <OwnerBuildBreakdown userId={profile.id} />}

          {pinned ? (
            <PinnedBuildFeature build={pinned} username={profile.username} isOwner={isOwnProfile} onUnpinned={() => setPinned(null)} />
          ) : pinnedPending ? <PinnedBuildPlaceholder /> : isOwnProfile && stats.buildCount > 0 && (
            <p className="public-pinned-empty">{t('profile_pinned_empty_owner')}</p>
          )}

          <nav className="account-tabs" aria-label={t('account_public_identity')}>
            <button type="button" aria-current={tab === 'builds' ? 'page' : undefined} onClick={() => setTab('builds')}>
              {t('profile_public_builds')}
            </button>
            <button type="button" aria-current={tab === 'collections' ? 'page' : undefined} onClick={() => setTab('collections')}>
              {t('account_all_collections')}
            </button>
          </nav>
          <div className="public-profile-listbar">
            <p className="public-only-note">{t('account_public_note')}</p>
            {tab === 'builds' && total > 1 && (
              <div className="public-profile-sort">
                <label htmlFor={sortId}>{t('lib_sort')}</label>
                <select id={sortId} value={buildSort} onChange={e => setBuildSort(e.target.value as ExploreSort)}>
                  {PROFILE_BUILD_SORTS.map(sort => <option key={sort} value={sort}>{t(`sort_${sort}`)}</option>)}
                </select>
              </div>
            )}
          </div>

          {tab === 'builds' ? (
            failedPage !== null && builds.length === 0 ? (
              <div className="account-empty" role="alert">
                <p>{t('explore_load_error')}</p>
                <button type="button" className="account-button" onClick={() => loadBuilds(profile.id, 0, true, buildSort)}>{t('explore_retry')}</button>
              </div>
            ) : builds.length === 0 && !buildsLoading ? (
              <div className="account-empty"><p>{t('profile_no_builds')}</p></div>
            ) : (
              <>
                <h2 className="sr-only">{t('profile_builds_title', { username: name })}</h2>
                <BuildGrid builds={builds} />
                {failedPage !== null ? (
                  <div className="account-list-state" role="alert">
                    <p>{t('explore_load_error')}</p>
                    <button type="button" className="account-button" onClick={() => loadBuilds(profile.id, failedPage, failedPage === 0, buildSort)}>{t('explore_retry')}</button>
                  </div>
                ) : (page + 1) * PROFILE_PAGE_SIZE < total && (
                  <button type="button" className="profile-more" disabled={buildsLoading}
                    onClick={() => loadBuilds(profile.id, page + 1, false, buildSort)}>
                    {t(buildsLoading ? 'auth_loading' : 'explore_load_more')}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                )}
              </>
            )
          ) : collections.length === 0 ? (
            <p className="account-list-state">{t('account_empty_collections')}</p>
          ) : (
            <>
              <h2 className="sr-only">{t('profile_collections_title', { username: name })}</h2>
              <div className="library-collections">{collections.map(c => <CollectionRowLink key={c.id} collection={c} />)}</div>
            </>
          )}
        </div>
      </main>

      {people && <FollowListModal userId={profile.id} type={people} onClose={() => setPeople(null)} />}
      <SiteFooter />
    </div>
  )
}

export default UserProfilePage
