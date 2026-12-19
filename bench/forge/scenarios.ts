// The bench's orders. Demanding on purpose: the meta builds players actually
// wear (Explore's public builds, community guides) set the minimums, so a
// weaker search shows up as a missed minimum or a lower quality.
//
// Calibration (Explore, 51 public builds, Dofus 3.8.2.5): almost all run
// 12 AP / 6 MP; 4,400–5,500 HP (tanks 6,000–7,200); one element at
// 1,000–1,300 or several at 300–700; PvP around 35–45% resistance on
// average; AP removal 100–217, AP/MP parry 60–140, pushback 400–580, heals
// 200–300 (Eniripsa), critical 70–100%. Community MP-removal Steamer:
// 270–300 MP removal with 1,000 Chance and 700 Intelligence.
//
// Ids are stable: a baseline is keyed by them. Changing a scenario's order
// means a new id (or a new baseline).
import type { Goal, Scenario } from './scenario.ts'
import type { ExploreBuild } from './explore.ts'
import exploreBuilds from './explore-builds.json' with { type: 'json' }

const RES = (min: number, cap?: number): Goal[] =>
  (['neutralResPercent', 'earthResPercent', 'fireResPercent', 'waterResPercent', 'airResPercent'] as const).map(k => [k, min, 2, cap ?? 50])
const CORE = (range: number): Goal[] => [['ap', 12, 3, 12], ['mp', 6, 3, 6], ...(range > 0 ? [['range', range, 2, 6] as Goal] : [])]

// Real pieces from Explore builds, for the pinned/locked/banned scenarios.
const PSYCHOPUMP_NEEDLE = 32244
const BONY_MACE = 31760
const SIX_DOFUS = { dofus1: 6980, dofus2: 7115, dofus3: 29136, dofus4: 694, dofus5: 7754, dofus6: 20286 }
const SANCTUARY_GUARDIAN = { hat: 34327, amulet: 34329 }
const PSYCHOPUMP_SET = [32243, 32244, 32245]

// Two levels of demand: "demanding" sits at what the best searches reach
// today (some minimums may still be missed), "extreme" goes past it, like
// the player's own order below (12 of 14 minimums on the first run), so the
// bench shows how close the search gets.
const AIR_PVM: Goal[] = [...CORE(6), ['agility', 1350, 3], ['airDamage', 100], ['critChance', 60], ['critDamage', 80], ['power', 200], ['maxHp', 5000]]

const HANDMADE: Scenario[] = [
  // ── PvM meta, stats mode ────────────────────────────────────────────────
  { id: 'pvm-air-mono', group: 'pvm-meta', tier: 'quick', title: 'Cra full Agility, critical', class: 'cra', level: 200, goals: AIR_PVM },
  { id: 'pvm-fire-mono', group: 'pvm-meta', tier: 'full', title: 'Iop full Intelligence, critical', class: 'iop', level: 200,
    goals: [...CORE(5), ['intelligence', 1350, 3], ['fireDamage', 100], ['critChance', 60], ['critDamage', 80], ['maxHp', 5000]] },
  { id: 'pvm-water-mono', group: 'pvm-meta', tier: 'full', title: 'Xelor full Chance with AP removal', class: 'xelor', level: 200,
    goals: [...CORE(5), ['chance', 1300, 3], ['waterDamage', 100], ['apReduction', 100], ['maxHp', 4800]] },
  { id: 'pvm-earth-mono', group: 'pvm-meta', tier: 'quick', title: 'Iop full Strength, full critical damage', class: 'iop', level: 200,
    goals: [...CORE(4), ['strength', 1400, 3], ['earthDamage', 120], ['critChance', 70], ['critDamage', 120], ['maxHp', 5000]] },
  { id: 'pvm-crit-full', group: 'pvm-meta', tier: 'quick', title: 'Ecaflip 100% critical, 150 critical damage', class: 'ecaflip', level: 200,
    note: 'Full critical: 100% critical with Chance and critical damage on top.',
    goals: [...CORE(5), ['chance', 1200, 3], ['critChance', 100, 3, 100], ['critDamage', 150, 3], ['waterDamage', 100], ['maxHp', 4800]] },
  { id: 'pvm-crit-extreme', group: 'pvm-meta', tier: 'full', title: 'Extreme: 100% critical, 200 critical damage, 1,300 Chance', class: 'ecaflip', level: 200,
    goals: [...CORE(5), ['chance', 1300, 3], ['critChance', 100, 3, 100], ['critDamage', 200, 3], ['waterDamage', 150], ['maxHp', 5000]] },
  { id: 'pvm-bi-air-water', group: 'pvm-meta', tier: 'full', title: 'Sram Agility + Chance, both damages', class: 'sram', level: 200,
    goals: [...CORE(5), ['agility', 950, 3], ['chance', 950, 3], ['airDamage', 50], ['waterDamage', 50], ['power', 300], ['critChance', 50], ['maxHp', 4800]] },
  { id: 'pvm-tri', group: 'pvm-meta', tier: 'full', title: 'Huppermage Strength/Intelligence/Agility at 800', class: 'huppermage', level: 200,
    goals: [...CORE(6), ['strength', 800, 3], ['intelligence', 800, 3], ['agility', 800, 3], ['power', 300], ['maxHp', 4800]] },
  { id: 'pvm-omni', group: 'pvm-meta', tier: 'full', title: 'Iop omni: four elements at 600, 600 Power', class: 'iop', level: 200,
    goals: [...CORE(4), ['power', 600, 3], ['strength', 600], ['intelligence', 600], ['chance', 600], ['agility', 600], ['critChance', 50], ['maxHp', 4800]] },
  { id: 'pvm-heals', group: 'pvm-meta', tier: 'full', title: 'Eniripsa 350 heals, Intelligence', class: 'eniripsa', level: 200,
    goals: [...CORE(6), ['intelligence', 1300, 3], ['heals', 350, 3], ['critChance', 50], ['maxHp', 5000]] },
  { id: 'pvm-tank', group: 'pvm-meta', tier: 'quick', title: 'Pandawa tank: 7,000 HP, 45% resistances', class: 'pandawa', level: 200,
    note: 'Full tank: very high HP and every resistance at 45%.',
    goals: [...CORE(0), ['maxHp', 7000, 3], ...RES(45), ['lock', 120], ['apParry', 60], ['strength', 600]] },
  { id: 'pvm-pushback', group: 'pvm-meta', tier: 'full', title: 'Iop 650 pushback damage', class: 'iop', level: 200,
    goals: [...CORE(4), ['pushbackDamage', 650, 3], ['strength', 900], ['maxHp', 5000], ...RES(25)] },
  { id: 'pvm-summoner', group: 'pvm-meta', tier: 'full', title: 'Osamodas 6 summons, 1,100 Chance', class: 'osamodas', level: 200,
    goals: [...CORE(5), ['summons', 6, 3, 6], ['chance', 1100, 3], ['power', 300], ['maxHp', 5000]] },
  { id: 'pvm-ap-removal', group: 'pvm-meta', tier: 'full', title: 'Enutrof 250 AP removal, Chance', class: 'enutrof', level: 200,
    goals: [...CORE(5), ['apReduction', 250, 3], ['chance', 1100, 3], ['maxHp', 4800]] },
  { id: 'pvm-mp-removal', group: 'pvm-meta', tier: 'full', title: 'Foggernaut 300 MP removal, Chance + Intelligence', class: 'foggernaut', level: 200,
    note: 'Community Water/Fire control Steamer: 270–300 MP removal with 1,000 Chance and 700 Intelligence.',
    goals: [...CORE(5), ['mpReduction', 300, 3], ['chance', 1000, 3], ['intelligence', 700], ['maxHp', 4800]] },
  { id: 'pvm-prospecting', group: 'pvm-meta', tier: 'full', title: 'Enutrof 400 prospecting, Chance', class: 'enutrof', level: 200,
    goals: [...CORE(5), ['prospecting', 400, 3], ['chance', 1000, 3], ['maxHp', 4500]] },

  // ── PvP meta, stats mode ────────────────────────────────────────────────
  { id: 'pvp-air-sram', group: 'pvp-meta', tier: 'quick', title: 'Sram 1,250 Agility, 40% resistances, 100 parry', class: 'sram', level: 200,
    note: 'Full combination: damage, resistances, parry and HP at once.',
    goals: [...CORE(6), ['agility', 1250, 3], ['airDamage', 50], ...RES(40), ['apParry', 100], ['mpParry', 100], ['maxHp', 5200], ['critChance', 40]] },
  { id: 'pvp-str-iop', group: 'pvp-meta', tier: 'full', title: 'Iop 1,250 Strength, 40% resistances, lock', class: 'iop', level: 200,
    goals: [...CORE(4), ['strength', 1250, 3], ...RES(40), ['lock', 120], ['apParry', 80], ['maxHp', 5500]] },
  { id: 'pvp-int-ouginak', group: 'pvp-meta', tier: 'full', title: 'Ouginak 1,250 Intelligence, melee resistance', class: 'ouginak', level: 200,
    goals: [...CORE(4), ['intelligence', 1250, 3], ...RES(40), ['meleeResistPercent', 15], ['apParry', 90], ['maxHp', 5300]] },
  { id: 'pvp-water-xelor', group: 'pvp-meta', tier: 'full', title: 'Xelor 200 AP removal, Chance, resistances', class: 'xelor', level: 200,
    goals: [...CORE(5), ['apReduction', 200, 3], ['chance', 1150, 3], ...RES(35), ['mpParry', 100], ['maxHp', 5000]] },
  { id: 'pvp-full-res', group: 'pvp-meta', tier: 'quick', title: 'Feca full resistances (50%), parry, HP', class: 'feca', level: 200,
    note: 'Full resistance: every element at the 50% cap, plus parry, HP and damage.',
    goals: [...CORE(3), ...RES(50, 50), ['apParry', 100], ['mpParry', 100], ['maxHp', 5500], ['strength', 700]] },
  { id: 'pvp-tank-hp', group: 'pvp-meta', tier: 'full', title: 'Sacrier 7,500 HP, 45% resistances', class: 'sacrier', level: 200,
    goals: [...CORE(3), ['maxHp', 7500, 3], ...RES(45), ['lock', 150], ['critResistance', 80]] },
  { id: 'pvp-dodge-cra', group: 'pvp-meta', tier: 'full', title: 'Cra 150 dodge, 120 MP parry', class: 'cra', level: 200,
    goals: [...CORE(6), ['agility', 1200, 3], ['dodge', 150], ['mpParry', 120], ...RES(35), ['maxHp', 5000]] },
  { id: 'pvp-anti-hupper', group: 'pvp-meta', tier: 'full', title: 'Sram against Huppermage: 150 AP parry', class: 'sram', level: 200,
    goals: [...CORE(6), ['apParry', 150, 3], ['mpParry', 120], ['agility', 1100, 3], ...RES(40), ['maxHp', 5200]] },
  { id: 'pvp-crit-res', group: 'pvp-meta', tier: 'full', title: 'Iop critical and pushback resistance', class: 'iop', level: 200,
    goals: [...CORE(4), ['strength', 1100, 3], ['critResistance', 120], ['pushbackResist', 150], ...RES(40), ['maxHp', 5300]] },
  { id: 'pvp-melee-ranged', group: 'pvp-meta', tier: 'full', title: 'Rogue 20% melee and ranged resistance', class: 'rogue', level: 200,
    goals: [...CORE(5), ['intelligence', 1100, 3], ['meleeResistPercent', 20], ['rangedResistPercent', 20], ...RES(35), ['maxHp', 5200]] },
  { id: 'pvp-extreme', group: 'pvp-meta', tier: 'full', title: 'Extreme: 1,300 Agility, 45% resistances, 5,500 HP, 120 parry', class: 'sram', level: 200,
    goals: [...CORE(6), ['agility', 1300, 3], ['airDamage', 80], ...RES(45), ['apParry', 120], ['mpParry', 120], ['maxHp', 5500], ['critChance', 50]] },

  // ── Damage mode ─────────────────────────────────────────────────────────
  { id: 'dmg-air-expected', group: 'damage', tier: 'quick', title: 'Cra Air spells, expected hit', class: 'cra', level: 200,
    goals: [...CORE(6), ['maxHp', 4800]], damage: { hit: 'expected', elements: ['air'] } },
  { id: 'dmg-air-crit', group: 'damage', tier: 'full', title: 'Cra Air spells, full critical (100%)', class: 'cra', level: 200,
    note: 'Full critical damage: critical hits only, with 100% critical required.',
    goals: [...CORE(6), ['critChance', 100, 2, 100], ['maxHp', 4800]], damage: { hit: 'crit', elements: ['air'] } },
  { id: 'dmg-air-normal', group: 'damage', tier: 'full', title: 'Cra Air spells, normal hits', class: 'cra', level: 200,
    goals: [...CORE(6), ['maxHp', 4800]], damage: { hit: 'normal', elements: ['air'] } },
  { id: 'dmg-earth-iop', group: 'damage', tier: 'quick', title: 'Iop Earth spells, expected hit', class: 'iop', level: 200,
    goals: [...CORE(4), ['maxHp', 5000]], damage: { hit: 'expected', elements: ['earth'] } },
  { id: 'dmg-earth-iop-normal', group: 'damage', tier: 'full', title: 'Iop Earth spells, normal hits', class: 'iop', level: 200,
    goals: [...CORE(4), ['maxHp', 5000]], damage: { hit: 'normal', elements: ['earth'] } },
  { id: 'dmg-earth-crit-res', group: 'damage', tier: 'full', title: 'Iop Earth critical hits with 75% critical and resistances', class: 'iop', level: 200,
    goals: [...CORE(6), ['critChance', 75, 2, 100], ['maxHp', 5000], ['neutralResPercent', 10, 2, 50], ['earthResPercent', 40, 2, 50], ['fireResPercent', 40, 2, 50], ['waterResPercent', 30, 2, 50], ['airResPercent', 30, 2, 50]],
    damage: { hit: 'crit', elements: ['earth'] } },
  { id: 'dmg-fire-eniripsa', group: 'damage', tier: 'full', title: 'Eniripsa Fire spells, expected hit', class: 'eniripsa', level: 200,
    goals: [...CORE(6), ['maxHp', 5000]], damage: { hit: 'expected', elements: ['fire'] } },
  { id: 'dmg-water-xelor-crit', group: 'damage', tier: 'full', title: 'Xelor Water spells, critical hits, 90% critical', class: 'xelor', level: 200,
    goals: [...CORE(5), ['critChance', 90, 2, 100], ['maxHp', 4800]], damage: { hit: 'crit', elements: ['water'] } },
  { id: 'dmg-multi-hupper', group: 'damage', tier: 'full', title: 'Huppermage four elements, expected hit', class: 'huppermage', level: 200,
    goals: [...CORE(6), ['maxHp', 4800]], damage: { hit: 'expected', elements: ['earth', 'fire', 'water', 'air'] } },
  { id: 'dmg-bellaphone', group: 'damage', tier: 'full', title: 'Bellaphone Air spells (Dofus 3.8 class)', class: 'bellaphone', level: 200,
    goals: [...CORE(5), ['maxHp', 4800]], damage: { hit: 'expected', elements: ['air'] } },
  { id: 'dmg-pvp-combo', group: 'damage', tier: 'quick', title: 'Sram Air damage with 40% resistances, 5,300 HP, parry', class: 'sram', level: 200,
    note: 'Full combination in damage mode: the damage only counts once every PvP minimum is met.',
    goals: [...CORE(6), ...RES(40), ['maxHp', 5300], ['apParry', 80]], damage: { hit: 'expected', elements: ['air'] } },

  // ── Forge options, all on the same Air order ────────────────────────────
  { id: 'opt-no-dracorunes', group: 'options', tier: 'quick', title: 'Air order, no Dracorunes', class: 'cra', level: 200, goals: AIR_PVM, options: { dracorunes: false } },
  { id: 'opt-no-transcendence', group: 'options', tier: 'full', title: 'Air order, no transcendence runes', class: 'cra', level: 200, goals: AIR_PVM, options: { transcendence: false } },
  { id: 'opt-no-exo', group: 'options', tier: 'full', title: 'Air order, no AP/MP/Range exos', class: 'cra', level: 200, goals: AIR_PVM, options: { exo: { ap: false, mp: false, range: false } } },
  { id: 'opt-exo-any-slot', group: 'options', tier: 'full', title: 'Air order, exos on any piece, up to 2', class: 'cra', level: 200, goals: AIR_PVM, options: { exo: { onlyOnRing: false, maxCount: 2 } } },
  { id: 'opt-pro-exo', group: 'options', tier: 'full', title: 'Air order with 35% resistances, pro exos', class: 'cra', level: 200, goals: [...AIR_PVM, ...RES(35)], options: { proExo: { lines: ['resElemental', 'spellDamagePercent'], max: 3 } } },
  { id: 'opt-passives-max', group: 'options', tier: 'quick', title: 'Air order, item passives at their best', class: 'cra', level: 200, goals: AIR_PVM, options: { passives: 'max' } },
  { id: 'opt-no-legendary', group: 'options', tier: 'full', title: 'Air order, no legendary items', class: 'cra', level: 200, goals: AIR_PVM, options: { legendary: false } },
  { id: 'opt-no-dofus', group: 'options', tier: 'full', title: 'Air order, no Dofus, trophies or Prysmaradites', class: 'cra', level: 200, goals: AIR_PVM, options: { excludedKinds: ['Dofus', 'Trophy', 'Prysmaradite'] } },
  { id: 'opt-not-scrolled', group: 'options', tier: 'full', title: 'Air order, without scrolls', class: 'cra', level: 200, goals: AIR_PVM, options: { assumeFullyScrolled: false } },

  // ── Transition levels ───────────────────────────────────────────────────
  { id: 'lvl-150-str', group: 'levels', tier: 'quick', title: 'Level 150 Iop Strength', class: 'iop', level: 150,
    goals: [['ap', 11, 3, 12], ['mp', 6, 3, 6], ['strength', 850, 3], ['earthDamage', 40], ['maxHp', 2900]] },
  { id: 'lvl-180-multi', group: 'levels', tier: 'full', title: 'Level 180 Sram Agility + Chance', class: 'sram', level: 180,
    goals: [['ap', 11, 3, 12], ['mp', 6, 3, 6], ['agility', 750, 3], ['chance', 750, 3], ['maxHp', 3900]] },
  { id: 'lvl-100-agi', group: 'levels', tier: 'full', title: 'Level 100 Cra Agility', class: 'cra', level: 100,
    goals: [['ap', 10, 3, 12], ['mp', 5, 3, 6], ['range', 3], ['agility', 500, 3], ['maxHp', 1600]] },
  { id: 'lvl-60-int', group: 'levels', tier: 'full', title: 'Level 60 Eniripsa Intelligence', class: 'eniripsa', level: 60,
    goals: [['ap', 8, 3, 12], ['mp', 4, 3, 6], ['intelligence', 250, 3], ['maxHp', 750]] },
  { id: 'lvl-200-cap-160', group: 'levels', tier: 'full', title: 'Level 200 with items up to 160', class: 'iop', level: 200,
    goals: [['ap', 11, 3, 12], ['mp', 6, 3, 6], ['strength', 950, 3], ['maxHp', 4000]], options: { maxLevel: 160 } },

  // ── Pinned, banned and locked ───────────────────────────────────────────
  { id: 'cons-required-weapon', group: 'constraints', tier: 'full', title: 'Air order with the Psychopump Needle pinned', class: 'sram', level: 200,
    goals: AIR_PVM, required: [PSYCHOPUMP_NEEDLE] },
  { id: 'cons-locked-dofus', group: 'constraints', tier: 'full', title: 'Six Dofus locked, the rest searched', class: 'sram', level: 200,
    goals: [...CORE(6), ['agility', 1150, 3], ...RES(40), ['maxHp', 5200]], locked: SIX_DOFUS },
  { id: 'cons-locked-half', group: 'constraints', tier: 'full', title: 'Hat, amulet and weapon locked', class: 'iop', level: 200,
    goals: [...CORE(4), ['intelligence', 1150, 3], ['critChance', 70], ['critDamage', 80], ['maxHp', 4800]], locked: { ...SANCTUARY_GUARDIAN, weapon: BONY_MACE } },
  { id: 'cons-banned-set', group: 'constraints', tier: 'full', title: 'Air order with the Psychopump set banned', class: 'sram', level: 200,
    goals: AIR_PVM, banned: PSYCHOPUMP_SET },
  { id: 'cons-strict-caps', group: 'constraints', tier: 'full', title: 'Strict caps: 12 AP and 50% resistances, never over', class: 'feca', level: 200,
    goals: [['ap', 12, 3, 12, true], ['mp', 6, 3, 6, true], ...(RES(45, 50).map(([k, m, l, c]) => [k, m, l, c, true] as Goal)), ['maxHp', 5200]] },
  // Locked weapons with equip conditions the order itself does not ask for: the points must cover them
  { id: 'cons-cond-two-stats', group: 'constraints', tier: 'full', title: 'Iop Strength with the Corrupted Spear (Agility and Strength over 299)', class: 'iop', level: 200,
    goals: [...CORE(4), ['strength', 1000, 3], ['maxHp', 5000]], locked: { weapon: 19267 } },
  { id: 'cons-cond-off-element', group: 'constraints', tier: 'full', title: "Sram Agility with Dark Vlad's Flamberge (Intelligence over 666)", class: 'sram', level: 200,
    goals: [...CORE(5), ['agility', 900, 3], ['maxHp', 4800]], locked: { weapon: 30861 } },
  { id: 'cons-cond-vitality', group: 'constraints', tier: 'full', title: "Iop Strength with Gargandyas's Claw (Vitality over 3949)", class: 'iop', level: 200,
    goals: [...CORE(4), ['strength', 900, 3], ['maxHp', 5000]], locked: { weapon: 31786 } },

  // ── Edge cases ──────────────────────────────────────────────────────────
  { id: 'edge-impossible', group: 'edge', tier: 'quick', title: 'Impossible order: everything at once', class: 'iop', level: 200,
    note: 'No build meets it: the search must still return the closest one.',
    goals: [...CORE(6), ['agility', 1400, 3], ['strength', 1000, 3], ...RES(50), ['maxHp', 7000], ['critChance', 100]] },
  { id: 'edge-trivial', group: 'edge', tier: 'full', title: 'Trivial order: 9 AP', class: 'iop', level: 200, goals: [['ap', 9]] },
  { id: 'edge-many-goals', group: 'edge', tier: 'full', title: 'Seventeen minimums at once', class: 'xelor', level: 200,
    goals: [...CORE(5), ['chance', 900, 3], ['intelligence', 600], ['apReduction', 100], ['apParry', 80], ['mpParry', 80], ...RES(35), ['maxHp', 5000], ['critChance', 40], ['heals', 50], ['initiative', 1500]] },
  { id: 'edge-single-stat', group: 'edge', tier: 'full', title: 'Only prospecting, as high as possible', class: 'enutrof', level: 200, goals: [['prospecting', 1, 3]] },
  { id: 'edge-ap-over-cap', group: 'edge', tier: 'full', title: '13 AP with a strict 12 AP cap', class: 'iop', level: 200,
    note: 'Contradictory on purpose: no valid build exists.', goals: [['ap', 13, 3, 12, true], ['mp', 6, 3, 6], ['strength', 800]] },

  // ── Player orders, pasted as order codes ────────────────────────────────
  { id: 'player-str-crit-res', group: 'player', tier: 'quick', title: 'Iop 1,500 Strength, 75% critical, 150 critical damage, resistances, 2,000 initiative', class: 'iop', level: 200,
    note: 'The player\'s own order (2026-12-08). Rings-only exos (up to 3), own leys. First run: 12 of 14 minimums (1,285 Strength, 39% Fire).',
    order: 'f1.eyJvIjp7ImV4byI6eyJhcCI6dHJ1ZSwibXAiOnRydWUsInJhbmdlIjp0cnVlLCJvbmx5T25SaW5nIjp0cnVlLCJtYXhDb3VudCI6M30sInRyYW5zY2VuZGVuY2UiOnRydWUsIm1heExldmVsIjoyMDAsImFzc3VtZUZ1bGx5U2Nyb2xsZWQiOnRydWUsInBhc3NpdmVzIjoib2ZmIiwicGFzc2l2ZUV4Y2x1ZGVkIjpbXSwicGFzc2l2ZU92ZXJyaWRlcyI6e30sImNvbXBhbmlvbkJvbnVzQ2FuZGlkYXRlcyI6W10sImludGVuc2l0eSI6Im1hc3RlciIsImN1c3RvbSI6eyJ0aHJlYWRzIjo0LCJjYXBTZWMiOjEyMCwic3RhbGxTZWMiOjIwfSwibGVnZW5kYXJ5Ijp0cnVlLCJleGNsdWRlZEtpbmRzIjpbXSwicHJvRXhvIjpmYWxzZSwicHJvRXhvTGluZXMiOlsicmVzRWxlbWVudGFsIiwibWVsZWVSZXNpc3RQZXJjZW50IiwicmFuZ2VkUmVzaXN0UGVyY2VudCIsInNwZWxsRGFtYWdlUGVyY2VudCIsIndlYXBvbkRhbWFnZVBlcmNlbnQiLCJtZWxlZURhbWFnZVBlcmNlbnQiLCJyYW5nZWREYW1hZ2VQZXJjZW50Il0sInByb0V4b0NhcHMiOnt9LCJwcm9FeG9NYXgiOjIsImRhbWFnZSI6eyJvbiI6ZmFsc2UsImhpdCI6ImV4cGVjdGVkIiwic3BlbGxzIjpbXX0sImRyYWNvcnVuZXMiOnRydWV9LCJzIjpbWyJhcCIsMTIsNTAwLDEyLDBdLFsibXAiLDYsNTAwLDYsMF0sWyJyYW5nZSIsNiwyNTAsNiwwXSxbIm1heEhwIiw1MDAwLDEsMCwwXSxbInN0cmVuZ3RoIiwxNTAwLDUsMCwwXSxbImVhcnRoRGFtYWdlIiwxNTAsMjUsMCwwXSxbImNyaXRDaGFuY2UiLDc1LDUwLDEwMCwwXSxbImNyaXREYW1hZ2UiLDE1MCwyNSwwLDBdLFsibmV1dHJhbFJlc1BlcmNlbnQiLDEwLDMwLDUwLDBdLFsiZWFydGhSZXNQZXJjZW50Iiw0MCwzMCw1MCwwXSxbImZpcmVSZXNQZXJjZW50Iiw0MCwzMCw1MCwwXSxbIndhdGVyUmVzUGVyY2VudCIsMzAsMzAsNTAsMF0sWyJhaXJSZXNQZXJjZW50IiwzMCwzMCw1MCwwXSxbImluaXRpYXRpdmUiLDIwMDAsMSwwLDBdXX0' },
  { id: 'player-cra-str-crit-res', group: 'player', tier: 'full', title: 'Cra 1,700 Strength, 75% critical, 150 critical damage, resistances, pro exos, Dracorunes', class: 'cra', level: 200,
    note: 'The player\'s own order (2026-12-18). Rings-only exos (up to 3), 2 pro exos, Dracorunes, own leys. The player\'s run on Master intensity: quality -562. First bench run (Standard): quality -592, 7 of 13 minimums (5 of 6 Range, Strength with Power 1,674 of 1,700, 97 of 100 Earth Damage).',
    order: 'f1.eyJvIjp7ImV4byI6eyJhcCI6dHJ1ZSwibXAiOnRydWUsInJhbmdlIjp0cnVlLCJzdW1tb25zIjpmYWxzZSwib25seU9uUmluZyI6dHJ1ZSwibWF4Q291bnQiOjN9LCJ0cmFuc2NlbmRlbmNlIjp0cnVlLCJtYXhMZXZlbCI6MjAwLCJhc3N1bWVGdWxseVNjcm9sbGVkIjp0cnVlLCJwYXNzaXZlcyI6Im9mZiIsInBhc3NpdmVFeGNsdWRlZCI6W10sInBhc3NpdmVPdmVycmlkZXMiOnt9LCJjb21wYW5pb25Cb251c0NhbmRpZGF0ZXMiOltdLCJpbnRlbnNpdHkiOiJtYXN0ZXIiLCJjdXN0b20iOnsidGhyZWFkcyI6NCwiY2FwU2VjIjoxMjAsInN0YWxsU2VjIjoyMH0sImxlZ2VuZGFyeSI6dHJ1ZSwiZXhjbHVkZWRLaW5kcyI6W10sInByb0V4byI6dHJ1ZSwicHJvRXhvTGluZXMiOlsicmVzRWxlbWVudGFsIiwibWVsZWVSZXNpc3RQZXJjZW50IiwicmFuZ2VkUmVzaXN0UGVyY2VudCIsInNwZWxsRGFtYWdlUGVyY2VudCIsIndlYXBvbkRhbWFnZVBlcmNlbnQiLCJtZWxlZURhbWFnZVBlcmNlbnQiLCJyYW5nZWREYW1hZ2VQZXJjZW50Il0sInByb0V4b0NhcHMiOnt9LCJwcm9FeG9NYXgiOjIsImRhbWFnZSI6eyJvbiI6ZmFsc2UsImhpdCI6ImV4cGVjdGVkIiwic3BlbGxzIjpbMTMzMzgsMTMzNDAsMTMzNjMsMTMzNTIsMTMzNDIsMTMzMzQsMTMzMzUsMTMzNTksMTMzNjAsMTMzNDMsMTMzNTgsMTMzMzAsMTMzNjQsMTMzNDUsMTMzNzAsMTMzNDYsMjk3NTVdfSwiZHJhY29ydW5lcyI6dHJ1ZX0sInMiOltbImFwIiwxMiwxMDAwLDEyLDBdLFsibXAiLDYsMTAwMCw2LDBdLFsicmFuZ2UiLDYsMjUwLDYsMF0sWyJtYXhIcCIsNTAwMCwxLDAsMF0sWyJzdHJlbmd0aCIsMTcwMCw1LDAsMF0sWyJlYXJ0aERhbWFnZSIsMTAwLDI1LDAsMF0sWyJjcml0Q2hhbmNlIiw3NSw1MCwxMDAsMF0sWyJjcml0RGFtYWdlIiwxNTAsMjUsMCwwXSxbIm5ldXRyYWxSZXNQZXJjZW50IiwxMCwzMCw1MCwwXSxbImVhcnRoUmVzUGVyY2VudCIsNDAsMzAsNTAsMF0sWyJmaXJlUmVzUGVyY2VudCIsNDAsMzAsNTAsMF0sWyJ3YXRlclJlc1BlcmNlbnQiLDMwLDMwLDUwLDBdLFsiYWlyUmVzUGVyY2VudCIsMzAsMzAsNTAsMF1dfQ' },
]

/** One scenario per kept Explore build: its own order, and the build as the target to match. */
const EXPLORE: Scenario[] = (exploreBuilds as ExploreBuild[]).map((b, i) => ({
  id: `explore-${b.buildId.slice(0, 8)}`,
  group: 'explore',
  tier: i === 0 ? 'quick' : 'full',
  title: `${b.class} ${b.level}: “${b.name}”`,
  class: b.class as Scenario['class'],
  level: b.level,
  goals: b.goals,
  reference: { buildId: b.buildId, name: b.name, equipped: b.equipped },
}))

export const SCENARIOS: Scenario[] = [...HANDMADE, ...EXPLORE]

export function scenariosFor(tier: 'quick' | 'full', only?: string[]): Scenario[] {
  const list = SCENARIOS.filter(s => tier === 'full' || s.tier === 'quick')
  return only?.length ? list.filter(s => only.some(o => s.id === o || s.id.startsWith(o) || s.group === o)) : list
}
