import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Hammer, X } from 'lucide-react'
import { useBuildStore } from '@/store/buildStore.ts'
import { useHistoryStore } from '@/store/historyStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { CLASS_DATA } from '@/features/class-picker/classData.ts'
import { statIconUrl } from '@/features/equipment/statDisplay.ts'
import { ELEMENT_ICON, ELEMENT_STAT_KEY } from '@/features/set-guide/setGuideLinks.ts'
import { gearBracket, gearElements, gearLevels, type GearData, type GearElement } from '@/features/class-guide/gear.ts'
import { loadClassGear, loadRecommendedBuild, PVP } from './recommendedBuild.ts'
import './recommended-build.css'

/** "Start from a recommended build": on an empty grid, one tap loads the
 * build the Forge computed for the class's element and the planner's level. */
export function RecommendedBuildOffer({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const classId = useBuildStore(s => s.selectedClass)
  const plannerLevel = useBuildStore(s => s.level)
  const ready = useBuildStore(s => s._equipment.length > 0)
  const [data, setData] = useState<GearData | null>(null)
  const [failed, setFailed] = useState(false)
  const [picked, setPicked] = useState<GearElement | null>(null)
  const [pickedLevel, setPickedLevel] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    loadClassGear().then(d => { if (live) setData(d) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [])

  const elements = useMemo(() => (data ? gearElements(data.builds) : []), [data])
  const own = CLASS_DATA.find(c => c.id === classId)?.element
  const element = picked ?? elements.find(e => e === own) ?? elements[0]
  const levels = data && element ? gearLevels(data.builds, element) : []
  const pvp = data && element ? data.builds.find(b => b.element === element && b.pvp) : undefined
  const hasPvp = pvp != null
  const choice = pickedLevel && (pickedLevel === PVP ? hasPvp : levels.includes(Number(pickedLevel)))
    ? pickedLevel
    : String(gearBracket(levels, plannerLevel) ?? '')

  if (failed || !classId || (data && elements.length === 0)) return null

  const load = () => {
    if (!data || !element) return
    const build = loadRecommendedBuild(data, element, choice)
    if (!build) return
    useToastStore.getState().addToast(
      t('recbuild_loaded', { stat: t(ELEMENT_STAT_KEY[element]), level: build.level }),
      '✓',
      { action: { label: t('undo'), onRun: () => useHistoryStore.getState().undo() } },
    )
  }

  return (
    <section className="recbuild" aria-labelledby={`${id}-title`}>
      <Hammer size={16} aria-hidden="true" className="recbuild-icon" />
      <div className="recbuild-body">
        <p className="recbuild-head">
          <strong id={`${id}-title`}>{t('recbuild_title')}</strong>
          <span>{data ? t('recbuild_source', { version: data.gameVersion }) : t('recbuild_source_short')}</span>
        </p>
        <div className="recbuild-controls">
          <fieldset className="recbuild-elements" disabled={!data}>
            <legend className="sr-only">{t('class_guide_gear_pick')}</legend>
            {(data ? elements : (['earth', 'fire', 'water', 'air'] as GearElement[])).map(el => (
              <label key={el} className="recbuild-element" data-element={el}>
                <input
                  type="radio"
                  name={`${id}-element`}
                  value={el}
                  checked={el === element}
                  onChange={() => setPicked(el)}
                  className="sr-only"
                />
                <img src={statIconUrl(ELEMENT_ICON[el])} alt="" width={16} height={16} />
                <span>{t(ELEMENT_STAT_KEY[el])}</span>
              </label>
            ))}
          </fieldset>
          <label className="recbuild-level">
            <span className="sr-only">{t('level')}</span>
            <select value={choice} onChange={e => setPickedLevel(e.target.value)} disabled={!data}>
              {levels.map(l => <option key={l} value={String(l)}>{t('class_guide_gear_level', { level: l })}</option>)}
              {pvp && <option value={PVP}>{t('class_guide_gear_pvp', { level: pvp.level })}</option>}
            </select>
          </label>
          <button type="button" className="recbuild-load" onClick={load} disabled={!data || !ready || !choice}>
            {t('recbuild_load')}
          </button>
        </div>
      </div>
      <button type="button" className="recbuild-dismiss" onClick={onDismiss} aria-label={t('recbuild_dismiss')} title={t('recbuild_dismiss')}>
        <X size={16} aria-hidden="true" />
      </button>
    </section>
  )
}
