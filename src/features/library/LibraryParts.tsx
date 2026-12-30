import { lazy, memo, Suspense, useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { AlertCircle, ArrowUpRight, Bookmark, Check, Copy, CopyPlus, Eye, FolderOpen, Globe, Heart, Link2, Lock, MessageSquare, MoreHorizontal, Pencil, PenLine, Star, Trash2 } from 'lucide-react'
import { Modal } from '@/ui'
import { useAuthStore } from '@/store/authStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { langPathPrefix, langPathRootSegment } from '@/i18n/langPath.ts'
import { statIconUrl } from '@/features/equipment/statDisplay.ts'
import { encodeSnapshot } from '@/features/share/codec.ts'
import { buildDetailUrl, copyText } from '@/features/share/buildLink.ts'
import { BuildEquipmentPreview } from '@/features/builds/BuildEquipmentPreview.tsx'
import { BuildGameVersion } from '@/features/builds/BuildGameVersion.tsx'
import { snapshotStats } from '@/features/builds/snapshotStats.ts'
import { PrivacyChoices } from '@/features/builds/PrivacyChoices.tsx'
import {
  buildTags, createCollection, deleteBuild, deleteCollection, fetchBuildById, publishBuild, renameBuild, setBuildTags,
  updateBuildVisibility, updateCollection,
  type BuildVisibility, type CollectionRow, type BuildGameVersions,
} from '@/features/builds/api.ts'
import { BUILD_NAME_MAX, duplicateName } from '@/features/builds/defaultName.ts'
import { buildLanguageFromLocale, parseBuildLanguage } from '@/features/builds/buildLanguage.ts'
import { forgetPinnedBuild } from '@/features/profile/streamerLink.ts'
import { fetchMyBuildQuota, type BuildQuota } from '@/features/profile/buildQuota.ts'
import { DOFUS_GAME_VERSION } from '@/data/gameVersion.ts'
import { track } from '@/lib/analytics.ts'
import { useBuildStore, type BuildSnapshot } from '@/store/buildStore.ts'
import './library.css'

const CollectionPicker = lazy(() => import('@/features/collections/Collections.tsx').then(m => ({ default: m.CollectionPicker })))

export const COLLECTION_NAME_MAX = 60
export const COLLECTION_DESCRIPTION_MAX = 300

/** What a library card needs: your builds (full snapshot) or someone else's (list snapshot). */
export type LibraryItem = BuildGameVersions & {
  id: string
  name: string
  class_slug: string
  gender: 'male' | 'female'
  level: number
  visibility: BuildVisibility
  like_count: number
  view_count: number
  avg_rating: number
  comment_count: number
  created_at: string
  snapshot: BuildSnapshot
  user_id?: string
  profiles?: { username?: string | null } | null
}

const ICONS = { private: Lock, unlisted: Link2, public: Globe }
const VITALS = [
  ['maxHp', 'badge_hp', 'vitality'], ['ap', 'badge_ap', 'ap'], ['mp', 'badge_mp', 'mp'],
  ['range', 'badge_range', 'range'], ['critChance', 'stat_crit_chance', 'crit'], ['summons', 'stat_summons', 'summons'],
] as const

// One formatter per locale for every card, instead of a new Intl.NumberFormat per card render.
const numberFormats = new Map<string, Intl.NumberFormat>()
function numberFormat(language: string, decimals?: number) {
  const locale = language === 'es' ? 'es-CO' : language
  const key = `${locale}:${decimals}`
  let nf = numberFormats.get(key)
  if (!nf) {
    nf = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    numberFormats.set(key, nf)
  }
  return nf
}

export function Visibility({ value, collection = false }: { value: BuildVisibility; collection?: boolean }) {
  const { t } = useTranslation()
  const Icon = ICONS[value]
  return (
    <span className={`library-visibility is-${value}`}>
      <Icon size={13} aria-hidden="true" />
      {t(collection ? (value === 'public' ? 'collections_public' : 'collections_private') : `publish_visibility_${value}`)}
    </span>
  )
}

export function Empty({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <div className="library-empty">
      <FolderOpen size={30} aria-hidden="true" />
      <h2>{title}</h2>
      {body && <p>{body}</p>}
      {children}
    </div>
  )
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={'library-notice' + (error ? ' is-error' : '')} role={error ? 'alert' : 'status'}>{children}</div>
}

function CardMenu({ name, children }: { name: string; children: (close: () => void) => ReactNode }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  return (
    <div className="library-card-menu" ref={ref} onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); close() } }}>
      <button type="button" ref={trigger} aria-label={t('lib_actions', { name })} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <MoreHorizontal size={19} aria-hidden="true" />
      </button>
      {open && <div id={id} className="library-action-list">{children(close)}</div>}
    </div>
  )
}

/** A build in your library: what it is, the workshop in miniature, its main stats and
 * activity, and what you can do with it (open in the workshop, collections, link,
 * visibility, delete when it is yours, unbookmark when it is a bookmark). */
function LibraryCardView({ build: given, owner, onChanged, onDeleted, onDuplicated, onUnbookmark, onCollected, privacyNote }: {
  build: LibraryItem
  owner: boolean
  onChanged?: (next: LibraryItem) => void
  onDeleted?: (id: string) => void
  /** A copy of your own build was saved (it uses a build slot). */
  onDuplicated?: (copy: LibraryItem) => void
  onUnbookmark?: (id: string) => void
  /** The build went in or out of one of your collections, or a new one was made for it. */
  onCollected?: () => void
  privacyNote?: boolean
}) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  // A rename shows at once, even where the parent keeps no list (a collection page).
  const [renamed, setRenamed] = useState<string | null>(null)
  const build = renamed == null ? given : { ...given, name: renamed }
  const session = useAuthStore(s => s.session)
  // Deferred like BuildCard: a page of cards works out its stats in a render React can split.
  const equipment = useDeferredValue(useDataStore(s => s.equipment))
  const sets = useDeferredValue(useDataStore(s => s.sets))
  const classLabel = useClassName(build.class_slug)
  const prefix = langPathPrefix(i18n.language)
  const stats = useMemo(() => snapshotStats(build.snapshot, equipment, sets), [build.snapshot, equipment, sets])
  const nf = numberFormat(i18n.language)
  const rating = numberFormat(i18n.language, 1).format(build.avg_rating)
  const [dialog, setDialog] = useState<'visibility' | 'delete' | 'collections' | 'rename' | 'duplicate' | null>(null)
  const [copy, setCopy] = useState('')
  const detail = `/${prefix}build/${build.id}`
  const ownerName = build.profiles?.username ?? ''

  // Always fetched whole: some lists carry a light snapshot, and updating from
  // it would drop the rest of the stored build. Your own build opens with its
  // edit link, so publishing updates it, bookmarked or not; someone else's opens as a remix.
  async function openInWorkshop() {
    const lang = langPathRootSegment(i18n.language.slice(0, 2))
    const { data } = await fetchBuildById(build.id)
    if (!data) { navigate(detail); return }
    const link = owner || data.user_id === session?.user.id ? `&edit=${data.id}` : data.visibility === 'public' ? `&fork=${data.id}` : ''
    navigate(`/${lang}?b=${encodeSnapshot({ ...data.snapshot, n: data.name || undefined })}${link}`)
  }

  async function copyLink() {
    setCopy(t(await copyText(buildDetailUrl(build.id, i18n.language)) ? 'lib_copied' : 'share_copy_error'))
  }

  return (
    <article className="library-card" aria-label={build.name}>
      <div className="library-card-meta">
        <Visibility value={build.visibility} />
        <span>{t('level_short', { level: build.level })}</span>
      </div>
      <Link className="library-card-main" to={detail}>
        <BuildEquipmentPreview snapshot={build.snapshot} equipment={equipment} classSlug={build.class_slug} gender={build.gender} />
        <h2>{build.name}</h2>
        <span>{classLabel}{ownerName && !owner ? ` · ${ownerName}` : ''}</span>
      </Link>
      {stats && (
        <ul className="library-vitals" aria-label={t('lib_vitals')}>
          {VITALS.map(([key, label, icon]) => (
            <li key={key}>
              <img src={statIconUrl(icon)} alt="" width={14} height={14} loading="lazy" decoding="async" />
              <b>{nf.format(stats[key])}</b>
              <span>{t(label)}</span>
            </li>
          ))}
        </ul>
      )}
      <BuildGameVersion build={build} compact />
      <div className="library-social">
        {([
          [Star, rating, t('build_activity_rating', { rating })],
          [Heart, nf.format(build.like_count), t('lib_likes_count', { count: build.like_count, formatted: nf.format(build.like_count) })],
          [Eye, nf.format(build.view_count), t('lib_views_count', { count: build.view_count, formatted: nf.format(build.view_count) })],
          [MessageSquare, nf.format(build.comment_count), t('lib_comments_count', { count: build.comment_count, formatted: nf.format(build.comment_count) })],
        ] as const).map(([Icon, shown, label]) => (
          <span key={label} title={label}>
            <Icon size={13} aria-hidden="true" />
            <span aria-hidden="true">{shown}</span>
            <span className="sr-only">{label}</span>
          </span>
        ))}
      </div>
      {privacyNote && (
        <p className="library-private-note">
          <Lock size={13} aria-hidden="true" />
          {t(build.visibility !== 'unlisted' ? 'collection_private_build_hint' : owner ? 'collection_unlisted_own_hint' : 'collection_unlisted_build_hint')}
        </p>
      )}
      <footer>
        <a href={detail} onClick={e => { e.preventDefault(); void openInWorkshop() }}>
          <Pencil size={15} aria-hidden="true" />
          {t(owner ? 'my_builds_edit' : 'lib_open_workshop')}
        </a>
        {session && (
          <button type="button" onClick={() => setDialog('collections')} aria-label={t('lib_save_named', { name: build.name })}>
            <FolderOpen size={17} aria-hidden="true" />
          </button>
        )}
        <CardMenu name={build.name}>
          {close => (
            <>
              <button type="button" onClick={() => { close(); void copyLink() }}>
                <Copy size={15} aria-hidden="true" />{t('my_builds_copy_link')}
              </button>
              {owner && (
                <>
                  <button type="button" onClick={() => { close(); setDialog('rename') }}>
                    <PenLine size={15} aria-hidden="true" />{t('lib_rename')}
                  </button>
                  <button type="button" onClick={() => { close(); setDialog('duplicate') }}>
                    <CopyPlus size={15} aria-hidden="true" />{t('lib_duplicate')}
                  </button>
                  <button type="button" onClick={() => { close(); setDialog('visibility') }}>
                    <Globe size={15} aria-hidden="true" />{t('publish_visibility_label')}
                  </button>
                  <button type="button" className="danger" onClick={() => { close(); setDialog('delete') }}>
                    <Trash2 size={15} aria-hidden="true" />{t('my_builds_delete')}
                  </button>
                </>
              )}
              {onUnbookmark && (
                <button type="button" onClick={() => { close(); onUnbookmark(build.id) }}>
                  <Bookmark size={15} aria-hidden="true" />{t('lib_unbookmark')}
                </button>
              )}
            </>
          )}
        </CardMenu>
      </footer>
      {copy && <p className="library-copy" role="status">{copy}</p>}
      {dialog === 'visibility' && <VisibilityDialog build={build} onClose={() => setDialog(null)} onSaved={v => onChanged?.({ ...build, visibility: v })} />}
      {dialog === 'rename' && (
        <RenameBuildDialog build={build} onClose={() => setDialog(null)} onRenamed={next => { setRenamed(next); onChanged?.({ ...build, name: next }) }} />
      )}
      {dialog === 'duplicate' && (
        <DuplicateBuildDialog build={build} onClose={() => setDialog(null)} onDuplicated={copy => { setCopy(t('lib_duplicated', { name: copy.name })); onDuplicated?.(copy) }} />
      )}
      {dialog === 'delete' && <DeleteBuildDialog build={build} onClose={() => setDialog(null)} onDeleted={() => onDeleted?.(build.id)} />}
      {dialog === 'collections' && session && (
        <Suspense fallback={null}>
          <CollectionPicker open onClose={() => setDialog(null)} userId={session.user.id} buildId={build.id} buildName={build.name} onChanged={onCollected} />
        </Suspense>
      )}
    </article>
  )
}

/** Memoized: typing in the library search re-renders the page, not every card
 * (the pages pass stable callbacks). */
export const LibraryCard = memo(LibraryCardView)

function Subject({ icon, kicker, name }: { icon: ReactNode; kicker: string; name: string }) {
  return (
    <div className="library-dialog-subject">
      {icon}
      <span>
        <small>{kicker}</small>
        <b>{name}</b>
      </span>
    </div>
  )
}

function DialogActions({ busy, disabled, danger, label, onCancel }: { busy: boolean; disabled?: boolean; danger?: boolean; label: string; onCancel: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="library-dialog-actions">
      <button type="button" disabled={busy} onClick={onCancel}>{t('collection_cancel')}</button>
      <button type="submit" className={danger ? 'library-danger' : 'site-primary'} disabled={busy || disabled}>
        {busy ? t('lib_saving') : label}
        {!busy && !danger && <Check size={16} aria-hidden="true" />}
      </button>
    </div>
  )
}

function VisibilityDialog({ build, onClose, onSaved }: { build: LibraryItem; onClose: () => void; onSaved: (v: BuildVisibility) => void }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(build.visibility)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(false)
    const { error: err } = await updateBuildVisibility(build.id, value)
    setBusy(false)
    if (err) { setError(true); return }
    if (value === 'private') forgetPinnedBuild(build.id)
    onSaved(value)
    onClose()
  }
  return (
    <Modal open onClose={() => !busy && onClose()} title={t('lib_visibility_title')} size="md">
      <form className="library-dialog-body" onSubmit={submit} aria-busy={busy}>
        <Subject icon={<Pencil size={25} aria-hidden="true" />} kicker={t('lib_build')} name={build.name} />
        <PrivacyChoices value={value} onChange={setValue} disabled={busy} />
        {error && <Notice error>{t('lib_action_error')}</Notice>}
        <DialogActions busy={busy} disabled={value === build.visibility} label={t('collection_save')} onCancel={onClose} />
      </form>
    </Modal>
  )
}

function RenameBuildDialog({ build, onClose, onRenamed }: { build: LibraryItem; onClose: () => void; onRenamed: (name: string) => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [name, setName] = useState(build.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const next = name.trim()
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!next || next === build.name) return
    setBusy(true)
    setError(false)
    const { error: err } = await renameBuild(build.id, next)
    setBusy(false)
    if (err) { setError(true); return }
    onRenamed(next)
    onClose()
  }
  return (
    <Modal open onClose={() => !busy && onClose()} title={t('lib_rename_title')} size="md">
      <form className="library-dialog-body" onSubmit={submit} aria-busy={busy}>
        <Subject icon={<PenLine size={25} aria-hidden="true" />} kicker={t('lib_build')} name={build.name} />
        <NameField id={id} value={name} disabled={busy} onChange={setName} />
        {error && <Notice error>{t('lib_action_error')}</Notice>}
        <DialogActions busy={busy} disabled={!next || next === build.name} label={t('collection_save')} onCancel={onClose} />
      </form>
    </Modal>
  )
}

function NameField({ id, value, disabled, onChange }: { id: string; value: string; disabled: boolean; onChange: (v: string) => void }) {
  const { t } = useTranslation()
  return (
    <div className="library-field">
      <label htmlFor={`${id}-name`}>{t('build_name_label')}</label>
      <input id={`${id}-name`} type="text" required maxLength={BUILD_NAME_MAX} value={value} disabled={disabled} autoFocus
        aria-describedby={`${id}-count`} onChange={e => onChange(e.target.value)} />
      <small id={`${id}-count`}>{value.length} / {BUILD_NAME_MAX}</small>
    </div>
  )
}

/** Build slots, as in the publish dialog: "18/50 builds used · 32 left · this copy
 * uses 1 slot", or that none is left and where to earn more. */
function SlotsLine({ id, quota, onLeave }: { id: string; quota: BuildQuota | null | undefined; onLeave: () => void }) {
  const { t, i18n } = useTranslation()
  if (!quota || quota.limit == null) return <p className="library-quota" id={id} data-testid="library-quota" />
  const nf = new Intl.NumberFormat(i18n.language)
  const left = Math.max(0, quota.limit - quota.used)
  const counts = { used: nf.format(quota.used), limit: nf.format(quota.limit), left: nf.format(left) }
  if (left === 0) {
    return (
      <p className="library-quota is-full" id={id} data-testid="library-quota" role="status">
        <AlertCircle size={15} aria-hidden="true" />
        <span>
          {t('publish_quota_full', counts)}{' '}
          <Link to={`/${langPathPrefix(i18n.language)}streaks#slots`} onClick={onLeave}>{t('streaks_guide_slots_link')}</Link>
        </span>
      </p>
    )
  }
  return (
    <p className="library-quota" id={id} data-testid="library-quota" aria-live="polite">
      {t('publish_quota_left', { count: left, ...counts })} · {t('publish_quota_copy')}
    </p>
  )
}

/** Saves a copy of your own build as a new build of yours: same equipment, tags,
 * language and game version, no remix link (like "Save as a new build" in the
 * publish dialog). It uses a build slot, so it is blocked when none is left. */
function DuplicateBuildDialog({ build, onClose, onDuplicated }: { build: LibraryItem; onClose: () => void; onDuplicated: (copy: LibraryItem) => void }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [name, setName] = useState(() => duplicateName(build.name, n => t('lib_duplicate_name', { name: n })))
  const [visibility, setVisibility] = useState(build.visibility)
  const [quota, setQuota] = useState<BuildQuota | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'error' | 'limit' | null>(null)
  useEffect(() => {
    let cancelled = false
    fetchMyBuildQuota().then(q => { if (!cancelled) setQuota(q) })
    return () => { cancelled = true }
  }, [])
  const full = quota != null && quota.limit != null && quota.used >= quota.limit
  const next = name.trim()
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!next || full || busy) return
    setBusy(true)
    setError(null)
    // The card may carry a light snapshot: copy the stored build itself.
    const { data: source } = await fetchBuildById(build.id)
    if (!source) { setBusy(false); setError('error'); return }
    const gameVersion = source.game_version || DOFUS_GAME_VERSION
    const { data, error: err } = await publishBuild({
      name: next, visibility, classSlug: source.class_slug, gender: source.gender, level: source.level,
      gameVersion, snapshot: source.snapshot, forkOf: null,
      language: parseBuildLanguage(source.language) ?? buildLanguageFromLocale(i18n.language),
    })
    if (err || !data) {
      setBusy(false)
      if (err?.includes('BUILD_LIMIT_REACHED')) {
        setError('limit')
        setQuota(q => (q && q.limit != null ? { ...q, used: q.limit } : q))
      } else setError('error')
      return
    }
    const tagIds = buildTags(source).map(tag => tag.id)
    const tags = tagIds.length ? await setBuildTags(data.id, tagIds) : null
    if (tags?.error) useToastStore.getState().addToast(t('publish_tags_not_saved'), '!')
    setBusy(false)
    track('publish_build', { visibility, mode: 'copy' })
    onDuplicated({
      ...build, id: data.id, name: next, visibility, like_count: 0, view_count: 0, avg_rating: 0, comment_count: 0,
      created_at: new Date().toISOString(), snapshot: source.snapshot, game_version: gameVersion, created_game_version: gameVersion,
    })
    onClose()
  }
  return (
    <Modal open onClose={() => !busy && onClose()} title={t('lib_duplicate_title')} size="md">
      <form className="library-dialog-body" onSubmit={submit} aria-busy={busy}>
        <Subject icon={<CopyPlus size={25} aria-hidden="true" />} kicker={t('lib_build')} name={build.name} />
        <p>{t('lib_duplicate_hint')}</p>
        <NameField id={id} value={name} disabled={busy} onChange={setName} />
        <PrivacyChoices value={visibility} onChange={setVisibility} disabled={busy} />
        {error && <Notice error>{t(error === 'limit' ? 'publish_limit_reached' : 'lib_action_error')}</Notice>}
        <SlotsLine id={`${id}-quota`} quota={quota} onLeave={onClose} />
        <DialogActions busy={busy} disabled={!next || full} label={t('lib_duplicate_save')} onCancel={onClose} />
      </form>
    </Modal>
  )
}

function DeleteBuildDialog({ build, onClose, onDeleted }: { build: LibraryItem; onClose: () => void; onDeleted: () => void }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(false)
    const { error: err } = await deleteBuild(build.id)
    setBusy(false)
    if (err) { setError(true); return }
    forgetPinnedBuild(build.id)
    // The planner may still have it open: its next publish is a new build.
    const planner = useBuildStore.getState()
    if (planner.linkedBuildId === build.id) planner.setLinkedBuildId(null)
    onDeleted()
    onClose()
  }
  return (
    <Modal open onClose={() => !busy && onClose()} title={t('lib_delete_build')} size="md">
      <form className="library-dialog-body" onSubmit={submit} aria-busy={busy}>
        <Subject icon={<Trash2 size={25} aria-hidden="true" />} kicker={t('lib_build')} name={build.name} />
        <p>{t('lib_delete_build_hint')}</p>
        <p className="library-warning">{t('lib_delete_relations')}</p>
        {error && <Notice error>{t('lib_action_error')}</Notice>}
        <DialogActions busy={busy} danger label={t('my_builds_delete')} onCancel={onClose} />
      </form>
    </Modal>
  )
}

/** Create a collection, or edit one's name, description and visibility. */
export function CollectionDialog({ userId, collection, onClose, onSaved }: {
  userId: string
  collection?: CollectionRow
  onClose: () => void
  onSaved: (c: CollectionRow) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [name, setName] = useState(collection?.name ?? '')
  const [description, setDescription] = useState(collection?.description ?? '')
  const [visibility, setVisibility] = useState<BuildVisibility>(collection?.is_public ? 'public' : 'private')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    setError(false)
    const fields = { name: name.trim(), description: description.trim() || null, is_public: visibility === 'public' }
    if (collection) {
      const { error: err } = await updateCollection(collection.id, fields)
      setBusy(false)
      if (err) { setError(true); return }
      onSaved({ ...collection, ...fields })
    } else {
      const { data } = await createCollection(userId, { name: fields.name, description: fields.description, isPublic: fields.is_public })
      setBusy(false)
      if (!data) { setError(true); return }
      onSaved(data)
    }
    onClose()
  }
  return (
    <Modal open onClose={() => !busy && onClose()} title={t(collection ? 'lib_edit_collection' : 'lib_new_collection')} size="md">
      <form className="library-dialog-body" onSubmit={submit} aria-busy={busy}>
        {collection && <Subject icon={<FolderOpen size={25} aria-hidden="true" />} kicker={t('lib_collection_eyebrow')} name={collection.name} />}
        <div className="library-field">
          <label htmlFor={`${id}-name`}>{t('lib_collection_name')}</label>
          <input id={`${id}-name`} required maxLength={COLLECTION_NAME_MAX} value={name} disabled={busy} autoFocus onChange={e => setName(e.target.value)} />
          <small>{name.length} / {COLLECTION_NAME_MAX}</small>
        </div>
        <div className="library-field">
          <label htmlFor={`${id}-description`}>{t('collection_description_placeholder')}</label>
          <textarea id={`${id}-description`} rows={3} maxLength={COLLECTION_DESCRIPTION_MAX} value={description} disabled={busy} onChange={e => setDescription(e.target.value)} />
          <small>{description.length} / {COLLECTION_DESCRIPTION_MAX}</small>
        </div>
        <PrivacyChoices value={visibility} onChange={setVisibility} collection disabled={busy} />
        {collection && <p className="library-warning">{t('lib_collection_privacy')}</p>}
        {error && <Notice error>{t('collections_save_error')}</Notice>}
        <DialogActions busy={busy} disabled={!name.trim()} label={t(collection ? 'collection_save' : 'collections_create')} onCancel={onClose} />
      </form>
    </Modal>
  )
}

export function DeleteCollectionDialog({ collection, onClose, onDeleted }: { collection: CollectionRow; onClose: () => void; onDeleted: () => void }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(false)
    const { error: err } = await deleteCollection(collection.id)
    setBusy(false)
    if (err) { setError(true); return }
    onDeleted()
  }
  return (
    <Modal open onClose={() => !busy && onClose()} title={t('lib_delete_collection')} size="md">
      <form className="library-dialog-body" onSubmit={submit} aria-busy={busy}>
        <Subject icon={<Trash2 size={25} aria-hidden="true" />} kicker={t('lib_collection_eyebrow')} name={collection.name} />
        <p>{t('collection_delete_confirm')}</p>
        {error && <Notice error>{t('collections_save_error')}</Notice>}
        <DialogActions busy={busy} danger label={t('collection_delete')} onCancel={onClose} />
      </form>
    </Modal>
  )
}

/** One collection in the list: its name, description, visibility and size. */
export function CollectionRowLink({ collection: c }: { collection: CollectionRow }) {
  const { t, i18n } = useTranslation()
  return (
    <Link className="library-collection-row" to={`/${langPathPrefix(i18n.language)}c/${c.id}`}>
      <span className="library-collection-art" aria-hidden="true"><FolderOpen size={32} /></span>
      <span className="library-collection-copy">
        <b>{c.name}</b>
        {c.description && <span>{c.description}</span>}
        <small>
          <Visibility collection value={c.is_public ? 'public' : 'private'} />
          {t('collections_builds_count', { count: c.build_count })}
        </small>
      </span>
      <ArrowUpRight size={20} aria-hidden="true" />
    </Link>
  )
}
