import { useTranslation } from 'react-i18next'
import type { ComponentProps } from 'react'
import { PassivesPanel as StandardPassivesPanel } from '../../src/features/passives/PassivesPanel.tsx'
import { useBuildStore } from './buildStore.ts'
import { grantedDofusIds, primordialPassiveItems } from './primordial.ts'

export * from '../../src/features/passives/PassivesPanel.tsx'

export function PassivesPanel(props: ComponentProps<typeof StandardPassivesPanel>) {
  const { t } = useTranslation()
  const equipment = useBuildStore(s => s._equipment)
  const sets = useBuildStore(s => s._sets)
  const grants = grantedDofusIds(props.items.map(item => item.ankama_id), sets)
  return <>{grants.length > 0 && <p className="beta-notice">{t('beta_primordial_passives', { names: equipment.filter(item => grants.includes(item.ankama_id)).map(item => item.name).join(', ') })}</p>}<StandardPassivesPanel {...props} items={primordialPassiveItems(props.items, equipment, sets)} /></>
}
