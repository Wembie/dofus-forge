import { useBuildStore } from '@/store/buildStore.ts'
import { useHistoryStore } from '@/store/historyStore.ts'
import { gearSnapshot, type GearData, type GearElement } from '@/features/class-guide/gear.ts'

export const PVP = 'pvp'

let gearRequest: Promise<GearData> | null = null
/** The Forge's builds for every element and level (public/data/class-gear.json), fetched once. */
export function loadClassGear(): Promise<GearData> {
  gearRequest ??= fetch(`${import.meta.env.BASE_URL}data/class-gear.json?v=${__DATA_REV__}`).then(res => {
    if (!res.ok) throw new Error(`class-gear.json: ${res.status}`)
    return res.json() as Promise<GearData>
  }).catch((err: unknown) => {
    gearRequest = null
    throw err
  })
  return gearRequest
}

/** Test hook: forget the fetched builds. */
export function resetClassGear() {
  gearRequest = null
}

/** Loads one of the Forge's builds into the planner as a single undo step,
 * keeping the player's class, level (when higher), name and gender. */
export function loadRecommendedBuild(data: GearData, element: GearElement, choice: string) {
  const build = choice === PVP
    ? data.builds.find(b => b.element === element && b.pvp)
    : data.builds.find(b => b.element === element && !b.pvp && b.level === Number(choice))
  const state = useBuildStore.getState()
  if (!build || !state.selectedClass) return null
  const history = useHistoryStore.getState()
  // The empty build is what undo goes back to.
  if (history.past.length === 0) history.push(state)
  const snap = gearSnapshot(build, state.selectedClass)
  snap.l = Math.max(state.level, build.level)
  if (state.buildName) snap.n = state.buildName
  if (state.gender === 'female') snap.g = 'f'
  const { linkedBuildId, forkOf } = state
  state.applySnapshot(snap)
  const after = useBuildStore.getState()
  if (linkedBuildId) after.setLinkedBuildId(linkedBuildId)
  else if (forkOf) after.setForkOf(forkOf)
  return build
}
