import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { ArrowRight, Award, Check, Hammer, Link2, Pin, PinOff } from 'lucide-react'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { langPathPrefix, langPathRootSegment } from '@/i18n/langPath.ts'
import { statIconUrl } from '@/features/equipment/statDisplay.ts'
import { copyText } from '@/features/share/buildLink.ts'
import { encodeSnapshot } from '@/features/share/codec.ts'
import { fetchBuildById } from '@/features/builds/api.ts'
import { BuildEquipmentPreview } from '@/features/builds/BuildEquipmentPreview.tsx'
import { BuildActivity } from '@/features/builds/BuildActivity.tsx'
import { snapshotStats } from '@/features/builds/snapshotStats.ts'
import { buildTags, MAX_BUILD_TAGS, type BuildRow } from '@/features/builds/publicBuilds.ts'
import { streamerLinkUrl } from './streamerLink.ts'
import './pinnedBuild.css'

type StatKey = 'maxHp' | 'ap' | 'mp' | 'range' | 'critChance' | 'summons' | 'strength' | 'intelligence' | 'chance' | 'agility' | 'wisdom' | 'power'
  | 'neutralResPercent' | 'earthResPercent' | 'fireResPercent' | 'waterResPercent' | 'airResPercent'

const MAIN: [StatKey, string, string][] = [
  ['maxHp', 'badge_hp', 'vitality'], ['ap', 'stat_ap', 'ap'], ['mp', 'stat_mp', 'mp'],
  ['range', 'stat_range', 'range'], ['critChance', 'stat_crit_chance', 'crit'], ['summons', 'stat_summons', 'summons'],
]
const CHARACTERISTICS: [StatKey, string, string][] = [
  ['strength', 'stat_strength', 'strength'], ['intelligence', 'stat_intelligence', 'intelligence'], ['chance', 'stat_chance', 'chance'],
  ['agility', 'stat_agility', 'agility'], ['wisdom', 'stat_wisdom', 'wisdom'], ['power', 'stat_power', 'power'],
]
const RESISTANCES: [StatKey, string, string][] = [
  ['neutralResPercent', 'stat_neutral_res', 'neutral_resistance'], ['earthResPercent', 'stat_earth_res', 'earth_resistance'],
  ['fireResPercent', 'stat_fire_res', 'fire_resistance'], ['waterResPercent', 'stat_water_res', 'water_resistance'],
  ['airResPercent', 'stat_air_res', 'air_resistance'],
]

/**
 * A profile's pinned build, featured above the tabs: the equipment on one
 * side and, on the other, its stats, activity, "Open build" and the streamer
 * link (/u/<name>/stuff). The owner can unpin it here.
 */
export function PinnedBuildFeature({ build, username, isOwner, onUnpinned }: {
  build: BuildRow
  username: string
  isOwner: boolean
  onUnpinned: () => void
}) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const equipment = useDataStore(s => s.equipment)
  const sets = useDataStore(s => s.sets)
  const updateProfile = useAuthStore(s => s.updateProfile)
  const navigate = useNavigate()
  const [opening, setOpening] = useState(false)
  const classLabel = useClassName(build.class_slug)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const prefix = langPathPrefix(i18n.language)
  const href = `/${prefix}build/${build.id}`
  const stats = useMemo(() => snapshotStats(build.snapshot, equipment, sets), [build.snapshot, equipment, sets])
  const tags = buildTags(build).slice(0, MAX_BUILD_TAGS)
  const number = new Intl.NumberFormat(i18n.language === 'es' ? 'es-CO' : i18n.language)
  const toast = useToastStore.getState().addToast
  const link = streamerLinkUrl(username, i18n.language)

  async function copyLink() {
    if (await copyText(link)) {
      setCopied(true)
      toast(t('pin_stream_copied'))
      window.setTimeout(() => setCopied(false), 2000)
    } else {
      toast(t('build_share_copy_error'), '!')
    }
  }

  // Like the build page's "Open in my workshop": the full snapshot (a card
  // carries only what its preview and stats need), the owner's edit link or a
  // remix of someone else's public build.
  async function openInPlanner() {
    setOpening(true)
    const { data } = await fetchBuildById(build.id)
    setOpening(false)
    if (!data) { toast(t('pin_error'), '!'); return }
    const encoded = encodeSnapshot({ ...data.snapshot, n: data.name || undefined })
    const link = isOwner ? `&edit=${data.id}` : data.visibility === 'public' ? `&fork=${data.id}` : ''
    navigate(`/${langPathRootSegment(i18n.language.slice(0, 2))}?b=${encoded}${link}`)
  }

  async function unpin() {
    setBusy(true)
    const { error } = await updateProfile({ pinned_build_id: null })
    setBusy(false)
    if (error) { toast(t('pin_error'), '!'); return }
    toast(t('pin_removed'))
    onUnpinned()
  }

  const group = (title: string, rows: [StatKey, string, string][], suffix = '') => stats && (
    <div className="pinned-feature-group">
      <h3>{title}</h3>
      <dl>
        {rows.map(([key, label, icon]) => (
          <div key={key}>
            <dt><img src={statIconUrl(icon)} alt="" width={16} height={16} />{t(label)}</dt>
            <dd>{number.format(stats[key])}{suffix}</dd>
          </div>
        ))}
      </dl>
    </div>
  )

  return (
    <section className="pinned-feature" aria-labelledby={titleId}>
      <div className="pinned-feature-side">
        <Link className="pinned-feature-preview" to={href} tabIndex={-1} aria-hidden="true">
          <BuildEquipmentPreview snapshot={build.snapshot} equipment={equipment} classSlug={build.class_slug} gender={build.gender} deferStill />
        </Link>
        <BuildActivity activity={build} />
      </div>
      <div className="pinned-feature-head">
        <p className="pinned-feature-kicker"><Pin size={13} aria-hidden="true" />{t('profile_pinned_title')}</p>
        <h2 id={titleId} className="pinned-feature-title"><Link to={href}>{build.name}</Link></h2>
        <p className="pinned-feature-meta">
          <span>{classLabel}</span>
          <span className="build-level">{t('level_short', { level: build.level })}</span>
          {build.language && (
            <span className="build-language" title={t(`build_lang_badge_${build.language}`)}>
              <span aria-hidden="true">{build.language.toUpperCase()}</span>
              <span className="sr-only">{t(`build_lang_badge_${build.language}`)}</span>
            </span>
          )}
          {build.is_featured && <span className="explore-featured"><Award size={14} aria-hidden="true" />{t('build_featured')}</span>}
        </p>
        {tags.length > 0 && (
          <ul className="pinned-feature-tags" aria-label={t('publish_tags_label')}>
            {tags.map(tag => <li key={tag.id}>{t(`tag_${tag.name}`)}</li>)}
          </ul>
        )}
      </div>
      <div className="pinned-feature-body">
        <div className="pinned-feature-stats">
          {group(t('pinned_stats_main'), MAIN)}
          {group(t('pinned_stats_characteristics'), CHARACTERISTICS)}
          {group(t('pinned_stats_resistances'), RESISTANCES, '%')}
        </div>
        <div className="pinned-feature-actions">
          <Link className="site-primary" to={href}>{t('pinned_open')}<ArrowRight size={16} aria-hidden="true" /></Link>
          <button type="button" className="pinned-feature-btn" onClick={() => void openInPlanner()} disabled={opening}>
            <Hammer size={16} aria-hidden="true" />{t('build_load')}
          </button>
        </div>
        <div className="pinned-feature-more">
          <button type="button" onClick={() => void copyLink()}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Link2 size={16} aria-hidden="true" />}
            {t(copied ? 'pin_stream_copied_short' : isOwner ? 'pin_stream_copy' : 'pinned_copy_link')}
          </button>
          {isOwner && (
            <button type="button" onClick={() => void unpin()} disabled={busy}>
              <PinOff size={16} aria-hidden="true" />{t('pin_unpin')}
            </button>
          )}
        </div>
        {isOwner && <p className="pinned-feature-hint">{t('pin_stream_hint')}</p>}
      </div>
    </section>
  )
}

/** Holds the feature's place while the pinned build loads, so the tabs below do not move. */
export function PinnedBuildPlaceholder() {
  return <div className="pinned-feature is-loading" aria-hidden="true" />
}
