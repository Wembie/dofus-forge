import { useState, useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { AlertCircle, ArrowRight, Copy, GitFork, History, LogIn, RefreshCw, Send, Check } from 'lucide-react'
import { Modal } from '@/ui'
import { useBuildStore } from '@/store/buildStore.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { openedBuild } from '@/store/historyStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { statIconUrl } from '@/features/equipment/statDisplay.ts'
import { buildSnapshotFromState } from '@/features/share/codec.ts'
import { requestAccessFor } from '@/features/auth/requestSignIn.ts'
import { publishBuild, updateBuild, fetchBuildById, fetchBuildSummary, setBuildTags, buildTags, MAX_BUILD_TAGS, type BuildVisibility, type BuildSummary } from '@/features/builds/api.ts'
import { useTags } from '@/features/builds/TagChips.tsx'
import { PrivacyChoices } from '@/features/builds/PrivacyChoices.tsx'
import { langFromPath, langPathPrefix } from '@/i18n/langPath.ts'
import { DOFUS_GAME_VERSION } from '@/data/gameVersion.ts'
import { VISUAL_REVISION } from '@/data/visual.ts'
import { BUILD_LANGUAGES, buildLanguageFromLocale, parseBuildLanguage, type BuildLanguage } from '@/features/builds/buildLanguage.ts'
import './publish.css'
import { track } from '@/lib/analytics.ts'
import { BUILD_NAME_MAX, useDefaultBuildName } from '@/features/builds/defaultName.ts'
import { playUiClick } from '@/lib/sound.ts'
import { forgetPinnedBuild } from '@/features/profile/streamerLink.ts'
import { fetchMyBuildQuota, type BuildQuota } from '@/features/profile/buildQuota.ts'

const NAME_MAX = BUILD_NAME_MAX
const CATEGORIES = ['playstyle', 'element', 'general'] as const
const SLOTS_SHOWN = 16

type SaveMode = 'update' | 'copy'
const SAVE_MODES: { mode: SaveMode; icon: typeof Copy }[] = [{ mode: 'update', icon: RefreshCw }, { mode: 'copy', icon: Copy }]

/**
 * Renders the build's share card now, while its owner is here, so the first
 * person who opens the link already gets the card and the stats in its
 * preview text (the page reads them from the stored card). Fire and forget.
 * The ?v= is the one the build page's og:image carries for this version
 * (src/worker/index.ts buildCardUrl): it tells the Worker this version is
 * new, so it renders it instead of the card it had for the previous one.
 */
function warmShareCard(buildId: string, pathname: string, updatedAt: string | undefined) {
  if (typeof fetch !== 'function') return
  const version = updatedAt ? `?v=${Date.parse(updatedAt) || 0}-${VISUAL_REVISION}` : ''
  fetch(`/og/${langFromPath(pathname)}/${buildId}.png${version}`, { keepalive: true }).catch(() => {})
}

/** Build slots, next to the button that would use one: "18/50 builds used · 32 left"
 * (plus what a copy costs), or why nothing new can be saved and where to go from
 * here. Keeps its height while loading, on failure and for unlimited accounts. */
function QuotaLine({ id, quota, copy, onLeave }: { id: string; quota: BuildQuota | null | undefined; copy: boolean; onLeave: () => void }) {
  const { t, i18n } = useTranslation()
  if (!quota || quota.limit == null) return <p className="publish-quota" id={id} data-testid="publish-quota" />
  const nf = new Intl.NumberFormat(i18n.language)
  const left = Math.max(0, quota.limit - quota.used)
  const counts = { used: nf.format(quota.used), limit: nf.format(quota.limit), left: nf.format(left) }
  if (left === 0) {
    const prefix = langPathPrefix(i18n.language)
    return (
      <p className="publish-quota is-full" id={id} data-testid="publish-quota" role="status">
        <AlertCircle size={15} aria-hidden="true" />
        <span>
          {t('publish_quota_full', counts)}{' '}
          <Link to={`/${prefix}streaks#slots`} onClick={onLeave}>{t('streaks_guide_slots_link')}</Link>{' · '}
          <Link to={`/${prefix}my-builds`} onClick={onLeave}>{t('publish_go_library')}</Link>
        </span>
      </p>
    )
  }
  return (
    <p className="publish-quota" id={id} data-testid="publish-quota" aria-live="polite">
      {t('publish_quota_left', { count: left, ...counts })}
      {copy && ` · ${t('publish_quota_copy')}`}
    </p>
  )
}

/** The build being published, read back before it goes out. */
function Subject({ name }: { name: string }) {
  const { t } = useTranslation()
  const selectedClass = useBuildStore(s => s.selectedClass)
  const gender = useBuildStore(s => s.gender)
  const level = useBuildStore(s => s.level)
  const equipped = useBuildStore(s => s.equipped)
  const stats = useBuildStore(s => s.stats)
  const classLabel = useClassName(selectedClass)
  const fallbackName = useDefaultBuildName()
  const info = CLASS_DATA.find(c => c.id === selectedClass)
  if (!info) return null
  const worn = Object.entries(equipped).filter(([slot, id]) => id != null && slot !== 'sidekick').length
  return (
    <div className="publish-subject">
      <img src={gender === 'female' ? info.imageFUrl : info.imageUrl} alt="" />
      <span>
        <b>{name.trim() || fallbackName || t('untitled_build')}</b>
        <small>{classLabel} · {t('level_short', { level })} · {t('build_worn', { count: Math.min(worn, SLOTS_SHOWN), total: SLOTS_SHOWN })}</small>
      </span>
      {stats && (
        <ul aria-label={t('lib_vitals')}>
          {([['ap', 'badge_ap'], ['mp', 'badge_mp'], ['range', 'badge_range']] as const).map(([key, label]) => (
            <li key={key}>
              <img src={statIconUrl(key)} alt="" />
              <strong>{stats[key]}</strong>
              {t(label)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function PublishModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const navigate     = useNavigate()
  const id           = useId()
  const session       = useAuthStore(s => s.session)
  // The build itself is only read inside submit() via useBuildStore.getState(),
  // so editing the build elsewhere doesn't re-render this dialog on every change.
  const linkedBuildId = useBuildStore(s => s.linkedBuildId)
  const setLinkedBuildId = useBuildStore(s => s.setLinkedBuildId)
  const forkOf        = useBuildStore(s => s.forkOf)
  const setForkOf     = useBuildStore(s => s.setForkOf)
  const [forkParent, setForkParent] = useState<BuildSummary | null>(null)
  const tags = useTags()

  const [name, setName]             = useState(() => useBuildStore.getState().buildName || '')
  const defaultName                 = useDefaultBuildName()
  const [visibility, setVisibility] = useState<BuildVisibility>('public')
  const [tagIds, setTagIds]         = useState<number[]>([])
  // Tags as loaded from the published build; null until that prefill lands
  // (or if it failed), so an early or offline Update never wipes them.
  const [savedTagIds, setSavedTagIds] = useState<number[] | null>(null)
  // The published build could not be read (retry), or is not there any more.
  const [prefill, setPrefill]       = useState<'failed' | 'gone' | null>(null)
  const [prefillTry, setPrefillTry] = useState(0)
  const [busy, setBusy]             = useState(false)
  const [error, setError]           = useState<'error' | 'limit' | null>(null)
  const [pickedSaveMode, setSaveMode] = useState<SaveMode>('update')
  // New builds and copies start in the language the site is shown in; an
  // update keeps the stored one (or offers the site language for older builds).
  const uiLanguage                  = buildLanguageFromLocale(i18n.language)
  const [language, setLanguage]     = useState<BuildLanguage>(uiLanguage)
  const [savedLanguage, setSavedLanguage] = useState<BuildLanguage | null>(null)
  const uiLanguageRef = useRef(uiLanguage)
  uiLanguageRef.current = uiLanguage

  useEffect(() => {
    if (open && !linkedBuildId) setLanguage(uiLanguage)
  }, [open, linkedBuildId, uiLanguage])

  // Slots in use, read once per opening: undefined while loading, null when
  // it failed (the line just stays hidden; the server still enforces the limit).
  const [quota, setQuota] = useState<BuildQuota | null | undefined>(undefined)
  const userId = session?.user.id ?? null
  useEffect(() => {
    if (!open || !userId) return
    let cancelled = false
    setQuota(undefined)
    fetchMyBuildQuota().then(q => { if (!cancelled) setQuota(q) })
    return () => { cancelled = true }
  }, [open, userId])
  const slotsFull = quota != null && quota.limit != null && quota.used >= quota.limit

  // Editing an already-published build (loaded from My Builds, or your own
  // build's detail page) — prefill its real name/visibility/tags, since we're
  // about to update that same row. Whose build it is only shows once signed in.
  useEffect(() => {
    if (!open || !linkedBuildId || !userId) return
    let cancelled = false
    setSavedTagIds(null)
    setSaveMode('update')
    setSavedLanguage(null)
    setPrefill(null)
    fetchBuildById(linkedBuildId).then(({ data, error: err }) => {
      if (cancelled) return
      if (err) { setPrefill('failed'); return }
      if (!data) { setPrefill('gone'); setLinkedBuildId(null); return }
      // A link carrying someone else's &edit=<id> (shared by its owner) must
      // not "update" a build this user can't write to: publish it as a remix.
      if (data.user_id !== userId) {
        setLinkedBuildId(null)
        setForkOf(data.visibility === 'public' ? data.id : null)
        return
      }
      const ids = buildTags(data).map(tag => tag.id)
      // The published name, unless it was changed in the planner.
      const planned = useBuildStore.getState().buildName
      setName(planned && planned !== openedBuild().name ? planned : data.name); setVisibility(data.visibility); setTagIds(ids); setSavedTagIds(ids)
      const stored = parseBuildLanguage(data.language)
      setSavedLanguage(stored); setLanguage(stored ?? uiLanguageRef.current)
    })
    return () => { cancelled = true }
  }, [open, linkedBuildId, userId, prefillTry, setLinkedBuildId, setForkOf])

  useEffect(() => {
    if (!open || linkedBuildId || !forkOf) { setForkParent(null); return }
    fetchBuildSummary(forkOf, session?.user.id ?? null).then(setForkParent)
  }, [open, linkedBuildId, forkOf, session])

  function chooseSaveMode(mode: SaveMode) {
    setSaveMode(mode)
    setLanguage(mode === 'copy' ? uiLanguage : savedLanguage ?? uiLanguage)
  }

  function close() {
    setError(null)
    onClose()
  }
  // The request is already out: closing would not stop it.
  const cancel = () => { if (!busy) close() }

  const isEditing = linkedBuildId != null
  // No slot left: a copy cannot be saved, so Update stays the only choice.
  const copyBlocked = isEditing && slotsFull
  const saveMode: SaveMode = copyBlocked ? 'update' : pickedSaveMode
  const newBlocked = !isEditing && slotsFull
  const isUpdate  = isEditing && saveMode === 'update'
  const waiting  = isEditing && savedTagIds == null
  const full     = tagIds.length >= MAX_BUILD_TAGS
  const langPath = langPathPrefix(i18n.language)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const store = useBuildStore.getState()
    if (!store.selectedClass || busy || waiting) return
    setBusy(true)
    setError(null)
    // Another build can take its place before the answer (browser Back): that
    // one must not get this one's name or link.
    const sent = openedBuild()
    const settle = (buildId: string) => {
      if (openedBuild() !== sent) return
      sent.name = payload.name
      store.setBuildName(payload.name)
      if (buildId !== linkedBuildId) { setLinkedBuildId(buildId); setForkOf(null) }
    }
    const saveTags = async (buildId: string) => {
      const { error: tagsError } = await setBuildTags(buildId, tagIds)
      if (tagsError) useToastStore.getState().addToast(t('publish_tags_not_saved'), '!')
    }

    const payload = {
      name:        name.trim() || defaultName || t('untitled_build'),
      visibility,
      classSlug:   store.selectedClass,
      gender:      store.gender,
      level:       store.level,
      gameVersion: DOFUS_GAME_VERSION,
      snapshot:    buildSnapshotFromState(store),
      language,
    }

    if (linkedBuildId && saveMode === 'update') {
      const updated = await updateBuild(linkedBuildId, payload)
      const err = updated.error
      const tagsChanged = savedTagIds != null && (savedTagIds.length !== tagIds.length || tagIds.some(tagId => !savedTagIds.includes(tagId)))
      if (!err && tagsChanged) await saveTags(linkedBuildId)
      setBusy(false)
      if (err) { setError('error'); return }
      settle(linkedBuildId)
      if (visibility === 'private') forgetPinnedBuild(linkedBuildId)
      if (visibility !== 'private') warmShareCard(linkedBuildId, window.location.pathname, 'updatedAt' in updated ? updated.updatedAt : undefined)
      close()
      navigate(`/${langPath}build/${linkedBuildId}`)
      return
    }

    // A copy of your own build is a new build of yours, not a remix: no
    // fork link, so it neither notifies you nor counts as a remix.
    const isCopy = linkedBuildId != null
    const { data, error: err } = await publishBuild({ ...payload, forkOf: isCopy ? null : forkOf })
    if (data && tagIds.length) await saveTags(data.id)
    setBusy(false)
    if (err || !data) {
      setError(err?.includes('BUILD_LIMIT_REACHED') ? 'limit' : 'error')
      return
    }

    track('publish_build', isCopy ? { visibility, mode: 'copy' } : { visibility })
    playUiClick()
    if (visibility !== 'private') warmShareCard(data.id, window.location.pathname, data.updated_at)
    settle(data.id)
    close()
    navigate(`/${langPath}build/${data.id}`)
  }

  if (!session) {
    return (
      <Modal open={open} onClose={close} title={t('publish_title')} size="sm" className="publish-dialog">
        <div className="publish-signin">
          <LogIn size={26} aria-hidden="true" />
          <p>{t('publish_signin_required')}</p>
          <p className="publish-muted">{t('publish_signin_hint')}</p>
          <div className="publish-actions">
            <button type="button" onClick={close}>{t('modal_close')}</button>
            <button type="button" className="site-primary" onClick={() => { close(); requestAccessFor('publish') }}>{t('auth_signin_btn')}</button>
          </div>
        </div>
      </Modal>
    )
  }

  return (
    <Modal open={open} onClose={cancel} title={t(isEditing ? 'publish_title_update' : 'publish_title')} size="lg" className="publish-dialog">
      <form onSubmit={submit}>
        <Subject name={name} />
        <p className="publish-muted">
          {t('publish_game_version', { version: DOFUS_GAME_VERSION })}
          {isUpdate && <> {t('publish_game_origin_kept')}</>}
        </p>
        {isEditing ? (
          <>
            <fieldset className="library-privacy-choices publish-save-mode" disabled={waiting}>
              <legend>{t('growth_publish_save_mode_label')}</legend>
              {SAVE_MODES.map(({ mode, icon: Icon }) => (
                <label key={mode} className={saveMode === mode ? 'is-selected' : ''}>
                  <input type="radio" name={`${id}-save-mode`} value={mode} checked={saveMode === mode} onChange={() => chooseSaveMode(mode)}
                    disabled={mode === 'copy' && copyBlocked} aria-describedby={mode === 'copy' && copyBlocked ? `${id}-quota` : undefined} />
                  <Icon size={19} aria-hidden="true" />
                  <span>
                    <b>{t(`growth_publish_save_${mode}`)}</b>
                    <small>{t(`growth_publish_save_${mode}_hint`)}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            {isUpdate && (
              <p className="publish-note">
                <History size={16} aria-hidden="true" />
                <span>{t('publish_already_published_hint')} {t('publish_history_hint')}</span>
              </p>
            )}
          </>
        ) : forkParent && (
          <p className="publish-note">
            <GitFork size={16} aria-hidden="true" />
            <span>{t('publish_remix_hint', { name: forkParent.name, author: forkParent.profiles?.username || '?' })}</span>
          </p>
        )}
        {waiting && (prefill === 'failed' ? (
          <div className="publish-inline-error" role="alert">
            <p>{t('publish_prefill_error')}</p>
            <button type="button" onClick={() => setPrefillTry(n => n + 1)}>{t('explore_retry')}</button>
          </div>
        ) : <p className="publish-muted" role="status">{t('publish_prefill')}</p>)}
        {!isEditing && prefill === 'gone' && (
          <p className="publish-note" role="status">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{t('publish_link_gone')}</span>
          </p>
        )}
        <div className="publish-field">
          <div>
            <label htmlFor={`${id}-name`}>{t('build_name_label')}</label>
            <small id={`${id}-count`}>{name.length} / {NAME_MAX}</small>
          </div>
          <input id={`${id}-name`} type="text" maxLength={NAME_MAX} value={name} disabled={waiting} autoFocus
            placeholder={defaultName || t('untitled_build')} aria-describedby={`${id}-count`} onChange={e => setName(e.target.value)} />
        </div>
        <div className="publish-field">
          <div>
            <label htmlFor={`${id}-language`}>{t('build_lang_label')}</label>
          </div>
          <select id={`${id}-language`} value={language} disabled={waiting} aria-describedby={`${id}-language-hint`}
            onChange={e => setLanguage(parseBuildLanguage(e.target.value) ?? uiLanguage)}>
            {BUILD_LANGUAGES.map(code => <option key={code} value={code} lang={code}>{t(`build_lang_name_${code}`)}</option>)}
          </select>
          <p id={`${id}-language-hint`} className="publish-muted">{t('build_lang_hint')}</p>
        </div>
        <PrivacyChoices value={visibility} onChange={setVisibility} disabled={waiting} />
        <fieldset className="publish-tags" disabled={waiting}>
          <legend>
            {t('publish_tags_label')}
            <small aria-live="polite">{tagIds.length} / {MAX_BUILD_TAGS}</small>
          </legend>
          {tags == null ? (
            <p className="publish-muted" role="status">{t('explore_tags_loading')}</p>
          ) : tags.length === 0 ? (
            <div className="publish-inline-error"><p>{t('publish_tags_error')}</p></div>
          ) : (
            <>
              <p className="publish-muted">{t(full ? 'publish_tags_full' : 'publish_tags_hint', { max: MAX_BUILD_TAGS })}</p>
              {CATEGORIES.map(cat => (
                <div key={cat} className="publish-tag-group">
                  <p className="publish-tag-category">{t(`tag_category_${cat}`)}</p>
                  <div>
                    {tags.filter(tag => tag.category === cat).map(tag => {
                      const on = tagIds.includes(tag.id)
                      return (
                        <button type="button" key={tag.id} aria-pressed={on} disabled={!on && full}
                          onClick={() => setTagIds(on ? tagIds.filter(x => x !== tag.id) : [...tagIds, tag.id])}>
                          {on && <Check size={13} strokeWidth={2.6} aria-hidden="true" />}
                          {t(`tag_${tag.name}`)}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </>
          )}
        </fieldset>
        {/* In the sticky footer, so the reason a submit failed shows where you pressed it. */}
        <div className="publish-actions has-status">
          {error && (
            <div className="publish-error" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              <p>{t(error === 'limit' ? 'publish_limit_reached' : 'publish_error')}</p>
              {error === 'limit' && (
                <button type="button" onClick={() => { close(); navigate(`/${langPath}my-builds`) }}>
                  {t('publish_go_library')}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          <div>
            <QuotaLine id={`${id}-quota`} quota={quota} copy={isEditing && saveMode === 'copy'} onLeave={close} />
            <button type="button" disabled={busy} onClick={cancel}>{t('report_cancel')}</button>
            <button type="submit" className="site-primary" disabled={busy || waiting || newBlocked}
              aria-describedby={newBlocked ? `${id}-quota` : undefined}>
              <Send size={16} aria-hidden="true" />
              {busy
                ? t(isUpdate ? 'publish_updating' : 'publish_publishing')
                : t(isUpdate ? 'publish_submit_update' : isEditing ? 'growth_publish_submit_copy' : 'publish_submit')}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
