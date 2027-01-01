#[macro_use]
pub mod probe;
pub mod characteristics;
pub mod optimizer_types;
pub mod damage;
pub mod forge;
pub mod stat_map;
pub mod stats;
pub mod types;

use optimizer_types::{CatalogItem, CatalogSet, OptimizerBuildBase, OptimizerConfig};
use serde::Serialize;
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

/// Call once at Worker startup — makes a Rust panic show a real message and
/// stack trace in the browser console instead of an opaque "unreachable"
/// trap, which is otherwise all WASM panics surface as.
#[wasm_bindgen]
pub fn init_panic_hook() {
    console_error_panic_hook::set_once();
}

/// Grows the engine's memory once, before a big catalog arrives. Left to
/// grow page by page while the catalog is read, the memory can be copied
/// whole on every step (where the browser cannot grow it in place): the
/// first engine built for a 41 MB Dracorune catalog took 9-40 s, against
/// 0.5 s with the memory reserved up front.
#[wasm_bindgen]
pub fn reserve_memory(bytes: f64) {
    let mut block: Vec<u8> = Vec::with_capacity(bytes.max(0.0) as usize);
    block.push(0);
    std::hint::black_box(&block);
}

// json_compatible(): Rust maps become plain JS objects, which is how every
// caller reads `result.equipped[slot]` (a JS Map would read as undefined).
fn to_js<T: Serialize>(value: &T) -> Result<JsValue, JsValue> {
    let serializer = serde_wasm_bindgen::Serializer::json_compatible();
    value.serialize(&serializer).map_err(|e| JsValue::from_str(&format!("serialize: {e}")))
}

/// One Worker's share of a forging run. The Worker calls `step()` from a
/// setTimeout loop, so it can stop, exchange migrants or temper between steps.
#[wasm_bindgen]
pub struct WasmForge {
    inner: forge::Forge,
    seed: u64,
}

// Share of each step the exact search of damage mode gets, and its nodes
// between two clock reads.
const EXACT_SHARE: f64 = 0.4;
const EXACT_CHUNK: u64 = 2_000;

#[wasm_bindgen]
impl WasmForge {
    #[wasm_bindgen(constructor)]
    pub fn new(config: JsValue, items: JsValue, sets: JsValue, base: JsValue, seed: u32) -> Result<WasmForge, JsValue> {
        let config: OptimizerConfig = serde_wasm_bindgen::from_value(config).map_err(|e| JsValue::from_str(&format!("bad config: {e}")))?;
        let items: Vec<CatalogItem> = serde_wasm_bindgen::from_value(items).map_err(|e| JsValue::from_str(&format!("bad items: {e}")))?;
        let sets: Vec<CatalogSet> = serde_wasm_bindgen::from_value(sets).map_err(|e| JsValue::from_str(&format!("bad sets: {e}")))?;
        let base: OptimizerBuildBase = serde_wasm_bindgen::from_value(base).map_err(|e| JsValue::from_str(&format!("bad base: {e}")))?;
        Ok(WasmForge { inner: forge::Forge::new(config, items, sets, base, seed as u64), seed: seed as u64 })
    }

    /// Runs whole generations until `budget_ms` has elapsed (at least one),
    /// then reports the best builds so far. In damage mode the exact search
    /// takes the last 40% of the budget (see Forge::exact_step).
    pub fn step(&mut self, budget_ms: f64) -> Result<JsValue, JsValue> {
        let start = js_sys::Date::now();
        let exact = self.inner.has_exact();
        let search_ms = if exact { budget_ms * (1.0 - EXACT_SHARE) } else { budget_ms };
        loop {
            self.inner.run_generation();
            if js_sys::Date::now() - start >= search_ms {
                break;
            }
        }
        while exact && js_sys::Date::now() - start < budget_ms {
            if self.inner.exact_step(EXACT_CHUNK, self.seed) == 0 {
                break;
            }
        }
        to_js(&self.inner.report())
    }

    /// Final local polish of the best builds, then the final report.
    pub fn temper(&mut self, budget_ms: f64) -> Result<JsValue, JsValue> {
        self.inner.temper(budget_ms, &js_sys::Date::now);
        to_js(&self.inner.report())
    }

    /// The last tempering, then the tidy pass on what it found (pieces with
    /// maluses on stats the order ignores give way to cleaner ones at the
    /// same score or better), then the final report.
    pub fn finish(&mut self, temper_ms: f64) -> Result<JsValue, JsValue> {
        self.inner.temper(temper_ms, &js_sys::Date::now);
        self.inner.pair_pass();
        self.inner.tidy(forge::TIDY_MS, &js_sys::Date::now);
        self.inner.deepen_runes();
        to_js(&self.inner.report())
    }

    /// Bellows: fresh material for every island but the best one.
    pub fn stoke(&mut self) {
        self.inner.stoke();
    }

    pub fn emigrants(&self) -> Result<JsValue, JsValue> {
        to_js(&self.inner.emigrants())
    }

    pub fn inject(&mut self, builds: JsValue) {
        if let Ok(builds) = serde_wasm_bindgen::from_value::<Vec<HashMap<String, i64>>>(builds) {
            self.inner.inject(&builds);
        }
    }
}
