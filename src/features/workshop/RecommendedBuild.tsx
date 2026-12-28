import { lazy, Suspense, useState } from 'react'
import { useBuildStore } from '@/store/buildStore.ts'
import { useNoticeOn } from '@/lib/noticeSettings.ts'

const RecommendedBuildOffer = lazy(() => import('./RecommendedBuildOffer.tsx').then(m => ({ default: m.RecommendedBuildOffer })))

// Hidden for the rest of the visit once the player closes it.
let dismissed = false

/** Gate for "Start from a recommended build": the offer (and the Forge's
 * class-gear.json) only load once a class is picked and the grid is empty. */
export function RecommendedBuild() {
  const show = useBuildStore(s => s.selectedClass !== null && !Object.values(s.equipped).some(id => id != null))
  const on = useNoticeOn('recommended')
  const [hidden, setHidden] = useState(dismissed)
  if (!show || hidden || !on) return null
  return (
    <Suspense fallback={null}>
      <RecommendedBuildOffer onDismiss={() => { dismissed = true; setHidden(true) }} />
    </Suspense>
  )
}
