import { lazy, Suspense, useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ArrowUpRight, Award, FolderPlus } from 'lucide-react'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { isSafeImageUrl, useAuthStore } from '@/store/authStore.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { statIconUrl } from '@/features/equipment/statDisplay.ts'
import { BuildEquipmentPreview } from './BuildEquipmentPreview.tsx'
import { BuildActivity } from './BuildActivity.tsx'
import { snapshotStats } from './snapshotStats.ts'
import { buildTags, MAX_BUILD_TAGS, type BuildRow } from './publicBuilds.ts'
import './buildCard.css'

const CollectionPicker = lazy(() => import('@/features/collections/Collections.tsx').then(m => ({ default: m.CollectionPicker })))

// The workshop's main stats, with production's names and icons.
const VITALS = [
  ['maxHp', 'badge_hp', 'vitality'], ['ap', 'badge_ap', 'ap'], ['mp', 'badge_mp', 'mp'],
  ['range', 'badge_range', 'range'], ['critChance', 'stat_crit_chance', 'crit'], ['summons', 'stat_summons', 'summons'],
] as const

/** A published build: who made it, the workshop in miniature, its tags, AP/MP/range,
 * a way to keep it in a collection and its activity. `onTag` makes the tags filters. */
export function BuildCard({ build, onTag, activeTag }: { build: BuildRow; onTag?: (name: string) => void; activeTag?: string | null }) {
  const { t, i18n } = useTranslation()
  // The catalog lands as one store update; read through useDeferredValue, every
  // card's stats are worked out in a concurrent render that React splits
  // between cards, instead of one long task for the whole page.
  const equipment  = useDeferredValue(useDataStore(s => s.equipment))
  const sets       = useDeferredValue(useDataStore(s => s.sets))
  const session    = useAuthStore(s => s.session)
  const classLabel = useClassName(build.class_slug)
  const prefix     = langPathPrefix(i18n.language)
  const [collect, setCollect] = useState(false)
  const stats = useMemo(() => snapshotStats(build.snapshot, equipment, sets), [build.snapshot, equipment, sets])
  // Always the username, never display_name: attribution is the nickname people know.
  const owner = build.profiles?.username ?? ''
  const avatar = build.profiles?.avatar_url
  // Every tag the author picked (publishing allows up to MAX_BUILD_TAGS); the row wraps.
  const tags = buildTags(build).slice(0, MAX_BUILD_TAGS)

  return (
    <article className="product-build explore-card" aria-label={build.name}>
      <h2 className="explore-card-title">
        <Link id={`card-${build.id}`} to={`/${prefix}build/${build.id}`}>{build.name}</Link>
      </h2>
      <div className="explore-card-author">
        <span className="explore-card-byline">
          {owner && (
            <Link to={`/${prefix}u/${owner}`} aria-label={t('lib_open_author', { name: owner })}>
              {isSafeImageUrl(avatar)
                ? <img src={avatar} alt="" width={20} height={20} loading="lazy" decoding="async" />
                : <span aria-hidden="true">{owner.slice(0, 1).toUpperCase()}</span>}
              {owner}
              <ArrowUpRight size={12} aria-hidden="true" />
            </Link>
          )}
          <span className="build-card-head">
            <span>{classLabel}</span>
            <span className="build-level">{t('level_short', { level: build.level })}</span>
            {/* Inline rather than BuildLanguageBadge: a shared module would be one more chunk on Explore's startup path. */}
            {build.language && (
              <span className="build-language" title={t(`build_lang_badge_${build.language}`)}>
                <span aria-hidden="true">{build.language.toUpperCase()}</span>
                <span className="sr-only">{t(`build_lang_badge_${build.language}`)}</span>
              </span>
            )}
          </span>
        </span>
        {build.is_featured && (
          <span className="explore-featured"><Award size={14} aria-hidden="true" />{t('build_featured')}</span>
        )}
      </div>
      {/* The title link above is the one keyboards and screen readers use; the preview is a larger mouse target. */}
      <Link className="build-card-open explore-card-open" to={`/${prefix}build/${build.id}`} tabIndex={-1} aria-hidden="true">
        <BuildEquipmentPreview snapshot={build.snapshot} equipment={equipment} classSlug={build.class_slug} gender={build.gender} />
      </Link>
      {tags.length > 0 && (
        <div className="explore-card-tags" role="group" aria-label={t('publish_tags_label')}>
          {tags.map(tag => onTag
            ? <button key={tag.id} type="button" onClick={() => onTag(tag.name)} aria-pressed={activeTag === tag.name}>{t(`tag_${tag.name}`)}</button>
            : <span key={tag.id}>{t(`tag_${tag.name}`)}</span>)}
        </div>
      )}
      <div className="build-card-bottom">
        {stats && (
          <ul className="build-vitals" aria-label={t('lib_vitals')}>
            {VITALS.map(([key, label, icon]) => (
              <li key={key}>
                <img src={statIconUrl(icon)} alt="" />
                <strong>{new Intl.NumberFormat(i18n.language === 'es' ? 'es-CO' : i18n.language).format(stats[key])}</strong>
                <span>{t(label)}</span>
              </li>
            ))}
          </ul>
        )}
        {session && (
          <button type="button" className="explore-save" onClick={() => setCollect(true)} aria-label={t('lib_save_named', { name: build.name })}>
            <FolderPlus size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      <BuildActivity activity={build} />
      {session && collect && (
        <Suspense fallback={null}>
          <CollectionPicker open onClose={() => setCollect(false)} userId={session.user.id} buildId={build.id} />
        </Suspense>
      )}
    </article>
  )
}
