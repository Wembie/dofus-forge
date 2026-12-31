import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Link } from 'react-router'
import { Star, Heart, User } from 'lucide-react'
import { STAT_META, fmtValue, statIconUrl } from '@/features/equipment/statDisplay.ts'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { useClassName } from '@/features/class-picker/useClassName.ts'
import { langPathPrefix } from '@/i18n/langPath.ts'
import type { GuideElement, SetLink, GuideBuild } from '@/data/setGuide.ts'
import { ELEMENT_ICON, ELEMENT_STAT_KEY, setPath } from './setGuideLinks.ts'
import './set-pages.css'

// Plain render helpers take `t`, so a list of hundreds of cards subscribes to
// i18n once per card instead of once per chip and stat line. The few fixed
// labels they repeat (stat and element names) are translated once per `t`.
const labelCache = new WeakMap<TFunction, Map<string, string>>()
function label(t: TFunction, key: string): string {
  const labels = labelCache.get(t) ?? new Map<string, string>()
  labelCache.set(t, labels)
  const text = labels.get(key) ?? t(key)
  if (text !== key) labels.set(key, text)
  return text
}

function elementChips(t: TFunction, elements: readonly GuideElement[], iconOnly: boolean) {
  if (elements.length === 0) return null
  return (
    <span className="sp-elements">
      {elements.map(el => (
        <span key={el} className="sp-element" data-element={el}>
          <img src={statIconUrl(ELEMENT_ICON[el])} alt={iconOnly ? label(t, ELEMENT_STAT_KEY[el]) : ''} width={13} height={13} loading="lazy" decoding="async" />
          {!iconOnly && label(t, ELEMENT_STAT_KEY[el])}
        </span>
      ))}
    </span>
  )
}

function statLine(t: TFunction, stat: string, min: number, max = 0, key?: string | number) {
  const meta = STAT_META[stat]
  return (
    <span key={key} className={'sp-stat' + (min < 0 || max < 0 ? ' is-negative' : '')}>
      {meta?.icon ? <img src={statIconUrl(meta.icon)} alt="" width={15} height={15} loading="lazy" decoding="async" /> : <i />}
      <b>{fmtValue(min, max, max < 0 ? t('range_sep_neg') : undefined)}</b>
      <span>{meta ? label(t, meta.tKey) : stat}</span>
    </span>
  )
}

/** Element chips; `iconOnly` keeps the name as the icon's alt text. */
export function ElementChips({ elements, iconOnly = false }: { elements: readonly GuideElement[]; size?: 'sm' | 'md'; iconOnly?: boolean }) {
  const { t } = useTranslation()
  return elementChips(t, elements, iconOnly)
}

/** One stat line: icon, signed value, label. */
export function StatLine({ stat, min, max = 0 }: { stat: string; min: number; max?: number }) {
  const { t } = useTranslation()
  return statLine(t, stat, min, max)
}

function ClassName({ id }: { id: string }) {
  return <>{useClassName(id)}</>
}

/** A set in a list: its first piece, level, pieces, elements, class, and what the full set adds. */
export const SetCard = memo(function SetCard({ set }: { set: SetLink; index?: number }) {
  const { t, i18n } = useTranslation()
  return (
    <article className="sp-card" data-element={set.elements.length === 1 ? set.elements[0] : undefined}>
      {set.icon && (
        <span className="sp-card-icon" aria-hidden="true">
          <img src={set.icon} alt="" width={48} height={48} loading="lazy" decoding="async" />
        </span>
      )}
      <h3><Link to={setPath(i18n.language, set.slug)}>{set.name}</Link></h3>
      <p className="sp-card-meta">
        <span>{t('sets_card_level', { level: set.level })}</span>
        <span>{t('sets_card_pieces', { count: set.pieces })}</span>
        {elementChips(t, set.elements, true)}
        {set.classId && <span className="sp-class"><ClassName id={set.classId} /></span>}
      </p>
      {set.top && set.top.length > 0 && (
        <p className="sp-card-totals">
          <small>{label(t, 'sets_full_set')}</small>
          {set.top.map(s => statLine(t, s.stat, s.value, 0, s.stat))}
        </p>
      )}
    </article>
  )
})

/** A community build in a guide page: no gear icons, so the page never needs the item catalog. */
export function GuideBuildCard({ build }: { build: GuideBuild }) {
  const { t, i18n } = useTranslation()
  const prefix = langPathPrefix(i18n.language)
  const classInfo = CLASS_DATA.find(c => c.id === build.classSlug)
  const portrait = classInfo ? (build.gender === 'female' ? classInfo.imageFUrl : classInfo.imageUrl) : undefined
  return (
    <li>
      <Link to={`/${prefix}build/${build.id}`}>
        {portrait && <img src={portrait} alt="" width={40} height={40} loading="lazy" decoding="async" />}
        <span>
          <b>{build.name}</b>
          <small>
            <span>{t('sets_card_level', { level: build.level })}</span>
            {build.author && <span><User size={12} aria-hidden="true" />{build.author}</span>}
            {build.rating > 0 && <span className="is-rating"><Star size={12} aria-hidden="true" />{build.rating.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>}
            {build.likes > 0 && <span><Heart size={12} aria-hidden="true" />{build.likes}</span>}
            <ElementChips elements={build.elements} iconOnly />
          </small>
        </span>
      </Link>
    </li>
  )
}

/** The room `count` build cards take while they load. */
export function GuideBuildsLoading({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => (
    <li key={i} aria-hidden="true"><a><span><b>&nbsp;</b><small>&nbsp;</small></span></a></li>
  ))
}

/** Section heading shared by the guide pages. */
export function GuideHeading({ title, note, id }: { title: string; note?: string; id?: string }) {
  return (
    <div id={id} className="sp-section-head">
      <h2>{title}</h2>
      {note && <p>{note}</p>}
    </div>
  )
}
