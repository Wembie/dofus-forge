import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RuneModal as StandardRuneModal, WeaponTransformControls } from '../../src/features/equipment/RuneModal.tsx'
import type { AppItem } from '../../src/data/loaders.ts'
import type { SlotId } from '../../src/store/buildStore.ts'
import { FORGEABLE_SLOTS } from '../../src/features/equipment/transcendence.ts'
import { canTransformWeapon } from '../../src/features/equipment/runeRules.ts'
import { useDracorunes } from './buildStore.ts'
import { DracorunePanel, type RuneDescription } from './DracorunePanel.tsx'

export function RuneModal(props: { slotId: SlotId; item: AppItem; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const applied = useDracorunes(s => s.applied[props.slotId])
  const forgeable = FORGEABLE_SLOTS.has(props.slotId)
  const lang = i18n.language.slice(0, 2)
  const [loaded, setLoaded] = useState<{ lang: string; descriptions: RuneDescription[] } | null>(null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!forgeable) return
    const controller = new AbortController()
    setError(false)
    fetch('/data/' + lang + '/dracorunes.json', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('beta_sync_needed')
      const descriptions = await response.json() as RuneDescription[]
      if (!controller.signal.aborted) setLoaded({ lang, descriptions })
    }).catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [forgeable, lang, retry])
  const ready = loaded?.lang === lang
  return <StandardRuneModal {...props} extraTab={forgeable ? {
    label: t('beta_tab_dracorunes'),
    locked: applied?.itemId === props.item.ankama_id,
    content: ready ? <>
      <DracorunePanel slotId={props.slotId} descriptions={loaded.descriptions} />
      {props.slotId === 'weapon' && canTransformWeapon(props.item) && <div className="beta-draco-weapon"><p>{t('beta_draco_weapon_exception')}</p><WeaponTransformControls slotId={props.slotId} item={props.item} /></div>}
    </> : <p role={error ? 'alert' : 'status'}>{t(error ? 'beta_load_failed' : 'loading_data')}{error && <button type="button" onClick={() => setRetry(value => value + 1)}>{t('beta_retry')}</button>}</p>,
  } : undefined} />
}
