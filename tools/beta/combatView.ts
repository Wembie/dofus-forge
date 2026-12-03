import { useHasPassives as useEquippedPassives } from '../../src/store/useCombatView.ts'
import { ITEM_PASSIVES } from '../../src/engine/passives.ts'
import { useBuildStore } from './buildStore.ts'
import { grantedDofusIds } from './primordial.ts'

export * from '../../src/store/useCombatView.ts'

export function useHasPassives(): boolean {
  const equipped = useEquippedPassives()
  const granted = useBuildStore(s => grantedDofusIds(Object.values(s.equipped), s._sets).some(id => ITEM_PASSIVES.has(id)))
  return equipped || granted
}
