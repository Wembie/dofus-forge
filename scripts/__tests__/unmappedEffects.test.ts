import { describe, it, expect } from 'vitest'
import { unmappedEffectStats, unmappedSetEffectStats, KNOWN_CAP_STATS } from '../lib/unmappedEffects.ts'

describe('unmappedEffectStats', () => {
  it('flags a stat the engine does not recognize', () => {
    const items = [{ effects: [{ stat: 'Totally New Stat' }] }]
    expect(unmappedEffectStats(items)).toEqual(['Totally New Stat'])
  })

  it('does not flag a known stat or an ignored stat', () => {
    const items = [{ effects: [{ stat: 'Vitality' }, { stat: 'Prospecting' }] }]
    expect(unmappedEffectStats(items)).toEqual([])
  })

  it('does not flag the 3.8 cap stats, same as the real caller which always excludes KNOWN_CAP_STATS', () => {
    const items = [{ effects: [{ stat: 'AP Max.' }, { stat: 'MP Max.' }] }]
    expect(unmappedEffectStats(items, KNOWN_CAP_STATS)).toEqual([])
    // Without that exclusion they are NOT recognized on their own — this is what the
    // real script (scripts/check-unmapped-effects.ts) relies on passing explicitly.
    expect(unmappedEffectStats(items)).toEqual(['AP Max.', 'MP Max.'])
  })

  it('does not flag a stat the caller explicitly excludes', () => {
    const items = [{ effects: [{ stat: 'Known Beta Stat' }] }]
    expect(unmappedEffectStats(items, new Set(['Known Beta Stat']))).toEqual([])
  })

  it('dedupes repeats across multiple items', () => {
    const items = [{ effects: [{ stat: 'New Stat' }] }, { effects: [{ stat: 'New Stat' }] }]
    expect(unmappedEffectStats(items)).toEqual(['New Stat'])
  })

  it('does not flag a weapon attack-range effect identified by effect_id', () => {
    const items = [{ slot: 'weapon', effects: [{ stat: 'Water steal', effect_id: 203 }, { stat: 'Neutral heals', effect_id: 278 }] }]
    expect(unmappedEffectStats(items)).toEqual([])
  })

  it('does not flag a weapon attack-range effect name with no effect_id (legacy fallback)', () => {
    const items = [{ slot: 'weapon', effects: [{ stat: 'Water steal' }] }]
    expect(unmappedEffectStats(items)).toEqual([])
  })

  it('still flags the same stat name on a non-weapon item', () => {
    const items = [{ slot: 'hat', effects: [{ stat: 'Water steal', effect_id: 203 }] }]
    expect(unmappedEffectStats(items)).toEqual(['Water steal'])
  })
})

describe('unmappedSetEffectStats', () => {
  it('flags an unmapped stat inside a set bonus tier', () => {
    const sets = [{ bonuses: { 2: [{ stat: 'New Set Stat' }], 3: [{ stat: 'Vitality' }] } }]
    expect(unmappedSetEffectStats(sets)).toEqual(['New Set Stat'])
  })
})

describe('KNOWN_CAP_STATS', () => {
  it('contains exactly the four 3.8 hard-cap effect names', () => {
    expect(KNOWN_CAP_STATS).toEqual(new Set(['AP Max.', 'MP Max.', 'Range Max.', 'Summons Max.']))
  })
})
