// Engine probes for the Forge audit (docs/forge-audit). Compiled in only with
// `--features profile`: without it every probe!/count! expands to its body or
// to nothing, so the shipped WASM and the bench runner are unchanged. Probes
// read the clock and bump thread-local counters; they never touch the search's
// random stream, so a probed run finds exactly the same builds.

#[cfg(feature = "profile")]
mod imp {
    use std::cell::RefCell;
    use std::time::Instant;

    macro_rules! stages {
        ($($name:ident),* $(,)?) => {
            #[derive(Clone, Copy, Debug)]
            #[allow(non_camel_case_types)]
            pub enum Stage { $($name),* }
            pub const STAGES: &[(&str, Stage)] = &[$((stringify!($name), Stage::$name)),*];
        };
    }
    stages!(
        new_total, new_items, new_pools, new_prune, new_short_pools, new_set_rank, new_population, new_alloys,
        generation, evolve_select_mutate, evolve_make, evolve_immigrants, evolve_dedup, evolve_sort, evolve_restart,
        migrate, update_hall,
        eval_miss, eval_sets_pet, eval_exo, eval_alloc, eval_runes, eval_realloc, eval_finish,
        temper, results, results_exos, results_sets_clone, results_compute_stats,
    );
    macro_rules! counters {
        ($($name:ident),* $(,)?) => {
            #[derive(Clone, Copy, Debug)]
            #[allow(non_camel_case_types)]
            pub enum Counter { $($name),* }
            pub const COUNTERS: &[(&str, Counter)] = &[$((stringify!($name), Counter::$name)),*];
        };
    }
    counters!(
        make, cache_hit, cache_miss, cache_clear,
        offspring, offspring_same_genes, offspring_better, offspring_equal,
        op_set, op_set_better, op_point, op_point_better, op_point_empty,
        dedup_replaced, immigrants, restarts, restart_individuals,
        eval_illegal, eval_condition, eval_deficit, eval_met,
        rune_loop_iters, alloc_calls, realloc_calls,
        catalog_items, pool_items, pool_items_before_prune, short_pool_items, mutable_slots, ranked_sets, alloy_pool, initial_individuals,
    );

    pub struct Probe {
        pub ns: Vec<u64>,
        pub calls: Vec<u64>,
        pub counts: Vec<u64>,
    }

    thread_local! {
        static PROBE: RefCell<Probe> = RefCell::new(Probe { ns: vec![0; STAGES.len()], calls: vec![0; STAGES.len()], counts: vec![0; COUNTERS.len()] });
    }

    pub fn add(stage: Stage, since: Instant) {
        let ns = since.elapsed().as_nanos() as u64;
        PROBE.with(|p| {
            let mut p = p.borrow_mut();
            p.ns[stage as usize] += ns;
            p.calls[stage as usize] += 1;
        });
    }

    pub fn bump(counter: Counter, by: u64) {
        PROBE.with(|p| p.borrow_mut().counts[counter as usize] += by);
    }

    pub type Totals = (Vec<(&'static str, u64, u64)>, Vec<(&'static str, u64)>);

    /// This thread's totals as (stage, ns, calls) and (counter, value), then zeroed.
    pub fn take() -> Totals {
        PROBE.with(|p| {
            let mut p = p.borrow_mut();
            let stages = STAGES.iter().map(|(n, s)| (*n, p.ns[*s as usize], p.calls[*s as usize])).collect();
            let counts = COUNTERS.iter().map(|(n, c)| (*n, p.counts[*c as usize])).collect();
            p.ns.iter_mut().for_each(|v| *v = 0);
            p.calls.iter_mut().for_each(|v| *v = 0);
            p.counts.iter_mut().for_each(|v| *v = 0);
            (stages, counts)
        })
    }
}

#[cfg(feature = "profile")]
pub use imp::{bump, take, Counter, Stage};

#[cfg(feature = "profile")]
#[doc(hidden)]
pub use imp::add as __add;

/// Times `$body` under stage `$stage` (profile builds only).
#[macro_export]
macro_rules! probe {
    ($stage:ident, $body:expr) => {{
        #[cfg(feature = "profile")]
        let __probe_t = std::time::Instant::now();
        let __probe_r = $body;
        #[cfg(feature = "profile")]
        $crate::probe::__add($crate::probe::Stage::$stage, __probe_t);
        __probe_r
    }};
}

/// Starts a lap clock named `$t` (profile builds only).
#[macro_export]
macro_rules! lap_start {
    ($t:ident) => {
        #[cfg(feature = "profile")]
        let mut $t = std::time::Instant::now();
    };
}

/// Charges the time since lap clock `$t` to `$stage` and restarts it.
#[macro_export]
macro_rules! lap {
    ($t:ident, $stage:ident) => {
        #[cfg(feature = "profile")]
        {
            $crate::probe::__add($crate::probe::Stage::$stage, $t);
            #[allow(unused_assignments)]
            {
                $t = std::time::Instant::now();
            }
        }
    };
}

/// Adds `$by` (default 1) to counter `$name` (profile builds only).
#[macro_export]
macro_rules! count {
    ($name:ident) => {
        #[cfg(feature = "profile")]
        $crate::probe::bump($crate::probe::Counter::$name, 1);
    };
    ($name:ident, $by:expr) => {
        #[cfg(feature = "profile")]
        $crate::probe::bump($crate::probe::Counter::$name, ($by) as u64);
    };
}
