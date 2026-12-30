// Apart from the planner's store so the Forger's engine, its Worker and the
// bench (plain Node, no Vite) take the slots without it.
export type SlotId =
  | 'hat' | 'cape' | 'amulet' | 'ring1' | 'ring2'
  | 'belt' | 'boots' | 'weapon' | 'shield' | 'companion'
  | 'sidekick'
  | 'dofus1' | 'dofus2' | 'dofus3' | 'dofus4' | 'dofus5' | 'dofus6'

export const ALL_SLOTS: SlotId[] = [
  'hat', 'cape', 'amulet', 'ring1', 'ring2',
  'belt', 'boots', 'weapon', 'shield', 'companion',
  'sidekick',
  'dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6',
]
