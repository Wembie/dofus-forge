# Sakaï benchmark and damage mode: handoff (2027-01-01)

Where the work on M199 stands, so another agent can pick it up. Read
`README.md` in this folder first: it covers the benchmark, Sarava3's
rules, the formula check and the runs. The plan and its checkboxes are in
`docs/ROADMAP.md`, section "M199".

## Goal

Sarava3 (developer of the Sakaï optimizer) published a benchmark of 38
searches: the highest combo damage under stat minimums. Sakaï finds all 38
in 0.2 to 1.3 s. RoxxSolver finds 19 and Bouftimal 18. We want The Forger to
reach all 38 with times close to Sakaï's, then tell Sarava3 once it is
released.

## Status

| Step | State |
|---|---|
| Formula check (optimum gears scored with our formula) | 38/38 exact |
| First run, old engine | 10/38 |
| Exact neighbourhood search (3ad082c7) | 27/38, median 9.7 s to the final best |
| Dracorune variant collapse (agent, uncommitted) | in progress, see below |
| Measure in the browser (WASM, 12 Workers) | not done |
| Release plus message to Sarava3 | not done |

Misses after 3ad082c7: #10, #21, #22, #24, #27, #33 to #38. Most are hard
Dracorune searches that reach 97 to 99.6%. Results vary a little from one
run to the next, so compare several seeds before drawing conclusions.

## Shipped on dev (pending release 0.4.71)

- 350c16ce and 896af11b: engine weapon hits and the automatic combo (Beta).
- bf698a88: Sakaï runner (`sakai.ts`, `formula.ts`, `run.ts`).
- 01f42289: rules Sarava3 confirmed in game:
  - a primordial set and its Dofus stack their stats (2 Guira pieces plus
    the Crimson Dofus give 160 Power); the Dofus passive applies once;
  - Dracorunes never convert Neutral, for damage or resistance.

  The README note about Neutral Ivory on #32/#38 comes from before this
  fix and is out of date. Saved builds that hold a Neutral Ivory keep it
  in their data, but the rune is ignored on load.
- 3ad082c7: exact neighbourhood search in damage mode
  (`rust-optimizer/src/forge/exact.rs`).
- 476c8133: roadmap M199.
- 5c01bfb1: choose which Dracorunes and transcendence runes The Forger
  searches (default: all).
- 73d9b9ea: "What the damage counts" block in damage mode (passives, buffs
  between casts, enemy resistances per element, "Benchmark rules" button).
  Built by Codex. When an order uses resistances, `product_form` returns
  None, so the exact search is skipped and the plain search runs.

## In progress: Dracorune variant collapse

A background agent works on branch `worktree-agent-ab1c24e065e2b9e25` (a
worktree under `.claude/worktrees/`). It is based on 476c8133, so it does
not include 5c01bfb1 or 73d9b9ea. Its changes are still uncommitted, in
`rust-optimizer/src/forge/exact.rs` (about 700 lines), `forge.rs` and
`tests/forge_bench.rs`:

- Dracorune families: the variants of one item count as a single item;
- dominance pruning;
- partial neighbourhoods;
- tangent rebuild.

The unit tests pass. Last report: the tangent rebuild fired too often (268
times, 153 s on #37), so the agent was reducing it. After that fix it
planned to run the 38 searches, the forge bench and the WASM build. On 3
seeds the misses were 0.2 to 0.5% better than before, and #35 was reached
once; not 38/38 yet.

To integrate it:
1. Commit on its branch, then cherry-pick onto dev. Expect conflicts in
   `forge.rs` and in the WASM binaries, because 73d9b9ea changed
   `damage.rs` and `forge.rs`. For the binaries, keep either side, then
   rebuild.
2. Rebuild the WASM (see below). `node scripts/build-wasm.mjs --check` must
   pass.
3. In `rust-optimizer/`, run `cargo test --release` and
   `cargo clippy --all-targets`.
4. At the repo root, run `npx tsc -b`, `npx vitest run` (full), the build
   and `node scripts/check-budget.mjs`.
5. Rerun the 38 searches, then update the README table and add a
   changelog note.

## Still to do (M199)

- Speed: the median is 9.7 s against Sakaï's 0.2 to 1.3 s. The first ideas
  are the Dracorune collapse and starting the exact search sooner.
- Measure in the browser: the native runner is faster than WASM, so our
  published times are optimistic.
- #30 is 0.06% above the optimum with no Neutral Ivory, cause unknown
  (rounding or another rule). Recheck it after the Neutral fix.
- Check the Pygmachia cap.
- Check in the browser the new UI: the rune pickers and the "What the
  damage counts" block.
- Optional: count saved builds that hold a Neutral Ivory. Use a read-only
  query only; never run a writing RPC against production.
- `/classes/iop` is 0.2 kB over the budget locally only (CI passes). The
  likely cause is a `VITE_` variable in the local `.env`.
- Once released, tell Sarava3: the thread settings (Custom: 11 threads plus
  Turbo, 1 min, stop after 90 s without a gain), the cast count per spell
  and the new results.

## How to run

```sh
# the 38 searches (12 Workers = Sakaï's thread cap), results in bench/sakai/.work/results.json
npx tsx --tsconfig tsconfig.bench.json bench/sakai/run.ts --workers 12
npx tsx --tsconfig tsconfig.bench.json bench/sakai/run.ts --only 35,37 --workers 12 --keep
# rerun a kept input by hand
BENCH_INPUT=<file> cargo test --release --test forge_bench -- --ignored --exact exact_order --nocapture
# turn the exact search off to compare
BENCH_NO_EXACT=1 ...
# formula check
npx tsx --tsconfig tsconfig.bench.json bench/sakai/formula.ts
```

Benchmark rules, as Sarava3 stated them:
- expected hit (spell crit plus build crit), combo damage = sum of casts;
- no buffs, no passives, a target with no resistances;
- each line's damage is the average of its min and max roll;
- melee/ranged comes from the search, not from the spell;
- strict minimums, AP and MP exos, no transcendence, Dracorunes only when
  the search allows them;
- level 200, every characteristic scrolled, at most 12 threads.

## WASM build on Windows

On this Windows machine `cargo install wasm-pack` fails: the GNU toolchain
has no dlltool, and schannel fails its revocation checks. Use the prebuilt
MSVC binaries instead:
- wasm-pack 0.15.0;
- wasm-bindgen-cli 0.2.130 (it must match the `wasm-bindgen` version in
  `Cargo.lock`);
- binaryen version_117.

Put their folders and `~/.cargo/bin` on PATH, then run
`node scripts/build-wasm.mjs` and `node scripts/build-wasm.mjs --check`.
If `public/wasm/*.d.ts` or `*.js` differ only in line endings, revert them.

## Codex CLI

Codex CLI 0.180.0 is installed globally and logged in with ChatGPT. It
reads `~/.codex/config.toml`, which sets gpt-6.2-astra with `xhigh`
reasoning, and that effort uses up the quota fast: the damage-rules task
took 186k tokens and ran out at the commit step. Pass
`-c model_reasoning_effort=high` and ask it to run only the tests for what
it touched; the integrator runs the full suite.

```sh
codex exec -C <worktree> --approve-for-me --add-dir "<repo>/.git" - < prompt.md
```

`--sandbox` conflicts with `--approve-for-me`. In the prompt, tell it not
to edit VERSION, the changelogs or the roadmap, and to commit without any
co-author line.

## Repo rules to keep

- Version: main is 0.4.70 and dev is 0.4.71 (pending). Every feat/fix
  reuses 0.4.71; the commit body line is
  `Version: 0.4.71 (pending release, unchanged)`. See `docs/VERSIONING.md`.
- Every feat/fix updates `docs/CHANGELOG.md`, `src/data/changelog.ts` and
  `public/changelog/{es,fr,pt}.json`, with the same notes in the same
  order. Write the notes for players: es with voseo, fr with "vous", pt
  with "você", no long dashes.
- No Co-Authored-By line or AI footer in commits or PRs (the owner asked
  for this explicitly).
- Other sessions work on dev in parallel: stage your own files by explicit
  path. Never run `git add -A`, and never stash the whole tree.
- After each change, push to `origin dev` and run `graphify update .`.
