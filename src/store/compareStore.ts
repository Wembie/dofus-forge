import { create } from 'zustand'
import { isDofusClass } from '@/engine/types.ts'
import { ALL_SLOTS, type BuildSnapshot, type SlotId } from '@/store/buildStore.ts'
import { snapshotStats } from '@/features/builds/snapshotStats.ts'
import { sanitizeSnapshot } from '@/engine/snapshot.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import type { StatBlock } from '@/engine/types.ts'

// Same numbers as the build's own page and card, Dracorunes included.
function snapshotToStats(snap: BuildSnapshot, equipment: AppItem[], sets: AppSet[]): StatBlock | null {
  if (!isDofusClass(snap.c)) return null
  return snapshotStats({ ...snap, l: Math.max(1, Math.min(200, snap.l)) }, equipment, sets)
}

interface CompareState {
  active:    boolean
  nameB:     string
  snapshotB: BuildSnapshot | null
  statsB:    StatBlock | null
  equippedB: Partial<Record<SlotId, number>>
  classB:    string
  levelB:    number
  genderB:   string

  toggle:       () => void
  loadBuild:    (snap: BuildSnapshot, name: string, equipment: AppItem[], sets: AppSet[]) => void
  clearB:       () => void
  refreshStats: (equipment: AppItem[], sets: AppSet[]) => void
}

export const useCompareStore = create<CompareState>((set, get) => ({
  active:    false,
  nameB:     '',
  snapshotB: null,
  statsB:    null,
  equippedB: {},
  classB:    '',
  levelB:    1,
  genderB:   'male',

  toggle: () => set(s => ({ active: !s.active })),

  loadBuild: (input, name, equipment, sets) => {
    const snap = sanitizeSnapshot(input)
    if (!snap) return
    const statsB    = snapshotToStats(snap, equipment, sets)
    const equippedB = Object.fromEntries(
      ALL_SLOTS.map((slot, i) => [slot, snap.e[i] ?? undefined]).filter(([, v]) => v != null)
    ) as Partial<Record<SlotId, number>>
    set({ snapshotB: snap, nameB: name, statsB, equippedB, classB: snap.c, levelB: snap.l, genderB: snap.g === 'f' ? 'female' : 'male', active: true })
  },

  clearB: () => set({ snapshotB: null, nameB: '', statsB: null, equippedB: {}, classB: '', levelB: 1, genderB: 'male' }),

  refreshStats: (equipment, sets) => {
    const { snapshotB } = get()
    if (!snapshotB) return
    set({ statsB: snapshotToStats(snapshotB, equipment, sets) })
  },
}))
