import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildLevels, dominantElement, renderEffectLabel, resolvePlacements, stackLimit } from '../fetch-spells.ts'
import { cleanFormattedText } from '../lib/normalize.ts'

type Raw = Record<string, unknown>
// One raw effect line as the client exports it: an immediate hit on enemies.
const line = (actionId: number, effectElement: number, diceNum: number, diceSide = 0, over: Raw = {}): Raw => ({
  actionId, effectElement, diceNum, diceSide, value: 0, targetMask: 'a,A', triggers: 'I',
  effectTriggerDuration: 0, duration: 0, delay: 0, random: 0, m_flags: 79, zoneDescr: { shape: 80, param1: 1 }, ...over,
})
const level = (effects: Raw[], over: Raw = {}): Raw => ({
  grade: 1, minPlayerLevel: 1, apCost: 3, minRange: 1, range: 6, maxCastPerTurn: 2, criticalHitProbability: 15,
  m_flags: 0, maxStack: 1, effects: { Array: effects }, criticalEffect: { Array: [] }, ...over,
})
const damage = (effects: Raw[]) => buildLevels(level(effects)).effects.filter(e => ['damage', 'steal', 'poison'].includes(e.kind))

describe('fetch-spells: what counts as a hit', () => {
  it('keeps heals, stat removals and % of HP out of the damage lines, with the game label instead', () => {
    // Backlash removes 100 Strength; Crobak Call steals from enemies and heals allies.
    const lvl = buildLevels(level([
      line(157, 1, 100, 0, { duration: 3 }), line(97, 1, 29, 33), line(2999, 4, 13, 16), line(1109, 0, 100), line(89, 0, 20),
    ]))
    expect(lvl.effects).toEqual([{ element: 'earth', min: 29, max: 33, kind: 'damage' }])
    expect(lvl._rawBuffs?.map(b => [b.effectId, b.min, b.max, b.turns])).toEqual([[157, 100, 0, 3], [2999, 13, 16, 0], [1109, 100, 0, 0], [89, 20, 0, 0]])
    const labels = new Map([[89, 1]])
    expect(renderEffectLabel({ effectId: 89, min: 20, max: 0, turns: 0 }, { 1: 'Neutral damage: #1{{~1~2 to }}#2% of the caster\'s <sprite name="PV">HP' }, labels))
      .toBe("Neutral damage: 20% of the caster's HP")
  })

  it('files a spell that only heals under the element it heals in', () => {
    expect(dominantElement(buildLevels(level([line(108, 2, 30, 34)])))).toBe('fire')
    expect(dominantElement(buildLevels(level([line(97, 1, 20, 22), line(108, 2, 30, 34)])))).toBe('earth')
  })

  it('marks best and worst element lines, steals included', () => {
    expect(damage([line(2822, -1, 8, 10), line(2828, -1, 39, 44), line(2832, -1, 9, 11)])).toEqual([
      { element: 'neutral', min: 8, max: 10, kind: 'damage', best: 'best' },
      { element: 'neutral', min: 39, max: 44, kind: 'steal', best: 'best' },
      { element: 'neutral', min: 9, max: 11, kind: 'damage', best: 'worst' },
    ])
  })

  it('never reads a line that lasts turns as part of the cast', () => {
    expect(damage([line(2828, -1, 12, 0, { duration: 1 })])[0].display).toBe(true)
  })

  it('counts identical lines as repeated hits, and other zones or display copies as they were', () => {
    expect(damage([line(96, 3, 14, 16), line(96, 3, 14, 16)])).toEqual([{ element: 'water', min: 14, max: 16, kind: 'damage', hits: 2 }])
    const area = damage([line(96, 3, 14, 16), line(96, 3, 14, 16, { zoneDescr: { shape: 67, param1: 2 } })])
    expect(area.map(e => e.hits)).toEqual([undefined, undefined])
    const copy = damage([line(99, 2, 28, 32), line(99, 2, 28, 32, { m_flags: 95 })])
    expect(copy.map(e => [e.hits, e.display])).toEqual([[undefined, undefined], [undefined, true]])
  })

  it('gives every state its own branch and hit count (Cerberus)', () => {
    const hit = (min: number, max: number, targetMask: string) => line(97, 1, min, max, { targetMask })
    const two = hit(15, 18, 'A,*E514'), three = hit(13, 14, 'A,*E517')
    expect(damage([hit(15, 18, 'A,*e513,*e514,*e517'), hit(21, 25, 'A,*E513'), two, two, three, three, three])
      .map(e => [e.min, e.hits ?? 1, e.condition?.kind === 'state' ? e.condition.id : null])).toEqual([
      [15, 1, null], [21, 1, 513], [15, 2, 514], [13, 3, 517],
    ])
  })
})

describe('fetch-spells: the rest of a level', () => {
  it('keeps the level a grade is learnt at and whether its range can be extended', () => {
    expect(buildLevels(level([], { minPlayerLevel: 66 }))).toMatchObject({ minLevel: 66, rangeModifiable: false })
    expect(buildLevels(level([], { m_flags: 64 })).rangeModifiable).toBe(true)
  })

  it('reads "steals MP" (77) as an MP removal', () => {
    expect(buildLevels(level([line(77, -1, 1)])).effects).toEqual([{ element: 'neutral', min: 1, max: 1, kind: 'mp' }])
  })

  it("takes a charge's limit from the text, else from the game's own field above 1", () => {
    const charge = line(293, -1, 7, 0, { value: 5, duration: 3 })
    const limit = (raw: Raw, text?: number) => buildLevels(level([charge], raw), text).effects[0].maxStack
    expect(stackLimit('increased after each casting (stackable 2 times)')).toBe(2)
    expect(stackLimit('Inflicts damage.')).toBeUndefined()
    expect([limit({ maxStack: 1 }, 2), limit({ maxStack: 6 }), limit({ maxStack: 1 })]).toEqual([2, 6, undefined])
  })

  it("resolves a glyph's hidden spell as damage dealt later, unless the glyph needs a state", () => {
    const resolve = (over: Raw) => {
      const levels = new Map([
        [1, [buildLevels(level([line(401, -1, 2, 1, over)]))]],
        [2, [buildLevels(level([line(96, 3, 28, 32)]))]],
      ])
      resolvePlacements(levels)
      return levels.get(1)![0].effects
    }
    expect(resolve({})).toEqual([{ element: 'water', min: 28, max: 32, kind: 'damage', delayed: 1 }])
    expect(resolve({ targetMask: 'A,E5260' })).toEqual([])
  })

  it('leaves only plain text in descriptions', () => {
    expect(cleanFormattedText('Can generate {{spell,23876,1::<color=#ebc304>Combos</color>}} in <sprite name="eau"><b>Water</b>.')).toBe('Can generate Combos in Water.')
  })
})

describe('the spell data we ship', () => {
  type Spell = { id: number; name: string; description?: string; levels: { minLevel: number; rangeModifiable: boolean; effects: { kind: string; element: string; min: number; max: number }[]; buffs?: string[] }[] }
  const spellsOf = (lang: string) => {
    const dir = `public/data/${lang}/spells`
    return new Map(readdirSync(dir).flatMap(f => (JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as { spells: Spell[] }).spells.map(s => [s.id, s] as const)))
  }
  const en = spellsOf('en')
  const hits = (id: number) => en.get(id)!.levels.at(-1)!.effects.filter(e => ['damage', 'steal', 'poison'].includes(e.kind)).map(e => [e.element, e.min, e.max])

  it('has no heal or debuff posing as a hit', () => {
    expect(hits(12983)).toEqual([['earth', 29, 33]]) // Backlash
    expect(hits(31110)).toEqual([['air', 13, 16]])   // Crobak Call
    expect(hits(13187)).toEqual([])                  // Word of Recovery
    expect(en.get(13187)!.levels.at(-1)!.buffs).toContain('Heal: 100% of max HP')
  })

  it('says when every grade is learnt, in order', () => {
    for (const s of en.values()) {
      const at = s.levels.map(l => l.minLevel)
      expect(at.every((l, i) => l >= 1 && l <= 200 && (i === 0 || l >= at[i - 1])), s.name).toBe(true)
    }
  })

  it('has a fixed range on every spell an item makes modifiable (effect 204)', () => {
    const items = JSON.parse(readFileSync('public/data/en/equipment.json', 'utf8')) as { effects: { effect_id?: number; min: number }[] }[]
    const ids = items.flatMap(i => i.effects.filter(e => e.effect_id === 204).map(e => e.min)).filter(id => en.has(id))
    expect(ids.length).toBeGreaterThan(20)
    for (const id of ids) expect(en.get(id)!.levels.every(l => l.rangeModifiable === false), en.get(id)!.name).toBe(true)
  })

  it('shows no markup in any language', () => {
    for (const lang of ['en', 'es', 'fr', 'pt']) {
      for (const s of spellsOf(lang).values()) {
        expect([s.description, ...s.levels.flatMap(l => l.buffs ?? [])].join(' '), `${lang} ${s.name}`).not.toMatch(/\{\{|<\/?[a-z]/)
      }
    }
  })
})
