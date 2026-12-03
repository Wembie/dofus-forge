// Gate for game-mechanic code merged ahead of Dofus 3.8's official release
// (see docs/ROADMAP.md and the merge plan it links). Compares only
// major.minor so a 3.8.x.x patch/build bump never re-closes the gate.
import { DOFUS_GAME_VERSION } from './gameVersion.ts'
import { GAME_CLASSES_VERSION } from './classes.generated.ts'
import { PASSIVE_DATA_VERSION } from './passives.generated.ts'

export type DofusVersion = { major: number; minor: number; patch: number; build: number }

export function parseDofusVersion(raw: string): DofusVersion {
  const [major, minor, patch, build] = raw.split('.').map(Number)
  return { major: major || 0, minor: minor || 0, patch: patch || 0, build: build || 0 }
}

export function atLeast(raw: string, major: number, minor: number): boolean {
  const v = parseDofusVersion(raw)
  return v.major > major || (v.major === major && v.minor >= minor)
}

export const DRACOFORGE_GATE_VERSION = { major: 3, minor: 8 } as const

/** Caps, primordial sets, Dracorunas: gated on the equipment/sets catalog version. */
export function dracoforgeGateOpen(gameVersion: string = DOFUS_GAME_VERSION): boolean {
  return atLeast(gameVersion, DRACOFORGE_GATE_VERSION.major, DRACOFORGE_GATE_VERSION.minor)
}

/** Primordial Dofus passive bonus: also requires passives.generated.ts to have caught up. */
export function primordialPassiveGateOpen(
  gameVersion: string = DOFUS_GAME_VERSION,
  passiveVersion: string = PASSIVE_DATA_VERSION.gameVersion,
): boolean {
  return dracoforgeGateOpen(gameVersion) && atLeast(passiveVersion, DRACOFORGE_GATE_VERSION.major, DRACOFORGE_GATE_VERSION.minor)
}

/** Bellaphone/Belíade: gated on the class catalog version (where its spell list lives). */
export function bellaphoneGateOpen(classVersion: string = GAME_CLASSES_VERSION.gameVersion): boolean {
  return atLeast(classVersion, DRACOFORGE_GATE_VERSION.major, DRACOFORGE_GATE_VERSION.minor)
}
