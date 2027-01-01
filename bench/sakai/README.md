# Sakaï benchmark

`sakai-benchmark-2026-12-31.json` is the benchmark file Sakaï publishes at
<https://sakai.tools/benchmark> so anyone can repeat its test: three Dofus gear
optimizers (Sakaï, RoxxSolver, Bouftimal) on the same 38 damage searches,
60 seconds each. Dofus Forge was left out of that first round because the
Forger could not yet take a number of casts per spell. The file is kept
as downloaded on 2026-12-31 (names are in French).

## What each search holds

`problems` is a list of 38 searches:

| Field | Meaning |
|---|---|
| `class`, `element` | Class and element played (`Iop`/`feu`, `Crâ`/`feu`, `Eniripsa`/`air`, `Enutrof`/`eau`, `Sacrieur`/`terre`, `Féca`/`air`, `Sram`/`feu`) |
| `level` | Difficulty: `facile`, `difficile`, `tirée au hasard` (random draw), `très difficile` |
| `dracorunes` | Whether Dracorunes are allowed |
| `spells` | The combo as `[spell name, casts]`; 33 of the 38 repeat a spell |
| `range` | `true` for a ranged combo, `false` for melee |
| `min` | Minimums the gear must meet (AP, MP, range, crit, vitality, lock, dodge, % resistances) |
| `optimum` | The highest damage Sakaï's exhaustive search found |
| `gear`, `points` | A full set of gear that reaches `optimum`, and its characteristic points |
| `results` | Whether each optimizer reached the optimum, in how many seconds, or what share of it |

## The rules Sakaï applies to every optimizer

- Level 200 character, every characteristic scroll at 100, perfect rolls.
- One AP exo and one MP exo, no other magesmithy, no boosts, no Dofus
  passives or legendary bonuses.
- Characteristic points distributed by each optimizer.
- One 60 second run per search, on an AMD Ryzen 7 7730U laptop (8 cores,
  16 threads), a fresh headless Chrome profile per search.
- Damage recomputed the same way for all: each roll floored, then every
  percentage bonus applied.

## Use here

1. Check the damage formula: equip each search's `gear` and `points` in the
   engine and compare the damage with `optimum`. A difference there is a
   formula or rounding difference, not a search problem.
2. Run the 38 searches through the Forger with a 60 second cap, once it takes
   casts per spell, and count how many reach `optimum` and how fast.
