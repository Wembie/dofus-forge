import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AppSpell, ClassSpells } from '@/data/spellLoaders.ts'
import { NO_STATS } from '../forgeDamage.ts'
import { parseBuffGrants, parseBuffLine } from '../buffText.ts'
import { spellGrants } from '../classBuffs.ts'
import { bestRotations, rotationSpells } from '../rotation.ts'
import { comboDamage, type ComboSpell } from '../comboSim.ts'
import SPELL_GRANTS from '@/data/spellGrants.json'
import { buildSpellGrants } from '../../../../scripts/build-spell-grants.ts'

const load = (lang: string, slug: string) =>
  (JSON.parse(readFileSync(join(process.cwd(), 'public/data', lang, 'spells', `${slug}.json`), 'utf8')) as ClassSpells).spells
const top = (spells: AppSpell[], id: number) => {
  const spell = spells.find(s => s.id === id)!
  return { spell, level: spell.levels.at(-1)! }
}
/** A spell's grants at its top grade, from the English data. */
const granted = (slug: string, id: number) => {
  const { spell, level } = top(load('en', slug), id)
  return spellGrants(spell, level)
}

describe('parseBuffLine', () => {
  it('reads the caster raises the combo counts', () => {
    expect(parseBuffLine('300 Power (3T)')).toEqual({ key: 'power', value: 300 })
    expect(parseBuffLine('150 Power')).toEqual({ key: 'power', value: 150 })
    expect(parseBuffLine('20 Damage (3T)')).toEqual({ key: 'damage', value: 20 })
    expect(parseBuffLine('15% Critical (1T)')).toEqual({ key: 'critChance', value: 15 })
    expect(parseBuffLine('3% final damage (3T)')).toEqual({ key: 'finalDamagePercent', value: 3 })
    expect(parseBuffLine('10% Spell Damage')).toEqual({ key: 'spellDamagePercent', value: 10 })
    expect(parseBuffLine('20% Ranged Damage (2T)')).toEqual({ key: 'rangedDamagePercent', value: 20 })
    expect(parseBuffLine('5% Melee Damage (2T)')).toEqual({ key: 'meleeDamagePercent', value: 5 })
    expect(parseBuffLine('3 to 18% Critical (3T)')).toEqual({ key: 'critChance', value: 10.5 })
  })

  it('leaves out debuffs, heals, shields, vulnerabilities, pushback and critical damage', () => {
    for (const line of [
      '-150 Power (2T)', '-25 Damage (2T)', '-4 to -10% Critical (3T)', 'Heal: 8% of max HP', '150% of level to shield (2T)',
      'x115% damage sustained', '120 Pushback Damage (3T)', '75 Critical Damage (1T)', '30 Critical Resistance (1T)',
      'Neutral damage: 20% of the caster\'s HP', 'Damage: 30% of final damage suffered', '300 Power (weapons) (3T)',
      '10 Power %', '20% Power',
    ]) expect(parseBuffLine(line), line).toBeNull()
  })

  it('counts the first line of a stat listed twice, the positive side of a steal', () => {
    expect(parseBuffGrants(['100 Power (2T)', '200 Power (2T)'])).toEqual({ power: 100 })
    expect(parseBuffGrants(['-50 Power (1T)', '50 Power (2T)'])).toEqual({ power: 50 })
    expect(parseBuffGrants(['250 Power (1T)', '150 Pushback Damage (1T)', '15% Critical (1T)', '-3 Range (1T)'])).toEqual({ power: 250, critChance: 15 })
    expect(parseBuffGrants(['Heal: 8% of max HP'])).toBeNull()
    expect(parseBuffGrants(undefined)).toBeNull()
  })
})

describe('class buffs on real spells', () => {
  it('Iop: Power, Divine Sword and Agitation raise the caster; Virtue and Jump do not', () => {
    expect(granted('iop', 13118)).toEqual({ power: 300 })
    expect(granted('iop', 13110)).toEqual({ damage: 30 })
    expect(granted('iop', 13143)).toEqual({ power: 20 })
    expect(granted('iop', 13142)).toBeNull()
    expect(granted('iop', 13107)).toBeNull()
  })

  it('Cra: Powerful Shots gives Power and critical chance, Sentinel % ranged; Arrow of Judgement is a debuff', () => {
    expect(granted('cra', 32466)).toEqual({ power: 250, critChance: 15 })
    expect(granted('cra', 32469)).toEqual({ critChance: 15 })
    expect(granted('cra', 32475)).toEqual({ rangedDamagePercent: 20 })
    expect(granted('cra', 32460)).toBeNull()
  })

  it('Eniripsa: Galvanising Word and Commotion count; Malicious and Depressing Word are debuffs', () => {
    expect(granted('eniripsa', 25745)).toEqual({ power: 150 })
    expect(granted('eniripsa', 25856)).toEqual({ finalDamagePercent: 25 })
    expect(granted('eniripsa', 25878)).toBeNull()
    expect(granted('eniripsa', 25748)).toBeNull()
  })

  it('Enutrof: Golden Age and the positive side of Miserliness and Decadence', () => {
    expect(granted('enutrof', 13329)).toEqual({ power: 200 })
    expect(granted('enutrof', 13362)).toEqual({ power: 50 })
    expect(granted('enutrof', 13369)).toEqual({ finalDamagePercent: 10 })
  })

  it('Sacrier: Mutilation, Berserk and Fury count; Absorption drains the enemy', () => {
    expect(granted('sacrier', 12737)).toEqual({ power: 150 })
    expect(granted('sacrier', 12743)).toEqual({ spellDamagePercent: 10 })
    expect(granted('sacrier', 12723)).toEqual({ finalDamagePercent: 3 })
    expect(granted('sacrier', 12734)).toBeNull()
  })

  it('Feca: Bastion counts; Languor and Typhoon are debuffs, Feca Shield a mitigation', () => {
    expect(granted('feca', 12995)).toEqual({ power: 200 })
    expect(granted('feca', 12978)).toBeNull()
    expect(granted('feca', 12976)).toBeNull()
    expect(granted('feca', 12982)).toBeNull()
  })

  it('Sram: Plot steals Damage, Gangsterdom Power; Cut-Throat\'s vulnerability is left out', () => {
    expect(granted('sram', 14741)).toEqual({ damage: 20 })
    expect(granted('sram', 12902)).toEqual({ power: 80 })
    expect(granted('sram', 12935)).toBeNull()
  })

  it('reads every grade on its own', () => {
    const { spell } = top(load('en', 'iop'), 13118)
    expect(spell.levels.map(l => spellGrants(spell, l)?.power)).toEqual([150, 200, 300])
  })

  it('finds a buff by spell id when the spells are loaded in another language', () => {
    for (const lang of ['es', 'fr', 'pt']) {
      const { spell, level } = top(load(lang, 'iop'), 13118)
      expect(level.buffs?.[0]).not.toMatch(/Power/)
      expect(spellGrants(spell, level)).toEqual({ power: 300 })
    }
  })

  it('the committed table matches the English game data (run pnpm build:spell-grants after a data update)', () => {
    expect(JSON.parse(JSON.stringify(buildSpellGrants()))).toEqual(SPELL_GRANTS)
  })
})

describe('rotations with class buffs', () => {
  it('rotationSpells carries the grants, on a hit and on a buff that deals nothing', () => {
    const spells = rotationSpells([...load('en', 'iop'), ...load('en', 'sram')], 200) as ComboSpell[]
    const power = spells.find(s => s.spell.id === 13118)!
    expect(power.normal).toEqual([])
    expect(power.grants).toEqual({ power: 300 })
    const divine = spells.find(s => s.spell.id === 13110)!
    expect(divine.normal.length).toBeGreaterThan(0)
    expect(divine.grants).toEqual({ damage: 30 })
  })

  it('works out the same buffs with French spells', () => {
    const fr = rotationSpells(load('fr', 'iop'), 200) as ComboSpell[]
    expect(fr.find(s => s.spell.id === 13118)?.grants).toEqual({ power: 300 })
  })

  it('casts Iop\'s Power first when it pays off, and the buff raises the later casts', () => {
    // Low Strength: 300 Power is worth more than the hit its 3 AP would buy.
    const stats = { ...NO_STATS, strength: 100, earthDamage: 20, neutralDamage: 20, ap: 12 }
    const spells = rotationSpells(load('en', 'iop'), 200)
    const [best] = bestRotations(spells, stats, 'normal', { ap: 12, damage: comboDamage })
    expect(best.casts[0].spell.spell.id).toBe(13118)
    const hits = best.casts.slice(1).map(c => ({ spell: c.spell, times: c.times }))
    const without = comboDamage(hits, stats, 'normal').total
    const withPower = comboDamage([{ spell: best.casts[0].spell, times: 1 }, ...hits], stats, 'normal').total
    expect(withPower).toBeGreaterThan(without)
    expect(best.total).toBe(withPower)
  })
})
