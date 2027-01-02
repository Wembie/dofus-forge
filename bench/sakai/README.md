# Sakaï benchmark

Current status and next steps for whoever continues: [HANDOFF.md](HANDOFF.md).

Everything about the Sakaï optimizer benchmark and what Dofus Forge needs to
take part in it: how it reached us, what the benchmark measures, its rules
and results, the 38 searches, what the Forger lacks today, the open
questions for the benchmark's author and the plan.

## How it started (2027-01-01)

**Sarava3**, who builds the Sakaï optimizer and runs the benchmark, wrote to
the owner of Dofus Forge on Discord:

- They are benchmarking the Dofus gear optimizers with the same searches for
  every tool.
- Testing Dofus Forge, they could only run **20 of the 38 searches**: the
  Forger cannot use the same spell several times in a combo. They asked
  whether there is a way they missed and, if not, whether it will be added,
  so Dofus Forge can be part of the full comparison. They offered to share
  Dofus Forge's results.
- They are gathering the optimizer creators on one Discord server, with a
  private creators' section to discuss damage formulas, rounding, game
  updates and the benchmark, so every tool is tested in good conditions with
  the right settings. Spanish or English are both fine there. (The invite is
  not kept in this public repo.)

The owner replied, asked which searches could not be run and how the spell
part works, and joined the server. In the creators' section Sarava3 said they
are translating the methodology into English and Spanish (already online in
French at <https://sakai.tools/benchmark>) and that, after talking with the
DofusChan creator, they will add DofusChan's exhaustive search later.

Reply to send there (the owner will run the 38 searches at home and look at
how to add cast counts first):

> Hey, thanks for the methodology and the benchmark.json! I'm out right now,
> but when I get home I'll run the 38 searches on Dofus Forge myself. I'm
> also looking at how to add cast counts per spell (2× this, 1× that), since
> that's what blocks the other 18 searches.
>
> A few questions so I match your setup:
> 1. Is the damage the expected value (crit chance mixed in), or the normal
>    hit? Some searches ask for 75% crit as a minimum.
> 2. Is a combo just the sum of its casts, or do you apply buffs between them?
> 3. Rounding: you floor each roll and then apply all the % bonuses, right?
>    Anything else I should match, like flat damage or resistances?
> 4. For melee/ranged, do you take it from the search ("à distance") or from
>    the spell's range?
>
> I'll ping you once it's in so you can test it. Thanks!

### Sarava3's answers (2027-01-01)

1. **Expected value.** The crit minimum (like 75%) is the build's raw crit
   stat; a spell's own crit adds to it (a 15% spell with 75% gear crits 90%
   of the time).
2. **Sum of the casts.** No buffs between them, no passive effects from
   Dofus or trophies. The full explanation is on the site's game-mechanics
   page.
3. **Target with no resistances**, and the damage of a line is the average
   of its min roll and its max roll.
4. **Melee/ranged comes from the search**, not the spell: in the JSON,
   `"range": true` is ranged, `false` is melee.

They also said to run it with strict minimums, the most threads available,
and the options that only slow the search unchecked (transcendence runes;
Dracorunes only where the search uses them: 14 of the 38 do). On their side
they capped the optimizers at 12 of the machine's 16 threads.

## Damage formula check (2027-01-01)

`formula.ts` equips each search's `gear` and `points` with the site's stat
engine (`buildStats`, level 200, every scroll) and scores the combo with the
Forger's damage (`spellHits`, expected hit, the search's range, the sum of
the casts):

```sh
npx tsx --tsconfig tsconfig.bench.json bench/sakai/formula.ts
```

**34 of 38 match `optimum` exactly** (to the hundredth). The other 4 (#1,
#23, #26, #29) are 3.1 to 3.8% lower, and all of them, and only they, wear
two or more pieces of **Guira's Ashes** with the **Crimson Dofus** (Dofus
Pourpre). That set is primordial: its 2-piece bonus is +80 Power, the same
+80 Power the Crimson Dofus gives. Dofus Forge subtracts the overlap when
both are worn (`primordialStatsInput` in `src/engine/primordial.ts`); Sakaï
counts both. Without that rule the 4 match exactly too. Which one the game
does is not verified yet: a question for the creators' channel or an in-game
check.

## Running the 38 searches

`run.ts` places each search as a Forger order and runs it through the native
runner of `bench/forge` (the site's engine, 4 Workers, the Standard run's
hammer and tempering), one search at a time:

- minimums as strict goals with no weight (the score is the combo's damage);
- damage mode, expected hit, the combo's spells with their casts as weights,
  the search's melee/ranged;
- AP and MP exos (up to 2), no transcendence, no pro exos, no item passives,
  legendary items allowed (the optimum gears wear some, like Meriana's
  Clairvoyance) but no legendary bonus, every characteristic scrolled,
  Dracorunes as the search says;
- the site's current game data (`public/data`), not the bench pin.

The best build meeting every minimum is scored with the same formula and
compared with `optimum` and with the optimum gear scored under Dofus Forge's
primordial rule.

```sh
npx tsx --tsconfig tsconfig.bench.json bench/sakai/run.ts --workers 12   # all 38, 300 generations, Sakaï's 12 threads
npx tsx --tsconfig tsconfig.bench.json bench/sakai/run.ts --only 1,22 --generations 600
```

Each row gives `bestAtS`, when the final best first showed up (the time
Sakaï's table reports, to the nearest sync of the Forges), next to the total
time. `--keep` keeps one runner input per search, to rerun one by hand with
`exact_order` (`BENCH_INPUT=… cargo test --release --test forge_bench --
--ignored --exact exact_order --nocapture`).

Results go to `bench/sakai/.work/results.json` (not committed).

### First run (2027-01-01, dev at 0.4.71)

4 Workers (the site's Standard on a small machine), 300 generations, one
search at a time on a 12-thread Windows PC, native runner (faster than the
site's WASM, so the times are optimistic). "Reached": the build found scores
at least `optimum`, both scored with Sakaï's primordial rule.



- **10 of 38 reached**: #6, #15, #16, #19, #20, #25, #26, #30, #32, #38
  (Sakaï 38, RoxxSolver 19, Bouftimal 18 in their table).
- Every search stopped by itself in 8 to 43 s, well under the 60 s limit:
  the misses are the search settling too early, not the time.
- #30, #32 and #38 score slightly above `optimum` (0.06 to 0.13% over).
  #32 and #38 put **Ivory Dracorunes from Neutral** (Neutral resistance
  moved to Earth, Water or Fire) on War's Treads, War's Fortress and Joyous
  Seizers, which frees other pieces for damage while meeting the resistance
  minimums. None of the 38 optimum gears uses a Neutral Ivory, so Sakaï most
  likely does not allow it. The game's text ("transforme les résistances
  élémentaires d'un élément sur un objet vers un autre au choix") does not
  settle whether Neutral counts; Dofus Forge allows it
  (`src/engine/dracorunes.ts`). #30 (+0.06%) uses no Neutral Ivory: to check
  (rounding or another rule).
- With Dofus Forge's primordial rule, the builds found on #1, #23, #26 and
  #29 beat Sakaï's optimum gear (100.9 to 103.6%): if the game subtracts the
  Guira/Crimson overlap, those optimums are not the best gear.
- Next: the same run with 12 Workers (Sakaï's cap) and more generations, to
  tell a search limit from a time limit.

### Exact neighbourhood search (2027-01-01)

Damage-mode orders now also run an exact search in the engine
(`rust-optimizer/src/forge/exact.rs`): a branch and bound over the free
slots, with an upper bound on the damage of everything below a node (a
log-space tangent of the damage at the best build so far, crit chance split
in bands, Lagrange multipliers for the minimums and the band's crit chance,
set bonuses as a Lagrangian over slot prices, item conditions checked). A
full proof over the whole catalog is out of reach in 60 s (each 1% the bound
is lowered multiplies the tree by about 8), so it searches neighbourhoods of
the best build exactly: 2 to 4 groups of slots at random, the rest kept,
more groups as neighbourhoods go by without a better build. Every build it
finds is scored by the Forge itself and joins the hall. Orders it cannot
bound (weapon hits, melee and ranged mixed, pets, pro exos, passives, strict
caps) keep the plain search. The native runner gives each Forge 2M nodes as
soon as it has a build meeting the order, then 100k per generation
(`BENCH_NO_EXACT=1` turns it off); the site's Workers give it 40% of each
step.

12 Workers, 300 generations, one search at a time on the same 12-thread PC:
**27 of 38 reached** (was 10 with 4 Workers and no exact search; 18 with the
exact search and 4 Workers). All 20 searches without Dracorunes but #10
(99.09%); misses: #10, #21 (97.57%), #22 (95.71%), #24 (99.62%), #27
(99.10%), #33 (99.60%), #34 (99.12%), #35 (99.33%), #36 (98.62%), #37
(97.34%), #38 (99.45%), mostly the hard Dracorune searches, whose pools hold
one copy of an item per Dracorune. Time to the final best: 1.2 to 40 s
(median 9.7 s); no search proves its build optimal.

## The file

`sakai-benchmark-2026-12-31.json` is the file the benchmark page offers so
anyone can repeat the test, kept as downloaded on 2026-12-31 (names in
French; `sakai.tools` refuses automated downloads, so it was saved by hand).
`{ date, problems }`, where `problems` holds the 38 searches:

| Field | Meaning |
|---|---|
| `class`, `element` | Class and element played (`Iop`/`feu`, `Crâ`/`feu`, `Eniripsa`/`air`, `Enutrof`/`eau`, `Sacrieur`/`terre`, `Féca`/`air`, `Sram`/`feu`) |
| `level` | Difficulty: `facile` (easy), `difficile` (hard), `tirée au hasard` (random draw), `très difficile` (very hard) |
| `dracorunes` | Whether Dracorunes are allowed |
| `spells` | The combo as `[spell name, casts]`; 33 of the 38 repeat a spell (only the 5 Sacrieur searches do not) |
| `range` | `true` for a ranged combo, `false` for melee |
| `min` | Minimums the gear must meet: `actionPoints`, `movementPoints`, `range`, `criticalHit`, `vitality`, `tackleBlock` (lock), `tackleEvade` (dodge), `earth/fire/water/airElementResistPercent` |
| `optimum` | The highest damage of the combo, found by Sakaï's exhaustive search |
| `gear` | A full set of gear that reaches `optimum`: `[item]`, or `[item, "Dracorune Ivoire, air vers eau"]` when a Dracorune is applied |
| `points` | Characteristic points of that gear (e.g. `{ "Intelligence": 398 }`) |
| `results` | Per optimizer: `{ optimal: true, seconds }` when it reached the optimum, otherwise `{ optimal: false, percent }`; `own: true` when its gear is at least as good with its own rounding |

## What the benchmark measures

The question: for a given combo of spells and conditions, which full set of
gear deals the most damage? For each search an exhaustive search first finds
the maximum. A set is optimal only if it deals exactly that damage.

Sakaï runs the test and also develops one of the three optimizers, so the
page publishes the method, the rules and every result for anyone to check.
The random and very hard searches are the most neutral (Sakaï had never seen
them); the easy ones were picked by the Sakaï team and the hard ones come from
a list used to help develop Sakaï.

### Results (maximums reached)

| Searches | Sakaï | RoxxSolver | Bouftimal |
|---|---|---|---|
| Easy (14) | 14 | 10 | 10 |
| Hard (14) | 14 | 5 | 4 |
| Random draw (6) | 6 | 4 | 3 |
| Very hard (4) | 4 | 0 | 1 |
| All (38) | 38 | 19 | 18 |

### Machine

Lenovo ThinkPad laptop on mains power; AMD Ryzen 7 7730U, 8 cores, 16
threads, 4.5 GHz max; 22 GB usable memory; Ubuntu 24.04, headless Google
Chrome 158 with a fresh profile per search; one search at a time, using the
whole processor.

### Rules, the same for every optimizer

- Level 200 character, every characteristic scroll at 100, perfect rolls.
- 1 AP exo and 1 MP exo, no other magesmithy, no boosts, no Dofus passives or
  legendary items.
- Characteristic points distributed automatically by each optimizer.
- Quick search of at most 60 seconds, one attempt. The run stops at the time
  limit, after checking the gear.
- Every condition of the proposed gear is checked (minimum requirements and
  item conditions). All 114 results are valid.
- Each set's damage is recomputed with the same formula for all: each roll is
  floored, then every percentage bonus is applied, which gives the values the
  sites show, with some rounding differences.
- Versions tested on 2026-12-30 and 31: Sakaï `137486e0` (Dec 31),
  RoxxSolver 1.9.2 (Dofus 3.8.4.9 data), Bouftimal (DofusDB data of
  2026-12-13).

### How a search is run

1. Pick a row. Enter the class, the spells and the number of casts, melee or
   ranged as stated.
2. Set the row's minimums, turn on the AP and MP exos and set Dracorunes as
   the row says. Leave magesmithy runes, boosts and item passives off.
3. Leave characteristics on automatic distribution.
4. Set the duration to 60 seconds, run it and note when the damage stops
   rising.
5. Compare with the row's maximum. The gear that reaches it is shown and can
   be equipped elsewhere to check the damage.

Sakaï itself is invite-only (sign in with Discord and ask for access); the
search on its home page works without an account.

### What the test does not say

- One attempt per search. The optimizers are partly random, so a second run
  could do slightly better or worse.
- The timer starts when the page loads. RoxxSolver's and Bouftimal's screens
  are read five times a second, so their time can be up to 0.2 s over the
  real one. Sakaï is started from its code, not with a click.
- The optimizers do not round damage the same way, and which one the game
  uses is not verified yet. With its own rounding, RoxxSolver's gear is at
  least as good as Sakaï's on 4 searches counted as misses, and Bouftimal's on
  1 (`own: true`).
- Sakaï changed its rounding on Dec 31. The 38 maximums were checked again
  and the search rerun. The other two tools' results are from Dec 30: on 35
  searches the best gear stayed the same, on 2 they missed it both before and
  after, and the last one (a random Fire Cra) was rerun on Dec 31.
- A first version: 38 searches are not enough to separate two close
  optimizers.
- Other optimizers exist. DofusChan is not included because some of its
  Dracorune gear is not comparable yet, DofGen shows a score instead of
  damage, and **Dofus Forge does not let you choose the number of casts**.
- The Earth Iop and Water Enutrof searches first planned were not measured in
  this round.

## What Dofus Forge lacks today

- **Casts per spell** (done in 0.4.71, the − n + stepper). Before it, the Forger's damage mode took a list of spells and
  dropped repeats (`sanitizeDamage` in `src/features/optimizer/forgeConfig.ts`
  keeps a `Set` of spell ids), so `2× Épée Destructrice, 1× Couperet` can only
  be entered as one of each, which changes which gear is best.
- The engine already weighs spells: `damageWire` in
  `src/features/optimizer/forgeDamage.ts` sends `weight: 1` for every spell,
  and `DamageModel::new` in `rust-optimizer/src/damage.rs` scores
  `weight / total` per spell. Sending the cast count as the weight ranks the
  gear the same way as the sum of the casts without touching the engine. The
  score is the damage per cast, averaged over the combo; to compare with
  `optimum` it must be multiplied by the total number of casts.
- To check against the benchmark, not assumed yet:
  - Melee/ranged: the Forger derives it from each spell's range
    (`rangeKind(s.maxRange)`); the benchmark states it per search.
  - Rounding: the Forger rounds each spell's total (`Math.round` in
    `spellHits`); the benchmark floors each roll before the % bonuses.
  - Elements: `damageWire` averages a spell's lines over the played elements
    (`avg(s.normal, elements)`).
  - Expected damage vs normal hit, and no buffs between casts.
  - The Forger's limits: only the AP and MP exos, no transcendence or pro
    exos, Dracorunes on or off, no Dofus passives or legendary bonus, and a
    60 second cap (custom intensity has `capSec`).

## Plan

1. **Damage formula first.** Equip each search's `gear` and `points` in the
   engine and compare the combo's damage with `optimum` (e.g. 3141.95 for
   search 1). A difference is a formula or rounding difference, to settle
   before any search is timed.
2. **Casts per spell in the Forger.** A ×1, ×2, ×3… count on each combo
   spell, saved with the order and sent as the spell's weight; tests and
   changelog in the pending version.
3. **Run the 38 searches** with the benchmark's rules and a 60 second cap, one
   at a time, and report maximums reached and time to reach them, as the
   benchmark's table does. A `run.ts` here will map each search to a Forger
   order (spell and item names matched through `public/data/fr`).
4. **Tell Sarava3** once it is in, so Dofus Forge can be measured in the next
   round.

## The 38 searches

Generated from the JSON. Sakaï, RoxxSolver, Bouftimal: seconds to reach the
optimum, or the share of it reached in 60 s.

| # | Class | Difficulty | Dracorunes | Combo | Range | Minimums | Optimum | Sakaï | RoxxSolver | Bouftimal |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Iop feu | easy | no | 2× Épée Destructrice, 1× Couperet | ranged | 12 AP, 6 MP | 3141.95 | 0.72 s | 99.78 % | 4.2 s |
| 2 | Crâ feu | easy | no | 2× Flèche Explosive, 1× Flèche de Barrage | ranged | 12 AP, 5 MP, 75 crit % | 2903 | 0.21 s | 0.42 s | 6.19 s |
| 3 | Eniripsa air | easy | no | 2× Mot Fleuri, 1× Mot Espiègle | ranged | 12 AP, 6 MP, 30 earth res %, 30 fire res %, 30 water res %, 30 air res % | 2775.59 | 0.26 s | 7.37 s | 16.39 s |
| 4 | Enutrof eau | easy | no | 2× Pelle Aurifère, 2× Lancer de Pièces | ranged | 12 AP, 6 MP, 3 range | 3259.8 | 0.24 s | 0.39 s | 99.94 % |
| 5 | Sacrieur terre | easy | no | 1× Entaille, 1× Ravage | melee | 12 AP, 6 MP, 4500 vit | 2424.22 | 0.24 s | 1.19 s | 14.59 s |
| 6 | Féca air | easy | no | 2× Frisson, 2× Typhon | ranged | 12 AP, 6 MP, 20 earth res %, 20 fire res %, 20 water res %, 20 air res % | 3479.7 | 0.22 s | 0.8 s | 15.59 s |
| 7 | Sram feu | easy | no | 2× Sournoiserie, 2× Effraction | ranged | 12 AP, 6 MP, 80 dodge | 3161.56 | 0.26 s | 0.97 s | 6.39 s |
| 8 | Iop feu | hard | no | 2× Épée Destructrice, 1× Couperet | ranged | 12 AP, 5 MP, 48 earth res %, 48 fire res %, 50 water res %, 41 air res % | 2704.3 | 0.44 s | 6.98 s | 26.39 s |
| 9 | Crâ feu | hard | no | 2× Flèche Explosive, 1× Flèche de Barrage | ranged | 12 AP, 5 MP, 50 earth res %, 37 fire res %, 46 water res %, 38 air res %, 20 dodge | 2458.53 | 0.35 s | 1.99 s | 99.01 % |
| 10 | Eniripsa air | hard | no | 2× Mot Fleuri, 1× Mot Espiègle | ranged | 12 AP, 6 MP, 50 earth res %, 50 fire res %, 50 water res %, 44 air res %, 20 lock | 2366.79 | 0.39 s | 99.84 % (≥ with its own rounding) | 97.27 % |
| 11 | Enutrof eau | hard | no | 2× Pelle Aurifère, 2× Lancer de Pièces | ranged | 12 AP, 6 MP, 46 earth res %, 50 fire res %, 44 water res %, 50 air res % | 2711.65 | 0.36 s | 99.12 % | 22.99 s |
| 12 | Sacrieur terre | hard | no | 1× Entaille, 1× Ravage | melee | 12 AP, 6 MP, 45 earth res %, 31 fire res %, 43 water res %, 44 air res %, 1 range | 2174.3 | 0.22 s | 99.03 % | 99.03 % |
| 13 | Féca air | hard | no | 2× Frisson, 2× Typhon | ranged | 12 AP, 5 MP, 50 earth res %, 44 fire res %, 39 water res %, 42 air res %, 20 lock | 2961 | 0.43 s | 4.57 s | 98.95 % |
| 14 | Sram feu | hard | no | 2× Sournoiserie, 2× Effraction | ranged | 12 AP, 6 MP, 48 earth res %, 48 fire res %, 48 water res %, 48 air res %, 50 crit % | 2666.84 | 0.26 s | 4.17 s | 99.42 % |
| 15 | Iop feu | random | no | 2× Épée Destructrice, 1× Couperet | ranged | 11 AP, 6 MP, 12 earth res %, 36 fire res %, 35 water res %, 44 air res %, 76 lock | 3093.07 | 0.27 s | 0.6 s | 42.19 s |
| 16 | Crâ feu | random | no | 2× Flèche Explosive, 1× Flèche de Barrage | ranged | 11 AP, 6 MP, 29 earth res %, 35 fire res %, 12 water res %, 34 air res %, 41 lock | 2850.02 | 0.71 s | 99.97 % (≥ with its own rounding) | 99.97 % (≥ with its own rounding) |
| 17 | Eniripsa air | random | no | 2× Mot Fleuri, 1× Mot Espiègle | ranged | 11 AP, 6 MP, 49 earth res %, 38 fire res %, 29 water res %, 22 air res %, 61 dodge, 3 range | 2732.47 | 0.31 s | 98.87 % | 98.91 % |
| 18 | Sacrieur terre | random | no | 1× Entaille, 1× Ravage | melee | 11 AP, 6 MP, 13 earth res %, 14 air res %, 52 lock, 4000 vit | 2523.95 | 0.21 s | 0.81 s | 7.19 s |
| 19 | Féca air | random | no | 2× Frisson, 2× Typhon | ranged | 12 AP, 6 MP, 15 fire res %, 25 water res %, 37 air res %, 3 range | 3397.59 | 0.23 s | 0.97 s | 15.39 s |
| 20 | Sram feu | random | no | 2× Sournoiserie, 2× Effraction | ranged | 12 AP, 5 MP, 44 earth res %, 46 water res %, 11 air res %, 1 range | 2933.49 | 0.31 s | 1.39 s | 99.58 % |
| 21 | Iop feu | very hard | yes | 2× Épée Destructrice, 1× Couperet | ranged | 12 AP, 6 MP, 44 earth res %, 44 fire res %, 50 water res %, 40 air res %, 59 dodge, 56 crit %, 4850 vit | 2802.78 | 0.46 s | 98.13 % | 85.17 % |
| 22 | Crâ feu | very hard | yes | 2× Flèche Explosive, 1× Flèche de Barrage | ranged | 12 AP, 6 MP, 42 earth res %, 41 fire res %, 40 water res %, 44 air res %, 4500 vit, 47 lock, 4 range | 2397.33 | 1.32 s | 99.97 % (≥ with its own rounding) | 89.63 % |
| 23 | Eniripsa air | very hard | yes | 2× Mot Fleuri, 1× Mot Espiègle | ranged | 12 AP, 6 MP, 42 earth res %, 40 fire res %, 47 water res %, 42 air res %, 4400 vit, 55 crit % | 2569.62 | 1.22 s | 99.94 % | 38.58 s |
| 24 | Enutrof eau | very hard | yes | 2× Pelle Aurifère, 2× Lancer de Pièces | ranged | 12 AP, 6 MP, 43 earth res %, 45 fire res %, 45 water res %, 45 air res %, 4200 vit, 52 dodge | 2983.03 | 0.72 s | 98.3 % | 94.5 % |
| 25 | Iop feu | easy | yes | 2× Épée Destructrice, 1× Couperet | ranged | 12 AP, 6 MP | 3275.28 | 0.63 s | 1.38 s | 4.19 s |
| 26 | Crâ feu | easy | yes | 2× Flèche Explosive, 1× Flèche de Barrage | ranged | 12 AP, 5 MP, 75 crit % | 2955.46 | 0.44 s | 99.9 % (≥ with its own rounding) | 7.39 s |
| 27 | Eniripsa air | easy | yes | 2× Mot Fleuri, 1× Mot Espiègle | ranged | 12 AP, 6 MP, 30 earth res %, 30 fire res %, 30 water res %, 30 air res % | 2949.57 | 0.35 s | 99.1 % | 37.59 s |
| 28 | Enutrof eau | easy | yes | 2× Pelle Aurifère, 2× Lancer de Pièces | ranged | 12 AP, 6 MP, 3 range | 3357.28 | 0.44 s | 1.81 s | 7.39 s |
| 29 | Sacrieur terre | easy | yes | 1× Entaille, 1× Ravage | melee | 12 AP, 6 MP, 4500 vit | 2474.68 | 0.39 s | 5.17 s | 99.93 % |
| 30 | Féca air | easy | yes | 2× Frisson, 2× Typhon | ranged | 12 AP, 6 MP, 20 earth res %, 20 fire res %, 20 water res %, 20 air res % | 3653.45 | 0.42 s | 15.4 s | 99.86 % |
| 31 | Sram feu | easy | yes | 2× Sournoiserie, 2× Effraction | ranged | 12 AP, 6 MP, 80 dodge | 3325.57 | 0.66 s | 98.5 % | 98.96 % |
| 32 | Iop feu | hard | yes | 2× Épée Destructrice, 1× Couperet | ranged | 12 AP, 5 MP, 48 earth res %, 48 fire res %, 50 water res %, 41 air res % | 2890.87 | 0.41 s | 21.1 s | 33.19 s |
| 33 | Crâ feu | hard | yes | 2× Flèche Explosive, 1× Flèche de Barrage | ranged | 12 AP, 5 MP, 50 earth res %, 37 fire res %, 46 water res %, 38 air res %, 20 dodge | 2688.68 | 0.54 s | 99.77 % | 92.73 % |
| 34 | Eniripsa air | hard | yes | 2× Mot Fleuri, 1× Mot Espiègle | ranged | 12 AP, 6 MP, 50 earth res %, 50 fire res %, 50 water res %, 44 air res %, 20 lock | 2494.03 | 0.52 s | 99.23 % | 99.11 % |
| 35 | Enutrof eau | hard | yes | 2× Pelle Aurifère, 2× Lancer de Pièces | ranged | 12 AP, 6 MP, 46 earth res %, 50 fire res %, 44 water res %, 50 air res % | 2969.72 | 0.57 s | 99.32 % | 40.19 s |
| 36 | Sacrieur terre | hard | yes | 1× Entaille, 1× Ravage | melee | 12 AP, 6 MP, 45 earth res %, 31 fire res %, 43 water res %, 44 air res %, 1 range | 2298.43 | 0.49 s | 97.26 % | 96.21 % |
| 37 | Féca air | hard | yes | 2× Frisson, 2× Typhon | ranged | 12 AP, 5 MP, 50 earth res %, 44 fire res %, 39 water res %, 42 air res %, 20 lock | 3178.6 | 0.58 s | 97.84 % | 97.88 % |
| 38 | Sram feu | hard | yes | 2× Sournoiserie, 2× Effraction | ranged | 12 AP, 6 MP, 48 earth res %, 48 fire res %, 48 water res %, 48 air res %, 50 crit % | 2878.55 | 0.65 s | 99.67 % | 99.72 % |
