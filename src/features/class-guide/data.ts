/** Shape of public/data/{lang}/class-guide.json, written by scripts/fetch-class-guide.ts. */
export type ClassGuideRole = { id: number; name: string; description: string }
export type ClassGuideClass = {
  /** The game's one-line title for the class ("Protector"). */
  title: string
  /** How the class plays; may hold <b>…</b>, nothing else. */
  gameplay: string
  description: string
  /** 1 (simple) to 5 (complex), as on the character creation screen. */
  complexity: number
  /** Every role with its value (0 and up), highest first; `highlight` is the class's own text for its featured roles. */
  roles: { id: number; value: number; highlight?: string }[]
  /** [base spell id, variant spell id], in the game's order. */
  pairs: [number, number][]
  /** Spell id -> character level each grade unlocks at. */
  unlock: Record<number, number[]>
}
export type ClassGuideData = {
  schema: number
  gameVersion: string
  roles: ClassGuideRole[]
  classes: Record<string, ClassGuideClass>
}
