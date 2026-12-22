// What changed in each class's spells since the previous patch:
// public/data/class-patch.json, written by scripts/class-patch.ts.

/** A spell at its last grade, as compared between patches. */
export type SpellSig = {
  ap: number
  range: [number, number]
  perTurn: number
  crit: number
  /** `kind:element:min-max` of each hit, sorted. */
  hits: string[]
  grades: number
}

export type ClassPatch = {
  schema: number
  /** The patch the changes belong to, e.g. "3.8". */
  patch: string
  /** Game data compared: the previous patch's last version, and the current one. */
  from: string
  to: string
  classes: Record<string, {
    /** The class did not exist in the previous patch. */
    isNew: boolean
    changed: { id: number; before: SpellSig; after: SpellSig }[]
    added: number[]
    removed: number[]
  }>
  /** The previous patch's spells, kept so a hotfix adds to the patch's changes. */
  base: Record<string, Record<number, SpellSig>>
}
