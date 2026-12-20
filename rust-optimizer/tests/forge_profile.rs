// Forge audit profiler (docs/forge-audit). Not run by default. One Forge
// (one Worker's share: 24 islands) on a prepared order, single thread,
// with the engine's probes when built with `--features profile`:
//
//   PROFILE_INPUT=<prepared order.json> PROFILE_OUTPUT=<out.jsonl> [PROFILE_GENS=60] [PROFILE_SEED=1] \
//     cargo test --release --features profile --test forge_profile -- --ignored --exact profile_order --nocapture
//
// Records the time and the probe totals of each phase (engine construction,
// generations, hammer passes, the report each Worker step serializes, the
// final temper), the best score after every generation, and the peak heap.
use dofus_forge_optimizer::forge::Forge;
use dofus_forge_optimizer::optimizer_types::{CatalogItem, CatalogSet, OptimizerBuildBase, OptimizerConfig};
use serde::Deserialize;
use serde_json::{json, Value};
use std::alloc::{GlobalAlloc, Layout, System};
use std::io::Write;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

struct Counting;
static CURRENT: AtomicUsize = AtomicUsize::new(0);
static PEAK: AtomicUsize = AtomicUsize::new(0);
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        let p = unsafe { System.alloc(layout) };
        if !p.is_null() {
            let now = CURRENT.fetch_add(layout.size(), Ordering::Relaxed) + layout.size();
            PEAK.fetch_max(now, Ordering::Relaxed);
        }
        p
    }
    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        unsafe { System.dealloc(ptr, layout) };
        CURRENT.fetch_sub(layout.size(), Ordering::Relaxed);
    }
}
#[global_allocator]
static GLOBAL: Counting = Counting;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Input {
    id: String,
    config: OptimizerConfig,
    items: Vec<CatalogItem>,
    sets: Vec<CatalogSet>,
    base: OptimizerBuildBase,
}

fn env_or<T: std::str::FromStr>(key: &str, default: T) -> T {
    std::env::var(key).ok().and_then(|v| v.parse().ok()).unwrap_or(default)
}

#[cfg(feature = "profile")]
fn probes() -> Value {
    let (stages, counts) = dofus_forge_optimizer::probe::take();
    json!({
        "stages": stages.into_iter().filter(|s| s.2 > 0).map(|(n, ns, calls)| json!({ "stage": n, "ms": ns as f64 / 1e6, "calls": calls })).collect::<Vec<_>>(),
        "counts": counts.into_iter().filter(|c| c.1 > 0).map(|(n, v)| (n.to_string(), json!(v))).collect::<serde_json::Map<_, _>>(),
    })
}
#[cfg(not(feature = "profile"))]
fn probes() -> Value {
    Value::Null
}

fn real_clock(start: Instant) -> impl Fn() -> f64 {
    move || start.elapsed().as_secs_f64() * 1000.0
}

#[test]
#[ignore]
fn profile_order() {
    let path = std::env::var("PROFILE_INPUT").expect("PROFILE_INPUT");
    let output = std::env::var("PROFILE_OUTPUT").expect("PROFILE_OUTPUT");
    let gens: u64 = env_or("PROFILE_GENS", 60);
    let seed: u64 = env_or("PROFILE_SEED", 1);
    let islands: usize = env_or("PROFILE_ISLANDS", 24);
    let hammer_every: u64 = env_or("PROFILE_HAMMER_EVERY", 30);
    let hammer_ms: f64 = env_or("PROFILE_HAMMER_MS", 250.0);
    let temper_ms: f64 = env_or("PROFILE_TEMPER_MS", 3000.0);

    let t = Instant::now();
    let text = std::fs::read_to_string(&path).expect("read input");
    let read_ms = t.elapsed().as_secs_f64() * 1000.0;
    let t = Instant::now();
    let mut input: Input = serde_json::from_str(&text).expect("parse input");
    drop(text);
    let parse_ms = t.elapsed().as_secs_f64() * 1000.0;
    input.config.islands = islands;
    let heap_before = CURRENT.load(Ordering::Relaxed);
    PEAK.store(heap_before, Ordering::Relaxed);
    let _ = probes();

    let t = Instant::now();
    let mut forge = Forge::new(input.config, input.items, input.sets, input.base, seed);
    let new_ms = t.elapsed().as_secs_f64() * 1000.0;
    let new_probes = probes();
    let heap_after_new = CURRENT.load(Ordering::Relaxed);
    let gen0 = forge.best_score();

    let mut trace = Vec::new();
    let mut gen_ms_total = 0.0;
    let mut hammer_ms_total = 0.0;
    let mut report_ms_total = 0.0;
    let mut hammer_probes = Vec::new();
    let mut last_hammer = 0;
    let search = Instant::now();
    for _ in 0..gens {
        let t = Instant::now();
        forge.run_generation();
        let gen_ms = t.elapsed().as_secs_f64() * 1000.0;
        gen_ms_total += gen_ms;
        let mut hammer = None;
        if forge.generation() - last_hammer >= hammer_every {
            last_hammer = forge.generation();
            let gen_probes = probes();
            hammer_probes.push(("generations", gen_probes));
            let t = Instant::now();
            forge.temper(hammer_ms, &real_clock(Instant::now()));
            let ms = t.elapsed().as_secs_f64() * 1000.0;
            hammer_ms_total += ms;
            hammer = Some(ms);
            hammer_probes.push(("hammer", probes()));
        }
        // What each Worker step hands the page (report() → to_result × hall).
        let t = Instant::now();
        let report = forge.report();
        let report_ms = t.elapsed().as_secs_f64() * 1000.0;
        report_ms_total += report_ms;
        let best_valid = report.results.iter().filter(|r| r.meets_required).map(|r| r.score).fold(f64::NEG_INFINITY, f64::max);
        trace.push(json!({
            "generation": forge.generation(),
            "ms": search.elapsed().as_secs_f64() * 1000.0,
            "genMs": gen_ms,
            "hammerMs": hammer,
            "reportMs": report_ms,
            "evaluations": report.evaluations,
            "best": report.best_score,
            "bestValid": best_valid.is_finite().then_some(best_valid),
        }));
    }
    let tail_probes = probes();
    let t = Instant::now();
    forge.temper(temper_ms, &real_clock(Instant::now()));
    let temper_ms_real = t.elapsed().as_secs_f64() * 1000.0;
    let temper_probes = probes();
    let report = forge.report();
    let report_probes = probes();

    // Sum the generation-phase probes over every hammer interval.
    let mut gen_parts = vec![tail_probes];
    let mut hammer_parts = Vec::new();
    for (kind, p) in hammer_probes {
        if kind == "generations" { gen_parts.push(p) } else { hammer_parts.push(p) }
    }
    let line = json!({
        "id": input.id,
        "seed": seed,
        "islands": islands,
        "gens": gens,
        "readMs": read_ms,
        "parseMs": parse_ms,
        "newMs": new_ms,
        "gen0Best": gen0,
        "genMsTotal": gen_ms_total,
        "hammerMsTotal": hammer_ms_total,
        "reportMsTotal": report_ms_total,
        "finalTemperMs": temper_ms_real,
        "final": { "best": report.best_score, "evaluations": report.evaluations, "generation": report.generation },
        "heap": { "beforeNew": heap_before, "afterNew": heap_after_new, "peak": PEAK.load(Ordering::Relaxed) },
        "probes": { "new": new_probes, "generations": gen_parts, "hammers": hammer_parts, "finalTemper": temper_probes, "finalReport": report_probes },
        "trace": trace,
    });
    let mut file = std::fs::OpenOptions::new().create(true).append(true).open(&output).expect("open output");
    writeln!(file, "{line}").expect("write output");
    eprintln!("[forge_profile] {} seed {seed}: new {new_ms:.0} ms, {gens} gens {gen_ms_total:.0} ms, best {}", line["id"], report.best_score);
}
