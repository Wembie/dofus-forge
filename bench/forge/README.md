# Forge bench

Runs a fixed set of Forge orders through the Rust engine the site ships and
compares what it finds with a committed baseline. It answers one question
for every engine change: does the Forge find builds at least as good as
before, on the same orders and the same game data?

```sh
pnpm bench:forge                        # quick tier: 15 scenarios, 1 seed (CI runs it on PRs)
pnpm bench:forge:full                   # every scenario, 3 seeds (before a release; 1–3 h)
pnpm bench:forge --only pvp-meta        # a group, scenario ids or id prefixes (repeatable)
pnpm bench:forge --list                 # what a tier runs
pnpm bench:forge --update               # accept the results as the baseline
pnpm bench:forge:full --jobs 6          # 6 order seeds at once (each uses 4 threads)
```

A stopped run (Ctrl+C, the PC turned off) resumes where it left off when
started again with the same engine, bench and data (`--fresh` starts over).

Needs Node and a Rust toolchain (`rustup`; CI pins 1.99.0). The report is printed and
written to `bench/forge/.work/<tier>-report.md`, the raw results to
`bench/forge/.work/<tier>-latest.json`.

## The class guides' gear

`pnpm forge:guides` (`guide.ts`) runs the guides' own orders through the
same runner: one per element at levels 20, 50, 80, 110, 140, 170 and 200,
plus a PvP order per element at 200, on the site's current game data (not
the pin). Below 200 the orders leave out exos, transcendence runes and
Dracorunes. The builds go to `public/data/class-gear.json`, which every
class guide reads; the run is skipped when the game version, the items, the
sets and the orders are unchanged (`--force` forges again, `--only fire-110,pvp-air-200` redoes
some). The data workflow runs it after every game data update.

## What a run measures

For each scenario and seed, `rust-optimizer/tests/forge_bench.rs` reproduces
a Standard run of the site: 4 Workers of 24 islands, the hammer pass every
30 generations, the ring migration every 41, then the final 3 s tempering.
It records:

- the best build (score, minimums met, items with their Dracorunes, exos and
  transcendence runes, the order's stats) and the best build meeting every
  minimum;
- the generation (and time) of the first build meeting every minimum;
- the best scores at a few generations (10, 50, 150, and 300 in full), to see
  how fast the search climbs;
- the five best final scores, the evaluations made and the times;
- for Explore scenarios, the real build scored with the same order;
- any build that fails the engine's own verification.

Quick runs 150 generations per seed, full 300.

## Comparing with the baseline

The runner is deterministic: forges run in parallel between fixed sync
points and tempering reads a simulated clock (0.2 ms per read, about what
the WASM build manages in a browser). The same engine on the same data
gives the same builds on any machine, so a change in quality always comes
from the engine.

A seed's result is ranked by: meeting every minimum, then minimums met, then
score. A scenario is

- **better** when a seed improved and none got worse,
- **worse** when any seed got worse (the run fails),
- **broken** when a build fails verification (the run fails),
- **equal** or **new** (no baseline yet).

Times depend on the machine: they are reported, never judged. Compare them
only between two runs on the same machine.

When an engine change makes a scenario worse on purpose (a trade for speed,
a fix that removes an impossible build), run the tier with `--update` and
commit the baseline with the change, saying why in the PR.

## In the cloud: A/B by shards

`.github/workflows/forge-bench.yml` runs the bench on GitHub Actions as an
A/B. The runner of this change's engine and the runner of the base engine
are built once; every order seed (scenario × seed) goes to one of up to 20
shard jobs, which runs it with **both** engines on the same machine. A merge
job joins the shards and compares the two engines order by order.

| When | Tier | Base |
|---|---|---|
| push to `dev` touching the engine (`rust-optimizer/src`), the TypeScript that builds an order (`src/features/optimizer/*.ts`, `src/engine`) or the bench; not the UI (`.tsx`), texts, tests or docs | full | the commit before the push |
| PR into `dev` | quick | the PR's base |
| PR into `main` | full | the PR's base |
| Actions → Forge bench → Run workflow | quick or full | any branch, tag or commit (default `main`) |

The report (job summary, PR comment, `forge-bench-<tier>` artifact) gives
for each order the score before → after with Δ and Δ % per seed, minimums
met, the first valid build and both builds, and on top the median and mean
Δ %, the biggest gain and drop and the seeds that gained or lost validity.
Every seed that got worse is rescored (`rescore.ts`): the old build scored
with the new engine's rules. A **rule change** (the old build breaks a
corrected game rule, or is now worth less) is accepted; a **search
regression** (the old build is still legal and worth more) goes on to a
confirm job: both engines run that order again up to 12 seeds (4–12 in the
full tier, 2–12 in the quick one), one job per order and engine, all at once.
With 3 seeds, any change that moves the search's path makes some orders
"drop" by luck; the regression holds, and fails the run, only when the
order's median is not higher and its 12 seeds rank lower than luck explains
1 time in 100 (`confirm.ts`, `dropHolds`). It used to hold on any lower
median over 6 seeds, which failed 10 orders when 0.4.69 ran against itself
with other seeds. Simulated on the 24 measured seeds of 15 unsteady orders, an
unchanged engine now fails about 1 run in 10 (it was almost every run), and a
real drop (Iop Earth damage reaching the best build 10 times in 24 instead of
24) is caught 93% of the time (81% before). Smaller drops are easier to miss.
A build that fails verification or a shard that did not finish fails
the run too.

When the change edits the TypeScript that builds the orders (the workflow's
`ORDER_INPUTS`: everything `prepare.ts` loads from `src`), the base side runs
from a checkout of the base commit with this change's bench in it
(`base-tree.sh`), so its orders come from its own TypeScript. The two sides may
then score by other rules (a weight, a minimum, an item), and a raw score can
go up on a worse build. So `cross.ts` scores every build that changed by both
sides' rules and compares builds only under one side's at a time:

- the base's build is worth more **by this change's own rules**: search
  regression, confirmed with more seeds as above, and it fails the run;
- the new build is worth less **by the base's rules** only: what the edit
  costs. It does not fail the run (a corrected rule does this on purpose), but
  the PR comment gets a warning with the number of orders.

This only happens on such a change; it adds the base's order check to the plan
job and one engine start (1 to 2 s) per changed build and side to the merge.
When the base's TypeScript cannot run this change's bench, both sides share
this change's and the comment says the edit is not covered. The Forge page's
own steps (`useForge.ts`, the Worker) never run in the bench: `prepare.ts`
mirrors them for both sides.

Two controls are reported without failing: the base engine against the
baseline committed at the base, and this change against its own committed
baseline (does the committed baseline still match what the engine finds?).

The same steps run locally:

```sh
pnpm bench:forge --tier full --plan                                   # {"units":234,"shard":["1/20",…]}
pnpm bench:forge --tier full --shard 3/20 --out out/head-3of20.json   # one shard, not compared
pnpm bench:forge --merge out/head-*.json --out head.json              # join the shards
pnpm bench:forge --merge head.json --against base.json                # compare with another run
tsx --tsconfig tsconfig.bench.json bench/forge/rescore.ts --latest bench/forge/.work/full-latest.json --baseline base.json --ids regressed.json
pnpm bench:forge --tier full --only pvm-tank --seeds 4,5,6 --out extra/head-pvm-tank.json   # more seeds
tsx --tsconfig tsconfig.bench.json bench/forge/confirm.ts --head bench/forge/.work/full-latest.json --base base.json --ids regressed.json extra/*.json
```

`--runner <file>` runs an already built runner, `--engine <sha>` names it in
the results. A shard is a slice of the order seeds, balanced by each seed's
time (longest first, to the least loaded shard) in the run given with
`--weights`, else the committed baseline; the workflow passes its newest
cloud run of the tier, since times on the work PC predict cloud times poorly
(correlation 0.53 against 0.82 between two cloud runs),
so every machine finishes at about the same time; the runner is
deterministic per seed, so the joined shards give the same builds as one
whole run. Adding an order adds shards, not time, and needs no workflow
change.

Each run caches its engine's joined results, keyed by the bench (orders,
settings, game data), the runner harness, the TypeScript that builds the
orders and the engine's sources. When the
base engine already ran with the same bench (the commit before a push to
`dev` is the previous push), its results come from the cache and only the
new engine runs: about half the time. Changing the bench runs both again.

The first cloud full (2026-12-14, 20 shards of 4 vCPU, both engines, round
robin) took 33 min with the slowest shard at 26 min. Balanced by the
baseline's times it still took 31 min (shards of 9 to 26 min): the PC's
times were the wrong weights. Balanced by the previous cloud run, each
engine's slowest shard takes about 9 min.

## Game data

Items, sets and spells are read from the commit in `pin.json`, not from the
working tree: the hourly data refresh must not move the baseline. To move
to a new game version, point `pin.json` at a commit that has it and
regenerate both baselines (`--update`, quick then full) in one PR.

## Scenarios

`scenarios.ts`, one id per order (a baseline is keyed by id: changing an
order means a new id or a new baseline). Groups:

| Group | What it holds |
|---|---|
| `pvm-meta` | PvM meta builds in stats mode: mono and multi element, full critical, heals, tank, pushback, summons, AP/MP removal, prospecting |
| `pvp-meta` | PvP builds: damage with 35–50% resistances, parry, lock, dodge, critical and melee/ranged resistance, HP |
| `damage` | Damage mode: expected, normal and critical hits, mono and four elements, combined with PvP minimums |
| `options` | One Air order with each Forge option changed: Dracorunes, transcendence, exos, pro exos, passives, legendary, kinds, scrolls |
| `levels` | Levels 60, 100, 150, 180 and a level cap on items |
| `constraints` | Pinned, banned and locked pieces, strict caps |
| `edge` | Impossible, trivial, contradictory and very long orders |
| `explore` | Real public builds from Explore, each turned into the order it meets; the build itself is scored with the same order |
| `player` | Orders players placed, pasted as order codes |

Demands come from Explore (51 public builds on 3.8.2.5) and community
guides: 12 AP / 6 MP, 4,400–5,500 HP (tanks 6,000–7,200), one element at
1,000–1,300 or several at 300–700, 35–45% PvP resistance, AP removal
100–217, parry 60–140, critical 70–100%. Many scenarios ask above that, so
some minimums are missed today: the bench shows how close the search gets
and whether a change brings it closer.

### Adding a scenario

- Write the order in `scenarios.ts` (`goals`, `options`, `damage`, picks),
  or paste an order code from the Forge's *Share order* into `order`.
- `tier: 'quick'` only if it is worth running on every PR (keep quick under
  16 scenarios and a few minutes).
- Run it (`pnpm bench:forge --tier full --only <id> --update`) and commit
  the baselines.

### Explore builds

`explore-builds.json` holds the kept Explore builds (id, name, class, level,
equipped items and the order derived from them). To refresh or add some:

```sh
BENCH_SUPABASE_URL=… BENCH_SUPABASE_KEY=<public anon key> pnpm bench:forge:explore <build id> …
```

Only public builds are read.
