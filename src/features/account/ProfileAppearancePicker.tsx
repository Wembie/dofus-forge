import { useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Check, Circle, Image, Lock, Mars, Palette, Search, SlidersHorizontal, Sparkles, User, Users, Venus, X } from 'lucide-react'
import { Modal, normalizeSearch } from '@/ui'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { resolveClassName } from '@/features/class-picker/useClassName.ts'
import { AccountAvatar } from '@/features/builds/FollowListModal.tsx'
import { avatarHeadSlots, CLASS_AVATARS } from './classAvatars.ts'
import { bannerImageProps, isProfileBannerUrl } from './profileBanners.ts'

const GALLERY_BANNER_SIZES = '(max-width: 640px) 46vw, 360px'
import { PROFILE_BANNER_OPTIONS as PROFILE_BANNERS, PROFILE_BANNER_GROUPS } from './profileAppearanceCatalog.ts'
import { appearanceRewards, exclusiveRewardOf, type AppearanceReward as ExclusiveReward } from '@/features/profile/exclusiveRewards.ts'
import { FrameGallery } from '@/features/cosmetics/FrameGallery.tsx'
import { cosmeticFrames, cosmeticFrameOf, type FrameSelection } from '@/features/cosmetics/frames.ts'
import { localizedText, useCosmeticAssets } from '@/features/cosmetics/assets.ts'
import type { OwnedCosmetic } from '@/features/cosmetics/api.ts'
import { SourceFilter, type CosmeticSource } from '@/features/cosmetics/SourceFilter.tsx'
import type { ExclusiveUnlock } from '@/features/profile/exclusiveUnlocks.ts'
import { StreakFrame } from '@/features/profile/StreakFrame.tsx'
import type { StreakFrameTier } from '@/features/profile/milestones.ts'
import './profileAppearance.css'

type Tab = 'avatars' | 'banners' | 'frames'
type Avatar = (typeof CLASS_AVATARS)[number]
type Banner = (typeof PROFILE_BANNERS)[number]
type Inspection = { kind: 'avatars'; art: Avatar } | { kind: 'banners'; art: Banner } | { kind: 'exclusive'; tab: Tab; art: ExclusiveReward }
type Appearance = { avatar: string | null; banner: string | null; exclusiveAvatarSlug: string | null; exclusiveBannerSlug: string | null } & FrameSelection

export type ProfileAppearancePickerHandle = { openRewards: (slug?: string) => void }
type Props = Appearance & {
  ref?: Ref<ProfileAppearancePickerHandle>
  streakTier?: StreakFrameTier | null
  username: string
  displayName: string
  bio: string
  disabled: boolean
  /** Per-slug unlock progress (`get_my_exclusive_unlocks`) — empty while signed out or still loading. */
  unlocks: ExclusiveUnlock[]
  inventory?: OwnedCosmetic[]
  onChange: (appearance: Appearance) => void
}

// Cards rendered at first and per step: drawing all ~280 portraits at once took over a second
// to open the gallery on a phone-speed CPU, and the catalog grows with every release
export const GALLERY_PAGE = 36

export function ProfileAppearancePicker({ ref, streakTier = null, username, displayName, bio, avatar, banner, exclusiveAvatarSlug, exclusiveBannerSlug, frameMode = 'auto', frameCosmeticId = null, inventory = [], unlocks, disabled, onChange }: Props) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const assets = useCosmeticAssets(s => s.items)
  const EXCLUSIVE_REWARDS = appearanceRewards(assets)
  const COSMETIC_FRAMES = cosmeticFrames(assets)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('avatars')
  const [draft, setDraft] = useState<Appearance>({ avatar, banner, exclusiveAvatarSlug, exclusiveBannerSlug, frameMode, frameCosmeticId })
  const [queries, setQueries] = useState({ avatars: '', banners: '', frames: '' })
  const [classId, setClassId] = useState('all')
  const [gender, setGender] = useState('all')
  const [head, setHead] = useState('all')
  const [category, setCategory] = useState('all')
  const [onlyNew, setOnlyNew] = useState(false)
  const [source, setSource] = useState<CosmeticSource>('all')
  const [availableOnly, setAvailableOnly] = useState(false)
  const onlyExclusive = source !== 'all'
  const [inspection, setInspection] = useState<Inspection | null>(null)
  const [paging, setPaging] = useState({ key: '', limit: GALLERY_PAGE })
  // State, not a ref: the modal mounts its content a render after opening, and the observer must follow the node
  const [moreNode, setMoreNode] = useState<HTMLDivElement | null>(null)
  const [mobilePreview, setMobilePreview] = useState(false)
  const galleryRef = useRef<HTMLDivElement>(null)
  const libraryRef = useRef<HTMLDivElement>(null)
  // Phones scroll the whole library (filters included), wider screens only the gallery
  const scroller = () => { const g = galleryRef.current; return g && getComputedStyle(g).overflowY !== 'visible' ? g : libraryRef.current }
  const backRef = useRef<HTMLButtonElement>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const returnTo = useRef({ url: '', scrollTop: 0 })
  const className = (value: string) => resolveClassName(value, i18n.language.slice(0, 2), null)
  const avatarLabel = (a: Avatar) => t('account_avatar_option', { class: className(a.classId), gender: t('account_avatar_gender_look', { gender: t(`gender_${a.gender}`), number: a.headSlot }) })
  const bannerLabel = (b: Banner) => t(`profile_banner_location_${b.id}`)
  const query = normalizeSearch(queries[tab].trim())
  const filteredAvatars = CLASS_AVATARS.filter(a => (classId === 'all' || a.classId === classId)
    && (gender === 'all' || a.gender === gender) && (head === 'all' || String(a.headSlot) === head)
    && (!onlyNew || a.isNew) && normalizeSearch(className(a.classId)).includes(query))
  const filteredBanners = PROFILE_BANNERS.filter(b => (category === 'all' || b.category === category)
    && (!onlyNew || b.isNew) && normalizeSearch(bannerLabel(b)).includes(query))
  const eligibleFor = (slug: string) => {
    const unlock = unlocks.find(u => u.slug === slug)
    return (tab === 'avatars' ? unlock?.avatarEligible : unlock?.bannerEligible) ?? unlock?.eligible ?? false
  }
  const filteredExclusives = EXCLUSIVE_REWARDS.filter(r => normalizeSearch(localizedText(r.name, i18n.language) || t(r.nameKey)).includes(query) && (!r.kinds || r.kinds.includes(tab === 'avatars' ? 'avatar' : 'banner')) && (!availableOnly || eligibleFor(r.slug)))
  const filteredFrames = COSMETIC_FRAMES.filter(frame => normalizeSearch(localizedText(frame.name, i18n.language) || t(frame.nameKey)).includes(query) && (!availableOnly || inventory.some(i => i.id === frame.id && i.eligible)))
  const frameMatches = filteredFrames.filter(frame => source === 'all' || (source === 'event' ? !!frame.eventSlug : !frame.eventSlug))
  const classFiltersActive = tab === 'avatars' ? classId !== 'all' || gender !== 'all' || head !== 'all' : category !== 'all'
  const visibleExclusives = filteredExclusives.filter(r => source === 'all' ? !classFiltersActive && !onlyNew : source === 'event' ? !!r.eventSlug : !r.eventSlug)
  const visibleAvatars = onlyExclusive ? [] : filteredAvatars
  const visibleBanners = onlyExclusive ? [] : filteredBanners
  // A new list (tab, filter or search) starts again from the first page
  const listKey = [tab, classId, gender, head, category, onlyNew, source, query].join('|')
  if (paging.key !== listKey) setPaging({ key: listKey, limit: GALLERY_PAGE })
  const limit = paging.key === listKey ? paging.limit : GALLERY_PAGE
  const listLength = tab === 'avatars' ? visibleAvatars.length : visibleBanners.length
  const remaining = Math.max(0, listLength - limit)
  const showMore = () => setPaging({ key: listKey, limit: limit + GALLERY_PAGE })
  const sourceCounts = tab === 'frames' ? { all: filteredFrames.length, streak: filteredFrames.filter(f => !f.eventSlug).length, event: filteredFrames.filter(f => f.eventSlug).length }
    : { all: (tab === 'avatars' ? filteredAvatars.length : filteredBanners.length) + (!classFiltersActive && !onlyNew ? filteredExclusives.length : 0), streak: filteredExclusives.filter(r => !r.eventSlug).length, event: filteredExclusives.filter(r => r.eventSlug).length }
  const count = tab === 'frames' ? frameMatches.length : visibleExclusives.length + (tab === 'avatars' ? visibleAvatars.length : visibleBanners.length)
  const selectedAvatar = CLASS_AVATARS.find(a => a.url === draft.avatar)
  const selectedBanner = PROFILE_BANNERS.find(b => b.url === draft.banner)
  const selectedExclusiveAvatar = EXCLUSIVE_REWARDS.find(r => r.slug === draft.exclusiveAvatarSlug)
  const selectedExclusiveBanner = EXCLUSIVE_REWARDS.find(r => r.slug === draft.exclusiveBannerSlug)
  const changed = draft.avatar !== avatar || draft.banner !== banner
    || draft.exclusiveAvatarSlug !== exclusiveAvatarSlug || draft.exclusiveBannerSlug !== exclusiveBannerSlug
    || draft.frameMode !== frameMode || draft.frameCosmeticId !== frameCosmeticId
  const unlockFor = (slug: string) => {
    const unlock = unlocks.find(u => u.slug === slug)
    return unlock ? { ...unlock, eligible: (tab === 'avatars' ? unlock.avatarEligible : unlock.bannerEligible) ?? unlock.eligible } : undefined
  }
  const exclusiveLabel = (r: ExclusiveReward) => localizedText(r.name, i18n.language) || t(r.nameKey)
  const inspectionUrl = (i: Inspection) => i.kind === 'exclusive' ? (i.tab === 'avatars' ? i.art.avatarPath : i.art.bannerPath) : i.art.url
  const inspectionLabel = (i: Inspection) => i.kind === 'avatars' ? avatarLabel(i.art) : i.kind === 'banners' ? bannerLabel(i.art) : exclusiveLabel(i.art)
  const hasFilters = !!queries[tab] || onlyNew || onlyExclusive || availableOnly || (tab === 'avatars' ? classId !== 'all' || gender !== 'all' || head !== 'all' : category !== 'all')

  useImperativeHandle(ref, () => ({ openRewards(slug) {
    if (disabled) return
    setSource(EXCLUSIVE_REWARDS.some(r => r.slug === slug && r.eventSlug) ? 'event' : 'streak')
    setAvailableOnly(false)
    setOnlyNew(false)
    setQueries({ avatars: '', banners: '', frames: '' })
    openGallery('avatars')
    const reward = EXCLUSIVE_REWARDS.find(r => r.slug === slug)
    if (reward) {
      returnTo.current = { url: reward.avatarPath, scrollTop: 0 }
      setInspection({ kind: 'exclusive', tab: 'avatars', art: reward })
    }
  } }))

  useEffect(() => {
    if (inspection) backRef.current?.focus({ preventScroll: true })
  }, [inspection])

  // Loads the next page when the end of the list comes within reach of whichever element scrolls.
  // Re-armed after every page, so a tall screen keeps loading until the list overflows it.
  useEffect(() => {
    const node = moreNode
    if (!node || typeof IntersectionObserver === 'undefined') return
    const gallery = galleryRef.current
    const root = gallery && getComputedStyle(gallery).overflowY !== 'visible' ? gallery : libraryRef.current
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setPaging(p => ({ key: listKey, limit: (p.key === listKey ? p.limit : GALLERY_PAGE) + GALLERY_PAGE }))
    }, { root, rootMargin: '0px 0px 600px 0px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [moreNode, listKey, remaining])

  function openGallery(next: Tab) {
    setDraft({ avatar, banner, exclusiveAvatarSlug, exclusiveBannerSlug, frameMode, frameCosmeticId })
    setTab(next)
    setInspection(null)
    setMobilePreview(false)
    setPaging({ key: '', limit: GALLERY_PAGE })
    setOpen(true)
  }

  function switchTab(next: Tab) {
    setTab(next)
    setInspection(null)
    const el = scroller()
    if (el) el.scrollTop = 0
  }

  function navigateTabs(e: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const tabs: Tab[] = ['avatars', 'banners', 'frames']
    const next = e.key === 'Home' ? 'avatars' : e.key === 'End' ? 'frames' : tabs[(tabs.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : 2)) % 3]
    switchTab(next)
    document.getElementById(`${id}-${next}-tab`)?.focus()
  }

  function inspect(next: Inspection) {
    const el = scroller()
    returnTo.current = { url: inspectionUrl(next), scrollTop: el?.scrollTop ?? 0 }
    if (el) el.scrollTop = 0
    setInspection(next)
  }

  function back() {
    setInspection(null)
    requestAnimationFrame(() => {
      const el = scroller()
      if (el) el.scrollTop = returnTo.current.scrollTop
      buttons.current.get(returnTo.current.url)?.focus({ preventScroll: true })
    })
  }

  function clearFilters() {
    setQueries(q => ({ ...q, [tab]: '' }))
    setOnlyNew(false)
    setSource('all'); setAvailableOnly(false)
    if (tab === 'avatars') { setClassId('all'); setGender('all'); setHead('all') } else setCategory('all')
  }

  function chooseInspected() {
    if (!inspection) return
    if (inspection.kind === 'exclusive') {
      if (unlockFor(inspection.art.slug)?.eligible !== true) return
      setDraft(d => inspection.tab === 'avatars'
        ? { ...d, avatar: null, exclusiveAvatarSlug: inspection.art.slug }
        : { ...d, banner: null, exclusiveBannerSlug: inspection.art.slug })
    } else {
      setDraft(d => inspection.kind === 'avatars' ? { ...d, avatar: inspection.art.url, exclusiveAvatarSlug: null } : { ...d, banner: inspection.art.url, exclusiveBannerSlug: null })
    }
    back()
  }

  const draftAvatarUrl = selectedExclusiveAvatar?.avatarPath ?? draft.avatar
  const draftBannerUrl = selectedExclusiveBanner?.bannerPath ?? draft.banner
  const profilePreview = (
    <div className="appearance-profile-card">
      <div className={'appearance-cover' + (!isProfileBannerUrl(draft.banner) && !draft.exclusiveBannerSlug ? ' is-empty' : '')}>
        {(isProfileBannerUrl(draft.banner) || draft.exclusiveBannerSlug) && <img src={draftBannerUrl!} alt="" width={1920} height={640} />}
      </div>
      <div className="appearance-profile-body">
        <StreakFrame tier={streakTier} frameMode={draft.frameMode} frameCosmeticId={draft.frameCosmeticId}><AccountAvatar username={username} url={draftAvatarUrl} /></StreakFrame>
        <h3>{displayName || username}</h3>
        <p className="appearance-handle">@{username}</p>
        <p className="appearance-bio">{bio || t('appearance_preview_bio')}</p>
      </div>
    </div>
  )

  return (
    <section className="profile-appearance-summary" aria-label={t('appearance_title')}>
      <div className={'appearance-summary-cover' + (!isProfileBannerUrl(banner) && !exclusiveBannerSlug ? ' is-empty' : '')}>
        {(isProfileBannerUrl(banner) || exclusiveBannerSlug) && <img src={exclusiveRewardOf(exclusiveBannerSlug)?.bannerPath ?? banner!} alt="" width={1920} height={640} />}
        <button type="button" disabled={disabled} onClick={() => openGallery('banners')}><Image size={16} aria-hidden="true" />{t('account_banner_change')}</button>
      </div>
      <div className="appearance-summary-body">
        <button type="button" className="appearance-avatar-trigger" disabled={disabled} aria-label={t('auth_avatar_change')} onClick={() => openGallery('avatars')}>
          <StreakFrame tier={streakTier} frameMode={frameMode} frameCosmeticId={frameCosmeticId}><AccountAvatar username={username} url={exclusiveRewardOf(exclusiveAvatarSlug)?.avatarPath ?? avatar} /></StreakFrame>
        </button>
        <div><h3>{t('appearance_title')}</h3><p>{t('appearance_intro')}</p></div>
        <button type="button" className="site-primary" disabled={disabled} onClick={() => openGallery('avatars')}><Palette size={17} aria-hidden="true" />{t('appearance_open')}</button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title={t('appearance_title')} size="full" className="profile-customizer-modal">
        <div className="appearance-workspace">
          <header className="appearance-header">
            <div><span className="appearance-eyebrow">{t('appearance_collection')}</span><h3>{t('appearance_heading')}</h3><p>{t('appearance_intro')}</p></div>
            <button type="button" className="appearance-mobile-preview" aria-expanded={mobilePreview} aria-controls={`${id}-preview`} onClick={() => setMobilePreview(v => !v)}><User size={16} aria-hidden="true" />{t('appearance_preview')}</button>
          </header>
          <div className="appearance-body">
            <div ref={libraryRef} className="appearance-library">
              <div className="appearance-tabs" role="tablist" aria-label={t('appearance_collection')}>
                {(['avatars', 'banners', 'frames'] as const).map(v => (
                  <button key={v} id={`${id}-${v}-tab`} type="button" role="tab" aria-selected={tab === v} aria-controls={`${id}-gallery`} tabIndex={tab === v ? 0 : -1} onClick={() => switchTab(v)} onKeyDown={navigateTabs}>
                    {v === 'avatars' ? <User size={17} aria-hidden="true" /> : v === 'frames' ? <Circle size={17} aria-hidden="true" /> : <Image size={17} aria-hidden="true" />}{t(`appearance_tab_${v}`)}<span>{v === 'frames' ? COSMETIC_FRAMES.length : v === 'avatars' ? CLASS_AVATARS.length + EXCLUSIVE_REWARDS.length : PROFILE_BANNERS.length + EXCLUSIVE_REWARDS.length}</span>
                  </button>
                ))}
              </div>
              {(!inspection || tab === 'frames') && <SourceFilter value={source} onChange={setSource} counts={sourceCounts} />}
              {tab === 'frames' ? <section id={`${id}-gallery`} role="tabpanel" aria-labelledby={`${id}-frames-tab`} className="appearance-gallery cosmetic-frames-panel">
                <div className="cosmetic-frame-toolbar"><label className="appearance-search"><Search size={17} aria-hidden="true" /><span className="sr-only">{t('cosmetic_search_frames')}</span><input type="search" value={queries.frames} onChange={e => setQueries(q => ({ ...q, frames: e.target.value }))} placeholder={t('cosmetic_search_frames')} /></label><label className="appearance-new-filter"><input type="checkbox" checked={availableOnly} onChange={e => setAvailableOnly(e.target.checked)} />{t('cosmetic_available_only')}</label></div>
                <FrameGallery frames={frameMatches} mode={draft.frameMode ?? 'auto'} selected={draft.frameCosmeticId ?? null} onChange={(mode, frameId) => setDraft(d => ({ ...d, frameMode: mode, frameCosmeticId: frameId }))} inventory={inventory} username={username} avatar={draftAvatarUrl} tier={streakTier} disabled={disabled} />
              </section> : inspection ? (
                <section className="appearance-inspection" id={`${id}-gallery`} role="tabpanel" aria-labelledby={`${id}-${tab}-tab`}>
                  <button ref={backRef} type="button" className="appearance-back" onClick={back}><ArrowLeft size={16} aria-hidden="true" />{t(inspection.kind === 'banners' ? 'account_banner_back' : 'account_avatar_back')}</button>
                  {(() => {
                    const unlock = inspection.kind === 'exclusive' ? unlockFor(inspection.art.slug) : undefined
                    const locked = inspection.kind === 'exclusive' && unlock?.eligible !== true
                    const isBannerKind = inspection.kind === 'banners' || (inspection.kind === 'exclusive' && inspection.tab === 'banners')
                    return (
                      <>
                        <figure className={isBannerKind ? 'is-banner' : undefined}>
                          <img src={inspectionUrl(inspection)} alt={inspectionLabel(inspection)} width={isBannerKind ? 1920 : 512} height={isBannerKind ? 640 : 512} className={locked ? 'is-locked' : undefined} />
                          <figcaption>{inspectionLabel(inspection)}</figcaption>
                        </figure>
                        {locked ? (
                          <p className="appearance-exclusive-progress"><Lock size={14} aria-hidden="true" />{t(inspection.kind === 'exclusive' && inspection.art.eventSlug ? 'cosmetic_event_locked_hint' : 'appearance_exclusive_locked_hint', { progress: unlock?.progress ?? 0, threshold: inspection.kind === 'exclusive' ? inspection.art.threshold : 0 })}</p>
                        ) : (
                          <button type="button" className="site-primary" disabled={disabled} onClick={chooseInspected}><Check size={16} aria-hidden="true" />{t(isBannerKind ? 'account_banner_use' : 'account_avatar_use')}</button>
                        )}
                      </>
                    )
                  })()}
                </section>
              ) : (
                <>
                  <div className="appearance-toolbar">
                    <label className="appearance-search"><Search size={17} aria-hidden="true" /><span className="sr-only">{t(onlyExclusive ? 'cosmetic_search_collectibles' : tab === 'avatars' ? 'account_avatar_search' : 'account_banner_search')}</span><input type="search" value={queries[tab]} onChange={e => setQueries(q => ({ ...q, [tab]: e.target.value }))} placeholder={t(onlyExclusive ? 'cosmetic_search_collectibles' : tab === 'avatars' ? 'account_avatar_search' : 'account_banner_search')} /></label>
                    <div className="appearance-toggle-group">
                      {!onlyExclusive && <label className="appearance-new-filter"><input type="checkbox" checked={onlyNew} onChange={e => setOnlyNew(e.target.checked)} /><Sparkles size={14} aria-hidden="true" />{t('appearance_new')}</label>}
                      <label className="appearance-new-filter"><input type="checkbox" checked={availableOnly} onChange={e => setAvailableOnly(e.target.checked)} />{t('cosmetic_available_only')}</label>
                    </div>
                    {!onlyExclusive && (tab === 'avatars' ? (
                      <div className="appearance-filters">
                        <label><span>{t('appearance_class')}</span><select aria-label={t('appearance_class')} value={classId} onChange={e => { const value = e.target.value; setClassId(value); if (head !== 'all' && !avatarHeadSlots(value).some(slot => String(slot) === head)) setHead('all') }}><option value="all">{t('appearance_all_classes')}</option>{CLASS_DATA.filter(c => c.profileAvatars).map(c => <option key={c.id} value={c.id}>{className(c.id)}</option>)}</select></label>
                        <div className="appearance-gender-field"><span>{t('appearance_gender')}</span><div className="appearance-gender-options" role="group" aria-label={t('appearance_gender')}>
                          {([{ value: 'all', label: 'appearance_all_genders', icon: Users }, { value: 'male', label: 'gender_male', icon: Mars }, { value: 'female', label: 'gender_female', icon: Venus }] as const).map(({ value, label, icon: Icon }) => (
                            <button type="button" key={value} aria-label={t(label)} aria-pressed={gender === value} onClick={() => setGender(value)}><Icon size={18} aria-hidden="true" /></button>
                          ))}
                        </div></div>
                        <label><span>{t('appearance_face')}</span><select aria-label={t('appearance_face')} value={head} onChange={e => setHead(e.target.value)}><option value="all">{t('appearance_all_faces')}</option>{avatarHeadSlots(classId).map(slot => <option key={slot} value={slot}>{t('account_avatar_head_slot', { number: slot })}</option>)}</select></label>
                      </div>
                    ) : (
                      <div className="appearance-categories" role="group" aria-label={t('appearance_categories')}>
                        {['all', ...PROFILE_BANNER_GROUPS.map(g => g.id)].map(v => <button type="button" key={v} aria-pressed={category === v} onClick={() => setCategory(v)}>{t(`appearance_category_${v}`)}</button>)}
                      </div>
                    ))}
                    <div className="appearance-results"><span role="status" aria-live="polite">{t(tab === 'avatars' ? 'appearance_avatar_count' : 'appearance_banner_count', { count })}</span><button type="button" onClick={() => setDraft(d => tab === 'avatars' ? { ...d, avatar: null, exclusiveAvatarSlug: null } : { ...d, banner: null, exclusiveBannerSlug: null })} disabled={tab === 'avatars' ? draft.avatar === null && !draft.exclusiveAvatarSlug : draft.banner === null && !draft.exclusiveBannerSlug}>{t(tab === 'avatars' ? 'account_avatar_default' : 'account_banner_remove')}</button>{hasFilters && <button type="button" onClick={clearFilters}><X size={13} aria-hidden="true" />{t('appearance_clear')}</button>}</div>
                  </div>
                  <div ref={galleryRef} id={`${id}-gallery`} className="appearance-gallery" role="tabpanel" aria-labelledby={`${id}-${tab}-tab`} tabIndex={0}>
                    <div className={'appearance-art-grid ' + (tab === 'banners' ? 'is-banners' : '')}>
                      {tab === 'avatars' ? visibleAvatars.slice(0, limit).map(a => (
                        <article className={'appearance-art-card' + (draft.avatar === a.url ? ' is-selected' : '')} key={a.url}>
                          <button type="button" className="appearance-art-inspect" onClick={() => inspect({ kind: 'avatars', art: a })} aria-label={t('account_avatar_view', { class: className(a.classId), gender: t('account_avatar_gender_look', { gender: t(`gender_${a.gender}`), number: a.headSlot }) })} ref={node => { if (node) buttons.current.set(a.url, node); else buttons.current.delete(a.url) }}>
                            <img src={a.url} alt="" width={512} height={512} loading="lazy" decoding="async" />
                            {a.isNew && <span className="appearance-new-badge">{t('appearance_new_badge')}</span>}
                          </button>
                          <label className="appearance-art-choice"><input type="radio" name={`${id}-avatar`} value={a.url} checked={draft.avatar === a.url && !draft.exclusiveAvatarSlug} onChange={() => setDraft(d => ({ ...d, avatar: a.url, exclusiveAvatarSlug: null }))} aria-label={avatarLabel(a)} /><span><strong>{className(a.classId)}</strong><small>{t('account_avatar_gender_look', { gender: t(`gender_${a.gender}`), number: a.headSlot })}</small></span></label>
                        </article>
                      )) : visibleBanners.slice(0, limit).map(b => (
                        <article className={'appearance-art-card' + (draft.banner === b.url ? ' is-selected' : '')} key={b.id}>
                          <button type="button" className="appearance-art-inspect" onClick={() => inspect({ kind: 'banners', art: b })} aria-label={t('account_banner_view', { location: bannerLabel(b) })} ref={node => { if (node) buttons.current.set(b.url, node); else buttons.current.delete(b.url) }}>
                            <img {...bannerImageProps(b.url, GALLERY_BANNER_SIZES)} alt="" width={480} height={160} loading="lazy" decoding="async" />{b.isNew && <span className="appearance-new-badge">{t('appearance_new_badge')}</span>}
                          </button>
                          <label className="appearance-art-choice"><input type="radio" name={`${id}-banner`} value={b.url} checked={draft.banner === b.url && !draft.exclusiveBannerSlug} onChange={() => setDraft(d => ({ ...d, banner: b.url, exclusiveBannerSlug: null }))} /><span><strong>{bannerLabel(b)}</strong><small>{t(`appearance_category_${b.category}`)}</small></span></label>
                        </article>
                      ))}
                    </div>
                    {count === 0 && <div className="appearance-empty"><SlidersHorizontal size={25} aria-hidden="true" /><h3>{t('appearance_empty_title')}</h3><p>{t('appearance_empty_hint')}</p><button type="button" onClick={clearFilters}>{t('appearance_clear')}</button></div>}
                    {remaining > 0 && (
                      <div ref={setMoreNode} className="appearance-more">
                        <button type="button" onClick={showMore}>{t('appearance_show_more', { count: remaining })}</button>
                      </div>
                    )}
                    {remaining === 0 && visibleExclusives.length > 0 && (
                      <div className="appearance-exclusive-section">
                        <h4><Lock size={14} aria-hidden="true" />{t(source === 'all' ? 'cosmetic_collectibles_heading' : `cosmetic_source_${source}`)}</h4>
                        <div className={'appearance-art-grid ' + (tab === 'banners' ? 'is-banners' : '')}>
                          {visibleExclusives.map(r => {
                            const unlock = unlockFor(r.slug)
                            const eligible = unlock?.eligible === true
                            const picked = tab === 'avatars' ? draft.exclusiveAvatarSlug === r.slug : draft.exclusiveBannerSlug === r.slug
                            const url = tab === 'avatars' ? r.avatarPath : r.bannerPath
                            return (
                              <article className={'appearance-art-card is-exclusive' + (picked ? ' is-selected' : '') + (eligible ? '' : ' is-locked')} key={r.slug}>
                                <button type="button" className="appearance-art-inspect" onClick={() => inspect({ kind: 'exclusive', tab, art: r })} aria-label={exclusiveLabel(r)} ref={node => { if (node) buttons.current.set(url, node); else buttons.current.delete(url) }}>
                                  {tab === 'avatars'
                                    ? <img src={url} alt="" width={512} height={512} loading="lazy" decoding="async" />
                                    : <img {...bannerImageProps(url, GALLERY_BANNER_SIZES)} alt="" width={480} height={160} loading="lazy" decoding="async" />}
                                  {!eligible && <span className="appearance-lock-badge"><Lock size={14} aria-hidden="true" /></span>}
                                </button>
                                <label className="appearance-art-choice">
                                  <input type="radio" name={`${id}-${tab}`} value={r.slug} checked={picked} disabled={!eligible}
                                    onChange={() => setDraft(d => tab === 'avatars' ? { ...d, avatar: null, exclusiveAvatarSlug: r.slug } : { ...d, banner: null, exclusiveBannerSlug: r.slug })} />
                                  <span><strong>{exclusiveLabel(r)}</strong>
                                    <small>{t(r.eventSlug ? 'cosmetic_source_event' : 'cosmetic_source_streak')}</small>
                                    <small>{eligible ? t('appearance_exclusive_unlocked') : t(r.eventSlug ? 'cosmetic_event_locked_hint' : 'appearance_exclusive_progress', { progress: unlock?.progress ?? 0, threshold: r.threshold })}</small>
                                  </span>
                                </label>
                              </article>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
            <aside tabIndex={0} id={`${id}-preview`} className={'appearance-preview' + (mobilePreview ? ' is-open' : '')} aria-label={t('appearance_preview')}>
              <div className="appearance-preview-heading"><span className="appearance-eyebrow">{t('appearance_preview')}</span><button type="button" className="appearance-mobile-preview" onClick={() => setMobilePreview(false)} aria-label={t('appearance_close_preview')}><X size={17} aria-hidden="true" /></button></div>
              {profilePreview}
              <div className="appearance-selection-info"><span>{t('appearance_tab_avatars')}</span><strong>{selectedExclusiveAvatar ? exclusiveLabel(selectedExclusiveAvatar) : selectedAvatar ? avatarLabel(selectedAvatar) : t(draft.avatar ? 'account_avatar_current' : 'account_avatar_default')}</strong></div>
              <div className="appearance-selection-info"><span>{t('appearance_tab_banners')}</span><strong>{selectedExclusiveBanner ? exclusiveLabel(selectedExclusiveBanner) : selectedBanner ? bannerLabel(selectedBanner) : t('account_banner_none')}</strong></div>
              <div className="appearance-selection-info"><span>{t('appearance_tab_frames')}</span><strong>{draft.frameMode === 'custom' ? localizedText(cosmeticFrameOf(draft.frameCosmeticId)?.name, i18n.language) || t(cosmeticFrameOf(draft.frameCosmeticId)?.nameKey || 'cosmetic_frame_auto') : t(`cosmetic_frame_${draft.frameMode ?? 'auto'}`)}</strong></div>
              <p className="appearance-preview-note">{t('appearance_save_hint')}</p>
            </aside>
          </div>
          <footer className="appearance-footer"><p><span className="appearance-mobile-avatar"><AccountAvatar username={username} url={draftAvatarUrl} /></span>{t(changed ? 'appearance_pending' : 'appearance_footer_hint')}</p><div><button type="button" className="appearance-cancel" onClick={() => setOpen(false)}>{t('report_cancel')}</button><button type="button" className="site-primary" disabled={disabled || !changed} onClick={() => { onChange(draft); setOpen(false) }}><Check size={16} aria-hidden="true" />{t('appearance_apply')}</button></div></footer>
        </div>
      </Modal>
    </section>
  )
}
