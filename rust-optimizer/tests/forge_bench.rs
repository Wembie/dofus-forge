// Forge bench runner (see bench/forge/README.md). Not run by default.
//
// bench/forge/run.ts prepares every order in TypeScript exactly as the Forge
// does (same config, passives, damage spells and Dracorune variants) and
// runs this once per order:
//   BENCH_INPUT=<prepared order.json> BENCH_OUTPUT=<results.jsonl> \
//     cargo test --release --test forge_bench -- --ignored --exact run_order
//
// It reproduces the site's Workers deterministically: `workers` forges with
// their own seeds, the same hammer pass every HAMMER generations, the same
// ring migration every MIGRATION_EVERY generations and the same final
// tempering. Forges run in parallel between fixed sync points and tempering
// uses a simulated clock, so the same input gives the same results on every
// machine. Wall-clock times are measured too, but only compare on one machine.
use dofus_forge_optimizer::forge::{Forge, MIGRATION_EVERY, TIDY_MS};
use dofus_forge_optimizer::optimizer_types::{BuildResult, CatalogCondition, CatalogItem, CatalogSet, OptimizerBuildBase, OptimizerConfig};
use dofus_forge_optimizer::stat_map::stat_key;
use dofus_forge_optimizer::stats::get_stat;
use dofus_forge_optimizer::types::StatBlock;
use serde::Deserialize;
use serde_json::{json, Value};
use std::cell::Cell;
use std::collections::HashMap;
use std::io::Write;
use std::time::Instant;

/// Generations between two checks of the merged best (first valid build,
/// checkpoints, migration). Small enough to time the first valid build.
const SYNC_EVERY: u64 = 5;
const EXACT_NODES: u64 = 100_000;
const EXACT_UPFRONT: u64 = 2_000_000;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Input {
    id: String,
    seeds: Vec<u64>,
    workers: usize,
    /// Generation counts to record, ascending; the last one is the budget.
    checkpoints: Vec<u64>,
    hammer_every: u64,
    hammer_ms: f64,
    temper_ms: f64,
    /// Simulated milliseconds per clock read while tempering.
    clock_step: f64,
    /// Stats to report for each recorded build.
    watch: Vec<String>,
    config: OptimizerConfig,
    items: Vec<CatalogItem>,
    sets: Vec<CatalogSet>,
    base: OptimizerBuildBase,
    /// A real build to score with the same order (from Explore), if any.
    #[serde(default)]
    reference: Option<HashMap<String, i64>>,
    /// Exact-search nodes per generation in damage mode (0 turns it off).
    #[serde(default = "default_exact_nodes")]
    exact_nodes: u64,
    /// Exact-search nodes each Forge spends at once, as soon as it has a
    /// build meeting the order, before the generations go on.
    #[serde(default = "default_exact_upfront")]
    exact_upfront: u64,
}

fn default_exact_nodes() -> u64 {
    EXACT_NODES
}

fn default_exact_upfront() -> u64 {
    EXACT_UPFRONT
}

fn simulated_clock(step: f64) -> impl Fn() -> f64 {
    let t = Cell::new(0.0);
    move || {
        let now = t.get();
        t.set(now + step);
        now
    }
}

fn describe(r: &BuildResult, watch: &[String]) -> Value {
    let stats: serde_json::Map<String, Value> = watch.iter().map(|k| (k.clone(), json!(get_stat(&r.stats, k)))).collect();
    json!({
        "score": r.score,
        "meetsRequired": r.meets_required,
        "requirementsMet": r.requirements_met,
        "requirementsTotal": r.requirements_total,
        "equipped": r.equipped,
        "exo": r.exo,
        "runes": r.runes,
        "allocated": r.allocated,
        "scrolled": r.scrolled,
        "stats": stats,
    })
}

struct Merged {
    best: Option<BuildResult>,
    best_valid: Option<BuildResult>,
}

/// What the combat passives of a build add to its sheet, by stat: the game
/// checks equip conditions out of combat, without them.
fn worn_passives(input: &Input, r: &BuildResult) -> HashMap<String, i64> {
    let worn: Vec<i64> = r.equipped.values().filter_map(|id| input.items.iter().find(|it| it.ankama_id == *id)).map(|it| it.identity_id.unwrap_or(it.ankama_id)).collect();
    let granted = input.sets.iter().filter_map(|set| {
        let mut pieces: Vec<i64> = worn.iter().copied().filter(|id| set.items.contains(id)).collect();
        pieces.sort_unstable();
        pieces.dedup();
        set.dofus_id.filter(|id| pieces.len() >= 2 && !worn.contains(id))
    });
    let mut ids: Vec<i64> = worn.iter().copied().chain(granted).collect();
    ids.sort_unstable();
    ids.dedup();
    let items = input.config.passive_effects.iter().filter(|p| ids.contains(&p.id)).flat_map(|p| &p.effects);
    let pet = r.pet_bonus.iter().filter_map(|c| input.config.pet_bonuses.iter().find(|p| p.id == c.id && p.value == c.value)).flat_map(|p| &p.effects);
    let mut out = HashMap::new();
    for e in items.chain(pet) {
        if let Some(key) = stat_key(&e.stat) {
            *out.entry(snake_to_camel(key)).or_default() += e.value();
        }
    }
    out
}

/// Equip conditions of the worn items, read from the result's own stat sheet
/// less its combat passives.
/// `Forge::verify` checks minimums and caps; this covers what it does not: a
/// build claimed wearable (`conditions_ok`) the game would refuse to equip.
fn condition_errors(items: &[CatalogItem], level: i64, equipped: &HashMap<String, i64>, stats: &StatBlock, passives: &HashMap<String, i64>, conditions_ok: bool) -> Vec<String> {
    if !conditions_ok {
        return Vec::new();
    }
    let worn: Vec<&CatalogItem> = equipped.values().filter_map(|id| items.iter().find(|it| it.ankama_id == *id)).collect();
    let mut per_set: HashMap<i64, i64> = HashMap::new();
    for it in &worn {
        if let Some(set) = it.set_id {
            *per_set.entry(set).or_default() += 1;
        }
    }
    let active_sets = per_set.values().filter(|&&n| n >= 2).count() as i64;
    let mut errors = Vec::new();
    for it in &worn {
        if it.restriction.as_deref() == Some("unequippable") {
            errors.push(format!("{} worn but no player can equip it", it.name));
        }
        if let Some(other) = it.only_set.and_then(|set| worn.iter().find(|o| o.set_id != Some(set))) {
            errors.push(format!("{} worn with {}, outside its only set", it.name, other.name));
        }
        // None: a condition the engine cannot read either.
        let check = |c: &CatalogCondition| -> Option<(bool, i64)> {
            let actual = match c.stat.as_str() {
                "Be level {0} or higher" => level,
                "Set bonus" => active_sets,
                // stat_key names fields in snake_case, get_stat reads them in camelCase
                s => {
                    let key = snake_to_camel(stat_key(s)?);
                    get_stat(stats, &key) - passives.get(&key).copied().unwrap_or(0)
                }
            };
            let ok = match c.operator.as_str() {
                ">" => actual > c.value,
                "<" => actual < c.value,
                ">=" => actual >= c.value,
                "<=" => actual <= c.value,
                _ => actual == c.value,
            };
            Some((ok, actual))
        };
        for c in it.conditions.iter().flatten() {
            let known: Vec<(&CatalogCondition, (bool, i64))> = std::iter::once(c).chain(&c.alternatives).filter_map(|o| Some((o, check(o)?))).collect();
            if !known.is_empty() && known.iter().all(|(_, (ok, _))| !ok) {
                let failed: Vec<String> = known.iter().map(|(o, (_, actual))| format!("{} {} {} fails at {actual}", o.stat, o.operator, o.value)).collect();
                errors.push(format!("{} worn but its condition {}", it.name, failed.join(" or ")));
            }
        }
    }
    errors
}

fn snake_to_camel(key: &str) -> String {
    let mut out = String::with_capacity(key.len());
    let mut upper = false;
    for ch in key.chars() {
        if ch == '_' {
            upper = true;
        } else if upper {
            out.extend(ch.to_uppercase());
            upper = false;
        } else {
            out.push(ch);
        }
    }
    out
}

// Every build meeting the order first, as the page ranks them: its score can
// be below 0 when a stat without a minimum is.
fn ranks_above(a: &BuildResult, b: &BuildResult) -> bool {
    (a.meets_required, a.score) > (b.meets_required, b.score)
}

fn merged(forges: &[Forge]) -> Merged {
    let mut best: Option<BuildResult> = None;
    let mut best_valid: Option<BuildResult> = None;
    for f in forges {
        for r in f.results() {
            if best.as_ref().is_none_or(|b| ranks_above(&r, b)) {
                best = Some(r.clone());
            }
            if r.meets_required && best_valid.as_ref().is_none_or(|b| r.score > b.score) {
                best_valid = Some(r);
            }
        }
    }
    Merged { best, best_valid }
}

fn run_seed(input: &Input, seed: u64) -> Value {
    let started = Instant::now();
    let mut forges: Vec<Forge> = std::thread::scope(|s| {
        let handles: Vec<_> = (0..input.workers)
            .map(|w| {
                let seed = seed.wrapping_mul(0x9E37_79B9).wrapping_add(w as u64);
                s.spawn(move || Forge::new(input.config.clone(), input.items.clone(), input.sets.clone(), input.base.clone(), seed))
            })
            .collect();
        handles.into_iter().map(|h| h.join().expect("forge init panicked")).collect()
    });
    let init_ms = started.elapsed().as_secs_f64() * 1000.0;

    let budget = *input.checkpoints.last().expect("at least one checkpoint");
    let mut last_hammer = vec![0u64; input.workers];
    // BENCH_NO_EXACT=1: the generations alone, for an A/B against the exact search.
    let no_exact = std::env::var("BENCH_NO_EXACT").is_ok_and(|v| v == "1");
    let exact_nodes = if no_exact { 0 } else { input.exact_nodes };
    let mut upfront = vec![if no_exact { 0 } else { input.exact_upfront }; input.workers];
    // When the final best valid score first showed up.
    let mut best_at: (f64, f64) = (f64::NEG_INFINITY, 0.0);
    let mut wave = 0u64;
    let mut generation = 0u64;
    let mut next_checkpoint = 0usize;
    let mut checkpoints = Vec::new();
    let mut first_valid: Option<Value> = None;
    while generation < budget {
        let target = (generation + SYNC_EVERY).min(budget);
        std::thread::scope(|s| {
            for (w, ((forge, last), up)) in forges.iter_mut().zip(last_hammer.iter_mut()).zip(upfront.iter_mut()).enumerate() {
                s.spawn(move || {
                    let clock = simulated_clock(input.clock_step);
                    while forge.generation() < target {
                        forge.run_generation();
                        while *up > 0 {
                            let spent = forge.exact_step((*up).min(50_000), w as u64);
                            if spent == 0 {
                                break;
                            }
                            *up = up.saturating_sub(spent);
                        }
                        if exact_nodes > 0 {
                            forge.exact_step(exact_nodes, w as u64);
                        }
                        if forge.generation() - *last >= input.hammer_every {
                            *last = forge.generation();
                            forge.temper(input.hammer_ms, &clock);
                        }
                    }
                });
            }
        });
        generation = target;
        let ms = started.elapsed().as_secs_f64() * 1000.0;
        let m = merged(&forges);
        if let Some(b) = &m.best_valid {
            if b.score > best_at.0 + 1e-9 {
                best_at = (b.score, ms);
            }
        }
        if first_valid.is_none() && m.best_valid.is_some() {
            first_valid = Some(json!({ "generation": generation, "ms": ms }));
        }
        while next_checkpoint < input.checkpoints.len() && generation >= input.checkpoints[next_checkpoint] {
            checkpoints.push(json!({
                "generation": input.checkpoints[next_checkpoint],
                "ms": ms,
                "bestScore": m.best.as_ref().map(|b| b.score),
                "bestValidScore": m.best_valid.as_ref().map(|b| b.score),
                "requirementsMet": m.best.as_ref().map(|b| b.requirements_met),
            }));
            next_checkpoint += 1;
        }
        // Ring migration: each forge's emigrants go to the next one.
        if input.workers > 1 && generation / MIGRATION_EVERY > wave {
            wave = generation / MIGRATION_EVERY;
            let emigrants: Vec<_> = forges.iter().map(Forge::emigrants).collect();
            for (i, builds) in emigrants.iter().enumerate() {
                forges[(i + 1) % input.workers].inject(builds);
            }
        }
    }

    let search_ms = started.elapsed().as_secs_f64() * 1000.0;
    let finish_started = Instant::now();
    let pair_ms = std::sync::Mutex::new(Vec::<f64>::new());
    let pair_ms = &pair_ms;
    std::thread::scope(|s| {
        for forge in forges.iter_mut() {
            s.spawn(move || {
                let clock = simulated_clock(input.clock_step);
                forge.temper(input.temper_ms, &clock);
                let t = Instant::now();
                forge.pair_pass();
                pair_ms.lock().unwrap().push(t.elapsed().as_secs_f64() * 1000.0);
                forge.tidy(TIDY_MS, &clock);
            });
        }
    });
    let finish_ms = finish_started.elapsed().as_secs_f64() * 1000.0;
    let shallow = merged(&forges);
    let mut shallow_top: Vec<f64> = forges.iter().flat_map(Forge::results).map(|r| r.score).collect();
    shallow_top.sort_by(|a, b| b.total_cmp(a));
    let deep_started = Instant::now();
    for forge in forges.iter_mut() {
        forge.deepen_runes();
        forge.results();
    }
    let deep_ms = deep_started.elapsed().as_secs_f64() * 1000.0;
    let total_ms = started.elapsed().as_secs_f64() * 1000.0;

    let mut errors = Vec::new();
    for f in &forges {
        for r in f.results() {
            if let Err(e) = f.verify(&r) {
                errors.push(e);
            }
            errors.extend(condition_errors(&input.items, input.base.level, &r.equipped, &r.stats, &worn_passives(input, &r), r.conditions_ok));
        }
    }
    let m = merged(&forges);
    // A build that first meets every minimum during the final temper has no
    // generation of its own: report the budget and flag it.
    if first_valid.is_none() && m.best_valid.is_some() {
        first_valid = Some(json!({ "generation": budget, "ms": total_ms, "temper": true }));
    }
    if let Some(b) = &m.best_valid {
        if b.score > best_at.0 + 1e-9 {
            best_at = (b.score, total_ms);
        }
    }
    let mut finals: Vec<BuildResult> = forges.iter().flat_map(Forge::results).collect();
    finals.sort_by(|a, b| b.score.total_cmp(&a.score));
    let reference = input.reference.as_ref().map(|equipped| {
        let (result, unreachable) = forges[0].assess(equipped);
        json!({ "result": result.as_ref().map(|r| describe(r, &input.watch)), "unreachable": unreachable })
    });
    json!({
        "id": input.id,
        "seed": seed,
        "initMs": init_ms,
        "searchMs": search_ms,
        "totalMs": total_ms,
        "evaluations": forges.iter().map(|f| f.report().evaluations).sum::<u64>(),
        "firstValid": first_valid,
        "bestAtMs": m.best_valid.as_ref().map(|_| best_at.1),
        "checkpoints": checkpoints,
        "best": m.best.as_ref().map(|r| describe(r, &input.watch)),
        "bestValid": m.best_valid.as_ref().map(|r| describe(r, &input.watch)),
        "topScores": finals.iter().take(5).map(|r| r.score).collect::<Vec<_>>(),
        "shallow": { "best": shallow.best.as_ref().map(|r| r.score), "bestMet": shallow.best.as_ref().map(|r| r.requirements_met), "bestValid": shallow.best_valid.as_ref().map(|r| r.score), "topScores": shallow_top.iter().take(5).collect::<Vec<_>>() },
        "deepMs": deep_ms,
        "finishMs": finish_ms,
        "pairMs": pair_ms.lock().unwrap().iter().cloned().fold(0.0, f64::max),
        "reference": reference,
        "verifyErrors": errors,
    })
}

#[test]
fn flags_a_worn_item_whose_condition_the_sheet_breaks() {
    let spear: CatalogItem = serde_json::from_value(json!({
        "ankama_id": 19267, "name": "Corrupted Spear", "level": 200, "type": "Spear", "slot": "weapon", "effects": [], "set_id": null,
        "conditions": [{ "stat": "Agility", "operator": ">", "value": 299 }, { "stat": "% Critical", "operator": ">", "value": 20 }, { "stat": "Be level {0} or higher", "operator": ">", "value": 199 }]
    }))
    .unwrap();
    let items = [spear];
    let equipped = HashMap::from([("weapon".to_string(), 19267)]);
    let none = HashMap::new();
    let mut stats = StatBlock { agility: 300, crit_chance: 21, ..Default::default() };
    assert!(condition_errors(&items, 200, &equipped, &stats, &none, true).is_empty());
    // 300 Agility of which 100 come from a passive: the game sees 200.
    assert_eq!(condition_errors(&items, 200, &equipped, &stats, &HashMap::from([("agility".to_string(), 100)]), true).len(), 1);
    stats.agility = 299;
    stats.crit_chance = 20;
    let errors = condition_errors(&items, 199, &equipped, &stats, &none, true);
    assert_eq!(errors, [
        "Corrupted Spear worn but its condition Agility > 299 fails at 299",
        "Corrupted Spear worn but its condition % Critical > 20 fails at 20",
        "Corrupted Spear worn but its condition Be level {0} or higher > 199 fails at 199",
    ]);
    // A build that never claimed to be wearable is the engine's own business
    assert!(condition_errors(&items, 199, &equipped, &stats, &none, false).is_empty());
}

#[test]
fn any_alternative_of_a_condition_makes_a_worn_item_legal() {
    let hat: CatalogItem = serde_json::from_value(json!({
        "ankama_id": 1, "name": "Hat", "level": 200, "type": "Hat", "slot": "hat", "effects": [], "set_id": null,
        "conditions": [{ "stat": "AP", "operator": "<", "value": 12, "or": [{ "stat": "MP", "operator": "<", "value": 6 }] }]
    }))
    .unwrap();
    let errors = |ap, mp| condition_errors(std::slice::from_ref(&hat), 200, &HashMap::from([("hat".to_string(), 1)]), &StatBlock { ap, mp, ..Default::default() }, &HashMap::new(), true);
    assert!(errors(12, 5).is_empty() && errors(11, 6).is_empty());
    assert_eq!(errors(12, 6), ["Hat worn but its condition AP < 12 fails at 12 or MP < 6 fails at 6"]);
}

#[test]
#[ignore]
fn run_order() {
    let path = std::env::var("BENCH_INPUT").expect("BENCH_INPUT: a prepared order (see bench/forge/run.ts)");
    let output = std::env::var("BENCH_OUTPUT").expect("BENCH_OUTPUT: the results file to append to");
    let input: Input = serde_json::from_str(&std::fs::read_to_string(&path).expect("read BENCH_INPUT")).expect("parse BENCH_INPUT");
    let mut file = std::fs::OpenOptions::new().create(true).append(true).open(&output).expect("open BENCH_OUTPUT");
    for &seed in &input.seeds {
        let line = run_seed(&input, seed);
        writeln!(file, "{line}").expect("write BENCH_OUTPUT");
        eprintln!("[forge_bench] {} seed {seed} done", input.id);
    }
}

/// Scores one given build (BENCH_EQUIPPED: slot -> item id, Dracorune variants
/// by their prepared id) under a prepared order with the current engine, to
/// tell a search regression from a rule change (bench/forge/rescore.ts).
#[test]
#[ignore]
fn rescore_build() {
    let input: Input = serde_json::from_str(&std::fs::read_to_string(std::env::var("BENCH_INPUT").expect("BENCH_INPUT")).unwrap()).unwrap();
    let equipped: HashMap<String, i64> = serde_json::from_str(&std::env::var("BENCH_EQUIPPED").expect("BENCH_EQUIPPED")).unwrap();
    let mut forge = Forge::new(input.config.clone(), input.items.clone(), input.sets.clone(), input.base.clone(), 1);
    // As at the end of a run: without it a build scores up to 1% less than the search reported.
    forge.deepen_runes();
    let (result, unreachable) = forge.assess(&equipped);
    let conditions = result.as_ref().map(|r| condition_errors(&input.items, input.base.level, &r.equipped, &r.stats, &worn_passives(&input, r), r.conditions_ok)).unwrap_or_default();
    println!("{}", json!({
        "result": result.as_ref().map(|r| describe(r, &input.watch)),
        "conditionsOk": result.as_ref().map(|r| r.conditions_ok),
        "unreachable": unreachable,
        "conditionErrors": conditions,
    }));
}

/// Measures how many clock reads tempering makes per real millisecond on
/// this machine, to pick the bench's simulated clock step once.
#[test]
#[ignore]
fn calibrate_clock() {
    let path = std::env::var("BENCH_INPUT").expect("BENCH_INPUT");
    let input: Input = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
    let mut forge = Forge::new(input.config.clone(), input.items.clone(), input.sets.clone(), input.base.clone(), 1);
    for _ in 0..30 {
        forge.run_generation();
    }
    let reads = Cell::new(0u64);
    let start = Instant::now();
    let clock = || {
        reads.set(reads.get() + 1);
        start.elapsed().as_secs_f64() * 1000.0
    };
    forge.temper(1000.0, &clock);
    let ms = start.elapsed().as_secs_f64() * 1000.0;
    println!("clock reads per real ms: {:.2} ({} reads in {ms:.0} ms)", reads.get() as f64 / ms, reads.get());
}

/// Runs the exact search of damage mode alone on a prepared order
/// (BENCH_INPUT), after EXACT_GENS generations (default 30), for at most
/// EXACT_SECS seconds (default 60), and prints how far it got.
#[test]
#[ignore]
fn exact_order() {
    let input: Input = serde_json::from_str(&std::fs::read_to_string(std::env::var("BENCH_INPUT").expect("BENCH_INPUT")).unwrap()).unwrap();
    let gens: u64 = std::env::var("EXACT_GENS").ok().and_then(|v| v.parse().ok()).unwrap_or(30);
    let secs: f64 = std::env::var("EXACT_SECS").ok().and_then(|v| v.parse().ok()).unwrap_or(60.0);
    let started = Instant::now();
    let mut forge = Forge::new(input.config.clone(), input.items.clone(), input.sets.clone(), input.base.clone(), 1);
    for _ in 0..gens {
        forge.run_generation();
    }
    let start_score = forge.best_score();
    let search_start = Instant::now();
    let mut last = 0.0;
    loop {
        let done = forge.exact_step(20_000, 0) == 0;
        let t = search_start.elapsed().as_secs_f64();
        if done || t > secs {
            break;
        }
        if t - last > 5.0 {
            last = t;
            let (nodes, leaves, _) = forge.exact_stats();
            eprintln!("[exact] {t:.1}s nodes {nodes} leaves {leaves} best {:.3}", forge.best_score());
        }
    }
    let (nodes, leaves, done) = forge.exact_stats();
    let reference = input.reference.as_ref().and_then(|e| forge.assess(e).0).map(|r| r.score);
    let best = forge.results().into_iter().find(|r| r.meets_required);
    if let Some(b) = &best {
        forge.verify(b).expect("verify");
    }
    println!("{}", json!({
        "id": input.id, "startScore": start_score, "best": best.as_ref().map(|b| b.score), "reference": reference,
        "done": done, "nodes": nodes, "leaves": leaves, "exactSecs": search_start.elapsed().as_secs_f64(), "totalSecs": started.elapsed().as_secs_f64(),
        "equipped": best.as_ref().map(|b| b.equipped.clone()),
    }));
}
