import { useTranslation } from 'react-i18next'
import { RuneModal as StandardRuneModal } from '../../src/features/equipment/RuneModal.tsx'
import type { AppItem } from '../../src/data/loaders.ts'
import type { SlotId } from '../../src/store/buildStore.ts'
import { Modal } from '../../src/ui/index.ts'
import { applyDracorune, useBuildStore, useDracorunes } from './buildStore.ts'
import { canTransformWeapon, DEFAULT_TRANSFORM_RATIO, TRANSFORM_ELEMENTS, TRANSFORM_RATIOS } from '../../src/features/equipment/runeRules.ts'

export function RuneModal(props: { slotId: SlotId; item: AppItem; onClose: () => void }) {
  const { t } = useTranslation()
  const applied = useDracorunes(s => s.applied[props.slotId])
  const transform = useBuildStore(s => s.weaponTransforms[props.slotId])
  const setTransform = useBuildStore(s => s.setWeaponTransform)
  if (applied?.itemId !== props.item.ankama_id) return <StandardRuneModal {...props} />
  return <Modal open onClose={props.onClose} title={t('beta_dracorunes')}>
    <p>{t('beta_draco_locked')}</p>
    {canTransformWeapon(props.item) && <fieldset className="beta-draco-weapon">
      <legend>{t('runes_transform')}</legend><p>{t('beta_draco_weapon_exception')}</p>
      <label>{t('beta_to')}<select value={transform?.element ?? ''} onChange={e => setTransform(props.slotId, e.target.value ? { element: e.target.value as typeof TRANSFORM_ELEMENTS[number], ratio: transform?.ratio ?? DEFAULT_TRANSFORM_RATIO } : null)}><option value="">{t('weapon_transform_clear')}</option>{TRANSFORM_ELEMENTS.map(el => <option key={el} value={el}>{t('elem_' + el)}</option>)}</select></label>
      {transform && <label>{t('runes_ratio')}<select value={transform.ratio} onChange={e => setTransform(props.slotId, { ...transform, ratio: Number(e.target.value) as typeof TRANSFORM_RATIOS[number] })}>{TRANSFORM_RATIOS.map(ratio => <option key={ratio} value={ratio}>{ratio} %</option>)}</select></label>}
    </fieldset>}
    <button className="site-primary" onClick={() => applyDracorune(props.slotId, null)}>{t('beta_draco_remove')}</button>
  </Modal>
}
