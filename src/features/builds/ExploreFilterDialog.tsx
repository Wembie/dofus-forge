import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRight } from 'lucide-react'
import { Modal } from '@/ui'
import type { Tag } from './api.ts'
import { ClassChoice } from './ExploreClassChoice.tsx'
import { MAX_LEVEL, MIN_LEVEL, normalizeLevelRange } from './exploreReturn.ts'
import { BUILD_LANGUAGES, parseBuildLanguage } from './buildLanguage.ts'

const TAG_CATEGORIES = ['playstyle', 'element', 'general'] as const

export type ExploreDialogFilters = { classId: string; tag: string; minLevel: string; maxLevel: string; buildLang: string }

function clampLevelInput(value: string): number | null {
  if (value.trim() === '') return null
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return null
  return Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, n))
}

/** Class, level, build language and tag, chosen together and applied at once (phones read the list behind it). */
export default function ExploreFilterDialog({ filters, tags, onApply, onClose }: {
  filters: ExploreDialogFilters
  tags: Tag[] | null
  onApply: (next: ExploreDialogFilters) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [classId, setClassId] = useState(filters.classId)
  const [tag, setTag] = useState(filters.tag)
  const [minLevel, setMinLevel] = useState(filters.minLevel)
  const [maxLevel, setMaxLevel] = useState(filters.maxLevel)
  const [buildLang, setBuildLang] = useState(filters.buildLang)
  function apply() {
    const range = normalizeLevelRange(clampLevelInput(minLevel), clampLevelInput(maxLevel))
    onApply({ classId, tag, minLevel: range.min == null ? '' : String(range.min), maxLevel: range.max == null ? '' : String(range.max), buildLang })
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
          <div className="explore-select">
            <label htmlFor={`${id}-build-lang`}>{t('build_lang_filter_label')}</label>
            <select id={`${id}-build-lang`} value={buildLang} onChange={e => setBuildLang(parseBuildLanguage(e.target.value) ?? '')}>
              <option value="">{t('build_lang_any')}</option>
              {BUILD_LANGUAGES.map(code => <option key={code} value={code} lang={code}>{t(`build_lang_name_${code}`)}</option>)}
            </select>
          </div>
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
          <button type="button" onClick={() => { setClassId(''); setTag(''); setMinLevel(''); setMaxLevel(''); setBuildLang('') }}>{t('explore_clear_selection')}</button>
          <button type="submit" className="site-primary">{t('explore_apply')}<ArrowRight size={16} aria-hidden="true" /></button>
        </div>
      </form>
    </Modal>
  )
}
