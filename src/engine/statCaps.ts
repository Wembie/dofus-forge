import type { ItemEffect, StatCaps } from './types.ts'

export const DEFAULT_CAPS: StatCaps = { ap: 12, mp: 6, range: 6, summons: 6 }

/** Official Dofus 3.8 hard-cap effects (PA/PM/Alcance/Invocaciones Max.). */
export const CAP_KEYS = { 'AP Max.': 'ap', 'MP Max.': 'mp', 'Range Max.': 'range', 'Summons Max.': 'summons' } as const

/** Lowest cap found across the given effects (equipment + active set bonuses), never summed. */
export function effectCaps(effects: readonly ItemEffect[]): StatCaps {
  const caps: StatCaps = { ...DEFAULT_CAPS }
  for (const effect of effects) {
    const key = CAP_KEYS[effect.stat as keyof typeof CAP_KEYS]
    if (!key) continue
    const value = effect.max !== 0 && effect.max > effect.min ? effect.max : effect.min
    if (Number.isFinite(value) && value >= 0) caps[key] = Math.min(caps[key], value)
  }
  return caps
}
