// La Forjadora's engine: an island-model evolutionary search over item
// combinations, advanced a batch of generations at a time.
//
// - Every build gets a tiered score: structurally illegal builds sit below
//   everything, then builds breaking an item condition or an absolute max,
//   then builds with unmet goals (score = -Σ weight·deficit, always
//   negative), and finally builds meeting every goal (score = Σ
//   weight·surplus). That surplus drops below 0 when a stat asked for
//   without a minimum ends up negative, so inside the search those builds
//   also carry TIER_MET. A soft max just stops counting past it.
// - Characteristic points, exo runes and transcendence runes are not part of
//   the genome: they are re-decided for every evaluated build (greedy by
//   marginal gain), so the search only explores item combinations.
// - `temper()` finishes a run with a slot-by-slot local search over the best
//   builds found, which the evolutionary search alone converges to slowly.

use crate::characteristics::{point_cost, stat_budget, SCROLL_BONUS};
use crate::damage::DamageModel;
use crate::optimizer_types::{BuildResult, CatalogCondition, CatalogItem, CatalogRune, CatalogSet, OptimizerBuildBase, OptimizerConfig, PetBonusChoice, RuneChoice};
use crate::stat_map::stat_key;
use crate::stats::{base_hp, compute_stats, get_stat, raw_effects_block, BASE_AP, BASE_MP, BASE_PODS};
use crate::types::{floor_div, AllocatedCharacteristics, BuildInput, EquippedItem, ItemEffect, ScrolledCharacteristics, SetData, StatBlock};
use serde::Serialize;
use std::collections::{HashMap, HashSet};

pub const ALL_SLOTS: [&str; 17] = [
    "hat", "cape", "amulet", "ring1", "ring2", "belt", "boots", "weapon", "shield", "companion",
    "sidekick", "dofus1", "dofus2", "dofus3", "dofus4", "dofus5", "dofus6",
];
const NSLOT: usize = ALL_SLOTS.len();
const RING1: usize = 3;
const RING2: usize = 4;
const WEAPON: usize = 7;
const COMPANION: usize = 9; // the mount slot: a Pet or Petsmount there can take a legendary bonus
const DOFUS_FIRST: usize = 11;
// Slots forgemagie can touch: each can carry one exo or transcendence rune.
const FORGEABLE: [usize; 9] = [0, 1, 2, 3, 4, 5, 6, 7, 8];

// Dense stat layout: same keys get_stat() understands, so a dense vector
// converts to/from a StatBlock losslessly for every stat the Forge scores.
pub(crate) const FIELDS: [&str; 60] = [
    "ap", "mp", "range", "vitality", "wisdom", "strength", "intelligence", "chance", "agility", "maxHp",
    "power", "damage", "neutralDamage", "earthDamage", "fireDamage", "waterDamage", "airDamage",
    "neutralSteal", "earthSteal", "fireSteal", "waterSteal", "airSteal", "bestElemSteal", "bestElemDamage",
    "neutralResFixed", "earthResFixed", "fireResFixed", "waterResFixed", "airResFixed",
    "neutralResPercent", "earthResPercent", "fireResPercent", "waterResPercent", "airResPercent",
    "critChance", "critDamage", "critResistance",
    "meleeDamagePercent", "rangedDamagePercent", "spellDamagePercent", "weaponDamagePercent",
    "meleeResistPercent", "rangedResistPercent",
    "trapDamage", "trapPower", "pushbackDamage", "pushbackResist", "reflectedDamage",
    "heals", "initiative", "lock", "dodge", "prospecting", "summons", "pods",
    "apReduction", "mpReduction", "apParry", "mpParry", "mpSteal",
];
pub(crate) const NF: usize = FIELDS.len();
pub(crate) type Vec60 = [i64; NF];

const AP: usize = 0;
const MP: usize = 1;
const RANGE: usize = 2;
const VIT: usize = 3;
const WIS: usize = 4;
const STR: usize = 5;
const CHA: usize = 7;
const AGI: usize = 8;
const MAXHP: usize = 9;
const POWER: usize = 10;
const DAMAGE: usize = 11;
const ELEM_DMG_FIRST: usize = 12;
const ELEM_DMG_LAST: usize = 16;
const RES_PCT_FIRST: usize = 29;
const RES_PCT_LAST: usize = 33;
const INITIATIVE: usize = 49;
const LOCK: usize = 50;
const DODGE: usize = 51;
const PROSPECTING: usize = 52;
const SUMMONS: usize = 53;
const PODS: usize = 54;
const AP_REDUCTION: usize = 55;
const MP_PARRY: usize = 58;

// Characteristic order for allocation: matches AllocatedCharacteristics.
const CHARS: [&str; 6] = ["vitality", "wisdom", "strength", "intelligence", "chance", "agility"];

// Official forgemagie weight per stat point: how "heavy" a line is.
fn fm_weight(i: usize) -> f64 {
    match FIELDS[i] {
        "ap" => 100.0,
        "mp" => 90.0,
        "range" => 51.0,
        "summons" => 30.0,
        "vitality" => 0.2,
        "wisdom" => 3.0,
        "strength" | "intelligence" | "chance" | "agility" => 1.0,
        "power" => 2.0,
        "damage" => 20.0,
        "neutralDamage" | "earthDamage" | "fireDamage" | "waterDamage" | "airDamage" => 5.0,
        "critChance" | "heals" => 10.0,
        "critDamage" | "pushbackDamage" | "trapDamage" => 5.0,
        "critResistance" | "pushbackResist" => 2.0,
        "neutralResFixed" | "earthResFixed" | "fireResFixed" | "waterResFixed" | "airResFixed" => 2.0,
        "neutralResPercent" | "earthResPercent" | "fireResPercent" | "waterResPercent" | "airResPercent" => 6.0,
        "meleeDamagePercent" | "rangedDamagePercent" | "spellDamagePercent" | "weaponDamagePercent" => 15.0,
        "meleeResistPercent" | "rangedResistPercent" => 15.0,
        "lock" | "dodge" | "prospecting" => if FIELDS[i] == "prospecting" { 3.0 } else { 4.0 },
        "apReduction" | "mpReduction" | "apParry" | "mpParry" => 7.0,
        "initiative" => 0.1,
        "pods" => 0.25,
        _ => 1.0,
    }
}

// (malus, extra) order for the tidy pass: fewer maluses, then more free stats.
fn tidier(a: (f64, f64), b: (f64, f64)) -> bool {
    a.0 < b.0 - 1e-9 || ((a.0 - b.0).abs() <= 1e-9 && a.1 > b.1 + 1e-9)
}

// Official transcendence runes (Tra / Pa / Ra ranks): stat, bonus per rank.
// The runes have a density of their own (40 / 60 / 80), whatever the stat,
// and the client's rule is "effect density on item + transcendence rune
// density <= 101": a rank takes on a line of at most RANK_WEIGHT_LIMIT.
const TRANSCENDENCE: [(&str, [i64; 3]); 31] = [
    ("vitality", [50, 75, 100]),
    ("strength", [10, 15, 20]),
    ("intelligence", [10, 15, 20]),
    ("chance", [10, 15, 20]),
    ("agility", [10, 15, 20]),
    ("power", [6, 9, 12]),
    ("earthDamage", [2, 4, 6]),
    ("fireDamage", [2, 4, 6]),
    ("waterDamage", [2, 4, 6]),
    ("airDamage", [2, 4, 6]),
    ("neutralDamage", [2, 4, 6]),
    ("critChance", [1, 2, 0]),
    ("critDamage", [6, 8, 0]),
    ("critResistance", [9, 12, 0]),
    ("pushbackDamage", [6, 8, 0]),
    ("pushbackResist", [9, 12, 0]),
    ("heals", [4, 7, 10]),
    ("initiative", [100, 150, 200]),
    ("pods", [100, 200, 400]),
    ("lock", [4, 6, 8]),
    ("dodge", [4, 6, 8]),
    ("apReduction", [2, 3, 4]),
    ("mpReduction", [2, 3, 4]),
    ("apParry", [2, 4, 6]),
    ("mpParry", [2, 4, 6]),
    ("earthResPercent", [2, 0, 0]),
    ("fireResPercent", [2, 0, 0]),
    ("waterResPercent", [2, 0, 0]),
    ("airResPercent", [2, 0, 0]),
    ("neutralResPercent", [2, 0, 0]),
    ("meleeDamagePercent", [1, 0, 0]),
];
const MORE_TRANSCENDENCE: [(&str, [i64; 3]); 5] = [
    ("rangedDamagePercent", [1, 0, 0]),
    ("spellDamagePercent", [1, 0, 0]),
    ("weaponDamagePercent", [1, 0, 0]),
    ("meleeResistPercent", [1, 0, 0]),
    ("rangedResistPercent", [1, 0, 0]),
];
const RANK_WEIGHT_LIMIT: [f64; 3] = [61.0, 41.0, 21.0];

// Lines pro forgemagie adds as an exo: an item takes one, worth up to
// 6 x the player's % resistance cap in weight, and never past the game's
// 101 limit on exotic and over weight per item.
const PRO_LINES: [&str; 11] = [
    "neutralResPercent", "earthResPercent", "fireResPercent", "waterResPercent", "airResPercent",
    "meleeResistPercent", "rangedResistPercent",
    "meleeDamagePercent", "rangedDamagePercent", "spellDamagePercent", "weaponDamagePercent",
];
const EXOTIC_WEIGHT_LIMIT: f64 = 101.0;

// Sheet rune names (RuneModal's stat keys) for each runeable dense stat.
fn rune_stat_name(i: usize) -> &'static str {
    match FIELDS[i] {
        "vitality" => "Vitality",
        "strength" => "Strength",
        "intelligence" => "Intelligence",
        "chance" => "Chance",
        "agility" => "Agility",
        "power" => "Power",
        "damage" => "Damage",
        "earthDamage" => "Earth Damage",
        "fireDamage" => "Fire Damage",
        "waterDamage" => "Water Damage",
        "airDamage" => "Air Damage",
        "neutralDamage" => "Neutral Damage",
        "critChance" => "% Critical",
        "critDamage" => "Critical Damage",
        "critResistance" => "Critical Resistance",
        "pushbackDamage" => "Pushback Damage",
        "pushbackResist" => "Pushback Resistance",
        "heals" => "Heal",
        "initiative" => "Initiative",
        "pods" => "Pod",
        "lock" => "Lock",
        "dodge" => "Dodge",
        "apReduction" => "AP Reduction",
        "mpReduction" => "MP Reduction",
        "apParry" => "AP Parry",
        "mpParry" => "MP Parry",
        "earthResPercent" => "% Earth Resistance",
        "fireResPercent" => "% Fire Resistance",
        "waterResPercent" => "% Water Resistance",
        "airResPercent" => "% Air Resistance",
        "neutralResPercent" => "% Neutral Resistance",
        "meleeDamagePercent" => "% Melee Damage",
        "rangedDamagePercent" => "% Ranged Damage",
        "spellDamagePercent" => "% Spell Damage",
        "weaponDamagePercent" => "% Weapon Damage",
        "meleeResistPercent" => "% Melee Resistance",
        "rangedResistPercent" => "% Ranged Resistance",
        _ => "",
    }
}

const TIER_ILLEGAL: f64 = -2e9;
const TIER_CONDITION: f64 = -1e9;
// Added in stats mode to every build that meets its goals, and taken off in
// reports. Weights and stats are whole numbers and no order adds up to 1e11,
// so an f64 keeps the sums exact.
const TIER_MET: f64 = 1e13;
const NO_MAX: i64 = i64::MAX / 4;
const CONDITION_WEIGHT: f64 = 1e4;

// Search shape. A run splits TOTAL_ISLANDS across its Workers.
pub const TOTAL_ISLANDS: usize = 96;
const ISLAND_SIZE: usize = 512;
const ELITE_FRACTION: f64 = 0.18;
const IMMIGRANT_FRACTION: f64 = 0.01;
const TOURNAMENT_K: usize = 9;
const SET_MUTATION_RATE: f64 = 0.40;
const SECOND_SET_RATE: f64 = 0.20;
// Measured on a real multi-basin order: restarting a stalled island after
// 50 generations finds the best basin more often than 95 (more independent
// attempts) or 30 (attempts too short to converge).
const STAGNATION_RESET: u32 = 50;
// Generations an island may idle on the current overall best before it is
// sent elsewhere.
const REDISCOVERY_RESET: u32 = 12;
// Top-ranked sets tried whole on the best piece during tempering.
const SET_SWAP_SETS: usize = 30;
// A restarted island does without one set of the best build, half the time two.
const SECOND_BAN_RATE: f64 = 0.5;
// Share of that island that starts from the best build less those sets, and
// how often each of its other pieces is taken off too.
const REBUILD_RATE: f64 = 0.9;
const REBUILD_DROP_RATE: f64 = 0.15;
pub const MIGRATION_EVERY: u64 = 41;
// Time the final tidy pass may take after the last tempering.
pub const TIDY_MS: f64 = 300.0;
const MIGRATION_FRACTION: f64 = 0.03;
// Candidates per slot for the tempering passes (best standalone value first).
const SHORT_POOL: usize = 60;
// Items kept per (requested stat, slot) for targeted repairs.
const STAT_POOL: usize = 15;
// Final two-piece pass: the best single changes kept per round, paired
// with each other, and the rounds per build.
const PAIR_MOVES: usize = 48;
const PAIR_ROUNDS: usize = 4;
const PAIR_BUILDS: usize = 3;
// Final pass over the Dracorunes: the best single changes that get the copies
// of every other piece chosen again around them, and the rounds per build.
const RECAST_MOVES: usize = 400;
const RECAST_PAIRED: usize = 60; // of those, the ones that also change two copies at once
const RECAST_ROUNDS: usize = 4;
// Share of the offspring of a blending island that mix two of its builds.
const BLEND_RATE: f64 = 0.20;
// Alloy seeding: every combination of 1–3 sets among the top ALLOY_SETS
// (and of 4 among the top ALLOY_QUADS), greedily completed with loose items.
const ALLOY_SETS: usize = 30;
const ALLOY_QUADS: usize = 12;
const ALLOY_SEEDS_PER_ISLAND: usize = 24;
const ALLOY_POOL: usize = 256;
// Evaluation cache per Forge (~10 MB): two halves, so filling one drops only
// the older half instead of everything (each fills 2^18 hash buckets), plus a
// small one for the generations' children, which rarely repeat and would
// otherwise push out the polish's neighbourhoods (2^16 buckets).
const CACHE_HALF: usize = 229_376;
const KIDS_CACHE: usize = 57_344;

// The cache keys are already well-mixed 64-bit hashes: no need to hash
// them again.
#[derive(Default, Clone, Copy)]
struct IdentityBuild;
#[derive(Default)]
struct IdentityHasher(u64);
impl std::hash::Hasher for IdentityHasher {
    fn finish(&self) -> u64 {
        self.0
    }
    fn write(&mut self, bytes: &[u8]) {
        for b in bytes {
            self.0 = (self.0 << 8) | *b as u64;
        }
    }
    fn write_u64(&mut self, v: u64) {
        self.0 = v;
    }
}
impl std::hash::BuildHasher for IdentityBuild {
    type Hasher = IdentityHasher;
    fn build_hasher(&self) -> IdentityHasher {
        IdentityHasher(0)
    }
}
pub const HALL_SIZE: usize = 10;

fn obtainable(item: &CatalogItem) -> bool {
    if item.restriction.is_some() || [6894, 6895, 7913, 9031, 34569].contains(&item.identity_id.unwrap_or(item.ankama_id)) {
        return false;
    }
    let lower = item.name.to_lowercase();
    !(lower.contains("(mj)") || lower.contains("(gm)") || lower.contains("gms only") || lower.contains("gm only") || lower == "hide effect test")
}

fn is_companion(item: &CatalogItem) -> bool {
    item.slot == "pet" || (item.slot == "other" && ["Pet", "Petsmount", "Dragoturkey", "Seemyool", "Rhineetle"].contains(&item.item_type.as_str()))
}

// A score as the page shows it: without the search's own tier.
fn shown_score(score: f64) -> f64 {
    if score > TIER_MET / 2.0 {
        score - TIER_MET
    } else {
        score
    }
}

fn fits_slot(item: &CatalogItem, slot: usize) -> bool {
    match ALL_SLOTS[slot] {
        "ring1" | "ring2" => item.slot == "ring",
        "companion" => is_companion(item),
        "sidekick" => item.slot == "other" && item.item_type == "Sidekick",
        s if s.starts_with("dofus") => item.slot == "dofus",
        s => item.slot == s,
    }
}

// Required items go in the free slots they fit and leave the search. Rings
// and Dofus slots are interchangeable, so which one does not matter; a
// Prysmaradite takes the first free Dofus slot (where the sheet shows it) and
// other Dofus fill from the last one. Unknown ids, items already fixed and
// items with no free slot left are skipped (the page warns about those).
fn place_required(required: &[i64], catalog: &[CatalogItem], by_ankama: &HashMap<i64, i32>, fixed: &mut [i32; NSLOT], free_slots: &mut Vec<usize>) {
    for id in required {
        let Some(&i) = by_ankama.get(id) else { continue };
        if fixed.contains(&i) {
            continue;
        }
        let it = &catalog[i as usize];
        let from_last = it.slot == "dofus" && it.item_type != "Prysmaradite";
        let fits = |&&s: &&usize| fits_slot(it, s);
        let slot = if from_last { free_slots.iter().rev().find(fits) } else { free_slots.iter().find(fits) };
        if let Some(&s) = slot {
            fixed[s] = i;
            free_slots.retain(|&f| f != s);
        }
    }
}

// What equipment alone can reach: [ap, mp, range, summons].
const GAME_CAPS: [i64; 4] = [12, 6, 6, 6];

// `now` with the caps raised by what combat passives bring: the game limits
// equipment bonuses only, and passives go past that in a fight. Whether a cap
// an item or set lowers (`caps`, "AP Max. 7") also cuts passives has not been
// seen in the game yet, so those stay as they are. Mirrors withPassives() in
// src/engine/passives.ts.
fn raise_caps(now: [i64; 4], caps: [i64; 4], passives: &Vec60) -> [i64; 4] {
    let mut out = now;
    for (k, stat) in [AP, MP, RANGE].into_iter().enumerate() {
        if caps[k] == GAME_CAPS[k] {
            out[k] += passives[stat];
        }
    }
    out
}

// Dofus 3.8 hard caps an item or set-bonus tier enforces: [ap, mp, range, summons].
// The lowest found across every worn source wins; never summed. Mirrors
// src/engine/statCaps.ts's effectCaps() exactly.
fn effect_caps(effects: &[ItemEffect]) -> [i64; 4] {
    let mut caps = GAME_CAPS;
    for effect in effects {
        let index = match effect.stat.as_str() {
            "AP Max." => 0,
            "MP Max." => 1,
            "Range Max." => 2,
            "Summons Max." => 3,
            _ => continue,
        };
        if effect.value() >= 0 {
            caps[index] = caps[index].min(effect.value());
        }
    }
    caps
}

// Low-level items are never worth a slot when high-level ones fit; skipping
// them keeps pools small (Dofus, trophies and companions are exempt since
// many of the best ones are low level).
fn level_floor(max_level: i64) -> i64 {
    if max_level >= 180 {
        60
    } else if max_level >= 150 {
        40
    } else if max_level > 99 {
        20
    } else {
        0
    }
}

fn dense(block: &StatBlock) -> Vec60 {
    let mut v = [0i64; NF];
    for (i, key) in FIELDS.iter().enumerate() {
        v[i] = get_stat(block, key);
    }
    v
}

fn add_into(acc: &mut Vec60, v: &Vec60) {
    for i in 0..NF {
        acc[i] += v[i];
    }
}

// General Damage reaches every element: evaluate() folds it into the five
// elemental totals once, so whatever raises it later raises them too.
#[inline]
fn raise(pre: &mut Vec60, i: usize, v: i64) {
    pre[i] += v;
    if i == DAMAGE {
        for e in &mut pre[ELEM_DMG_FIRST..=ELEM_DMG_LAST] {
            *e += v;
        }
    }
}

fn splitmix(mut z: u64) -> u64 {
    z = z.wrapping_add(0x9E37_79B9_7F4A_7C15);
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    z ^ (z >> 31)
}

struct Rng(u64);
impl Rng {
    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        splitmix(self.0)
    }
    fn f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 * (1.0 / 9_007_199_254_740_992.0)
    }
    fn below(&mut self, n: usize) -> usize {
        if n == 0 {
            0
        } else {
            (self.next_u64() % n as u64) as usize
        }
    }
    fn chance(&mut self, p: f64) -> bool {
        self.f64() < p
    }
}

#[derive(Clone, Copy)]
enum CondKind {
    Level,
    // "Set bonus" (client criterion `pk`, "Number of equipped sets"): the sets
    // with an active bonus, whatever their size. Trophies ask for fewer than 2.
    ActiveSets,
    Stat(usize),
}

#[derive(Clone)]
struct Cond {
    kind: CondKind,
    op: u8, // b'>', b'<', b'g' (>=), b'l' (<=), b'='
    value: i64,
    // The next condition of the item is an alternative to this one: meeting
    // any of the run is enough ("AP < 12 or MP < 6").
    or_next: bool,
}

// An item's conditions as groups that must all hold, each through any member.
fn cond_groups(conds: &[Cond]) -> impl Iterator<Item = &[Cond]> {
    conds.split_inclusive(|c| !c.or_next)
}

// The characteristic value this condition asks points for ("Agility > 300").
fn char_goal(c: &Cond) -> Option<(usize, i64)> {
    match (c.kind, c.op) {
        (CondKind::Stat(i), b'>') if (VIT..=AGI).contains(&i) => Some((i, c.value + 1)),
        (CondKind::Stat(i), b'g') if (VIT..=AGI).contains(&i) => Some((i, c.value)),
        _ => None,
    }
}

fn condition_target((idx, goal): (usize, i64)) -> Target {
    Target { idx, goal, weight: CONDITION_WEIGHT, need: CONDITION_WEIGHT, max: goal, absolute: false, add_power: false, surplus: true }
}

fn compare(actual: i64, op: u8, value: i64) -> bool {
    match op {
        b'>' => actual > value,
        b'<' => actual < value,
        b'g' => actual >= value,
        b'l' => actual <= value,
        _ => actual == value,
    }
}

struct Item {
    ankama_id: i64,
    // Dofus 3.8 Dracorunas: the base item id a forged variant still shares
    // its identity with (equality, uniqueness and lock checks use this
    // instead of `ankama_id`). Equal to `ankama_id` for an unforged item.
    identity_id: i64,
    vec: Vec60,
    set: Option<usize>,
    conds: Vec<Cond>,
    prysmaradite: bool,
    // A Pet or Petsmount: can take a pet legendary bonus.
    pet: bool,
    // Bit k-1 set: an AP (k=1) / MP (2) / Range (3) / Summons (4) exo fits,
    // since the item has no such line (2 Range already weigh 102, past the
    // 101 limit; an exo is a line the item lacks, not an over).
    exo_free: u8,
    // Has a heavy line (AP, MP, Range or Summons): what a pro exo is made
    // on, the line feeding the well and then raised again.
    pro_host: bool,
    // Its own lines, without a passive: what the 101 limit is measured on.
    lines: Vec60,
    // The part of `vec` its counted combat passive brings, if any: it goes
    // past the equipment caps and never meets an equip condition.
    passive: Option<Box<Vec60>>,
    // Best transcendence rune per scored stat this item may take.
    runes: Vec<(usize, i64)>,
    // Dofus 3.8 Dracorunas: a forged item's own fixed pro-exo menu (from
    // `forge_pro_runes`), replacing the generic budget-bought `pro_table`
    // for this item specifically. `None` for an unforged item.
    pro_runes: Option<Vec<(usize, i64)>>,
    // Dofus 3.8 hard caps this item enforces on its own: [ap, mp, range, summons].
    stat_caps: [i64; 4],
}

// Dofus 3.8 primordial set: wearing 2+ distinct pieces of a set carrying a
// `dofus_id` grants that Dofus's extra passive bonus without needing to wear
// it; wearing it too never double-counts its native stat (already folded
// into the set's own 2-piece bonus line). Mirrors src/engine/primordial.ts.
struct SetGrant {
    id: i64,
    native: Vec60,
    passive: Vec60,
    effects: Vec<ItemEffect>,
}

#[derive(Clone)]
struct Target {
    idx: usize,
    goal: i64,
    weight: f64,
    // What each point missing from the goal costs: the weight, but never 0,
    // so a minimum with ley 0 ("nothing past it") still binds.
    need: f64,
    max: i64,
    absolute: bool,
    // Strength/Intelligence/Chance/Agility goals also count Power, which
    // boosts damage exactly like the characteristic does.
    add_power: bool,
    // Surplus past the goal earns its weight. Off in damage mode, where the
    // goals are minimums only and the damage itself is what earns.
    surplus: bool,
}

// Does raw stat `i` move the effective value of target `t`?
fn feeds(i: usize, t: &Target) -> bool {
    i == t.idx
        || (t.add_power && i == POWER)
        || ((ELEM_DMG_FIRST..=ELEM_DMG_LAST).contains(&t.idx) && i == DAMAGE)
        || (t.idx == MAXHP && i == VIT)
        || (t.idx == INITIATIVE && (STR..=AGI).contains(&i))
        || ((t.idx == DODGE || t.idx == LOCK) && i == AGI)
        || ((AP_REDUCTION..=MP_PARRY).contains(&t.idx) && i == WIS)
        || (t.idx == PODS && i == STR)
        || (t.idx == PROSPECTING && i == CHA)
}

#[derive(Clone, Copy)]
struct Individual {
    genes: [i32; NSLOT],
    score: f64,
    hash: u64,
}

// Sets an island does without.
type Bans = [Option<usize>; 2];

struct Island {
    pop: Vec<Individual>,
    best: f64,
    stagnant: u32,
    banned: Bans,
}

// Per slot: a forced (stat, value, pro exo) rune, or none.
type RunePlan = [Option<(usize, i64, bool)>; NSLOT];

struct Eval {
    score: f64,
    alloc: [i64; 6],
    exo: [u8; NSLOT],                   // 0 none, 1 ap, 2 mp, 3 range
    rune: [Option<(usize, i64)>; NSLOT], // transcendence rune (or pro exo) per slot
    pro: u32,                            // bit per slot whose rune is a pro exo
    conditions_ok: bool,
    meets_required: bool,
    requirements_met: usize,
    unmet: u64, // bit per target (first 64) whose minimum is still missing
    pet: Option<usize>, // the pet legendary bonus the worn pet takes
    caps: [i64; 4],     // what AP, MP, Range and Summons stop at, passives included
}

impl Eval {
    // A tie on score goes to the one that closes more minimums (+1 MP that
    // meets one over +1 AP that meets none).
    fn beats(&self, other: &Eval) -> bool {
        self.score > other.score + 1e-9 || ((self.score - other.score).abs() <= 1e-9 && self.unmet.count_ones() < other.unmet.count_ones())
    }
}

// One pet legendary bonus at one setting.
struct PetBonus {
    vec: Vec60,
    final_pct: i64, // % final damage: multiplies damage mode's score
    targets: Vec<usize>, // goals its stats feed
    id: String,
    value: i64,
    effects: Vec<ItemEffect>,
}

impl PetBonus {
    // Adds (`sign` 1) or takes back (-1) the bonus on evaluated totals.
    fn wear(&self, pre: &mut Vec60, sign: i64) {
        for (i, &v) in self.vec.iter().enumerate() {
            if v != 0 {
                raise(pre, i, sign * v);
            }
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForgeReport {
    pub generation: u64,
    /// Pieces evaluated so far ("hammer strikes").
    pub evaluations: u64,
    pub best_score: f64,
    pub results: Vec<BuildResult>,
}

// What the items of a build add up to before set bonuses, exos, points and
// runes: lets the polish reuse the sum of every slot but the one it changes.
#[derive(Clone, Copy)]
struct Worn {
    pre: Vec60,
    sets: [(usize, usize); NSLOT], // (set, pieces worn)
    set_len: usize,
}

impl Worn {
    fn add(&mut self, it: &Item) {
        add_into(&mut self.pre, &it.vec);
        if let Some(st) = it.set {
            match self.sets[..self.set_len].iter_mut().find(|(s, _)| *s == st) {
                Some((_, n)) => *n += 1,
                None => {
                    self.sets[self.set_len] = (st, 1);
                    self.set_len += 1;
                }
            }
        }
    }
}

// Buffers evaluate() reuses on every call, so scoring a build reserves no
// memory once they have grown to the largest build seen.
struct Scratch {
    extra: Vec<Target>,
    memo: Box<RuneMemo>,
}

// stat_gain() per (stat, amount) during one build's rune placement, indexed
// by stat. A stat keeps a few amounts (rune ranks, pro exo values); one more
// is computed again rather than stored.
const MEMO_PER_STAT: usize = 8;
// stat_links and RuneMemo::forget hold one bit per dense stat.
const _: () = assert!(NF <= 64);
struct RuneMemo {
    vals: [[(i64, f64); MEMO_PER_STAT]; NF],
    len: [u8; NF],
    damage: DamageMemo,
}

// The damage-mode side of the memo, for the build as it stands until a
// placed rune moves the damage: its score, and (when the formula is linear
// around it) the gain per unit of every stat, from one pass.
#[derive(Clone, Copy)]
struct DamageMemo {
    now: Option<f64>,
    slopes: [f64; NF],
    crit_room: i64,
    state: Slopes,
}

#[derive(Clone, Copy, PartialEq)]
enum Slopes {
    Unknown,
    Linear,
    Exact, // a floor is near: price each rune with the full formula
}

impl DamageMemo {
    const EMPTY: DamageMemo = DamageMemo { now: None, slopes: [0.0; NF], crit_room: -1, state: Slopes::Unknown };
    // The slopes are only read once known again: no need to wipe them.
    fn reset(&mut self) {
        self.now = None;
        self.state = Slopes::Unknown;
    }
}

impl RuneMemo {
    fn new() -> Self {
        RuneMemo { vals: [[(0, 0.0); MEMO_PER_STAT]; NF], len: [0; NF], damage: DamageMemo::EMPTY }
    }
    fn clear(&mut self) {
        self.len = [0; NF];
        self.damage.reset();
    }
    // Forgets the stats in `mask` (bit per dense stat).
    fn forget(&mut self, mut mask: u64) {
        while mask != 0 {
            self.len[mask.trailing_zeros() as usize] = 0;
            mask &= mask - 1;
        }
    }
}

pub struct Forge {
    items: Vec<Item>,
    catalog: Vec<CatalogItem>,
    set_data: Vec<SetData>,
    set_bonus: Vec<Vec<Vec60>>,               // [set][piece count] -> best reached tier
    set_caps: Vec<Vec<[i64; 4]>>,              // [set][piece count] -> hard caps that tier enforces
    set_grants: Vec<Option<SetGrant>>,        // [set] -> the primordial Dofus it grants, if any
    set_members: Vec<Vec<(i32, Vec<usize>)>>, // [set] -> (item, free slots holding it in their pool)
    set_rank: Vec<usize>,                     // useful sets, most valuable for this order first
    alloy_pool: Vec<[i32; NSLOT]>,            // best set combinations, restart points for stalled islands
    pools: Vec<Vec<i32>>,
    short_pools: Vec<Vec<i32>>,
    stat_pools: Vec<Vec<Vec<i32>>>, // [target][slot] -> items strongest in that stat
    free_slots: Vec<usize>,
    mutable_slots: Vec<usize>, // free slots with a non-empty pool
    // [slot] -> its pool grouped by item: the copies the Dracorunes make of
    // one item sit together.
    families: Vec<Vec<Vec<i32>>>,
    family_of: Vec<HashMap<i64, usize>>, // [slot] -> item identity -> its family
    // Every other island searches another way: it draws an item first and one
    // of its copies after, and mixes its builds. Neither way finds the best
    // build of every order, so a run has both.
    blending: bool,
    banned: Bans, // those of the island being evolved
    fixed: [i32; NSLOT],
    // Slots kept as the planner has them, runes included. A required item
    // is fixed too, but not locked: the Forge still picks its runes.
    locked: [bool; NSLOT],
    // [slot] -> the identity_id a reopened required/locked slot must still
    // match, when its fixed item has forged sibling variants.
    required_identity: [Option<i64>; NSLOT],
    // A kept or required piece no player can equip, or one that refuses
    // another ("only this set"): no result can be worn.
    fixed_illegal: bool,
    // True once any catalog item actually carries a Dofus 3.8 hard cap, so
    // the per-build cap recompute below is skipped entirely pre-gate.
    item_stat_caps: bool,
    // What the build being evaluated stops at: its caps, raised by its
    // combat passives (raise_caps).
    eval_caps: std::cell::Cell<[i64; 4]>,
    // Exo kinds to place (bit k-1: AP, MP, Range, Summons) instead of the
    // search's own pick: set only while to_result tries every combination.
    exo_forced: std::cell::Cell<Option<u8>>,
    // Pet bonus to take (or none) instead of the search's own pick: set only
    // while the last pass tries every one of them.
    pet_forced: std::cell::Cell<Option<Option<usize>>>,
    // Runes (stat, value, pro exo) to place instead of the search's greedy
    // pick: set only while the final rune pass tries other placements.
    rune_forced: std::cell::Cell<Option<RunePlan>>,
    // Set by the last pass: builds handed out from then on also try every pet
    // bonus and get their runes re-placed (refine_runes), kept only when they
    // score more.
    deep_runes: std::cell::Cell<bool>,
    base_pre: Vec60,
    targets: Vec<Target>,
    stat_targets: Vec<Vec<usize>>, // [dense stat] -> targets it feeds
    stat_links: Vec<u64>,          // [dense stat] -> stats sharing a target with it (bit per stat)
    // Damage mode: what a build that meets every minimum scores, the stats
    // it reads (bit per stat) and a linear stand-in for ranking items.
    damage: Option<DamageModel>,
    damage_mask: u64,
    damage_weight: [f64; NF],
    // Pet legendary bonuses a build wearing a Pet or Petsmount may take.
    pets: Vec<PetBonus>,
    level: i64,
    scrolled: ScrolledCharacteristics,
    locked_runes: Vec<ItemEffect>,
    // [item] -> its counted combat passive (empty for most), reported with
    // the item's own effects so the exact recomputation matches.
    passives: Vec<Vec<ItemEffect>>,
    exo_ap: bool,
    exo_mp: bool,
    exo_range: bool,
    exo_summons: bool,
    exo_only_ring: bool,
    exo_max: usize,
    // Pro exo lines this order scores: (stat, biggest value the budget buys).
    pro_table: Vec<(usize, i64)>,
    pro_max: usize,
    islands: Vec<Island>,
    next_pop: Vec<Individual>, // reused buffer for an island's next generation
    member_order: Vec<usize>,  // reused buffer for shuffling a set's members
    hall: Vec<Individual>,
    generation: u64,
    rng: Rng,
    inject_turn: usize,
    evaluations: std::cell::Cell<u64>,
    cache: std::cell::RefCell<HashMap<u64, f64, IdentityBuild>>,
    cache_old: std::cell::RefCell<HashMap<u64, f64, IdentityBuild>>,
    cache_kids: std::cell::RefCell<HashMap<u64, f64, IdentityBuild>>,
    scratch: std::cell::RefCell<Scratch>,
    // The hall's last reported builds: a build's result depends only on its
    // genes, and the hall barely changes between two reports.
    reported: std::cell::RefCell<Vec<([i32; NSLOT], BuildResult)>>,
    settle_tempered: bool,
    stagnation_reset: u32,
    set_rank_bias: f64,
    swap_cursor: usize,
    alloy_cursor: usize,
    // [item] -> (malus, extra) on the stats this order does not score, in
    // forgemagie weight. Only the final tidy pass reads it.
    tidy: Vec<(f64, f64)>,
    // [slot] -> items domination pruning dropped from the pool: equal on
    // what the order scores, so still candidates for the tidy pass.
    dropped: Vec<Vec<i32>>,
}

impl Forge {
    pub fn new(config: OptimizerConfig, catalog: Vec<CatalogItem>, sets: Vec<CatalogSet>, base: OptimizerBuildBase, seed: u64) -> Forge {
        let scrolled = if config.assume_fully_scrolled {
            ScrolledCharacteristics { vitality: true, wisdom: true, strength: true, intelligence: true, chance: true, agility: true }
        } else {
            base.scrolled.clone()
        };

        let damage = config.damage.as_ref().and_then(|d| DamageModel::with_weapons(d, &catalog));
        let damage_mask = damage.as_ref().map_or(0, |d| d.mask);
        let damage_weight = damage.as_ref().map_or([0.0; NF], |d| d.unit_weights(base.level));
        let targets: Vec<Target> = config
            .stats
            .iter()
            // In damage mode a stat earns nothing past its minimum: only
            // minimums and strict caps are orders there.
            .filter(|c| c.goal > 0 || (c.absolute && c.max.is_some()) || (damage.is_none() && c.weight > 0))
            .filter_map(|c| {
                let idx = FIELDS.iter().position(|f| *f == c.stat)?;
                let goal = c.goal.max(0);
                let max = c.max.map(|m| m.max(goal)).unwrap_or(NO_MAX);
                // In damage mode a goal earns nothing past it either way.
                let weight = if damage.is_some() { c.weight.max(1) } else { c.weight.max(0) } as f64;
                Some(Target {
                    idx,
                    goal,
                    weight,
                    need: weight.max(1.0),
                    max,
                    absolute: c.absolute && c.max.is_some(),
                    add_power: (STR..=AGI).contains(&idx),
                    surplus: damage.is_none(),
                })
            })
            .collect();
        let stat_targets: Vec<Vec<usize>> = (0..NF).map(|i| targets.iter().enumerate().filter(|(_, t)| feeds(i, t)).map(|(ti, _)| ti).collect()).collect();
        // Every stat the damage reads moves every other one's gain.
        let stat_links: Vec<u64> = (0..NF)
            .map(|i| {
                let shared = (0..NF).filter(|&k| stat_targets[k].iter().any(|t| stat_targets[i].contains(t))).fold(0u64, |m, k| m | 1 << k);
                if damage_mask & 1 << i != 0 { shared | damage_mask } else { shared }
            })
            .collect();
        let scored = |i: usize| !stat_targets[i].is_empty() || damage_mask & 1 << i != 0;

        // Sets
        let set_index: HashMap<i64, usize> = sets.iter().enumerate().map(|(i, s)| (s.ankama_id, i)).collect();
        let set_bonus: Vec<Vec<Vec60>> = sets
            .iter()
            .map(|s| {
                let mut tiers: Vec<(i64, Vec60)> = s
                    .bonuses
                    .iter()
                    .filter_map(|(k, effs)| k.parse::<i64>().ok().map(|n| (n, dense(&raw_effects_block(effs, false)))))
                    .collect();
                tiers.sort_by_key(|(n, _)| *n);
                (0..=NSLOT as i64)
                    .map(|count| tiers.iter().rfind(|(n, _)| *n <= count).map(|(_, v)| *v).unwrap_or([0; NF]))
                    .collect()
            })
            .collect();
        let set_data: Vec<SetData> = sets.iter().map(|s| SetData { ankama_id: s.ankama_id, items: s.items.clone(), bonuses: s.bonuses.clone() }).collect();
        let set_caps: Vec<Vec<[i64; 4]>> = sets
            .iter()
            .map(|s| {
                let mut tiers: Vec<(i64, [i64; 4])> = s.bonuses.iter().filter_map(|(k, effs)| k.parse::<i64>().ok().map(|n| (n, effect_caps(effs)))).collect();
                tiers.sort_by_key(|(n, _)| *n);
                (0..=NSLOT as i64).map(|count| tiers.iter().rfind(|(n, _)| *n <= count).map(|(_, v)| *v).unwrap_or(GAME_CAPS)).collect()
            })
            .collect();

        let rune_table: Vec<(usize, [i64; 3])> = TRANSCENDENCE
            .iter()
            .chain(MORE_TRANSCENDENCE.iter())
            .filter_map(|(name, values)| FIELDS.iter().position(|f| f == name).map(|i| (i, *values)))
            .filter(|(i, _)| scored(*i) && config.transcendence)
            .collect();
        let pro_budget = (config.pro_exo_weight as f64).clamp(6.0, EXOTIC_WEIGHT_LIMIT);
        let pro_table: Vec<(usize, i64)> = if config.pro_exo_max == 0 {
            Vec::new()
        } else {
            PRO_LINES
                .iter()
                .filter(|name| config.pro_exo_lines.is_empty() || config.pro_exo_lines.iter().any(|l| l == *name))
                .filter_map(|name| FIELDS.iter().position(|f| f == name))
                .filter(|&i| scored(i))
                .map(|i| {
                    let bought = (pro_budget / fm_weight(i)).floor() as i64;
                    let cap = config.pro_exo_caps.get(FIELDS[i]).copied().filter(|&c| c > 0).unwrap_or(bought);
                    (i, bought.min(cap))
                })
                .filter(|&(_, v)| v > 0)
                .collect()
        };

        // Items
        let passive_by_id: HashMap<i64, &Vec<ItemEffect>> = config.passive_effects.iter().map(|p| (p.id, &p.effects)).collect();
        // Dofus 3.8 primordial sets: wearing 2+ pieces of a set with a
        // dofus_id grants that Dofus's passive, unless it is also worn.
        let set_grants: Vec<Option<SetGrant>> = sets
            .iter()
            .enumerate()
            .map(|(st, set)| {
                set.dofus_id.map(|id| {
                    let effects = passive_by_id.get(&id).map(|effects| (*effects).clone()).unwrap_or_default();
                    SetGrant { id, native: set_bonus[st][2], passive: dense(&raw_effects_block(&effects, false)), effects }
                })
            })
            .collect();
        // Dense index of a stat name (the one +1 it adds), once per name:
        // Dracorunas variants repeat the same handful of rune rows thousands
        // of times.
        let stat_index_memo: std::cell::RefCell<HashMap<String, Option<usize>>> = std::cell::RefCell::new(HashMap::new());
        let stat_index = |name: &str| -> Option<usize> {
            if let Some(&known) = stat_index_memo.borrow().get(name) {
                return known;
            }
            let probe = dense(&raw_effects_block(&[ItemEffect { stat: name.to_string(), min: 1, max: 1, effect_id: None }], false));
            let index = probe.iter().position(|v| *v == 1);
            stat_index_memo.borrow_mut().insert(name.to_string(), index);
            index
        };
        lap_start!(t_new);
        let items: Vec<Item> = catalog
            .iter()
            .map(|it| {
                let read_condition = |c: &CatalogCondition| -> Option<Cond> {
                    let kind = match c.stat.as_str() {
                        "Be level {0} or higher" => CondKind::Level,
                        "Set bonus" => CondKind::ActiveSets,
                        s => {
                            stat_key(s)?;
                            CondKind::Stat(stat_index(s)?)
                        }
                    };
                    let op = match c.operator.as_str() {
                        ">" => b'>',
                        "<" => b'<',
                        ">=" => b'g',
                        "<=" => b'l',
                        _ => b'=',
                    };
                    Some(Cond { kind, op, value: c.value, or_next: true })
                };
                let mut conds: Vec<Cond> = Vec::new();
                for c in it.conditions.iter().flatten() {
                    conds.extend(std::iter::once(c).chain(&c.alternatives).filter_map(read_condition));
                    if let Some(last) = conds.last_mut() {
                        last.or_next = false;
                    }
                }
                let mut vec = dense(&raw_effects_block(&it.effects, it.slot == "weapon"));
                // A Dracorunas-forged item that opted out of further forging
                // never takes a transcendence rune or exo, even if its own
                // slot would normally allow one, nor does a piece the game
                // does not let anyone magesmith.
                let fixed = it.forge_locked || it.enhanceable == Some(false);
                let forgeable = !fixed && ["hat", "cape", "amulet", "ring", "belt", "boots", "weapon", "shield"].contains(&it.slot.as_str());
                // A forged item's exact rune/exo menu, when it has one
                // (`forge_runes`/`forge_pro_runes`), replaces the generic
                // transcendence-table/budget pick for that item specifically.
                let overrides = |rows: &Vec<CatalogRune>| -> Vec<(usize, i64)> {
                    rows.iter()
                        .filter_map(|row| {
                            let i = stat_index(&row.stat)?;
                            (row.value > 0 && scored(i)).then_some((i, row.value))
                        })
                        .collect()
                };
                let runes = if let Some(rows) = it.forge_runes.as_ref().filter(|_| forgeable && config.transcendence) {
                    overrides(rows)
                } else if forgeable {
                    rune_table
                        .iter()
                        .filter_map(|(i, values)| {
                            let line_weight = vec[*i] as f64 * fm_weight(*i);
                            (0..3).rev().find(|&r| values[r] > 0 && line_weight <= RANK_WEIGHT_LIMIT[r]).map(|r| (*i, values[r]))
                        })
                        .collect()
                } else {
                    Vec::new()
                };
                let lines = vec;
                let exo_free = if fixed { 0 } else { [AP, MP, RANGE, SUMMONS].iter().enumerate().fold(0u8, |m, (k, &st)| if lines[st] == 0 { m | 1 << k } else { m }) };
                let pro_host = forgeable && [AP, MP, RANGE, SUMMONS].iter().any(|&st| lines[st] > 0);
                let identity_id = it.identity_id.unwrap_or(it.ankama_id);
                // After the runes: a passive is not a line on the item, so it
                // never changes which rune rank the item can take.
                let passive = passive_by_id.get(&identity_id).map(|effects| Box::new(dense(&raw_effects_block(effects, false))));
                if let Some(passive) = &passive {
                    add_into(&mut vec, passive);
                }
                Item {
                    ankama_id: it.ankama_id,
                    identity_id,
                    vec,
                    set: it.set_id.and_then(|id| set_index.get(&id).copied()),
                    conds,
                    prysmaradite: it.item_type == "Prysmaradite",
                    pet: matches!(it.item_type.as_str(), "Pet" | "Petsmount"),
                    passive,
                    runes,
                    pro_runes: it.forge_pro_runes.as_ref().map(overrides),
                    exo_free,
                    pro_host,
                    lines,
                    stat_caps: it.stat_caps.unwrap_or_else(|| effect_caps(&it.effects)),
                }
            })
            .collect();
        let item_stat_caps = items.iter().map(|it| it.stat_caps).chain(set_caps.iter().flatten().copied()).any(|c| c != GAME_CAPS);
        let variant_pro = items.iter().any(|it| it.pro_runes.as_ref().is_some_and(|rows| !rows.is_empty()));
        let by_ankama: HashMap<i64, i32> = items.iter().enumerate().map(|(i, it)| (it.ankama_id, i as i32)).collect();
        let passives: Vec<Vec<ItemEffect>> = catalog.iter().map(|it| passive_by_id.get(&it.identity_id.unwrap_or(it.ankama_id)).map(|p| (*p).clone()).unwrap_or_default()).collect();

        let locked_names: HashSet<&str> = config.locked_slots.iter().map(|s| s.as_str()).collect();
        let mut fixed = [-1i32; NSLOT];
        let mut locked = [false; NSLOT];
        let mut free_slots = Vec::new();
        let mut locked_runes = Vec::new();
        for (s, name) in ALL_SLOTS.iter().enumerate() {
            if locked_names.contains(name) {
                locked[s] = true;
                if let Some(id) = base.equipped.get(*name) {
                    fixed[s] = by_ankama.get(id).copied().unwrap_or(-1);
                }
                if let Some(runes) = base.runes.get(*name).filter(|_| fixed[s] >= 0) {
                    for (stat, value) in runes {
                        if *value > 0 {
                            locked_runes.push(ItemEffect { stat: stat.clone(), min: *value, max: *value, effect_id: None });
                        }
                    }
                }
            } else {
                free_slots.push(s);
            }
        }

        place_required(&config.required_items, &catalog, &by_ankama, &mut fixed, &mut free_slots);
        // A required/locked slot whose fixed item has forged sibling variants
        // (same identity_id, different ankama_id) reopens to the search,
        // constrained to that family, so the Forge can pick the best variant
        // instead of being stuck with whichever one the planner happened to
        // equip.
        let mut required_identity = [None; NSLOT];
        for s in 0..NSLOT {
            if !locked[s] && fixed[s] >= 0 {
                let id = items[fixed[s] as usize].identity_id;
                if items.iter().any(|it| it.identity_id == id && it.ankama_id != id) {
                    required_identity[s] = Some(id);
                    free_slots.push(s);
                }
            }
        }

        // A build only holds pieces of one set when any of them asks for it, so
        // such a piece is offered only next to a kept or required one, and then
        // nothing outside its set is.
        let only_set = fixed.iter().filter(|&&i| i >= 0).find_map(|&i| catalog[i as usize].only_set);
        let fixed_illegal = fixed.iter().filter(|&&i| i >= 0).any(|&i| {
            let it = &catalog[i as usize];
            it.restriction.as_deref() == Some("unequippable") || only_set.is_some_and(|set| it.set_id != Some(set))
        });

        let mut base_pre = [0i64; NF];
        base_pre[AP] = BASE_AP + if base.level >= 100 { 1 } else { 0 };
        base_pre[MP] = BASE_MP;
        base_pre[PODS] = BASE_PODS;
        base_pre[PROSPECTING] = 100;
        base_pre[SUMMONS] = 1;
        add_into(&mut base_pre, &dense(&raw_effects_block(&locked_runes, false)));
        let scroll_flags = [scrolled.vitality, scrolled.wisdom, scrolled.strength, scrolled.intelligence, scrolled.chance, scrolled.agility];
        for (c, on) in scroll_flags.iter().enumerate() {
            if *on {
                base_pre[VIT + c] += SCROLL_BONUS;
            }
        }

        let pets: Vec<PetBonus> = config
            .pet_bonuses
            .iter()
            .map(|p| {
                let vec = dense(&raw_effects_block(&p.effects, false));
                let mut targets: Vec<usize> = (0..NF).filter(|&j| vec[j] != 0).flat_map(|j| stat_targets[j].iter().copied()).collect();
                targets.sort_unstable();
                targets.dedup();
                PetBonus { vec, final_pct: p.final_damage, targets, id: p.id.clone(), value: p.value, effects: p.effects.clone() }
            })
            .filter(|p| p.final_pct > 0 || p.vec.iter().any(|&v| v != 0))
            .collect();

        lap!(t_new, new_items);
        let island_count = config.islands.clamp(1, TOTAL_ISLANDS);
        let mut forge = Forge {
            items,
            catalog,
            set_data,
            set_bonus,
            set_caps,
            set_grants,
            set_members: vec![Vec::new(); sets.len()],
            set_rank: Vec::new(),
            alloy_pool: Vec::new(),
            pools: vec![Vec::new(); NSLOT],
            short_pools: vec![Vec::new(); NSLOT],
            stat_pools: Vec::new(),
            free_slots,
            mutable_slots: Vec::new(),
            families: vec![Vec::new(); NSLOT],
            family_of: vec![HashMap::new(); NSLOT],
            blending: false,
            banned: [None; 2],
            fixed,
            locked,
            required_identity,
            fixed_illegal,
            item_stat_caps,
            eval_caps: std::cell::Cell::new(GAME_CAPS),
            exo_forced: std::cell::Cell::new(None),
            pet_forced: std::cell::Cell::new(None),
            rune_forced: std::cell::Cell::new(None),
            deep_runes: std::cell::Cell::new(false),
            base_pre,
            targets,
            stat_targets,
            stat_links,
            damage,
            damage_mask,
            damage_weight,
            pets,
            level: base.level,
            scrolled,
            locked_runes,
            passives,
            exo_ap: config.exo.ap,
            exo_mp: config.exo.mp,
            exo_range: config.exo.range,
            exo_summons: config.exo.summons,
            exo_only_ring: config.exo.only_on_ring,
            exo_max: config.exo.max_count.clamp(0, 3) as usize,
            pro_max: if pro_table.is_empty() && !variant_pro { 0 } else { config.pro_exo_max.min(FORGEABLE.len()) },
            pro_table,
            islands: Vec::new(),
            next_pop: Vec::with_capacity(ISLAND_SIZE),
            member_order: Vec::new(),
            hall: Vec::new(),
            generation: 0,
            rng: Rng(seed ^ 0xD1B5_4A32_D192_ED03),
            inject_turn: 0,
            evaluations: std::cell::Cell::new(0),
            cache: std::cell::RefCell::new(HashMap::with_capacity_and_hasher(1 << 16, IdentityBuild)),
            cache_old: std::cell::RefCell::new(HashMap::with_hasher(IdentityBuild)),
            cache_kids: std::cell::RefCell::new(HashMap::with_hasher(IdentityBuild)),
            scratch: std::cell::RefCell::new(Scratch { extra: Vec::with_capacity(32), memo: Box::new(RuneMemo::new()) }),
            reported: std::cell::RefCell::new(Vec::new()),
            settle_tempered: false,
            stagnation_reset: STAGNATION_RESET,
            set_rank_bias: 0.7,
            swap_cursor: 0,
            alloy_cursor: 0,
            tidy: Vec::new(),
            dropped: vec![Vec::new(); NSLOT],
        };
        let unscored: Vec<usize> = (0..NF).filter(|&j| forge.stat_targets[j].is_empty() && forge.damage_mask & 1 << j == 0).collect();
        forge.tidy = forge
            .items
            .iter()
            .map(|it| unscored.iter().fold((0.0, 0.0), |(malus, extra), &j| (malus + (-it.vec[j]).max(0) as f64 * fm_weight(j), extra + it.vec[j] as f64 * fm_weight(j))))
            .collect();

        // Pools: only items that can move at least one scored stat (directly,
        // through their set's bonuses, or by hosting a useful rune) earn a gene.
        let banned_ids: HashSet<i64> = config.banned_items.iter().copied().collect();
        let banned_types: HashSet<&str> = config.banned_types.iter().map(|s| s.as_str()).collect();
        // The character cannot wear anything above its own level, and the
        // floor follows the item limit: with items capped at 50, a level-200
        // character still needs the level-50 ones.
        let max_level = config.max_level.min(base.level);
        let floor = level_floor(max_level);
        let relevant_set: Vec<bool> = forge.set_bonus.iter().map(|tiers| tiers.iter().any(|v| forge.useful(v))).collect();
        let exo_wanted = forge.exo_max > 0 && (forge.exo_ap || forge.exo_mp || forge.exo_range || forge.exo_summons);
        // A kept slot's piece under a Dracorune is a copy of its own, with the
        // runes it carries: it stays in that slot, and the rest of the search
        // uses the catalog's own copies.
        let kept_copy = |i: usize| (0..NSLOT).any(|s| forge.locked[s] && forge.fixed[s] == i as i32) && forge.items[i].identity_id != forge.items[i].ankama_id;
        let kept_copies: HashSet<usize> = (0..forge.items.len()).filter(|&i| kept_copy(i)).collect();
        for &s in &forge.free_slots.clone() {
            let exempt = s >= DOFUS_FIRST || ALL_SLOTS[s] == "companion" || ALL_SLOTS[s] == "sidekick";
            let rune_host = FORGEABLE.contains(&s) && exo_wanted && (!forge.exo_only_ring || s == RING1 || s == RING2);
            let pro_slot = FORGEABLE.contains(&s) && forge.pro_max > 0;
            let pool: Vec<i32> = forge
                .catalog
                .iter()
                .enumerate()
                .filter(|(i, it)| {
                    let item = &forge.items[*i];
                    fits_slot(it, s)
                        && !kept_copies.contains(i)
                        && it.level <= max_level
                        && (exempt || it.level >= floor)
                        && obtainable(it)
                        && if only_set.is_some() { it.set_id == only_set } else { it.only_set.is_none() }
                        && !banned_ids.contains(&item.identity_id)
                        && required_identity[s].is_none_or(|id| item.identity_id == id)
                        && !banned_types.contains(it.item_type.as_str())
                        && (forge.useful(&item.vec) || item.set.is_some_and(|st| relevant_set[st]) || !item.runes.is_empty() || (rune_host && item.exo_free != 0) || (pro_slot && item.pro_host) || (s == COMPANION && item.pet && !forge.pets.is_empty()) || (s == WEAPON && forge.damage.as_ref().is_some_and(|d| d.hits_with(*i))))
                })
                .map(|(i, _)| i as i32)
                .collect();
            forge.pools[s] = pool;
        }
        lap!(t_new, new_pools);
        count!(catalog_items, forge.items.len());
        count!(pool_items_before_prune, forge.pools.iter().map(Vec::len).sum::<usize>());
        if config.prune {
            forge.prune_dominated();
        }
        lap!(t_new, new_prune);
        forge.mutable_slots = forge.free_slots.iter().copied().filter(|&s| !forge.pools[s].is_empty()).collect();
        count!(pool_items, forge.pools.iter().map(Vec::len).sum::<usize>());
        count!(mutable_slots, forge.mutable_slots.len());
        // Forged copies of the same base item share set membership: only the
        // one that scores best for this order (variant_values) represents
        // the family in set_members, so the search treats "any one of its
        // forged variants" as a single set piece instead of several rivals.
        let variant_values: Vec<f64> = if forge.catalog.iter().any(|it| it.identity_id.is_some()) {
            forge
                .items
                .iter()
                .map(|it| {
                    let gain = |i: usize, v: i64| forge.stat_targets[i].iter().map(|&t| forge.targets[t].weight * v as f64).sum::<f64>();
                    (0..NF).map(|i| gain(i, it.vec[i])).sum::<f64>() + it.runes.iter().map(|&(i, v)| gain(i, v)).fold(0.0, f64::max)
                })
                .collect()
        } else {
            Vec::new()
        };
        for &s in &forge.free_slots {
            for &i in &forge.pools[s] {
                if forge.fixed.contains(&i) {
                    continue;
                }
                if let Some(st) = forge.items[i as usize].set {
                    let members = &mut forge.set_members[st];
                    match members.iter_mut().find(|(id, _)| forge.items[*id as usize].identity_id == forge.items[i as usize].identity_id) {
                        Some((id, slots)) => {
                            if !slots.contains(&s) {
                                slots.push(s);
                            }
                            if *id != i && variant_values[i as usize] > variant_values[*id as usize] {
                                *id = i;
                            }
                        }
                        None => members.push((i, vec![s])),
                    }
                }
            }
        }

        for s in 0..NSLOT {
            for &i in &forge.pools[s] {
                let families = &mut forge.families[s];
                let k = *forge.family_of[s].entry(forge.items[i as usize].identity_id).or_insert_with(|| {
                    families.push(Vec::new());
                    families.len() - 1
                });
                families[k].push(i);
            }
        }
        let values: Vec<f64> = (0..forge.items.len()).map(|i| forge.standalone_value(i, &relevant_set)).collect();
        for &s in &forge.free_slots {
            let mut short = forge.pools[s].clone();
            short.sort_by(|a, b| values[*b as usize].partial_cmp(&values[*a as usize]).unwrap());
            short.truncate(SHORT_POOL);
            forge.short_pools[s] = short;
        }
        // Items strongest in each requested stat, so a piece one or two
        // points short of a minimum can be fixed by a targeted swap even when
        // those items rank low on overall value.
        forge.stat_pools = (0..forge.targets.len())
            .map(|ti| {
                (0..NSLOT)
                    .map(|s| {
                        if !forge.free_slots.contains(&s) {
                            return Vec::new();
                        }
                        let mut scored: Vec<(i64, i32)> = forge.pools[s]
                            .iter()
                            .map(|&i| (forge.stat_contribution(i as usize, ti), i))
                            .filter(|(c, _)| *c > 0)
                            .collect();
                        scored.sort_by_key(|a| std::cmp::Reverse(a.0));
                        scored.into_iter().take(STAT_POOL).map(|(_, i)| i).collect()
                    })
                    .collect()
            })
            .collect();
        for &s in &forge.free_slots.clone() {
            let mut extra: Vec<i32> = forge.stat_pools.iter().flat_map(|per_slot| per_slot[s].iter().copied()).collect();
            extra.retain(|i| !forge.short_pools[s].contains(i));
            extra.sort_unstable();
            extra.dedup();
            forge.short_pools[s].extend(extra);
        }

        lap!(t_new, new_short_pools);
        // Sets ranked by what they bring to this order: their members' own
        // value plus the bonus they reach with every member worn.
        // Baseline: the best loose (set-less) item value each slot could hold.
        let baseline: Vec<f64> = (0..NSLOT)
            .map(|s| forge.pools[s].iter().filter(|&&i| forge.items[i as usize].set.is_none()).map(|&i| values[i as usize]).fold(0.0, f64::max))
            .collect();
        // Pieces of a set already worn in fixed slots (a required item, a
        // locked one) count toward its bonus, so completing that set ranks
        // first even when only one free piece is left to add.
        let mut worn = vec![0usize; forge.set_members.len()];
        for &i in forge.fixed.iter().filter(|&&i| i >= 0) {
            if let Some(st) = forge.items[i as usize].set {
                worn[st] += 1;
            }
        }
        let mut ranked: Vec<(f64, usize)> = (0..forge.set_members.len())
            .filter(|&st| !forge.set_members[st].is_empty() && forge.set_members[st].len() + worn[st] >= 2)
            .map(|st| {
                // Gain over loose items in the same slots, plus the full bonus.
                let members: f64 = forge.set_members[st].iter().map(|(i, slots)| values[*i as usize] - baseline[slots[0]]).sum();
                let full = forge.set_bonus[st][(forge.set_members[st].len() + worn[st]).min(NSLOT)];
                let bonus: f64 = (0..NF).filter(|&j| full[j] > 0).map(|j| forge.unit_gain(j, full[j])).sum();
                (members + bonus, st)
            })
            .filter(|(v, _)| *v > -1e12)
            .collect();
        ranked.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap());
        forge.set_rank = ranked.into_iter().map(|(_, st)| st).collect();
        lap!(t_new, new_set_rank);
        count!(ranked_sets, forge.set_rank.len());
        count!(short_pool_items, forge.short_pools.iter().map(Vec::len).sum::<usize>());
        count!(initial_individuals, island_count * ISLAND_SIZE);

        for _ in 0..island_count {
            let pop: Vec<Individual> = (0..ISLAND_SIZE).map(|_| forge.random_individual()).collect();
            let mut island = Island { pop, best: f64::NEG_INFINITY, stagnant: 0, banned: [None; 2] };
            island.pop.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
            island.best = island.pop[0].score;
            forge.islands.push(island);
        }
        lap!(t_new, new_population);
        forge.seed_alloys();
        lap!(t_new, new_alloys);
        count!(alloy_pool, forge.alloy_pool.len());
        forge.update_hall();
        forge
    }

    // Wears every member of set `st` it can, each in its first free slot.
    fn place_whole_set(&self, g: &mut [i32; NSLOT], used: &mut [bool; NSLOT], st: usize) {
        for (item, slots) in &self.set_members[st] {
            for &s in slots {
                if !used[s] && self.try_place(g, s, *item) {
                    used[s] = true;
                    break;
                }
            }
        }
    }

    // Ways to wear set `st` on `base`: members that fit several slots (rings,
    // Dofus) try each of them, so the set can replace whichever ring or Dofus
    // is worth replacing, not just the first one (at most 8 variants).
    fn set_placements(&self, base: &[i32; NSLOT], st: usize) -> Vec<[i32; NSLOT]> {
        let mut variants: Vec<[i32; NSLOT]> = vec![*base];
        let mut claimed: Vec<Vec<usize>> = vec![Vec::new()];
        for (item, slots) in &self.set_members[st] {
            let mut next: Vec<[i32; NSLOT]> = Vec::new();
            let mut next_claimed: Vec<Vec<usize>> = Vec::new();
            for (g, used) in variants.iter().zip(claimed.iter()) {
                let mut placed = false;
                for &s in slots {
                    if used.contains(&s) {
                        continue;
                    }
                    let mut g2 = *g;
                    if self.try_place(&mut g2, s, *item) {
                        let mut u = used.clone();
                        u.push(s);
                        next.push(g2);
                        next_claimed.push(u);
                        placed = true;
                        if next.len() >= 8 {
                            break;
                        }
                    }
                }
                if !placed {
                    next.push(*g);
                    next_claimed.push(used.clone());
                }
                if next.len() >= 8 {
                    break;
                }
            }
            variants = next;
            claimed = next_claimed;
        }
        variants.into_iter().filter(|g| g != base && self.valid(g)).collect()
    }

    // Fills every slot not yet claimed with its best-valued item that fits.
    fn greedy_fill(&self, g: &mut [i32; NSLOT], used: &[bool; NSLOT]) {
        for &s in &self.free_slots {
            if used[s] {
                continue;
            }
            g[s] = -1;
            // Items with equip conditions are left to the search itself: a
            // blind greedy pick of them mostly breaks the alloy.
            for &item in self.short_pools[s].iter().take(SHORT_POOL) {
                if self.items[item as usize].conds.is_empty() && self.try_place(g, s, item) {
                    break;
                }
            }
        }
    }

    fn alloy(&self, combo: &[usize]) -> Individual {
        let mut g = self.fixed;
        let mut used = [false; NSLOT];
        for &st in combo {
            self.place_whole_set(&mut g, &mut used, st);
        }
        self.greedy_fill(&mut g, &used);
        self.make(g)
    }

    // Seeds every island with the best set combinations ("alloys"): a strong
    // piece usually mixes 2–4 partial sets, which random set drops only hit
    // by luck.
    fn seed_alloys(&mut self) {
        let top: Vec<usize> = self.set_rank.iter().copied().take(ALLOY_SETS).collect();
        let mut alloys: Vec<Individual> = vec![self.alloy(&[])];
        for a in 0..top.len() {
            alloys.push(self.alloy(&[top[a]]));
            for b in (a + 1)..top.len() {
                alloys.push(self.alloy(&[top[a], top[b]]));
                for c in (b + 1)..top.len() {
                    alloys.push(self.alloy(&[top[a], top[b], top[c]]));
                    if c < ALLOY_QUADS {
                        for d in (c + 1)..top.len().min(ALLOY_QUADS) {
                            alloys.push(self.alloy(&[top[a], top[b], top[c], top[d]]));
                        }
                    }
                }
            }
        }
        alloys.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
        let mut kept: Vec<Individual> = Vec::new();
        for ind in alloys {
            if kept.iter().all(|k| k.hash != ind.hash) {
                kept.push(ind);
            }
            if kept.len() >= ALLOY_POOL.max(ALLOY_SEEDS_PER_ISLAND * self.islands.len().max(1)) {
                break;
            }
        }
        self.alloy_pool = kept.iter().take(ALLOY_POOL).map(|ind| ind.genes).collect();
        kept.truncate(ALLOY_SEEDS_PER_ISLAND * self.islands.len().max(1));
        let count = self.islands.len();
        for (k, ind) in kept.into_iter().enumerate() {
            let island = &mut self.islands[k % count];
            let len = island.pop.len();
            island.pop[len - 1 - k / count] = ind;
        }
        for island in &mut self.islands {
            island.pop.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
            island.best = island.pop[0].score;
        }
    }

    // Drops items another candidate of the same slot beats or ties on every
    // stat the order scores (including the transcendence rune each could
    // take). Ring and Dofus slots need 2 / 6 distinct dominators, since that
    // many can be worn at once. Set items, items with equip conditions, items
    // that cap a stat, the Dofus a primordial set stands in for and
    // Prysmaradites are never dropped nor beat another: what they are worth
    // depends on the rest of the build. The one exception is a worse copy of
    // the same item. Fewer, stronger candidates per slot
    // let the search spend its strikes where they matter.
    fn prune_dominated(&mut self) {
        let dims: Vec<usize> = (0..NF).filter(|&j| !self.stat_targets[j].is_empty() || self.damage_mask & 1 << j != 0).collect();
        // More is not always better on a stat with a strict cap: require
        // equality there instead of "at least".
        let exact: Vec<bool> = (0..NF).map(|j| self.stat_targets[j].iter().any(|&t| self.targets[t].absolute)).collect();
        // Stats some item asks for at least so much of: passives do not count there.
        let asked: Vec<usize> = dims.iter().copied().filter(|&j| self.items.iter().flat_map(|it| &it.conds).any(|c| matches!(c.kind, CondKind::Stat(i) if i == j) && matches!(c.op, b'>' | b'g' | b'='))).collect();
        let rune_of = |i: usize, j: usize| -> i64 { self.items[i].runes.iter().find(|(d, _)| *d == j).map(|(_, v)| *v).unwrap_or(0) };
        let protected: Vec<bool> = (0..self.items.len()).map(|i| {
            let it = &self.items[i];
            it.set.is_some()
                || !it.conds.is_empty()
                || it.prysmaradite
                || it.stat_caps != GAME_CAPS
                || self.set_grants.iter().flatten().any(|grant| grant.id == it.identity_id)
                // Its hits are damage no stat shows: only its own copies hit alike.
                || self.damage.as_ref().is_some_and(|d| d.hits_with(i))
        }).collect();
        let exo_kinds = if self.exo_max > 0 { u8::from(self.exo_ap) | u8::from(self.exo_mp) << 1 | u8::from(self.exo_range) << 2 | u8::from(self.exo_summons) << 3 } else { 0 };
        // Two copies of one item (its Dracorune variants) share their set,
        // conditions, caps and passive, so what protects an item from others
        // does not protect a copy from a better one. Items' conditions still
        // read stats the order may not score: a copy must also serve those.
        let conds = || self.items.iter().flat_map(|it| &it.conds);
        let asks = |ops: &[u8]| -> Vec<usize> { (0..NF).filter(|&j| conds().any(|c| matches!(c.kind, CondKind::Stat(i) if i == j) && ops.contains(&c.op))).collect() };
        let (at_least, at_most) = (asks(b">g="), asks(b"<l="));
        let copy_serves = |b: usize, a: usize| -> bool {
            let (vb, va) = (&self.items[b].vec, &self.items[a].vec);
            at_least.iter().all(|&j| vb[j] >= va[j])
                && at_most.iter().all(|&j| vb[j] <= va[j])
        };
        // A Dracorune variant has its own menu of pro exos: only an item with
        // as good a menu covers it.
        let pro_serves = |b: usize, a: usize| -> bool {
            match (&self.items[b].pro_runes, &self.items[a].pro_runes) {
                (None, None) => true,
                (_, Some(pa)) if pa.is_empty() => true,
                (Some(pb), Some(pa)) => pa.iter().all(|(j, v)| pb.iter().any(|(k, w)| k == j && w >= v)),
                _ => false,
            }
        };
        let is_copy = |b: usize, a: usize| self.items[b].identity_id == self.items[a].identity_id;
        let dominates = |b: usize, a: usize| -> bool {
            if is_copy(b, a) {
                if !copy_serves(b, a) {
                    return false;
                }
            } else if protected[b] || protected[a] {
                return false;
            }
            // `a` can host an exo `b` cannot (`b` already has that line).
            if self.items[a].exo_free & !self.items[b].exo_free & exo_kinds != 0 {
                return false;
            }
            if self.pro_max > 0 && (!pro_serves(b, a) || self.items[a].pro_host && !self.items[b].pro_host) {
                return false;
            }
            // A pet can take a bonus a non-pet cannot.
            if !self.pets.is_empty() && self.items[a].pet && !self.items[b].pet {
                return false;
            }
            // A passive goes past the caps, so the same total from the gear is
            // worth less to a build already at 12 AP.
            let passive_of = |i: usize, j: usize| self.items[i].passive.as_ref().map_or(0, |p| p[j]);
            for j in [AP, MP, RANGE] {
                let (pb, pa) = (passive_of(b, j), passive_of(a, j));
                if dims.contains(&j) && (pb < pa || (exact[j] && pb != pa)) {
                    return false;
                }
            }
            let (vb, va) = (&self.items[b].vec, &self.items[a].vec);
            if asked.iter().any(|&j| vb[j] - passive_of(b, j) < va[j] - passive_of(a, j)) {
                return false;
            }
            let mut strictly = false;
            for &j in &dims {
                if exact[j] {
                    if vb[j] != va[j] {
                        return false;
                    }
                    continue;
                }
                if vb[j] < va[j] {
                    return false;
                }
                if vb[j] > va[j] {
                    strictly = true;
                }
            }
            // Whatever rune `a` could take, `b` must still match it.
            for &(j, v) in &self.items[a].runes {
                if !exact[j] && vb[j] + rune_of(b, j) < va[j] + v {
                    return false;
                }
            }
            strictly || b < a
        };
        let mut pruned: Vec<Vec<i32>> = vec![Vec::new(); NSLOT];
        for &s in &self.free_slots {
            let need = if s == RING1 || s == RING2 { 2 } else if s >= DOFUS_FIRST { NSLOT - DOFUS_FIRST } else { 1 };
            let pool = &self.pools[s];
            // Only these can beat an item: its own copies, and for one that is
            // not protected the others that are not. Comparing whole pools
            // took seconds once every Dracorune variant was in them.
            let open: Vec<i32> = pool.iter().copied().filter(|&i| !protected[i as usize]).collect();
            let mut copies: HashMap<i64, Vec<i32>> = HashMap::new();
            for &i in pool.iter().filter(|&&i| protected[i as usize]) {
                copies.entry(self.items[i as usize].identity_id).or_default().push(i);
            }
            pruned[s] = pool
                .iter()
                .copied()
                .filter(|&a| {
                    let a = a as usize;
                    // Two copies of a set ring cannot be worn together, so one
                    // better copy is enough to drop it.
                    let need = if self.items[a].set.is_some() { 1 } else { need };
                    let mut dominators = 0;
                    let rivals = if protected[a] { &copies[&self.items[a].identity_id] } else { &open };
                    for &b in rivals {
                        if b as usize != a && dominates(b as usize, a) {
                            dominators += 1;
                            if dominators >= need {
                                return false;
                            }
                        }
                    }
                    true
                })
                .collect();
        }
        for &s in &self.free_slots.clone() {
            let kept = std::mem::take(&mut pruned[s]);
            let mut left = kept.iter().peekable();
            self.dropped[s] = self.pools[s].iter().copied().filter(|i| left.next_if_eq(&i).is_none()).collect();
            self.pools[s] = kept;
        }
    }

    // Rough worth of an item on its own (stats, best rune, set potential),
    // only used to order the tempering candidates.
    fn standalone_value(&self, i: usize, relevant_set: &[bool]) -> f64 {
        let item = &self.items[i];
        let gain = |stat: usize, amount: i64| self.unit_gain(stat, amount);
        let own: f64 = (0..NF).filter(|&j| item.vec[j] > 0).map(|j| gain(j, item.vec[j])).sum();
        let rune = item.runes.iter().map(|&(j, v)| gain(j, v)).fold(0.0, f64::max);
        let set = item.set.filter(|&st| relevant_set[st]).map(|st| {
            let top = self.set_bonus[st].last().copied().unwrap_or([0; NF]);
            (0..NF).filter(|&j| top[j] > 0).map(|j| gain(j, top[j])).sum::<f64>() / self.set_members[st].len().max(1) as f64
        });
        let pet = if item.pet {
            self.pets.iter().map(|p| (0..NF).filter(|&j| p.vec[j] != 0).map(|j| gain(j, p.vec[j])).sum::<f64>()).fold(0.0, f64::max)
        } else {
            0.0
        };
        let hits = self.damage.as_ref().filter(|d| d.weapon_hits()).map_or(0.0, |d| d.weapon_worth(i, self.level));
        own + rune + set.unwrap_or(0.0) + pet + hits
    }

    // Linear worth of `amount` of raw stat `i`: each target's weight, plus
    // the damage it adds around a typical build in damage mode.
    fn unit_gain(&self, i: usize, amount: i64) -> f64 {
        let weights: f64 = self.stat_targets[i].iter().map(|&t| self.targets[t].weight).sum();
        (weights + self.damage_weight[i]) * amount as f64
    }

    // How much one item (with its best rune) raises target `ti` on its own.
    fn stat_contribution(&self, i: usize, ti: usize) -> i64 {
        let item = &self.items[i];
        let t = &self.targets[ti];
        let own: i64 = (0..NF).filter(|&j| item.vec[j] > 0 && feeds(j, t)).map(|j| item.vec[j]).sum();
        let rune = item.runes.iter().filter(|(j, _)| feeds(*j, t)).map(|(_, v)| *v).max().unwrap_or(0);
        own + rune
    }

    // Puts an item strong in one of the missing stats into some free slot.
    fn targeted_kick(&mut self, g: &mut [i32; NSLOT], unmet: u64) -> bool {
        let missing: Vec<usize> = (0..self.targets.len().min(64)).filter(|ti| unmet & (1 << ti) != 0).collect();
        if missing.is_empty() {
            return false;
        }
        let ti = missing[self.rng.below(missing.len())];
        let slots: Vec<usize> = self.free_slots.iter().copied().filter(|&s| !self.stat_pools[ti][s].is_empty()).collect();
        if slots.is_empty() {
            return false;
        }
        for _ in 0..4 {
            let s = slots[self.rng.below(slots.len())];
            let pool = &self.stat_pools[ti][s];
            let item = pool[self.rng.below(pool.len())];
            if item != g[s] && self.try_place(g, s, item) {
                return true;
            }
        }
        false
    }

    // Does this raw stat vector add anything a weighted target cares about?
    fn useful(&self, v: &Vec60) -> bool {
        (0..NF).any(|i| v[i] > 0 && (self.damage_mask & 1 << i != 0 || self.stat_targets[i].iter().any(|&t| self.targets[t].weight > 0.0 || self.targets[t].goal > 0)))
    }

    fn valid(&self, g: &[i32; NSLOT]) -> bool {
        if self.required_identity.iter().enumerate().any(|(s, id)| id.is_some_and(|id| g[s] < 0 || self.items[g[s] as usize].identity_id != id)) {
            return false;
        }
        // Two forged copies of the same ring (different ankama_id, same
        // identity_id) are still "the same ring": its set bonus cannot count
        // for both rings worn at once.
        if g[RING1] >= 0 && g[RING2] >= 0 && self.items[g[RING1] as usize].identity_id == self.items[g[RING2] as usize].identity_id && self.items[g[RING1] as usize].set.is_some() {
            return false;
        }
        let mut prysma = 0;
        for a in DOFUS_FIRST..NSLOT {
            if g[a] < 0 {
                continue;
            }
            if self.items[g[a] as usize].prysmaradite {
                prysma += 1;
            }
            for b in (a + 1)..NSLOT {
                if g[a] == g[b] {
                    return false;
                }
            }
        }
        prysma <= 1
    }

    fn try_place(&self, g: &mut [i32; NSLOT], slot: usize, item: i32) -> bool {
        if item >= 0 && self.is_banned(item, self.banned) {
            return false;
        }
        let old = g[slot];
        g[slot] = item;
        if self.valid(g) {
            true
        } else {
            g[slot] = old;
            false
        }
    }

    fn random_individual(&mut self) -> Individual {
        let mut g = self.fixed;
        for k in 0..self.free_slots.len() {
            let s = self.free_slots[k];
            let n = self.pools[s].len();
            if n == 0 {
                continue;
            }
            for _ in 0..3 {
                let pick = self.pick_from_pool(s, n);
                if self.try_place(&mut g, s, pick) {
                    break;
                }
            }
        }
        self.make(g)
    }

    fn make(&self, genes: [i32; NSLOT]) -> Individual {
        self.make_from(genes, None)
    }

    // `rest`: the build without slot `s` already summed, when only that
    // slot changed (the polish), so a miss adds one item instead of all.
    fn make_from(&self, genes: [i32; NSLOT], rest: Option<(&Worn, usize)>) -> Individual {
        self.make_cached(genes, rest, false)
    }

    // A generation's child: kept apart in the small children's cache.
    fn make_child(&self, genes: [i32; NSLOT]) -> Individual {
        self.make_cached(genes, None, true)
    }

    fn make_cached(&self, genes: [i32; NSLOT], rest: Option<(&Worn, usize)>, child: bool) -> Individual {
        self.evaluations.set(self.evaluations.get() + 1);
        count!(make);
        // Same genes always score the same: the search keeps revisiting
        // builds (mutations, polish neighbourhoods), so remember them.
        let key = genes.iter().fold(0x51_7C_C1_B7_27_22_0A_95u64, |h, &x| splitmix(h ^ (x as i64 as u64)));
        let mut cached = self.cache.borrow().get(&key).copied();
        if cached.is_none() {
            cached = self.cache_kids.borrow().get(&key).copied();
        }
        if cached.is_none() {
            cached = self.cache_old.borrow().get(&key).copied();
            if let (Some(score), false) = (cached, child) {
                self.remember(key, score);
            }
        }
        let score = match cached {
            Some(score) => {
                count!(cache_hit);
                score
            }
            None => {
                count!(cache_miss);
                let worn = match rest {
                    Some((rest, s)) => {
                        let mut w = *rest;
                        if genes[s] >= 0 {
                            w.add(&self.items[genes[s] as usize]);
                        }
                        w
                    }
                    None => self.worn(&genes, NSLOT),
                };
                let score = probe!(eval_miss, self.evaluate_worn(&genes, worn).score);
                if child {
                    let mut kids = self.cache_kids.borrow_mut();
                    if kids.len() >= KIDS_CACHE {
                        kids.clear();
                    }
                    kids.insert(key, score);
                } else {
                    self.remember(key, score);
                }
                score
            }
        };
        Individual { genes, score, hash: self.hash(&genes) }
    }

    fn remember(&self, key: u64, score: f64) {
        let mut cache = self.cache.borrow_mut();
        if cache.len() >= CACHE_HALF {
            count!(cache_clear);
            std::mem::swap(&mut *cache, &mut *self.cache_old.borrow_mut());
            cache.clear();
        }
        cache.insert(key, score);
    }

    // Order-insensitive for the interchangeable ring and Dofus slots, so the
    // same build in a different arrangement counts as a duplicate.
    fn hash(&self, g: &[i32; NSLOT]) -> u64 {
        let mut h = 0u64;
        for (s, &item) in g.iter().enumerate() {
            let group = match s {
                RING1 | RING2 => 100,
                s if s >= DOFUS_FIRST => 200,
                s => s as u64,
            };
            h = h.wrapping_add(splitmix(((item as i64 + 1) as u64) << 8 | group));
        }
        h
    }

    // Final value of stat `i` once characteristic totals `ch` are known —
    // the same derivations and caps compute_stats applies.
    fn final_value(&self, pre: &Vec60, ch: &[i64; 6], i: usize) -> i64 {
        let caps = self.eval_caps.get();
        match i {
            AP => pre[AP].min(caps[0]),
            MP => pre[MP].min(caps[1]),
            RANGE => pre[RANGE].min(caps[2]),
            SUMMONS => pre[SUMMONS].min(caps[3]),
            VIT..=AGI => ch[i - VIT],
            MAXHP => pre[MAXHP] + base_hp(self.level) + ch[0],
            INITIATIVE => pre[i] + ch[2] + ch[3] + ch[4] + ch[5],
            DODGE | LOCK => pre[i] + floor_div(ch[5], 10),
            PODS => pre[i] + ch[2] * 5,
            PROSPECTING => pre[i] + floor_div(ch[4], 10),
            i if (AP_REDUCTION..=MP_PARRY).contains(&i) => pre[i] + floor_div(ch[1], 10),
            i if (RES_PCT_FIRST..=RES_PCT_LAST).contains(&i) => pre[i].min(50),
            i => pre[i],
        }
    }

    fn effective(&self, pre: &Vec60, ch: &[i64; 6], t: &Target) -> i64 {
        let mut v = self.final_value(pre, ch, t.idx);
        if t.add_power {
            v += pre[POWER];
        }
        v
    }

    // Greedy-time value of one target: deficits dominate, then surplus.
    fn greedy_value<const D: bool>(t: &Target, e: i64) -> f64 {
        if t.absolute && e > t.max {
            return -1e12 * (e - t.max) as f64;
        }
        let ec = e.min(t.max);
        let deficit = if t.goal > 0 { (t.goal - ec).max(0) as f64 } else { 0.0 };
        let surplus = if !D || t.surplus { ec as f64 } else { 0.0 };
        t.weight * surplus - t.need * deficit * 1000.0
    }

    // Damage-mode score of these totals (0 outside damage mode). Kept out of
    // line, like everything damage mode adds: the stats-mode loops it sits in
    // stay as tight as they were.
    #[inline(never)]
    fn damage_value(&self, pre: &Vec60, ch: &[i64; 6]) -> f64 {
        self.damage.as_ref().map_or(0.0, |d| d.value(pre, ch))
    }

    fn chars_of(pre: &Vec60, alloc: &[i64; 6]) -> [i64; 6] {
        let mut ch = [0i64; 6];
        for c in 0..6 {
            ch[c] = pre[VIT + c] + alloc[c];
        }
        ch
    }

    // Spends the point budget greedily by marginal gain per point. Within a
    // step the gain per point is constant, so each step jumps straight to the
    // next boundary where it could change (cost bracket, a goal or cap of a
    // stat this characteristic feeds, the next 10-point step of a derived
    // stat) instead of crawling 5 points at a time. `extra` are equip
    // conditions of the build's own items ("Agility > 300"): points go to
    // them first, since an unmet condition invalidates the whole build.
    fn allocate<const D: bool>(&self, pre: &Vec60, extra: &[Target]) -> [i64; 6] {
        let budget = stat_budget(self.level);
        let mut alloc = [0i64; 6];
        self.spend::<D>(pre, extra, &mut alloc, 0, budget);
        // Initiative is the one stat four characteristics feed. Spending step
        // by step, a missing Initiative goal goes to whichever element is
        // cheapest right now (Strength at 1 point while Agility already costs
        // 2), blind to the Agility points still to come covering it anyway.
        // Points left in an element that only feeds Initiative are moved
        // wherever they score more.
        let initiative_only = |c: usize| {
            let related = &self.stat_targets[VIT + c];
            alloc[c] > 0 && !related.is_empty() && related.iter().all(|&ti| self.targets[ti].idx == INITIATIVE) && !extra.iter().any(|t| t.idx == VIT + c)
        };
        if (2..6).any(initiative_only) && self.reallocate::<D>(pre, extra, &mut alloc, budget) {
            let spent = (0..6).map(|c| point_cost(CHARS[c], alloc[c])).sum();
            self.spend::<D>(pre, extra, &mut alloc, spent, budget);
        }
        alloc
    }

    // Score of an allocation over every target a characteristic feeds,
    // the build's own equip conditions included.
    fn alloc_value<const D: bool>(&self, pre: &Vec60, extra: &[Target], alloc: &[i64; 6]) -> f64 {
        let ch = Self::chars_of(pre, alloc);
        let mut v = 0.0;
        for t in &self.targets {
            if (VIT..=AGI).any(|i| feeds(i, t)) {
                v += Self::greedy_value::<D>(t, self.effective(pre, &ch, t));
            }
        }
        if D {
            v += self.damage_value(pre, &ch);
        }
        for t in extra {
            v += Self::greedy_value::<D>(t, ch[t.idx - VIT]);
        }
        v
    }

    // Most points characteristic `c` can take from `from` with `free` points.
    fn affordable(c: usize, from: i64, mut free: i64) -> i64 {
        let mut at = from;
        loop {
            let unit = point_cost(CHARS[c], at + 1) - point_cost(CHARS[c], at);
            let room = if c >= 2 && at < 300 { 100 - at % 100 } else { i64::MAX / 4 };
            let n = (free / unit).min(room);
            if n <= 0 {
                return at - from;
            }
            at += n;
            free -= n * unit;
        }
    }

    // Steepest ascent over moves of points out of an element into any
    // characteristic (all of it, its top cost bracket, 50, 10 or 1 point).
    fn reallocate<const D: bool>(&self, pre: &Vec60, extra: &[Target], alloc: &mut [i64; 6], budget: i64) -> bool {
        let mut best = self.alloc_value::<D>(pre, extra, alloc);
        let mut moved = false;
        for _ in 0..32 {
            let spent: i64 = (0..6).map(|c| point_cost(CHARS[c], alloc[c])).sum();
            let mut pick: Option<([i64; 6], f64)> = None;
            for a in 2..6 {
                if alloc[a] == 0 {
                    continue;
                }
                let top = alloc[a] % 100;
                for (k, x) in [alloc[a], top, 50, 10, 1].into_iter().enumerate() {
                    if x <= 0 || x > alloc[a] || (k > 0 && x == alloc[a]) || (k > 1 && x == top) {
                        continue;
                    }
                    let free = budget - spent + point_cost(CHARS[a], alloc[a]) - point_cost(CHARS[a], alloc[a] - x);
                    for b in (0..6).filter(|&b| b != a) {
                        let mut next = *alloc;
                        next[a] -= x;
                        next[b] += Self::affordable(b, next[b], free);
                        let v = self.alloc_value::<D>(pre, extra, &next);
                        if v > pick.map_or(best, |p| p.1) + 1e-9 {
                            pick = Some((next, v));
                        }
                    }
                }
            }
            let Some((next, v)) = pick else { break };
            *alloc = next;
            best = v;
            moved = true;
        }
        moved
    }

    // Points nothing scores any more (every goal met, the next damage point
    // costing more than is left) go to Vitality: HP never hurts, and the
    // sheet shows no point left over. Not when Vitality or HP has a strict
    // cap, or a worn item asks for at most so much of either.
    fn spend_leftover(&self, g: &[i32; NSLOT], alloc: &mut [i64; 6]) {
        let spent: i64 = (0..6).map(|c| point_cost(CHARS[c], alloc[c])).sum();
        let left = stat_budget(self.level) - spent;
        if left <= 0 || self.targets.iter().any(|t| t.absolute && (t.idx == VIT || t.idx == MAXHP)) {
            return;
        }
        let capped = g.iter().filter(|&&i| i >= 0).flat_map(|&i| &self.items[i as usize].conds).any(|c| {
            matches!(c.kind, CondKind::Stat(VIT) | CondKind::Stat(MAXHP)) && matches!(c.op, b'<' | b'l' | b'=')
        });
        if !capped {
            alloc[0] += left;
        }
    }

    // The greedy spend itself, from `alloc` with `spent` points used.
    fn spend<const D: bool>(&self, pre: &Vec60, extra: &[Target], alloc: &mut [i64; 6], mut spent: i64, budget: i64) {
        let mut ch = Self::chars_of(pre, alloc);
        // With the other stats fixed, damage per characteristic point is a
        // constant once every floor is cleared, and points only add.
        let slopes = if D { self.damage.as_ref().and_then(|d| d.slopes(pre, &ch)).map(|(s, _)| s) } else { None };
        loop {
            let mut best: Option<(usize, i64, i64)> = None;
            let mut best_ratio = 0.0f64;
            for c in 0..6 {
                let related = &self.stat_targets[VIT + c];
                let has_extra = extra.iter().any(|t| t.idx == VIT + c);
                let hits = D && self.damage_mask & 1 << (VIT + c) != 0;
                if related.is_empty() && !has_extra && !hits {
                    continue;
                }
                let a = alloc[c];
                let unit = point_cost(CHARS[c], a + 1) - point_cost(CHARS[c], a);
                let mut k = if c >= 2 && a < 300 { 100 - a % 100 } else { i64::MAX / 4 };
                k = k.min((budget - spent) / unit);
                for t in related.iter().map(|&ti| &self.targets[ti]).chain(extra.iter().filter(|t| t.idx == VIT + c)) {
                    let e = self.effective(pre, &ch, t);
                    let per_point = match t.idx {
                        i if i == VIT + c => 1,
                        MAXHP | INITIATIVE => 1,
                        PODS => 5,
                        _ => 0, // a floor(x / 10) stat
                    };
                    if per_point == 0 {
                        k = k.min(10 - ch[c].rem_euclid(10));
                        continue;
                    }
                    if e < t.goal {
                        k = k.min((t.goal - e + per_point - 1) / per_point);
                    }
                    if t.max < NO_MAX && e < t.max {
                        k = k.min((t.max - e + per_point - 1) / per_point);
                    }
                }
                if k <= 0 {
                    continue;
                }
                let mut ch2 = ch;
                ch2[c] += k;
                let mut gain = 0.0;
                for &ti in related {
                    let t = &self.targets[ti];
                    gain += Self::greedy_value::<D>(t, self.effective(pre, &ch2, t)) - Self::greedy_value::<D>(t, self.effective(pre, &ch, t));
                }
                for t in extra.iter().filter(|t| t.idx == VIT + c) {
                    gain += Self::greedy_value::<D>(t, ch2[c]) - Self::greedy_value::<D>(t, ch[c]);
                }
                if hits {
                    gain += match &slopes {
                        Some(s) => s[VIT + c] * k as f64,
                        None => self.damage_value(pre, &ch2) - self.damage_value(pre, &ch),
                    };
                }
                let ratio = gain / (k * unit) as f64;
                if ratio > best_ratio {
                    best_ratio = ratio;
                    best = Some((c, k, k * unit));
                }
            }
            let Some((c, k, cost)) = best else { break };
            alloc[c] += k;
            ch[c] += k;
            spent += cost;
        }
    }

    // Hosts for each exo kind, in order (first fit, backtracking): an item
    // takes one exo, only of a line it lacks, and never a slot in `taken`.
    fn exo_assign(&self, g: &[i32; NSLOT], hosts: &[usize], kinds: &[u8], taken: u32) -> Option<[usize; 3]> {
        fn place(f: &Forge, g: &[i32; NSLOT], hosts: &[usize], kinds: &[u8], taken: u32, at: &mut [usize; 3], depth: usize) -> bool {
            let Some(&kind) = kinds.get(depth) else { return true };
            for &s in hosts {
                if taken & 1 << s == 0 && f.items[g[s] as usize].exo_free & 1 << (kind - 1) != 0 {
                    at[depth] = s;
                    if place(f, g, hosts, kinds, taken | 1 << s, at, depth + 1) {
                        return true;
                    }
                }
            }
            false
        }
        let mut at = [0usize; 3];
        place(self, g, hosts, kinds, taken, &mut at, 0).then_some(at)
    }

    // stat_gain(), remembered until a placed rune touches a target it reads.
    fn memo_gain<const D: bool>(&self, memo: &mut RuneMemo, pre: &mut Vec60, ch: &mut [i64; 6], i: usize, v: i64) -> f64 {
        let n = memo.len[i] as usize;
        if let Some(&(_, gain)) = memo.vals[i][..n].iter().find(|(a, _)| *a == v) {
            return gain;
        }
        let gain = self.stat_gain::<D>(pre, ch, i, v, &mut memo.damage);
        if n < MEMO_PER_STAT {
            memo.vals[i][n] = (v, gain);
            memo.len[i] += 1;
        }
        gain
    }

    // Gain of adding `amount` to raw stat `i`, at characteristic totals `ch`
    // (applied in place and reverted: no copy of the stat vector).
    fn stat_gain<const D: bool>(&self, pre: &mut Vec60, ch: &mut [i64; 6], i: usize, amount: i64, memo: &mut DamageMemo) -> f64 {
        let targets = &self.stat_targets[i];
        let damage = if D && self.damage_mask & 1 << i != 0 { self.damage_gain(pre, ch, i, amount, memo) } else { 0.0 };
        let before: f64 = targets.iter().map(|&ti| Self::greedy_value::<D>(&self.targets[ti], self.effective(pre, ch, &self.targets[ti]))).sum();
        let is_char = (VIT..=AGI).contains(&i);
        raise(pre, i, amount);
        if is_char {
            ch[i - VIT] += amount;
        }
        let after: f64 = targets.iter().map(|&ti| Self::greedy_value::<D>(&self.targets[ti], self.effective(pre, ch, &self.targets[ti]))).sum();
        raise(pre, i, -amount);
        if is_char {
            ch[i - VIT] -= amount;
        }
        after - before + damage
    }

    // Damage-mode gain of adding `amount` to stat `i`: slope × amount where
    // the formula is linear, the full formula before and after otherwise.
    #[inline(never)]
    fn damage_gain(&self, pre: &mut Vec60, ch: &mut [i64; 6], i: usize, amount: i64, memo: &mut DamageMemo) -> f64 {
        let Some(d) = &self.damage else { return 0.0 };
        if memo.state == Slopes::Unknown {
            match d.slopes(pre, ch) {
                Some((slopes, room)) => (memo.state, memo.slopes, memo.crit_room) = (Slopes::Linear, slopes, room),
                None => memo.state = Slopes::Exact,
            }
        }
        if memo.state == Slopes::Linear && (i != d.crit_chance() || (0..=memo.crit_room).contains(&amount)) {
            return memo.slopes[i] * amount as f64;
        }
        let now = *memo.now.get_or_insert_with(|| d.value(pre, ch));
        let is_char = (VIT..=AGI).contains(&i);
        raise(pre, i, amount);
        if is_char {
            ch[i - VIT] += amount;
        }
        let after = d.value(pre, ch);
        raise(pre, i, -amount);
        if is_char {
            ch[i - VIT] -= amount;
        }
        after - now
    }

    // Base stats plus the raw stats and set piece counts of the items in
    // `g`, leaving out slot `skip` (NSLOT leaves out nothing).
    fn worn(&self, g: &[i32; NSLOT], skip: usize) -> Worn {
        let mut w = Worn { pre: self.base_pre, sets: [(0, 0); NSLOT], set_len: 0 };
        for (s, &item) in g.iter().enumerate() {
            if item >= 0 && s != skip {
                w.add(&self.items[item as usize]);
            }
        }
        w
    }

    fn evaluate(&self, g: &[i32; NSLOT]) -> Eval {
        self.evaluate_worn(g, self.worn(g, NSLOT))
    }

    // Gain of pet bonus `p` at these totals: the goals its stats feed, and the
    // damage (times its % final damage) in damage mode. `pre` is restored.
    fn bonus_gain<const D: bool>(&self, pre: &mut Vec60, ch: &[i64; 6], p: &PetBonus, caps: [i64; 4], base_damage: f64) -> f64 {
        let mut after_ch = *ch;
        for (c, v) in after_ch.iter_mut().enumerate() {
            *v += p.vec[VIT + c];
        }
        let before: f64 = p.targets.iter().map(|&ti| Self::greedy_value::<D>(&self.targets[ti], self.effective(pre, ch, &self.targets[ti]))).sum();
        p.wear(pre, 1);
        let now = self.eval_caps.replace(raise_caps(self.eval_caps.get(), caps, &p.vec));
        let after: f64 = p.targets.iter().map(|&ti| Self::greedy_value::<D>(&self.targets[ti], self.effective(pre, &after_ch, &self.targets[ti]))).sum();
        let damage = if D { self.damage_value(pre, &after_ch) * (100 + p.final_pct) as f64 / 100.0 - base_damage } else { 0.0 };
        p.wear(pre, -1);
        self.eval_caps.set(now);
        after - before + damage
    }

    fn takes_pet_bonus(&self, g: &[i32; NSLOT]) -> bool {
        !self.pets.is_empty() && g[COMPANION] >= 0 && self.items[g[COMPANION] as usize].pet
    }

    // Two builds of the evaluation, picked once per call: stats mode runs
    // code with no trace of damage mode (no branch, no slope, no call).
    fn evaluate_worn(&self, g: &[i32; NSLOT], worn: Worn) -> Eval {
        let mut caps = GAME_CAPS;
        if self.item_stat_caps {
            for &item in g.iter() {
                if item >= 0 {
                    let c = self.items[item as usize].stat_caps;
                    for k in 0..4 {
                        caps[k] = caps[k].min(c[k]);
                    }
                }
            }
            for &(st, n) in &worn.sets[..worn.set_len] {
                let c = self.set_caps[st][n];
                for k in 0..4 {
                    caps[k] = caps[k].min(c[k]);
                }
            }
        }
        if self.damage.is_some() {
            self.evaluate_worn_as::<true>(g, worn, caps)
        } else {
            self.evaluate_worn_as::<false>(g, worn, caps)
        }
    }

    fn evaluate_worn_as<const D: bool>(&self, g: &[i32; NSLOT], worn: Worn, caps: [i64; 4]) -> Eval {
        lap_start!(t_eval);
        if D {
            if let Some(d) = &self.damage {
                d.set_weapon(g[WEAPON]);
            }
        }
        let Worn { mut pre, sets: set_counts, set_len } = worn;
        let mut active_sets = 0i64;
        // The part of `pre` that comes from combat passives.
        let mut passives = [0i64; NF];
        for passive in g.iter().filter(|&&i| i >= 0).filter_map(|&i| self.items[i as usize].passive.as_ref()) {
            add_into(&mut passives, passive);
        }
        for &(st, n) in &set_counts[..set_len] {
            add_into(&mut pre, &self.set_bonus[st][n]);
            if n >= 2 {
                if let Some(grant) = &self.set_grants[st] {
                    let equipped = g.iter().any(|&i| i >= 0 && self.items[i as usize].identity_id == grant.id);
                    if equipped {
                        for (value, bonus) in pre.iter_mut().zip(grant.native) {
                            *value -= bonus;
                        }
                    } else {
                        add_into(&mut pre, &grant.passive);
                        add_into(&mut passives, &grant.passive);
                    }
                }
            }
            active_sets += i64::from(n >= 2);
        }
        for i in ELEM_DMG_FIRST..=ELEM_DMG_LAST {
            pre[i] += pre[DAMAGE];
            passives[i] += passives[DAMAGE];
        }
        self.eval_caps.set(raise_caps(caps, caps, &passives));

        // Characteristic thresholds the equipped items themselves demand.
        let mut scratch = self.scratch.borrow_mut();
        let Scratch { extra, memo } = &mut *scratch;
        extra.clear();
        let mut choices = false;
        for &item in g.iter() {
            if item < 0 {
                continue;
            }
            for group in cond_groups(&self.items[item as usize].conds) {
                match group {
                    [only] => extra.extend(char_goal(only).map(condition_target)),
                    _ => choices |= group.iter().all(|c| char_goal(c).is_some()),
                }
            }
        }

        // The pet legendary bonus, before the exos (+2 MP from Thoronduddleswell
        // can spare an MP exo): of the bonuses on offer, the one this build
        // gains most from at its own characteristics, before any point. Cheap
        // (no extra point allocation), and on the real catalog it beat picking
        // after the points: 674-677 against 661-668 over 4 seeds, twice as fast.
        // One that only does harm (over a strict cap) is left out, but not one
        // that changes nothing, whose damage gain can round to just below 0.
        // The last pass scores every bonus in full, and none (evaluate_best_pet).
        let mut pet = None;
        let mut final_pct = 0i64;
        if self.takes_pet_bonus(g) {
            pet = self.pet_forced.get().unwrap_or_else(|| {
                let ch = Self::chars_of(&pre, &[0; 6]);
                let base_damage = if D { self.damage_value(&pre, &ch) } else { 0.0 };
                let mut best = (f64::NEG_INFINITY, 0usize);
                for (k, p) in self.pets.iter().enumerate() {
                    let gain = self.bonus_gain::<D>(&mut pre, &ch, p, caps, base_damage);
                    if gain > best.0 {
                        best = (gain, k);
                    }
                }
                (best.0 >= -1e-9).then_some(best.1)
            });
            if let Some(k) = pet {
                self.pets[k].wear(&mut pre, 1);
                final_pct = self.pets[k].final_pct;
                self.pets[k].wear(&mut passives, 1);
                self.eval_caps.set(raise_caps(caps, caps, &passives));
            }
        }
        // `pre` holds the passives too, which an equip condition ignores.
        for t in extra.iter_mut() {
            t.goal += passives[t.idx];
            t.max = t.goal;
        }
        lap!(t_eval, eval_sets_pet);
        // Exo runes first: +1 AP/MP/Range/Summons only where it closes a goal. Which
        // item hosts each one is decided after the transcendence runes, so an
        // exo never takes the only item a valuable rune fits on.
        let mut exo = [0u8; NSLOT];
        let mut used = [false; NSLOT];
        let mut host_slots = [0usize; FORGEABLE.len()];
        let mut host_len = 0;
        let mut kind_slots = [0u8; 3];
        let mut kind_len = 0;
        if self.exo_max > 0 {
            for &s in &FORGEABLE {
                if g[s] >= 0 && !self.locked[s] && (!self.exo_only_ring || s == RING1 || s == RING2) {
                    host_slots[host_len] = s;
                    host_len += 1;
                }
            }
            // Which lines get an exo, in the fixed AP > MP > Range > Summons
            // order: a line short of its minimum, or one a worn item's
            // condition needs (a weapon asking for more MP than the build
            // has). Ordering them here by ley instead measured worse on a
            // player's own order (bench player-str-crit-res, 4 of 15 seeds),
            // because it steers the search; to_result scores every allowed
            // combination in full, so a heavier minimum still gets its exo
            // in the build handed out.
            let raised = self.eval_caps.get();
            let mut wanted: [(u8, usize); 4] = [(0, 0); 4];
            let mut wanted_len = 0;
            for (k, stat, allowed) in [(0usize, AP, self.exo_ap), (1, MP, self.exo_mp), (2, RANGE, self.exo_range), (3, SUMMONS, self.exo_summons)] {
                if !allowed {
                    continue;
                }
                let have = pre[stat].min(raised[k]);
                let on_gear = (pre[stat] - passives[stat]).min(caps[k]);
                let goal = self.targets.iter().filter(|t| t.idx == stat).map(|t| t.goal).max().unwrap_or(0);
                let short = |c: &Cond| matches!(c.kind, CondKind::Stat(i) if i == stat) && matches!(c.op, b'>' | b'g') && !compare(on_gear, c.op, c.value);
                // With alternatives, an exo is only worth it when all of them wait for it.
                let cond_short = g.iter().filter(|&&i| i >= 0).any(|&item| cond_groups(&self.items[item as usize].conds).any(|group| group.iter().all(short)));
                // An exo that breaks an "AP < 12" condition is still placed
                // here: the heavy penalty steers the search off such builds
                // (skipping it measured worse on the PvP bench orders), and
                // to_result's full check of every combination drops it.
                if have < goal || cond_short {
                    wanted[wanted_len] = (k as u8 + 1, stat);
                    wanted_len += 1;
                }
            }
            if let Some(mask) = self.exo_forced.get() {
                wanted_len = 0;
                for (kind, stat) in [(1u8, AP), (2, MP), (3, RANGE), (4, SUMMONS)] {
                    if mask & 1 << (kind - 1) != 0 {
                        wanted[wanted_len] = (kind, stat);
                        wanted_len += 1;
                    }
                }
            }
            for &(kind, stat) in wanted[..wanted_len].iter() {
                if kind_len >= self.exo_max {
                    break;
                }
                kind_slots[kind_len] = kind;
                if self.exo_assign(g, &host_slots[..host_len], &kind_slots[..=kind_len], 0).is_some() {
                    pre[stat] += 1;
                    kind_len += 1;
                }
            }
        }
        let hosts = &host_slots[..host_len];
        let exo_kinds = &kind_slots[..kind_len];
        let mut taken = 0u32; // slots a rune already took

        // Transcendence runes: one per free forgeable item, each placed
        // where it gains the most, re-deciding points around them.
        let mut rune = [None; NSLOT];
        let mut pro = 0u32;
        let mut pro_left = self.pro_max;
        let mut infeasible = false;
        lap!(t_eval, eval_exo);
        count!(alloc_calls);
        let mut alloc = self.allocate::<D>(&pre, extra);
        if choices {
            // "Strength > 249 or Agility > 199": only the one the order's own
            // points leave closest is asked for.
            let ch = Self::chars_of(&pre, &alloc);
            for &item in g.iter().filter(|&&i| i >= 0) {
                for group in cond_groups(&self.items[item as usize].conds).filter(|group| group.len() > 1) {
                    if group.iter().all(|c| char_goal(c).is_some()) {
                        extra.extend(group.iter().filter_map(char_goal).map(|(i, goal)| (i, goal + passives[i])).min_by_key(|&(i, goal)| (goal - ch[i - VIT]).max(0)).map(condition_target));
                    }
                }
            }
            alloc = self.allocate::<D>(&pre, extra);
        }
        lap!(t_eval, eval_alloc);

        if FORGEABLE.iter().any(|&s| g[s] >= 0 && !self.locked[s] && (pro_left > 0 || !self.items[g[s] as usize].runes.is_empty())) {
            let mut ch = Self::chars_of(&pre, &alloc);
            // A rune's gain depends only on (stat, value), not on which item
            // carries it, and only changes once a placed rune moves a target
            // it reads: compute each one once, forget it when that happens.
            memo.clear();
            if let Some(forced) = self.rune_forced.get() {
                for &s in &FORGEABLE {
                    if let Some((i, v, is_pro)) = forced[s] {
                        raise(&mut pre, i, v);
                        rune[s] = Some((i, v));
                        used[s] = true;
                        taken |= 1 << s;
                        if is_pro {
                            pro |= 1 << s;
                        }
                    }
                }
                // The exos must still find their items.
                if !exo_kinds.is_empty() && self.exo_assign(g, hosts, exo_kinds, taken).is_none() {
                    infeasible = true;
                }
            }
            while self.rune_forced.get().is_none() {
                let mut best: Option<(usize, usize, i64)> = None;
                let mut best_gain = 0.0f64;
                let mut open = [0usize; FORGEABLE.len()];
                let mut open_len = 0;
                for &s in &FORGEABLE {
                    if g[s] < 0 || self.locked[s] || used[s] {
                        continue;
                    }
                    // Never take an item the exos still need.
                    if !exo_kinds.is_empty() && hosts.contains(&s) && self.exo_assign(g, hosts, exo_kinds, taken | 1 << s).is_none() {
                        continue;
                    }
                    open[open_len] = s;
                    open_len += 1;
                    for &(i, v) in &self.items[g[s] as usize].runes {
                        let gain = self.memo_gain::<D>(memo, &mut pre, &mut ch, i, v);
                        if gain > best_gain {
                            best_gain = gain;
                            best = Some((s, i, v));
                        }
                    }
                }
                let mut is_pro = false;
                if pro_left > 0 && open_len > 0 {
                    let mut pick: Option<(usize, i64, f64)> = None;
                    for &(i, top) in &self.pro_table {
                        let gain = self.memo_gain::<D>(memo, &mut pre, &mut ch, i, top);
                        if gain > best_gain && pick.is_none_or(|(_, _, g)| gain > g) {
                            pick = Some((i, top, gain));
                        }
                    }
                    if let Some((i, top, gain)) = pick {
                        // The smallest exo worth as much (no 5% where 3% reaches the cap).
                        let v = (1..top).find(|&v| self.memo_gain::<D>(memo, &mut pre, &mut ch, i, v) >= gain - 1e-9).unwrap_or(top);
                        // Each item takes the biggest value up to `v` that keeps
                        // it within the 101 limit (+3% where +5% would pass it;
                        // dropping the whole line threw away a legal exo). It
                        // goes on the item that nets the most: its exo's gain
                        // less its best rune on another stat, which it gives up.
                        let mut choice: Option<(usize, i64, f64)> = None;
                        for &s in &open[..open_len] {
                            let host = &self.items[g[s] as usize];
                            if !host.pro_host || host.pro_runes.is_some() {
                                continue;
                            }
                            let mut hv = v;
                            while hv > 0 && (host.lines[i] + hv) as f64 * fm_weight(i) > EXOTIC_WEIGHT_LIMIT {
                                hv -= 1;
                            }
                            if hv == 0 {
                                continue;
                            }
                            let host_gain = if hv == v { gain } else { self.memo_gain::<D>(memo, &mut pre, &mut ch, i, hv) };
                            if host_gain <= best_gain {
                                continue;
                            }
                            let loss = self.items[g[s] as usize]
                                .runes
                                .iter()
                                .filter(|&&(ri, _)| ri != i)
                                .map(|&(ri, rv)| self.memo_gain::<D>(memo, &mut pre, &mut ch, ri, rv))
                                .fold(0.0f64, f64::max);
                            if choice.is_none_or(|(_, _, net)| host_gain - loss > net) {
                                choice = Some((s, hv, host_gain - loss));
                            }
                        }
                        if let Some((slot, hv, _)) = choice {
                            best = Some((slot, i, hv));
                            is_pro = true;
                        }
                    }
                    // A forged item's own fixed pro-exo menu (forge_pro_runes)
                    // is offered directly, outside the generic budget table.
                    for &s in &open[..open_len] {
                        let host = &self.items[g[s] as usize];
                        if !host.pro_host {
                            continue;
                        }
                        if let Some(options) = &host.pro_runes {
                            for &(i, v) in options {
                                let gain = self.memo_gain::<D>(memo, &mut pre, &mut ch, i, v);
                                if gain > best_gain {
                                    best_gain = gain;
                                    best = Some((s, i, v));
                                    is_pro = true;
                                }
                            }
                        }
                    }
                }
                count!(rune_loop_iters);
                let Some((s, i, v)) = best else { break };
                if is_pro {
                    pro |= 1 << s;
                    pro_left -= 1;
                }
                raise(&mut pre, i, v);
                if (VIT..=AGI).contains(&i) {
                    ch[i - VIT] += v;
                }
                rune[s] = Some((i, v));
                used[s] = true;
                taken |= 1 << s;
                memo.forget(self.stat_links[i]);
                if D && self.damage_mask & 1 << i != 0 {
                    memo.damage.reset();
                }
            }
            lap!(t_eval, eval_runes);
            if rune.iter().any(|r| r.is_some()) {
                count!(realloc_calls);
                alloc = self.allocate::<D>(&pre, extra);
            }
            lap!(t_eval, eval_realloc);
        }
        if let Some(at) = self.exo_assign(g, hosts, exo_kinds, taken) {
            for (&s, &kind) in at.iter().zip(exo_kinds) {
                exo[s] = kind;
            }
        }
        self.spend_leftover(g, &mut alloc);
        let ch = Self::chars_of(&pre, &alloc);

        let mut violation = 0.0f64;
        let mut conditions_ok = !self.fixed_illegal;
        // Gear is put on out of combat, where no passive counts.
        let mut gear = pre;
        for (value, passive) in gear.iter_mut().zip(passives) {
            *value -= passive;
        }
        let gear_ch = Self::chars_of(&gear, &alloc);
        let raised = self.eval_caps.replace(caps);
        for &item in g.iter() {
            if item < 0 {
                continue;
            }
            let mut closest = f64::INFINITY;
            for c in &self.items[item as usize].conds {
                let actual = match c.kind {
                    CondKind::Level => self.level,
                    CondKind::ActiveSets => active_sets,
                    CondKind::Stat(i) => self.final_value(&gear, &gear_ch, i),
                };
                let miss = if compare(actual, c.op, c.value) { 0.0 } else { 1000.0 + (actual - c.value).abs() as f64 };
                closest = closest.min(miss);
                if c.or_next {
                    continue;
                }
                if closest > 0.0 {
                    conditions_ok = false;
                    violation += closest;
                }
                closest = f64::INFINITY;
            }
        }
        self.eval_caps.set(raised);

        let mut deficit = 0.0f64;
        let mut surplus = 0.0f64;
        let mut met = 0usize;
        let mut goals = 0usize;
        let mut unmet = 0u64;
        for (ti, t) in self.targets.iter().enumerate() {
            let e = self.effective(&pre, &ch, t);
            if t.absolute && e > t.max {
                violation += (e - t.max) as f64 * if t.weight > 0.0 { t.weight } else { 100.0 };
            }
            let ec = e.min(t.max);
            goals += usize::from(t.goal > 0);
            if t.goal > 0 && ec >= t.goal {
                met += 1;
            } else if t.goal > 0 && ti < 64 {
                unmet |= 1 << ti;
            }
            // Only a minimum can be missed: a stat asked for without one just
            // takes points off when it ends up below 0.
            let short = t.goal - ec;
            if t.goal > 0 && short > 0 {
                deficit += short as f64 * t.need;
            } else {
                surplus -= short as f64 * t.weight;
            }
        }

        let legal = self.valid(g);
        #[cfg(feature = "profile")]
        {
            if !legal {
                count!(eval_illegal);
            } else if violation > 0.0 {
                count!(eval_condition);
            } else if deficit > 0.0 {
                count!(eval_deficit);
            } else {
                count!(eval_met);
            }
        }
        lap!(t_eval, eval_finish);
        let score = if infeasible {
            f64::NEG_INFINITY
        } else if !legal {
            TIER_ILLEGAL
        } else if violation > 0.0 {
            TIER_CONDITION - violation.min(9e8)
        } else if deficit > 0.0 {
            -deficit
        } else if D {
            self.damage_value(&pre, &ch) * (100 + final_pct) as f64 / 100.0
        } else {
            TIER_MET + surplus
        };
        Eval {
            score,
            alloc,
            pro,
            exo,
            rune,
            conditions_ok: conditions_ok && legal,
            meets_required: legal && !self.fixed_illegal && violation == 0.0 && met == goals,
            requirements_met: met,
            unmet,
            pet,
            caps: raised,
        }
    }

    fn tournament(&mut self, island: usize) -> Individual {
        let pop = &self.islands[island].pop;
        let mut best = self.rng.below(pop.len());
        for _ in 1..TOURNAMENT_K {
            let i = self.rng.below(pop.len());
            if pop[i].score > pop[best].score {
                best = i;
            }
        }
        self.islands[island].pop[best]
    }

    // Drops 2–4 pieces of one set into free slots in a single move: a lone
    // per-slot change almost never assembles a set bonus by chance.
    fn inject_set(&mut self, g: &mut [i32; NSLOT]) -> bool {
        if self.mutable_slots.is_empty() {
            return false;
        }
        let mut chosen_set = None;
        // Mostly sets that matter for this order (rank-biased), sometimes any.
        if !self.set_rank.is_empty() && self.rng.chance(self.set_rank_bias) {
            let skew = self.rng.f64() * self.rng.f64();
            chosen_set = Some(self.set_rank[((skew * self.set_rank.len() as f64) as usize).min(self.set_rank.len() - 1)]);
        } else {
            let slot = self.mutable_slots[self.rng.below(self.mutable_slots.len())];
            let pool_len = self.pools[slot].len();
            for _ in 0..5 {
                let item = self.pools[slot][self.rng.below(pool_len)];
                if let Some(st) = self.items[item as usize].set {
                    chosen_set = Some(st);
                    break;
                }
            }
        }
        let Some(st) = chosen_set else { return false };
        let count = self.set_members[st].len();
        if count < 2 {
            return false;
        }
        // Shuffle member indices, not a copy of the members.
        let mut order = std::mem::take(&mut self.member_order);
        order.clear();
        order.extend(0..count);
        for i in (1..count).rev() {
            let j = self.rng.below(i + 1);
            order.swap(i, j);
        }
        let want = 2 + self.rng.below(3);
        let mut placed = 0;
        let mut used = [false; NSLOT];
        for &m in &order {
            if placed >= want {
                break;
            }
            let (item, ref slots) = self.set_members[st][m];
            let mut open = [0usize; NSLOT];
            let mut open_len = 0;
            for &s in slots {
                if !used[s] {
                    open[open_len] = s;
                    open_len += 1;
                }
            }
            if open_len == 0 {
                continue;
            }
            let s = open[self.rng.below(open_len)];
            if self.try_place(g, s, item) {
                used[s] = true;
                placed += 1;
            }
        }
        self.member_order = order;
        placed >= 2
    }

    // One of the `n` candidates of a slot. An item can have eight copies: a
    // blending island gives every item the same chance, whatever its copies.
    fn pick_from_pool(&mut self, s: usize, n: usize) -> i32 {
        if !self.blending {
            return self.pools[s][self.rng.below(n)];
        }
        let k = self.rng.below(self.families[s].len());
        let c = self.rng.below(self.families[s][k].len());
        self.families[s][k][c]
    }

    // Takes about half the slots of another build.
    fn blend(&mut self, g: &mut [i32; NSLOT], other: &[i32; NSLOT]) -> bool {
        let mut child = *g;
        for k in 0..self.mutable_slots.len() {
            let s = self.mutable_slots[k];
            if self.rng.chance(0.5) {
                child[s] = other[s];
            }
        }
        if child == *g || child == *other || !self.valid(&child) {
            return false;
        }
        *g = child;
        true
    }

    fn point_mutation(&mut self, g: &mut [i32; NSLOT]) {
        if self.mutable_slots.is_empty() {
            return;
        }
        let s = self.mutable_slots[self.rng.below(self.mutable_slots.len())];
        let n = self.pools[s].len();
        for _ in 0..3 {
            let pick = self.pick_from_pool(s, n);
            if self.try_place(g, s, pick) {
                return;
            }
        }
        g[s] = -1;
    }

    fn evolve_island(&mut self, i: usize) {
        self.blending = i % 2 == 1;
        self.banned = self.islands[i].banned;
        let n = self.islands[i].pop.len();
        let elite = ((n as f64) * ELITE_FRACTION).ceil() as usize;
        let immigrants = ((n as f64) * IMMIGRANT_FRACTION).ceil() as usize;
        let mut next = std::mem::take(&mut self.next_pop);
        next.clear();
        next.extend_from_slice(&self.islands[i].pop[..elite]);
        lap_start!(t_evo);
        for _ in 0..immigrants {
            next.push(self.random_individual());
        }
        count!(immigrants, immigrants);
        lap!(t_evo, evolve_immigrants);
        while next.len() < n {
            let parent = self.tournament(i);
            let mut g = parent.genes;
            let blended = self.blending && self.rng.chance(BLEND_RATE) && {
                let other = self.tournament(i).genes;
                self.blend(&mut g, &other)
            };
            let injected = !blended && self.rng.chance(SET_MUTATION_RATE) && {
                let ok = self.inject_set(&mut g);
                if ok && self.rng.chance(SECOND_SET_RATE) {
                    self.inject_set(&mut g);
                }
                ok
            };
            if !injected && !blended {
                self.point_mutation(&mut g);
            }
            lap!(t_evo, evolve_select_mutate);
            let child = self.make_child(g);
            lap!(t_evo, evolve_make);
            #[cfg(feature = "profile")]
            {
                count!(offspring);
                if child.genes == parent.genes {
                    count!(offspring_same_genes);
                }
                if child.score > parent.score + 1e-9 {
                    count!(offspring_better);
                } else if (child.score - parent.score).abs() <= 1e-9 {
                    count!(offspring_equal);
                }
                if injected {
                    count!(op_set);
                    if child.score > parent.score + 1e-9 {
                        count!(op_set_better);
                    }
                } else {
                    count!(op_point);
                    if child.score > parent.score + 1e-9 {
                        count!(op_point_better);
                    }
                    if g.iter().zip(parent.genes.iter()).any(|(a, b)| *a < 0 && *b >= 0) {
                        count!(op_point_empty);
                    }
                }
            }
            next.push(child);
        }

        // Duplicates waste the island's diversity: keep the best copy of each
        // build and replace the rest with fresh random ones.
        next.sort_by(|a, b| a.hash.cmp(&b.hash).then(b.score.partial_cmp(&a.score).unwrap()));
        let mut kept_hash = None;
        for individual in &mut next {
            if kept_hash == Some(individual.hash) {
                count!(dedup_replaced);
                *individual = self.random_individual();
            } else {
                kept_hash = Some(individual.hash);
            }
        }
        lap!(t_evo, evolve_dedup);
        next.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
        lap!(t_evo, evolve_sort);

        let island = &mut self.islands[i];
        self.next_pop = std::mem::replace(&mut island.pop, next);
        if island.pop[0].score > island.best + 1e-9 {
            island.best = island.pop[0].score;
            island.stagnant = 0;
        } else {
            island.stagnant += 1;
        }
        // An island sitting on the best piece found so far (already safe in
        // the hall, and polished by the hammer) only burns generations: send
        // it to explore another basin much sooner.
        let global_best = self.hall.first().map(|h| h.score).unwrap_or(f64::NEG_INFINITY);
        let island = &mut self.islands[i];
        let on_global_best = island.pop[0].score >= global_best - 1e-9;
        // So does one rebuilding the best piece without a set: it settles fast.
        let hurried = on_global_best || island.banned[0].is_some();
        if island.stagnant >= self.stagnation_reset || (hurried && island.stagnant >= REDISCOVERY_RESET) {
            // A stalled island restarts somewhere new: half fresh random
            // builds, half mutated alloys (promising set combinations), so
            // each restart is a real new attempt at a different basin.
            // When the best build leans on sets, the island does without one
            // or two of them and mostly starts from that build less those
            // pieces: loose pieces that beat a set only do so all together,
            // which no single change reaches.
            let top = self.hall.first().map(|h| h.genes);
            self.banned = top.map_or([None; 2], |g| self.pick_bans(&g));
            let rebuilt = top.filter(|_| self.banned[0].is_some());
            let fresh: Vec<Individual> = (0..n)
                .map(|k| {
                    if let Some(g) = rebuilt.filter(|_| self.rng.chance(REBUILD_RATE)) {
                        if let Some(ind) = self.rebuild(g) {
                            return ind;
                        }
                    }
                    if k % 2 == 1 && !self.alloy_pool.is_empty() {
                        let mut g = self.alloy_pool[self.rng.below(self.alloy_pool.len())];
                        for _ in 0..self.rng.below(3) {
                            self.point_mutation(&mut g);
                        }
                        if self.valid(&g) && !self.wears(&g, self.banned) {
                            return self.make(g);
                        }
                    }
                    self.random_individual()
                })
                .collect();
            let island = &mut self.islands[i];
            island.pop = fresh;
            island.pop.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
            island.best = island.pop[0].score;
            island.stagnant = 0;
            island.banned = self.banned;
            count!(restarts);
            count!(restart_individuals, n);
            lap!(t_evo, evolve_restart);
        }
    }

    fn is_banned(&self, item: i32, bans: Bans) -> bool {
        self.items[item as usize].set.is_some_and(|st| bans.contains(&Some(st)))
    }

    fn wears(&self, g: &[i32; NSLOT], bans: Bans) -> bool {
        self.free_slots.iter().any(|&s| g[s] >= 0 && self.is_banned(g[s], bans))
    }

    // One or two of the sets this build wears two or more searched pieces of.
    // The more pieces, the likelier.
    fn pick_bans(&mut self, g: &[i32; NSLOT]) -> Bans {
        let worn: Vec<usize> = self.free_slots.iter().filter(|&&s| g[s] >= 0).filter_map(|&s| self.items[g[s] as usize].set).collect();
        let mut sets: Vec<usize> = worn.iter().copied().filter(|st| worn.iter().filter(|other| *other == st).count() >= 2).collect();
        let mut bans = [None; 2];
        if !sets.is_empty() {
            let first = sets[self.rng.below(sets.len())];
            bans[0] = Some(first);
            sets.retain(|&st| st != first);
            if !sets.is_empty() && self.rng.chance(SECOND_BAN_RATE) {
                bans[1] = Some(sets[self.rng.below(sets.len())]);
            }
        }
        bans
    }

    // A build less its banned sets and a few other pieces, refilled at random.
    fn rebuild(&mut self, mut g: [i32; NSLOT]) -> Option<Individual> {
        for k in 0..self.free_slots.len() {
            let s = self.free_slots[k];
            if g[s] >= 0 && self.is_banned(g[s], self.banned) || self.rng.chance(REBUILD_DROP_RATE) {
                g[s] = -1;
            }
        }
        for k in 0..self.free_slots.len() {
            let s = self.free_slots[k];
            let n = self.pools[s].len();
            for _ in 0..3 {
                if g[s] >= 0 || n == 0 {
                    break;
                }
                let pick = self.pick_from_pool(s, n);
                self.try_place(&mut g, s, pick);
            }
        }
        self.valid(&g).then(|| self.make(g))
    }

    fn migration_size() -> usize {
        ((ISLAND_SIZE as f64) * MIGRATION_FRACTION).ceil() as usize
    }

    fn migrate(&mut self) {
        let k = Self::migration_size();
        let count = self.islands.len();
        if count < 2 {
            return;
        }
        let emigrants: Vec<Vec<Individual>> = self.islands.iter().map(|isl| isl.pop[..k].to_vec()).collect();
        for (from, mut group) in emigrants.into_iter().enumerate() {
            let banned = self.islands[(from + 1) % count].banned;
            group.retain(|ind| !self.wears(&ind.genes, banned));
            let to = &mut self.islands[(from + 1) % count];
            let len = to.pop.len();
            for (j, ind) in group.into_iter().enumerate() {
                to.pop[len - 1 - j] = ind;
            }
            to.pop.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
        }
    }

    fn update_hall(&mut self) {
        let mut pool: Vec<Individual> = self.hall.clone();
        for isl in &self.islands {
            let mut seen: Vec<u64> = Vec::with_capacity(HALL_SIZE);
            for ind in &isl.pop {
                if !seen.contains(&ind.hash) {
                    seen.push(ind.hash);
                    pool.push(*ind);
                    if seen.len() >= HALL_SIZE {
                        break;
                    }
                }
            }
        }
        self.merge_into_hall(pool);
    }

    fn merge_into_hall(&mut self, mut pool: Vec<Individual>) {
        pool.extend(self.hall.iter().copied());
        pool.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
        let mut hall: Vec<Individual> = Vec::with_capacity(HALL_SIZE);
        // Equal quality means the builds only differ in filler items that
        // add nothing to the order: not a real alternative.
        for ind in pool {
            if hall.iter().all(|h| h.hash != ind.hash && (h.score - ind.score).abs() > 1e-6) {
                hall.push(ind);
            }
            if hall.len() >= HALL_SIZE {
                break;
            }
        }
        self.hall = hall;
    }

    /// Runs one generation on every island.
    pub fn run_generation(&mut self) {
        lap_start!(t_gen);
        self.generation += 1;
        for i in 0..self.islands.len() {
            self.evolve_island(i);
        }
        self.banned = [None; 2];
        lap!(t_gen, generation);
        if self.generation.is_multiple_of(MIGRATION_EVERY) {
            self.migrate();
            lap!(t_gen, migrate);
        }
        self.update_hall();
        lap!(t_gen, update_hall);
    }

    /// Whether tempered pieces are written back into the population.
    pub fn set_settle_tempered(&mut self, on: bool) {
        self.settle_tempered = on;
    }

    /// Generations without improvement before an island restarts.
    pub fn set_stagnation_reset(&mut self, gens: u32) {
        self.stagnation_reset = gens.max(1);
    }

    /// Share of set drops that pick from the order's top-ranked sets.
    pub fn set_set_rank_bias(&mut self, p: f64) {
        self.set_rank_bias = p.clamp(0.0, 1.0);
    }

    pub fn generation(&self) -> u64 {
        self.generation
    }

    pub fn best_score(&self) -> f64 {
        self.hall.first().map_or(f64::NEG_INFINITY, |h| shown_score(h.score))
    }

    fn genes_from(&self, equipped: &HashMap<String, i64>) -> Option<[i32; NSLOT]> {
        let mut g = self.fixed;
        for &s in &self.free_slots {
            if let Some(id) = equipped.get(ALL_SLOTS[s]) {
                if let Some(i) = self.pools[s].iter().copied().find(|&i| self.items[i as usize].ankama_id == *id) {
                    g[s] = i;
                }
            }
        }
        self.valid(&g).then_some(g)
    }

    /// This Forge's best build plus the top of its last island, for ring
    /// migration to the next Worker.
    pub fn emigrants(&self) -> Vec<HashMap<String, i64>> {
        let Some(last) = self.islands.last() else { return Vec::new() };
        self.hall
            .iter()
            .take(1)
            .chain(last.pop.iter().take(Self::migration_size()))
            .map(|ind| self.equipped_map(&ind.genes))
            .collect()
    }

    /// Builds from another Worker replace the worst of the first island
    /// (several) or of the next island in turn (one).
    pub fn inject(&mut self, builds: &[HashMap<String, i64>]) {
        if self.islands.is_empty() {
            return;
        }
        let incoming: Vec<Individual> = builds.iter().filter_map(|b| self.genes_from(b)).map(|g| self.make(g)).collect();
        if incoming.is_empty() {
            return;
        }
        let target = if incoming.len() > 1 { 0 } else { self.inject_turn % self.islands.len() };
        self.inject_turn += 1;
        let banned = self.islands[target].banned;
        let welcome: Vec<Individual> = incoming.iter().filter(|ind| !self.wears(&ind.genes, banned)).copied().collect();
        let island = &mut self.islands[target];
        let len = island.pop.len();
        for (j, ind) in welcome.iter().enumerate().take(len) {
            island.pop[len - 1 - j] = *ind;
        }
        island.pop.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
        self.merge_into_hall(incoming);
    }

    /// Bellows: re-melts every island but the first with fresh material and
    /// seeds the first with the best pieces so far, so the search leaves the
    /// region it got stuck in without losing what it already found.
    pub fn stoke(&mut self) {
        for i in 1..self.islands.len() {
            let n = self.islands[i].pop.len();
            let mut fresh: Vec<Individual> = (0..n).map(|_| self.random_individual()).collect();
            fresh.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
            let island = &mut self.islands[i];
            island.best = fresh[0].score;
            island.pop = fresh;
            island.stagnant = 0;
            island.banned = [None; 2];
        }
        let hall = self.hall.clone();
        self.settle_into_population(&hall);
        if let Some(first) = self.islands.first_mut() {
            first.stagnant = 0;
        }
    }

    // Replaces the worst of the first island with these pieces.
    fn settle_into_population(&mut self, pieces: &[Individual]) {
        let Some(banned) = self.islands.first().map(|island| island.banned) else { return };
        let welcome: Vec<Individual> = pieces.iter().filter(|ind| !self.wears(&ind.genes, banned)).copied().collect();
        let island = &mut self.islands[0];
        let len = island.pop.len();
        for (j, ind) in welcome.iter().enumerate().take(len / 4) {
            island.pop[len - 1 - j] = *ind;
        }
        island.pop.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
    }

    // Single-slot steepest ascent until no swap helps or time runs out.
    fn ascend(&self, mut current: Individual, full: bool, deadline: f64, now: &dyn Fn() -> f64) -> Individual {
        loop {
            let mut improved = false;
            for &s in &self.free_slots {
                if now() > deadline {
                    return current;
                }
                let pool = if full { &self.pools[s] } else { &self.short_pools[s] };
                let rest = self.worn(&current.genes, s);
                let mut best = current;
                for &item in std::iter::once(&-1).chain(pool.iter()) {
                    if item == current.genes[s] {
                        continue;
                    }
                    let mut g = current.genes;
                    g[s] = item;
                    if !self.valid(&g) {
                        continue;
                    }
                    let cand = self.make_from(g, Some((&rest, s)));
                    if cand.score > best.score + 1e-9 {
                        best = cand;
                    }
                }
                if best.hash != current.hash {
                    current = best;
                    improved = true;
                }
            }
            if !improved {
                return current;
            }
        }
    }

    /// Tempering: polishes every piece in the hall slot by slot, then spends
    /// the rest of `budget_ms` kicking the best piece (a few random slots or
    /// a set drop) and re-polishing it, which escapes the local optima a
    /// single-slot polish cannot. Results also go back into the population.
    pub fn temper(&mut self, budget_ms: f64, now: &dyn Fn() -> f64) {
        probe!(temper, self.temper_inner(budget_ms, now))
    }

    fn temper_inner(&mut self, budget_ms: f64, now: &dyn Fn() -> f64) {
        let deadline = now() + budget_ms;
        let mut found: Vec<Individual> = Vec::new();
        let starts = self.hall.clone();
        for (k, ind) in starts.iter().enumerate() {
            if now() > deadline {
                break;
            }
            found.push(self.ascend(*ind, k < 2, deadline, now));
        }
        // Multi-start: polish the next alloys (top set families) to their own
        // local optimum, so hundreds of set families get a real, polished
        // attempt over the run instead of depending on random moves.
        let alloy_deadline = now() + (deadline - now()) * 0.5;
        while self.alloy_cursor < self.alloy_pool.len() && now() < alloy_deadline {
            let g = self.alloy_pool[self.alloy_cursor];
            self.alloy_cursor += 1;
            let polished = self.ascend(self.make(g), false, deadline, now);
            found.push(polished);
        }
        let mut best = found.iter().chain(self.hall.iter()).copied().max_by(|a, b| a.score.partial_cmp(&b.score).unwrap());
        // Set swaps: wear each top-ranked set whole on the best piece and
        // re-polish. Crossing from one family of sets to another needs
        // several slots to change at once, which random kicks rarely hit;
        // trying every top set systematically does. A cursor spreads the
        // work across short hammer passes.
        let swap_sets = self.set_rank.len().min(SET_SWAP_SETS);
        let mut tried = 0;
        while let Some(current) = best {
            if tried >= swap_sets || now() > deadline {
                break;
            }
            let st = self.set_rank[(self.swap_cursor + tried) % swap_sets];
            tried += 1;
            let mut improved_to = None;
            for g in self.set_placements(&current.genes, st) {
                if now() > deadline {
                    break;
                }
                let cand = self.ascend(self.make(g), false, deadline, now);
                found.push(cand);
                if cand.score > improved_to.map(|c: Individual| c.score).unwrap_or(current.score) + 1e-9 {
                    improved_to = Some(cand);
                }
            }
            if let Some(cand) = improved_to {
                best = Some(cand);
            }
        }
        if swap_sets > 0 {
            self.swap_cursor = (self.swap_cursor + tried) % swap_sets;
        }
        while let Some(current) = best {
            if now() > deadline || self.free_slots.is_empty() {
                break;
            }
            let mut g = current.genes;
            let unmet = self.evaluate(&g).unmet;
            if unmet != 0 && self.rng.chance(0.6) && self.targeted_kick(&mut g, unmet) {
                if self.rng.chance(0.5) {
                    self.point_mutation(&mut g);
                }
            } else if self.rng.chance(0.3) {
                self.inject_set(&mut g);
            } else {
                for _ in 0..2 + self.rng.below(2) {
                    self.point_mutation(&mut g);
                }
            }
            if !self.valid(&g) {
                continue;
            }
            let kicked = self.make(g);
            let cand = self.ascend(kicked, false, deadline, now);
            found.push(cand);
            if cand.score > current.score + 1e-9 {
                best = Some(cand);
            }
        }
        found.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
        found.truncate(HALL_SIZE * 2);
        if self.settle_tempered {
            self.settle_into_population(&found);
        }
        self.merge_into_hall(found);
    }

    /// Final pass, after the last tempering: on every build in the hall, a
    /// piece with maluses on stats the order does not score (a trophy's
    /// -30 Dodge and Lock, a Prysmaradite's malus) gives way to a cleaner
    /// one whenever the build then scores at least as much. The search is
    /// untouched and no score goes down: it only settles ties the search
    /// left to chance (fewer maluses, then more free stats).
    /// After the last pass: builds handed out from now on also try every pet
    /// bonus and get their runes re-placed (refine_runes), so the final
    /// report carries them.
    pub fn deepen_runes(&mut self) {
        self.deep_runes.set(true);
        self.reported.take();
    }

    /// Final pass, after the last tempering: each build in the hall tries
    /// changing two pieces at once (among its most promising single
    /// changes), which a slot-by-slot polish cannot reach when neither
    /// change pays off alone (two pieces of another set, say). A change is
    /// kept only when the build scores more and meets as many minimums.
    /// The improved builds join the hall next to the ones they came from,
    /// so the runes placed at the end still pick the best of both.
    pub fn pair_pass(&mut self) {
        let mut hall = self.hall.clone();
        for ind in self.hall.iter().take(PAIR_BUILDS) {
            let polished = self.recast_polish(self.pair_polish(*ind));
            if polished.hash != ind.hash {
                hall.push(polished);
            }
        }
        hall.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
        let mut seen = HashSet::new();
        hall.retain(|ind| seen.insert(ind.hash));
        self.hall = hall;
        self.reported.take();
    }

    // The best copies of the pieces worn, one slot at a time.
    fn recast(&self, mut current: Individual) -> Individual {
        loop {
            let before = current.hash;
            for &s in &self.free_slots {
                let Some(family) = (current.genes[s] >= 0).then(|| self.family_of[s].get(&self.items[current.genes[s] as usize].identity_id)).flatten() else { continue };
                if self.families[s][*family].len() < 2 {
                    continue;
                }
                let rest = self.worn(&current.genes, s);
                for &copy in &self.families[s][*family] {
                    let mut g = current.genes;
                    g[s] = copy;
                    if copy == current.genes[s] || !self.valid(&g) {
                        continue;
                    }
                    let cand = self.make_from(g, Some((&rest, s)));
                    if cand.score > current.score + 1e-9 {
                        current = cand;
                    }
                }
            }
            if current.hash == before {
                return current;
            }
        }
    }

    // The best copies of the pieces worn, two slots at a time: one conversion
    // often only pays off with another that makes up for what it took.
    fn recast_pairs(&self, mut current: Individual) -> Individual {
        loop {
            let copies: Vec<(usize, i32)> = self.free_slots.iter().filter(|&&s| current.genes[s] >= 0).flat_map(|&s| self.family_of[s].get(&self.items[current.genes[s] as usize].identity_id).into_iter().flat_map(move |&k| self.families[s][k].iter().map(move |&c| (s, c)))).filter(|&(s, c)| c != current.genes[s]).collect();
            let mut best = current;
            for (i, &(s1, a)) in copies.iter().enumerate() {
                let mut first = current.genes;
                first[s1] = a;
                for &(s2, b) in copies[i + 1..].iter().filter(|(s2, _)| *s2 != s1) {
                    let mut g = first;
                    g[s2] = b;
                    if self.valid(&g) {
                        let cand = self.make(g);
                        if cand.score > best.score + 1e-9 {
                            best = cand;
                        }
                    }
                }
            }
            if best.hash == current.hash {
                return current;
            }
            current = self.recast(best);
        }
    }

    // Changes one piece and chooses the Dracorunes of the others again around
    // it: another shield often pays off only once three pieces convert to
    // other elements. A change is kept only when the build scores more and
    // meets as many minimums.
    fn recast_polish(&self, mut current: Individual) -> Individual {
        if self.families.iter().flatten().all(|family| family.len() < 2) {
            return current;
        }
        for _ in 0..RECAST_ROUNDS {
            let met = self.evaluate(&current.genes).requirements_met;
            let mut singles: Vec<Individual> = Vec::new();
            for &s in &self.free_slots {
                let rest = self.worn(&current.genes, s);
                for &item in &self.short_pools[s] {
                    let mut g = current.genes;
                    g[s] = item;
                    if item != current.genes[s] && self.valid(&g) {
                        singles.push(self.make_from(g, Some((&rest, s))));
                    }
                }
            }
            singles.sort_by(|a, b| b.score.total_cmp(&a.score));
            singles.truncate(RECAST_MOVES);
            let mut recasts: Vec<Individual> = singles.into_iter().map(|single| self.recast(single)).collect();
            recasts.push(current);
            recasts.sort_by(|a, b| b.score.total_cmp(&a.score));
            recasts.dedup_by_key(|c| c.hash);
            let paired: Vec<Individual> = recasts.iter().take(RECAST_PAIRED).map(|c| self.recast_pairs(*c)).collect();
            let best = recasts.into_iter().chain(paired).filter(|c| c.score > current.score + 1e-9 && self.evaluate(&c.genes).requirements_met >= met).max_by(|a, b| a.score.total_cmp(&b.score));
            let Some(best) = best else { break };
            current = best;
        }
        current
    }

    fn pair_polish(&self, mut current: Individual) -> Individual {
        if self.free_slots.len() < 2 {
            return current;
        }
        let mut met = self.evaluate(&current.genes).requirements_met;
        for _ in 0..PAIR_ROUNDS {
            let mut singles: Vec<(f64, usize, i32)> = Vec::new();
            for &s in &self.free_slots {
                let rest = self.worn(&current.genes, s);
                for &item in std::iter::once(&-1).chain(self.short_pools[s].iter()) {
                    if item == current.genes[s] {
                        continue;
                    }
                    let mut g = current.genes;
                    g[s] = item;
                    if !self.valid(&g) {
                        continue;
                    }
                    singles.push((self.make_from(g, Some((&rest, s))).score, s, item));
                }
            }
            singles.sort_by(|a, b| b.0.total_cmp(&a.0));
            singles.truncate(PAIR_MOVES);
            let mut better: Vec<Individual> = Vec::new();
            for (i, &(_, s1, a)) in singles.iter().enumerate() {
                for &(_, s2, b) in &singles[i + 1..] {
                    if s1 == s2 {
                        continue;
                    }
                    let mut g = current.genes;
                    g[s1] = a;
                    g[s2] = b;
                    if !self.valid(&g) {
                        continue;
                    }
                    let cand = self.make(g);
                    if cand.score > current.score + 1e-9 {
                        better.push(cand);
                    }
                }
            }
            better.sort_by(|a, b| b.score.total_cmp(&a.score));
            let Some(next) = better.into_iter().find(|c| self.evaluate(&c.genes).requirements_met >= met) else { break };
            let next_met = self.evaluate(&next.genes).requirements_met;
            let polished = self.ascend(next, false, f64::INFINITY, &|| 0.0);
            let polished_met = self.evaluate(&polished.genes).requirements_met;
            (current, met) = if polished_met >= next_met { (polished, polished_met) } else { (next, next_met) };
        }
        current
    }

    pub fn tidy(&mut self, budget_ms: f64, now: &dyn Fn() -> f64) {
        let deadline = now() + budget_ms;
        let mut hall = self.hall.clone();
        for ind in hall.iter_mut() {
            let mut current = *ind;
            let mut changed = true;
            while changed && now() <= deadline {
                changed = false;
                for &s in &self.free_slots {
                    let worn = current.genes[s];
                    if worn < 0 || self.tidy[worn as usize].0 <= 0.0 || now() > deadline {
                        continue;
                    }
                    let rest = self.worn(&current.genes, s);
                    let mut best = current;
                    for &item in self.pools[s].iter().chain(self.dropped[s].iter()) {
                        if !tidier(self.tidy[item as usize], self.tidy[best.genes[s] as usize]) {
                            continue;
                        }
                        let mut g = current.genes;
                        g[s] = item;
                        if !self.valid(&g) {
                            continue;
                        }
                        let cand = self.make_from(g, Some((&rest, s)));
                        if cand.score >= best.score {
                            best = cand;
                        }
                    }
                    if best.hash != current.hash {
                        current = best;
                        changed = true;
                    }
                }
            }
            *ind = current;
        }
        hall.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
        let mut seen = HashSet::new();
        hall.retain(|ind| seen.insert(ind.hash));
        self.hall = hall;
    }

    /// Scores a given build exactly as the search would (points, exos and
    /// runes re-decided), and lists the items the search could never pick
    /// because they are missing from that slot's candidate pool.
    pub fn assess(&self, equipped: &HashMap<String, i64>) -> (Option<BuildResult>, Vec<String>) {
        let mut g = self.fixed;
        let mut unreachable = Vec::new();
        for &s in &self.free_slots {
            let Some(id) = equipped.get(ALL_SLOTS[s]) else { continue };
            match self.items.iter().position(|it| it.ankama_id == *id) {
                Some(i) => {
                    // A pruned item is covered by the one that beats it.
                    if !self.pools[s].contains(&(i as i32)) && !self.dropped[s].contains(&(i as i32)) {
                        unreachable.push(format!("{}: {} ({})", ALL_SLOTS[s], self.catalog[i].name, id));
                    }
                    g[s] = i as i32;
                }
                None => unreachable.push(format!("{}: unknown id {}", ALL_SLOTS[s], id)),
            }
        }
        let result = self.valid(&g).then(|| self.to_result(&g));
        (result, unreachable)
    }

    pub fn results(&self) -> Vec<BuildResult> {
        probe!(results, {
            let previous = self.reported.take();
            let current: Vec<([i32; NSLOT], BuildResult)> = self
                .hall
                .iter()
                .map(|ind| match previous.iter().find(|(g, _)| *g == ind.genes) {
                    Some((g, r)) => (*g, r.clone()),
                    None => (ind.genes, self.to_result(&ind.genes)),
                })
                .collect();
            let results = current.iter().map(|(_, r)| r.clone()).collect();
            *self.reported.borrow_mut() = current;
            results
        })
    }

    pub fn report(&self) -> ForgeReport {
        ForgeReport { generation: self.generation, evaluations: self.evaluations.get(), best_score: self.best_score(), results: self.results() }
    }

    // Dofus slots are interchangeable; a Prysmaradite always goes in the
    // first one (unless either slot is locked).
    fn arrange(&self, g: &[i32; NSLOT]) -> [i32; NSLOT] {
        let mut out = *g;
        if self.locked[DOFUS_FIRST] {
            return out;
        }
        if let Some(s) = (DOFUS_FIRST + 1..NSLOT).find(|&s| out[s] >= 0 && !self.locked[s] && self.items[out[s] as usize].prysmaradite) {
            if out[DOFUS_FIRST] < 0 || !self.items[out[DOFUS_FIRST] as usize].prysmaradite {
                out.swap(DOFUS_FIRST, s);
            }
        }
        out
    }

    fn equipped_map(&self, g: &[i32; NSLOT]) -> HashMap<String, i64> {
        let g = &self.arrange(g);
        g.iter()
            .enumerate()
            .filter(|(_, &item)| item >= 0)
            .map(|(s, &item)| (ALL_SLOTS[s].to_string(), self.items[item as usize].ankama_id))
            .collect()
    }

    // The search picks exos line by line to stay fast; a build it hands out
    // gets every allowed combination (up to exo_max of the enabled kinds)
    // scored in full, points and runes included, and keeps the best. `best` is
    // what to beat.
    fn evaluate_best_exos(&self, g: &[i32; NSLOT], mut best: Eval) -> Eval {
        let allowed = u8::from(self.exo_ap) | u8::from(self.exo_mp) << 1 | u8::from(self.exo_range) << 2 | u8::from(self.exo_summons) << 3;
        if self.exo_max == 0 || allowed == 0 {
            return best;
        }
        for mask in 0..16u8 {
            if mask & !allowed != 0 || mask.count_ones() as usize > self.exo_max {
                continue;
            }
            self.exo_forced.set(Some(mask));
            let ev = self.evaluate(g);
            self.exo_forced.set(None);
            if ev.beats(&best) {
                best = ev;
            }
        }
        best
    }

    // The search takes a pet bonus by what it gains before any characteristic
    // point is spent, which can cover a goal the points alone would and leave
    // another one missing. The last pass scores each bonus on offer, and none,
    // with every combination of exos.
    fn evaluate_best_pet(&self, g: &[i32; NSLOT], mut best: Eval) -> Eval {
        if !self.takes_pet_bonus(g) {
            return best;
        }
        let picked = best.pet;
        for pet in std::iter::once(None).chain((0..self.pets.len()).map(Some)) {
            if pet == picked {
                continue;
            }
            self.pet_forced.set(Some(pet));
            let ev = self.evaluate(g);
            best = self.evaluate_best_exos(g, if ev.beats(&best) { ev } else { best });
            self.pet_forced.set(None);
        }
        best
    }

    // Final pass on a build handed out: the search places runes greedily,
    // one at a time; here each forgeable item tries every rune it may take
    // (and none) with the others kept, points re-decided, until no single
    // change scores more. Starts from the greedy placement and only takes
    // strict gains, so it never scores less.
    fn refine_runes(&self, g: &[i32; NSLOT], start: Eval) -> Eval {
        if start.score == f64::NEG_INFINITY || start.score <= TIER_CONDITION {
            return start;
        }
        let mut mask = 0u8;
        for &kind in &start.exo {
            if kind > 0 {
                mask |= 1 << (kind - 1);
            }
        }
        let mut cur: RunePlan = [None; NSLOT];
        for (s, r) in cur.iter_mut().enumerate() {
            *r = start.rune[s].map(|(i, v)| (i, v, start.pro & (1 << s) != 0));
        }
        self.pet_forced.set(Some(start.pet));
        let mut best = start;
        self.exo_forced.set(Some(mask));
        for _ in 0..4 {
            let mut improved = false;
            for &s in &FORGEABLE {
                if g[s] < 0 || self.locked[s] {
                    continue;
                }
                let host = &self.items[g[s] as usize];
                let pros = cur.iter().enumerate().filter(|&(t, r)| t != s && r.is_some_and(|r| r.2)).count();
                let mut options: Vec<Option<(usize, i64, bool)>> = vec![None];
                options.extend(host.runes.iter().map(|&(i, v)| Some((i, v, false))));
                if host.pro_host && pros < self.pro_max {
                    match &host.pro_runes {
                        Some(list) => options.extend(list.iter().map(|&(i, v)| Some((i, v, true)))),
                        None => {
                            for &(i, top) in &self.pro_table {
                                let mut hv = top;
                                while hv > 0 && (host.lines[i] + hv) as f64 * fm_weight(i) > EXOTIC_WEIGHT_LIMIT {
                                    hv -= 1;
                                }
                                if hv > 0 {
                                    options.push(Some((i, hv, true)));
                                }
                            }
                        }
                    }
                }
                for opt in options {
                    if opt == cur[s] {
                        continue;
                    }
                    let mut cand = cur;
                    cand[s] = opt;
                    self.rune_forced.set(Some(cand));
                    let ev = self.evaluate(g);
                    self.rune_forced.set(None);
                    // A higher score that meets fewer minimums is a worse
                    // build for the player (impossible orders), so never trade one.
                    if ev.requirements_met >= best.requirements_met && ev.score > best.score + 1e-9 {
                        best = ev;
                        cur = cand;
                        improved = true;
                    }
                }
            }
            if !improved {
                break;
            }
        }
        self.exo_forced.set(None);
        self.pet_forced.set(None);
        best
    }

    fn to_result(&self, g: &[i32; NSLOT]) -> BuildResult {
        let g = &self.arrange(g);
        let mut ev = probe!(results_exos, self.evaluate_best_exos(g, self.evaluate(g)));
        if self.deep_runes.get() {
            ev = self.refine_runes(g, self.evaluate_best_pet(g, ev));
        }
        let mut items = Vec::new();
        let mut exo = HashMap::new();
        let mut runes = HashMap::new();
        let mut rune_effects = self.locked_runes.clone();
        for (s, &item) in g.iter().enumerate() {
            if item < 0 {
                continue;
            }
            let it = &self.catalog[item as usize];
            let mut effects = it.effects.clone();
            effects.extend(self.passives[item as usize].iter().cloned());
            items.push(EquippedItem { ankama_id: it.ankama_id, effects, set_id: it.set_id, slot: it.slot.clone() });
            let kind = match ev.exo[s] {
                1 => Some(("ap", "AP")),
                2 => Some(("mp", "MP")),
                3 => Some(("range", "Range")),
                4 => Some(("summons", "Summons")),
                _ => None,
            };
            if let Some((key, stat)) = kind {
                exo.insert(ALL_SLOTS[s].to_string(), key.to_string());
                rune_effects.push(ItemEffect { stat: stat.to_string(), min: 1, max: 1, effect_id: None });
            }
            if let Some((i, v)) = ev.rune[s] {
                let stat = rune_stat_name(i).to_string();
                rune_effects.push(ItemEffect { stat: stat.clone(), min: v, max: v, effect_id: None });
                runes.insert(ALL_SLOTS[s].to_string(), RuneChoice { stat, value: v, exotic: ev.pro & (1 << s) != 0 });
            }
        }
        let pet_bonus = ev.pet.map(|k| {
            let p = &self.pets[k];
            rune_effects.extend(p.effects.iter().cloned());
            PetBonusChoice { id: p.id.clone(), value: p.value }
        });
        let allocated = AllocatedCharacteristics {
            vitality: ev.alloc[0],
            wisdom: ev.alloc[1],
            strength: ev.alloc[2],
            intelligence: ev.alloc[3],
            chance: ev.alloc[4],
            agility: ev.alloc[5],
        };
        // Only a set granting a Dofus that is also worn needs its bonuses
        // patched: copy the sets for that case alone.
        let mut patched: Option<Vec<SetData>> = None;
        let worn = self.worn(g, NSLOT);
        for &(st, n) in &worn.sets[..worn.set_len] {
            if n < 2 {
                continue;
            }
            if let Some(grant) = &self.set_grants[st] {
                let equipped = g.iter().any(|&i| i >= 0 && self.items[i as usize].identity_id == grant.id);
                if equipped {
                    let native = self.set_data[st].bonuses.get("2").cloned().unwrap_or_default();
                    let result_sets = probe!(results_sets_clone, patched.get_or_insert_with(|| self.set_data.clone()));
                    for (tier, effects) in result_sets[st].bonuses.iter_mut() {
                        if tier.parse::<usize>().unwrap_or(0) < 2 {
                            continue;
                        }
                        for effect in effects {
                            let amount: i64 = native.iter().filter(|e| e.stat == effect.stat).map(|e| e.value()).sum();
                            effect.min -= amount;
                            if effect.max != 0 {
                                effect.max -= amount;
                            }
                        }
                    }
                } else {
                    items.push(EquippedItem { ankama_id: grant.id, effects: grant.effects.clone(), set_id: None, slot: "dofus".into() });
                }
            }
        }
        let mut stats = probe!(results_compute_stats, compute_stats(&BuildInput {
            level: self.level,
            allocated: allocated.clone(),
            scrolled: self.scrolled.clone(),
            items,
            sets: patched.as_deref().unwrap_or(&self.set_data),
            rune_effects,
        }));
        stats.ap = stats.ap_raw.min(ev.caps[0]);
        stats.mp = stats.mp_raw.min(ev.caps[1]);
        stats.range = stats.range_raw.min(ev.caps[2]);
        stats.summons = stats.summons.min(ev.caps[3]);
        if self.item_stat_caps {
            for stat in ["AP Max.", "MP Max.", "Range Max.", "Summons Max."] {
                stats.unknown_stats.remove(stat);
            }
        }
        BuildResult {
            equipped: self.equipped_map(g),
            stats,
            score: shown_score(ev.score),
            meets_required: ev.meets_required,
            conditions_ok: ev.conditions_ok,
            allocated,
            scrolled: self.scrolled.clone(),
            exo,
            runes,
            requirements_met: ev.requirements_met,
            requirements_total: self.targets.iter().filter(|t| t.goal > 0).count(),
            pet_bonus,
        }
    }

    /// Recomputes every goal from the reported StatBlock (the slow, exact
    /// compute_stats path) and checks it agrees with what the fast dense
    /// evaluation claimed. Used by tests and the real-catalog validation.
    pub fn verify(&self, r: &BuildResult) -> Result<(), String> {
        for t in &self.targets {
            let mut v = get_stat(&r.stats, FIELDS[t.idx]);
            if t.add_power {
                v += r.stats.power;
            }
            let ec = v.min(t.max);
            if r.meets_required && t.goal > 0 && ec < t.goal {
                return Err(format!("{} claimed met but is {} < {}", FIELDS[t.idx], ec, t.goal));
            }
            if t.absolute && v > t.max && r.meets_required {
                return Err(format!("{} over absolute max {} > {}", FIELDS[t.idx], v, t.max));
            }
        }
        if let Some(d) = self.damage.as_ref().filter(|_| r.meets_required) {
            let weapon = r.equipped.get(ALL_SLOTS[WEAPON]).and_then(|id| self.items.iter().position(|it| it.ankama_id == *id));
            d.set_weapon(weapon.map_or(-1, |i| i as i32));
            let ch = CHARS.map(|c| get_stat(&r.stats, c));
            let final_pct = r.pet_bonus.as_ref().and_then(|c| self.pets.iter().find(|p| p.id == c.id && p.value == c.value)).map_or(0, |p| p.final_pct);
            let exact = d.value(&dense(&r.stats), &ch) * (100 + final_pct) as f64 / 100.0;
            if (exact - r.score).abs() > 1e-6 * exact.max(1.0) {
                return Err(format!("damage {exact} from the sheet, {} claimed", r.score));
            }
        }
        let spent = r.stats.points_spent;
        if spent > r.stats.points_budget {
            return Err(format!("points overspent {} > {}", spent, r.stats.points_budget));
        }
        let caps = self.genes_from(&r.equipped).map_or(GAME_CAPS, |g| self.evaluate(&g).caps);
        if r.stats.ap > caps[0] || r.stats.mp > caps[1] || r.stats.range > caps[2] {
            return Err("game caps exceeded".into());
        }
        let forgeable_runes = r.exo.len() + r.runes.len();
        if forgeable_runes > 9 || r.exo.keys().any(|s| r.runes.contains_key(s)) {
            return Err("more than one rune on an item".into());
        }
        if r.runes.values().filter(|x| x.exotic).count() > self.pro_max {
            return Err("more pro exos than allowed".into());
        }
        if let Some(slot) = r.runes.iter().find(|(_, x)| x.stat.is_empty()).map(|(slot, _)| slot) {
            return Err(format!("the rune on {slot} has no name"));
        }
        for (slot, kind) in &r.exo {
            let bit = match kind.as_str() {
                "ap" => 1,
                "mp" => 2,
                "range" => 4,
                "summons" => 8,
                _ => return Err(format!("unknown exo {kind}")),
            };
            let id = r.equipped.get(slot).ok_or("exo on an empty slot")?;
            let i = self.catalog.iter().position(|c| c.ankama_id == *id).ok_or("unknown item")?;
            if self.items[i].exo_free & bit == 0 {
                return Err(format!("{kind} exo on {slot}, which already has that line"));
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::optimizer_types::{DamageConfig, DamageHit, DamageLine, DamageSpell, ExoConfig, PassiveEffects, StatConfig};

    fn effect(stat: &str, v: i64) -> ItemEffect {
        ItemEffect { stat: stat.to_string(), min: v, max: 0, effect_id: None }
    }
    fn item(id: i64, slot: &str, set_id: Option<i64>, effects: Vec<ItemEffect>) -> CatalogItem {
        CatalogItem {
            ankama_id: id, name: format!("Item {id}"), level: 1, item_type: "Misc".to_string(), slot: slot.to_string(), effects, conditions: None, set_id,
            identity_id: None, forge_runes: None, forge_pro_runes: None, forge_locked: false, stat_caps: None, restriction: None, only_set: None, enhanceable: None, crit_chance: None, crit_bonus: None, max_range: None,
        }
    }
    fn cond(stat: &str, goal: i64, weight: i64) -> StatConfig {
        StatConfig { stat: stat.to_string(), goal, weight, max: None, absolute: false }
    }
    fn config(stats: Vec<StatConfig>, open: &[&str]) -> OptimizerConfig {
        OptimizerConfig {
            stats,
            exo: ExoConfig { ap: false, mp: false, range: false, summons: false, only_on_ring: true, max_count: 0 },
            max_level: 200,
            locked_slots: ALL_SLOTS.iter().filter(|s| !open.contains(s)).map(|s| s.to_string()).collect(),
            assume_fully_scrolled: false,
            banned_items: vec![],
            banned_types: vec![],
            required_items: vec![],
            passive_effects: vec![],
            pro_exo_max: 0,
            pro_exo_weight: 30, pro_exo_lines: vec![], pro_exo_caps: HashMap::new(), damage: None, pet_bonuses: vec![],
            transcendence: false,
            islands: 4,
            prune: true,
        }
    }
    fn base(level: i64) -> OptimizerBuildBase {
        OptimizerBuildBase { level, allocated: Default::default(), scrolled: Default::default(), equipped: HashMap::new(), runes: HashMap::new() }
    }
    fn run(f: &mut Forge, gens: usize) -> Vec<BuildResult> {
        for _ in 0..gens {
            f.run_generation();
        }
        let results = f.results();
        for r in &results {
            f.verify(r).unwrap();
        }
        results
    }
    // Fake clock that advances 1 ms per reading, so time budgets end.
    fn ticking() -> impl Fn() -> f64 {
        let tick = std::cell::Cell::new(0.0);
        move || {
            tick.set(tick.get() + 1.0);
            tick.get()
        }
    }
    fn target_value(r: &BuildResult, stat: &str) -> i64 {
        get_stat(&r.stats, stat) + if ["strength", "intelligence", "chance", "agility"].contains(&stat) { r.stats.power } else { 0 }
    }

    #[test]
    fn a_worse_copy_of_an_item_is_pruned_even_inside_a_set_or_with_a_condition() {
        let copy = |id: i64, stat: &str, value: i64| {
            let mut it = item(id, "hat", Some(1), vec![effect(stat, value), effect("Strength", 10)]);
            it.identity_id = Some(80);
            it.conditions = Some(vec![CatalogCondition { stat: "Agility".to_string(), operator: ">".to_string(), value: 10, alternatives: vec![] }]);
            it
        };
        let pool = |extra: Vec<CatalogItem>| {
            let mut catalog = vec![copy(80, "Strength", 50), copy(81, "Chance", 50), copy(82, "Strength", 40)];
            catalog.extend(extra);
            let f = Forge::new(config(vec![cond("strength", 100, 10)], &["hat"]), catalog, vec![], base(50), 1);
            f.pools[0].iter().map(|&i| f.items[i as usize].ankama_id).collect::<Vec<_>>()
        };
        assert_eq!(pool(vec![]), [80], "the copies that give less Strength add nothing");
        // Another item asks for Chance: the copy with Chance may be what meets it.
        let mut asks = item(90, "belt", None, vec![effect("Strength", 30)]);
        asks.conditions = Some(vec![CatalogCondition { stat: "Chance".to_string(), operator: ">".to_string(), value: 40, alternatives: vec![] }]);
        assert_eq!(pool(vec![asks]), [80, 81]);
        // A different item of a set never goes, however weak.
        assert_eq!(pool(vec![item(95, "hat", Some(2), vec![effect("Strength", 1)])]), [80, 95]);
    }

    #[test]
    fn the_last_pass_moves_two_dracorunes_at_once() {
        // Hat and belt give 50 Strength or 50 Chance. Both minimums ask for one
        // of each, and the build wears them the wrong way round: either change
        // alone loses more than it gains.
        let copy = |id: i64, identity: i64, slot: &str, effects: Vec<ItemEffect>| {
            let mut it = item(id, slot, None, effects);
            it.identity_id = Some(identity);
            it
        };
        let catalog = vec![
            copy(80, 80, "hat", vec![effect("Strength", 50)]),
            copy(81, 80, "hat", vec![effect("Chance", 60)]),
            copy(90, 90, "belt", vec![effect("Chance", 50)]),
            copy(91, 90, "belt", vec![effect("Strength", 60)]),
        ];
        let f = Forge::new(config(vec![cond("strength", 60, 10), cond("chance", 60, 10)], &["hat", "belt"]), catalog, vec![], base(1), 1);
        let start = f.make(f.genes_from(&HashMap::from([("hat".to_string(), 80), ("belt".to_string(), 90)])).unwrap());
        assert_eq!(f.recast(start).hash, start.hash, "one at a time finds nothing");
        let end = f.recast_pairs(start);
        assert!(end.score > start.score);
        assert_eq!(f.equipped_map(&end.genes), HashMap::from([("hat".to_string(), 81), ("belt".to_string(), 91)]));
    }

    #[test]
    fn a_restarted_island_does_without_a_set_of_the_best_build() {
        // A two-piece set against loose pieces, and a lone piece of another
        // set: banning that one would change next to nothing.
        let catalog = vec![
            item(1, "hat", Some(9), vec![effect("Strength", 30)]),
            item(2, "cape", Some(9), vec![effect("Strength", 30)]),
            item(3, "belt", Some(8), vec![effect("Strength", 90)]),
            item(4, "hat", None, vec![effect("Strength", 40)]),
            item(5, "cape", None, vec![effect("Strength", 40)]),
            item(6, "boots", Some(8), vec![effect("Chance", 5)]),
        ];
        let sets = vec![
            CatalogSet { ankama_id: 9, items: vec![1, 2], bonuses: HashMap::from([("2".to_string(), vec![effect("Strength", 50)])]), dofus_id: None },
            CatalogSet { ankama_id: 8, items: vec![3, 6], bonuses: HashMap::new(), dofus_id: None },
        ];
        let mut f = Forge::new(config(vec![cond("strength", 0, 1)], &["hat", "cape", "belt"]), catalog, sets, base(1), 3);
        let best = f.hall[0].genes;
        assert_eq!(f.equipped_map(&best), HashMap::from([("hat".to_string(), 1), ("cape".to_string(), 2), ("belt".to_string(), 3)]));
        let set = f.items[best[0] as usize].set;
        assert_eq!(f.pick_bans(&best), [set, None], "only a set worn with two pieces or more");
        // Its restart, and every generation until the next one, leave it out.
        f.islands[0].stagnant = REDISCOVERY_RESET;
        f.evolve_island(0);
        assert_eq!(f.islands[0].banned, [set, None]);
        for _ in 0..3 {
            assert!(f.islands[0].pop.iter().all(|ind| !f.wears(&ind.genes, [set, None])));
            f.evolve_island(0);
        }
        assert_eq!(f.equipped_map(&f.islands[0].pop[0].genes), HashMap::from([("hat".to_string(), 4), ("cape".to_string(), 5), ("belt".to_string(), 3)]));
        // Nor do builds from another Worker bring it back.
        f.inject(&[HashMap::from([("hat".to_string(), 1), ("cape".to_string(), 2)])]);
        assert!(f.islands[0].pop.iter().all(|ind| !f.wears(&ind.genes, [set, None])));
    }

    #[test]
    fn dense_evaluation_matches_compute_stats() {
        let items = vec![
            item(1, "hat", Some(9), vec![effect("Agility", 87), effect("Wisdom", 33), effect("Damage", 7), effect("% Fire Resistance", 30)]),
            item(2, "cape", Some(9), vec![effect("Strength", 45), effect("Chance", 61), effect("AP", 1), effect("Vitality", 300)]),
            item(3, "ring", None, vec![effect("Intelligence", 70), effect("% Fire Resistance", 30), effect("Range", 7)]),
        ];
        let mut bonuses = HashMap::new();
        bonuses.insert("2".to_string(), vec![effect("Power", 40), effect("MP", 4)]);
        let sets = vec![CatalogSet { ankama_id: 9, items: vec![1, 2], bonuses, dofus_id: None }];
        let stats: Vec<StatConfig> = FIELDS.iter().map(|f| cond(f, 0, 1)).collect();
        let mut cfg = config(stats, &["hat", "cape", "ring1"]);
        cfg.transcendence = true;
        let f = Forge::new(cfg, items, sets, base(150), 1);
        let mut g = [-1i32; NSLOT];
        g[0] = 0;
        g[1] = 1;
        g[RING1] = 2;
        let r = f.to_result(&g);
        let ev = f.evaluate(&g);
        assert!(ev.rune.iter().any(|r| r.is_some()), "runes should be placed");
        let mut pre = f.base_pre;
        for &i in &[0usize, 1, 2] {
            add_into(&mut pre, &f.items[i].vec);
        }
        add_into(&mut pre, &f.set_bonus[0][2]);
        for i in ELEM_DMG_FIRST..=ELEM_DMG_LAST {
            pre[i] += pre[DAMAGE];
        }
        for (s, slot_rune) in ev.rune.iter().enumerate() {
            if let Some((i, v)) = slot_rune {
                assert!(g[s] >= 0);
                pre[*i] += v;
            }
        }
        let ch = Forge::chars_of(&pre, &ev.alloc);
        for (i, key) in FIELDS.iter().enumerate() {
            assert_eq!(f.final_value(&pre, &ch, i), get_stat(&r.stats, key), "{key}");
        }
    }

    #[test]
    fn assembles_a_set_whose_bonus_beats_stronger_loose_items() {
        let items = vec![
            item(101, "hat", Some(1), vec![effect("Vitality", 50)]),
            item(102, "cape", Some(1), vec![effect("Vitality", 50)]),
            item(103, "amulet", Some(1), vec![effect("Vitality", 50)]),
            item(201, "hat", None, vec![effect("Vitality", 200)]),
            item(202, "cape", None, vec![effect("Vitality", 200)]),
            item(203, "amulet", None, vec![effect("Vitality", 200)]),
        ];
        let mut bonuses = HashMap::new();
        bonuses.insert("3".to_string(), vec![effect("Vitality", 1000)]);
        let sets = vec![CatalogSet { ankama_id: 1, items: vec![101, 102, 103], bonuses, dofus_id: None }];
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat", "cape", "amulet"]), items, sets, base(1), 7);
        let best = &run(&mut f, 30)[0];
        assert_eq!(get_stat(&best.stats, "vitality"), 1150);
    }

    #[test]
    fn unmet_goals_score_negative_and_met_goals_score_surplus() {
        // Item 1 keeps a point of Chance so it is not dominated (pruned).
        let items = vec![item(1, "hat", None, vec![effect("Strength", 40), effect("Chance", 1)]), item(2, "hat", None, vec![effect("Strength", 120)])];
        let mut f = Forge::new(config(vec![cond("strength", 100, 2), cond("chance", 0, 1)], &["hat"]), items, vec![], base(1), 3);
        let results = run(&mut f, 10);
        assert_eq!(results[0].equipped.get("hat"), Some(&2));
        assert_eq!(results[0].score, 40.0);
        assert!(results[0].meets_required);
        let low = results.iter().find(|r| r.equipped.get("hat") == Some(&1)).unwrap();
        assert_eq!(low.score, -120.0);
        assert!(!low.meets_required);
    }

    #[test]
    fn soft_max_stops_counting_and_absolute_max_rejects() {
        let items = vec![
            item(1, "hat", None, vec![effect("Strength", 300), effect("Wisdom", 10)]),
            item(2, "hat", None, vec![effect("Strength", 150), effect("Wisdom", 40)]),
        ];
        let mut soft = cond("strength", 0, 1);
        soft.max = Some(150);
        let mut f = Forge::new(config(vec![soft, cond("wisdom", 0, 1)], &["hat"]), items.clone(), vec![], base(1), 5);
        assert_eq!(run(&mut f, 10)[0].equipped.get("hat"), Some(&2));

        let mut hard = cond("strength", 0, 10);
        hard.max = Some(200);
        hard.absolute = true;
        let mut f = Forge::new(config(vec![hard], &["hat"]), items, vec![], base(1), 5);
        let r = run(&mut f, 10);
        assert_eq!(r[0].equipped.get("hat"), Some(&2));
        let over = r.iter().find(|x| x.equipped.get("hat") == Some(&1)).unwrap();
        assert!(over.score <= TIER_CONDITION);
    }

    #[test]
    fn power_counts_toward_characteristic_goals() {
        let items = vec![item(1, "hat", None, vec![effect("Power", 80)]), item(2, "hat", None, vec![effect("Strength", 60)])];
        let mut f = Forge::new(config(vec![cond("strength", 70, 1)], &["hat"]), items, vec![], base(1), 2);
        let r = &run(&mut f, 10)[0];
        assert_eq!(r.equipped.get("hat"), Some(&1));
        assert!(r.meets_required);
        assert_eq!(target_value(r, "strength"), 80);
    }

    fn damage_order(hit: DamageHit, element: &str, normal: f64, crit: f64, crit_chance: i64) -> Option<DamageConfig> {
        let line = |base| vec![DamageLine { element: element.into(), base, share: 1.0 }];
        Some(DamageConfig {
            hit,
            spells: vec![DamageSpell { crit_chance, normal: line(normal), crit: if crit > 0.0 { line(crit) } else { vec![] }, ..Default::default() }],
        })
    }
    fn lvl(mut it: CatalogItem) -> CatalogItem {
        it.level = 190;
        it
    }

    #[test]
    fn damage_mode_wears_what_hits_harder_not_the_bigger_stat() {
        // 50 Strength adds 20 × 50 / 100 = 10 to a 20-base earth hit; 15 Earth Damage adds 15.
        let items = vec![lvl(item(1, "hat", None, vec![effect("Strength", 50)])), lvl(item(2, "hat", None, vec![effect("Earth Damage", 15)]))];
        let mut cfg = config(vec![], &["hat"]);
        cfg.damage = damage_order(DamageHit::Normal, "earth", 20.0, 0.0, 0);
        let mut f = Forge::new(cfg, items, vec![], base(200), 3);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.equipped.get("hat"), Some(&2));
        assert!(r.score > 0.0);
    }

    #[test]
    fn damage_mode_wears_the_weapon_whose_hits_deal_the_most() {
        // A combo of weapon hits: the bare weapon hitting 40-60 earth beats
        // one with 60 Strength and a 10-12 hit, though no stat shows it, and
        // the domination pruning must not drop it.
        let hit = |id: i64, min: i64, max: i64| ItemEffect { stat: "Earth damage".into(), min, max, effect_id: Some(id) };
        let mut staff = lvl(item(1, "weapon", None, vec![hit(194, 10, 12), effect("Strength", 60)]));
        let mut axe = lvl(item(2, "weapon", None, vec![hit(194, 40, 60)]));
        let mut dagger = lvl(item(3, "weapon", None, vec![hit(194, 38, 58)]));
        for w in [&mut staff, &mut axe, &mut dagger] {
            (w.crit_chance, w.crit_bonus, w.max_range) = (Some(10), Some(5), Some(1));
        }
        let mut cfg = config(vec![], &["weapon"]);
        cfg.damage = Some(DamageConfig { hit: DamageHit::Expected, spells: vec![DamageSpell { weapon: true, weight: 2.0, power: 300, ..Default::default() }] });
        let mut f = Forge::new(cfg.clone(), vec![staff.clone(), axe.clone(), dagger.clone()], vec![], base(200), 3);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.equipped.get("weapon"), Some(&2));
        // Spells only: the weapon's hits are no stat, the Strength wins.
        cfg.damage = damage_order(DamageHit::Normal, "earth", 20.0, 0.0, 0);
        let mut f = Forge::new(cfg, vec![staff, axe, dagger], vec![], base(200), 3);
        assert_eq!(run(&mut f, 3)[0].equipped.get("weapon"), Some(&1));
    }

    #[test]
    fn damage_mode_still_meets_every_minimum_first() {
        let items = vec![lvl(item(1, "hat", None, vec![effect("MP", 1)])), lvl(item(2, "hat", None, vec![effect("Earth Damage", 40)]))];
        let mut cfg = config(vec![cond("mp", 4, 10)], &["hat"]);
        cfg.damage = damage_order(DamageHit::Normal, "earth", 20.0, 0.0, 0);
        let mut f = Forge::new(cfg, items, vec![], base(200), 5);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.equipped.get("hat"), Some(&1));
        assert!(r.meets_required && r.stats.mp == 4);
    }

    #[test]
    fn damage_mode_spends_points_on_the_spells_element() {
        let mut cfg = config(vec![], &["hat"]);
        cfg.damage = damage_order(DamageHit::Normal, "fire", 25.0, 0.0, 0);
        let mut f = Forge::new(cfg, vec![lvl(item(1, "hat", None, vec![effect("Vitality", 1)]))], vec![], base(200), 6);
        let r = &run(&mut f, 2)[0];
        // 995 points: 100 + 200 + 300 for the first 300, then 4 a point.
        assert_eq!(r.allocated.intelligence, 398);
        assert_eq!(r.allocated.strength + r.allocated.chance + r.allocated.agility, 0);
    }

    #[test]
    fn damage_mode_binds_a_minimum_even_without_a_ley() {
        let items = vec![lvl(item(1, "hat", None, vec![effect("MP", 1)])), lvl(item(2, "hat", None, vec![effect("Earth Damage", 40)]))];
        let mut cfg = config(vec![cond("mp", 4, 0)], &["hat"]);
        cfg.damage = damage_order(DamageHit::Normal, "earth", 20.0, 0.0, 0);
        let mut f = Forge::new(cfg, items, vec![], base(200), 8);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.equipped.get("hat"), Some(&1));
        assert!(r.meets_required);
    }

    #[test]
    fn critical_mode_values_critical_damage_the_normal_hit_ignores() {
        let items = vec![lvl(item(1, "hat", None, vec![effect("Critical Damage", 20)])), lvl(item(2, "hat", None, vec![effect("Earth Damage", 12)]))];
        let pick = |hit| {
            let mut cfg = config(vec![], &["hat"]);
            cfg.damage = damage_order(hit, "earth", 20.0, 24.0, 50);
            let mut f = Forge::new(cfg, items.clone(), vec![], base(200), 7);
            run(&mut f, 3)[0].equipped.get("hat").copied()
        };
        assert_eq!(pick(DamageHit::Crit), Some(1));
        assert_eq!(pick(DamageHit::Normal), Some(2));
    }

    #[test]
    fn points_nothing_scores_go_to_vitality() {
        // Damage mode, air: 149 points close the 1200 HP minimum (1050 base + the
        // hat's 1), 844 buy 361 Agility, and the last 2 buy no Agility (4 a
        // point there): they used to stay unspent.
        let mut hat = item(1, "hat", None, vec![effect("Vitality", 1)]);
        hat.level = 190;
        let mut cfg = config(vec![cond("maxHp", 1200, 1)], &["hat"]);
        cfg.damage = damage_order(DamageHit::Normal, "air", 20.0, 0.0, 0);
        let mut f = Forge::new(cfg, vec![hat.clone()], vec![], base(200), 4);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.allocated.agility, 361);
        assert_eq!(r.stats.points_spent, r.stats.points_budget);
        let mut cfg = config(vec![cond("agility", 361, 1)], &["hat"]);
        cfg.stats[0].max = Some(361);
        cfg.stats.push(StatConfig { stat: "maxHp".into(), goal: 0, weight: 0, max: Some(1200), absolute: true });
        let mut f = Forge::new(cfg, vec![hat], vec![], base(200), 4);
        let r = &run(&mut f, 3)[0];
        assert!(r.stats.max_hp <= 1200);
    }

    #[test]
    fn both_mode_weighs_critical_damage_by_the_chance_to_crit() {
        // Critical Damage 20 is worth p × 20 in the mix; Earth Damage 12 is worth 12 on both hits.
        let items = vec![lvl(item(1, "hat", None, vec![effect("Critical Damage", 20)])), lvl(item(2, "hat", None, vec![effect("Earth Damage", 12)]))];
        let pick = |base_crit| {
            let mut cfg = config(vec![], &["hat"]);
            cfg.damage = damage_order(DamageHit::Expected, "earth", 20.0, 24.0, base_crit);
            let mut f = Forge::new(cfg, items.clone(), vec![], base(200), 9);
            run(&mut f, 3)[0].equipped.get("hat").copied()
        };
        assert_eq!(pick(90), Some(1)); // 0.9 × 20 = 18 > 12
        assert_eq!(pick(10), Some(2)); // 0.1 × 20 = 2 < 12
    }

    #[test]
    fn each_hit_mode_scores_its_own_hit() {
        // One spell, 20 base (24 critical), 50% base critical, no gear: the score is the hit itself.
        let score = |hit| {
            let mut cfg = config(vec![], &["hat"]);
            cfg.damage = damage_order(hit, "earth", 20.0, 24.0, 50);
            let mut f = Forge::new(cfg, vec![lvl(item(1, "hat", None, vec![effect("Vitality", 1)]))], vec![], base(1), 9);
            run(&mut f, 1)[0].score
        };
        let (normal, crit, both) = (score(DamageHit::Normal), score(DamageHit::Crit), score(DamageHit::Expected));
        assert!((normal - 20.0).abs() < 1e-9 && (crit - 24.0).abs() < 1e-9);
        assert!((both - 22.0).abs() < 1e-9);
    }

    fn pet(id: i64, kind: &str, effects: Vec<ItemEffect>) -> CatalogItem {
        let mut it = lvl(item(id, if kind == "Pet" || kind == "Petsmount" { "pet" } else { "other" }, None, effects));
        it.item_type = kind.to_string();
        it
    }
    fn bonus(id: &str, value: i64, effects: Vec<ItemEffect>, final_damage: i64) -> crate::optimizer_types::PetBonusConfig {
        crate::optimizer_types::PetBonusConfig { id: id.into(), value, effects, final_damage }
    }

    #[test]
    fn the_forge_wears_a_pet_for_its_bonus_without_one_worn() {
        // Nothing worn: AP 7 at level 200, the order asks 8. Only a pet's +1 AP
        // bonus closes it, so the Forge picks the pet (no stat of its own) over a
        // Dragoturkey with Vitality, and reports which bonus it took.
        let items = vec![pet(1, "Pet", vec![]), pet(2, "Dragoturkey", vec![effect("Vitality", 50)])];
        let mut cfg = config(vec![cond("ap", 8, 100), cond("vitality", 0, 1)], &["companion"]);
        cfg.pet_bonuses = vec![bonus("kwakarticho.piwi", 1, vec![effect("MP", 1)], 0), bonus("bakushana.koalak", 1, vec![effect("AP", 1)], 0)];
        let mut f = Forge::new(cfg, items, vec![], base(200), 3);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.equipped.get("companion"), Some(&1));
        assert!(r.meets_required && r.stats.ap == 8);
        assert_eq!(r.pet_bonus.as_ref().map(|b| b.id.as_str()), Some("bakushana.koalak"));
    }

    #[test]
    fn the_last_pass_takes_the_pet_bonus_that_closes_what_points_cannot() {
        // Before any point is spent +60 Strength gains more than +1 MP, but
        // the points reach 100 Strength alone and nothing else gives the MP.
        let mut cfg = config(vec![cond("mp", 4, 125), cond("strength", 100, 5)], &["companion"]);
        cfg.pet_bonuses = vec![bonus("strength", 1, vec![effect("Strength", 60)], 0), bonus("mp", 1, vec![effect("MP", 1)], 0)];
        let mut f = Forge::new(cfg, vec![pet(1, "Pet", vec![effect("Vitality", 1)])], vec![], base(200), 3);
        run(&mut f, 3);
        f.deepen_runes();
        let r = &run(&mut f, 1)[0];
        assert_eq!(r.pet_bonus.as_ref().map(|b| b.id.as_str()), Some("mp"));
        assert!(r.meets_required, "{}/{}", r.requirements_met, r.requirements_total);
    }

    #[test]
    fn a_pet_goes_without_the_bonus_that_breaks_a_strict_cap() {
        let mut mp = cond("mp", 0, 1);
        mp.max = Some(4);
        mp.absolute = true;
        let mut cfg = config(vec![mp, cond("vitality", 0, 1)], &["companion"]);
        cfg.pet_bonuses = vec![bonus("mp", 2, vec![effect("MP", 2)], 0)];
        let mut f = Forge::new(cfg, vec![pet(1, "Pet", vec![effect("Vitality", 50)])], vec![], base(200), 3);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.equipped.get("companion"), Some(&1));
        assert!(r.pet_bonus.is_none() && r.stats.mp == 3);
    }

    // Its damage gain, x * 100 / 100 - x, rounds to just below 0 at some totals.
    #[test]
    fn a_bonus_that_changes_nothing_is_not_taken_for_harm() {
        for earth in 0..60 {
            let mut cfg = config(vec![cond("vitality", 1, 1)], &["companion"]);
            cfg.damage = damage_order(DamageHit::Expected, "earth", 30.1, 36.7, 7);
            cfg.pet_bonuses = vec![bonus("wisdom", 1, vec![effect("Wisdom", 10)], 0)];
            let f = Forge::new(cfg, vec![pet(1, "Pet", vec![effect("Earth Damage", earth)])], vec![], base(200), 3);
            let mut g = [-1i32; NSLOT];
            g[COMPANION] = 0;
            assert_eq!(f.evaluate(&g).pet, Some(0), "{earth} Earth Damage");
        }
    }

    #[test]
    fn no_pet_bonus_without_a_pet_or_petsmount() {
        let items = vec![pet(2, "Dragoturkey", vec![effect("Vitality", 50)])];
        let mut cfg = config(vec![cond("ap", 8, 100), cond("vitality", 0, 1)], &["companion"]);
        cfg.pet_bonuses = vec![bonus("bakushana.koalak", 1, vec![effect("AP", 1)], 0)];
        let mut f = Forge::new(cfg, items, vec![], base(200), 3);
        let r = &run(&mut f, 3)[0];
        assert!(r.pet_bonus.is_none() && r.stats.ap == 7 && !r.meets_required);
    }

    #[test]
    fn damage_mode_counts_a_pet_bonus_final_damage() {
        // A ranged earth spell: +15% final damage beats +3% ranged damage.
        let items = vec![pet(1, "Petsmount", vec![])];
        let mut cfg = config(vec![], &["companion"]);
        cfg.damage = Some(DamageConfig { hit: DamageHit::Normal, spells: vec![DamageSpell { range: "ranged".into(), normal: vec![DamageLine { element: "earth".into(), base: 20.0, share: 1.0 }], ..Default::default() }] });
        cfg.pet_bonuses = vec![bonus("magicrabe.bwork", 2, vec![effect("% Ranged Damage", 3)], 0), bonus("magicrabe.kanig", 3, vec![], 15)];
        let mut f = Forge::new(cfg, items, vec![], base(200), 3);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.pet_bonus.as_ref().map(|b| (b.id.as_str(), b.value)), Some(("magicrabe.kanig", 3)));
    }

    #[test]
    fn allocates_points_to_close_a_goal_first() {
        let mut hat = item(1, "hat", None, vec![effect("Strength", 50)]);
        hat.level = 190;
        let mut f = Forge::new(config(vec![cond("strength", 150, 1), cond("vitality", 0, 1)], &["hat"]), vec![hat], vec![], base(200), 4);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.allocated.strength, 100);
        assert!(r.meets_required);
        assert_eq!(r.allocated.vitality, 895);
    }

    #[test]
    fn initiative_never_strands_points_in_an_element_that_only_feeds_it() {
        let mut hat = item(1, "hat", None, vec![effect("Vitality", 1)]);
        hat.level = 190;
        // All 995 points in Agility give 398 Agility and 398 Initiative:
        // the Initiative goal is met without a point in Strength or Intelligence.
        let mut f = Forge::new(config(vec![cond("agility", 0, 5), cond("initiative", 350, 1)], &["hat"]), vec![hat], vec![], base(200), 4);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.allocated.agility, 398);
        assert!(r.allocated.strength + r.allocated.intelligence + r.allocated.chance <= 3, "{:?}", r.allocated);
        assert!(target_value(r, "initiative") >= 350);
    }

    #[test]
    fn a_derived_stat_at_its_cap_takes_no_more_points() {
        let mut hat = item(1, "hat", None, vec![effect("Vitality", 1)]);
        hat.level = 190;
        let capped = |stat: &str, goal: i64| StatConfig { stat: stat.into(), goal, weight: 50, max: Some(goal), absolute: false };
        let alloc = |stats: Vec<StatConfig>| {
            let mut f = Forge::new(config(stats, &["hat"]), vec![hat.clone()], vec![], base(200), 4);
            run(&mut f, 3)[0].allocated.clone()
        };
        assert_eq!(alloc(vec![capped("lock", 20), cond("chance", 0, 1)]).agility, 200);
        assert_eq!(alloc(vec![capped("dodge", 15), cond("strength", 0, 1)]).agility, 150);
        assert_eq!(alloc(vec![capped("apReduction", 20), cond("vitality", 0, 1)]).wisdom, 200);
        let a = alloc(vec![capped("initiative", 300), cond("vitality", 0, 1)]);
        assert_eq!(a.strength + a.intelligence + a.chance + a.agility, 300);
    }

    #[test]
    fn spends_points_to_meet_an_items_own_condition() {
        let mut gated = item(1, "hat", None, vec![effect("Vitality", 400)]);
        gated.level = 190;
        gated.conditions = Some(vec![CatalogCondition { stat: "Agility".to_string(), operator: ">".to_string(), value: 150, alternatives: vec![] }]);
        let mut plain = item(2, "hat", None, vec![effect("Vitality", 100)]);
        plain.level = 190;
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat"]), vec![gated, plain], vec![], base(200), 8);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.equipped.get("hat"), Some(&1));
        assert!(r.conditions_ok);
        assert_eq!(r.allocated.agility, 151);
    }

    #[test]
    fn never_offers_a_piece_no_player_can_keep_wearing() {
        for reason in ["unequippable", "temporary"] {
            let mut best = item(1, "hat", None, vec![effect("Vitality", 400)]);
            best.restriction = Some(reason.to_string());
            let mut items = vec![best, item(2, "hat", None, vec![effect("Vitality", 100)])];
            items.iter_mut().for_each(|it| it.level = 190);
            let mut f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat"]), items, vec![], base(200), 8);
            assert_eq!(run(&mut f, 5)[0].equipped.get("hat"), Some(&2));
        }
    }

    #[test]
    fn a_kept_piece_no_player_can_equip_is_not_called_wearable() {
        let ok = |reason: Option<&str>| {
            let mut amulet = item(1, "amulet", None, vec![effect("AP", 4)]);
            amulet.restriction = reason.map(str::to_string);
            let mut b = base(200);
            b.equipped.insert("amulet".to_string(), 1);
            let r = run(&mut Forge::new(config(vec![cond("ap", 11, 1)], &["hat"]), vec![amulet], vec![], b, 1), 1).remove(0);
            (r.stats.ap, r.conditions_ok, r.meets_required)
        };
        assert_eq!(ok(None), (11, true, true));
        assert_eq!(ok(Some("temporary")), (11, true, true));
        assert_eq!(ok(Some("unequippable")), (11, false, false));
    }

    #[test]
    fn a_piece_worn_only_with_its_set_never_joins_another_one() {
        let khardboard = |id, slot| {
            let mut it = item(id, slot, Some(505), vec![effect("Vitality", 400)]);
            it.only_set = Some(505);
            it
        };
        let mut items = vec![khardboard(1, "hat"), khardboard(2, "cape"), item(3, "hat", None, vec![effect("Vitality", 100)]), item(4, "cape", None, vec![effect("Vitality", 500)]), item(5, "dofus", None, vec![effect("Vitality", 50)])];
        items.iter_mut().for_each(|it| it.level = 190);
        let open = ["hat", "cape", "dofus1"];
        let best = |required: Vec<i64>| {
            let mut cfg = config(vec![cond("vitality", 0, 1)], &open);
            cfg.required_items = required;
            let mut f = Forge::new(cfg, items.clone(), vec![], base(200), 8);
            let r = run(&mut f, 5).remove(0);
            let worn: Vec<Option<i64>> = open.iter().map(|s| r.equipped.get(*s).copied()).collect();
            (worn, r.conditions_ok, r.meets_required)
        };
        assert_eq!(best(vec![]), (vec![Some(3), Some(4), Some(5)], true, true));
        assert_eq!(best(vec![1]), (vec![Some(1), Some(2), None], true, true));
        let (worn, conditions_ok, meets_required) = best(vec![1, 4]);
        assert_eq!((worn[0], worn[1], conditions_ok, meets_required), (Some(1), Some(4), false, false));
    }

    #[test]
    fn runes_left_on_an_empty_locked_slot_count_for_nothing() {
        let mut hat = item(1, "hat", None, vec![effect("Vitality", 100)]);
        hat.level = 190;
        let ap = |worn: bool| {
            let mut b = base(200);
            b.runes.insert("hat".to_string(), HashMap::from([("AP".to_string(), 1)]));
            if worn {
                b.equipped.insert("hat".to_string(), 1);
            }
            run(&mut Forge::new(config(vec![cond("ap", 0, 1)], &["cape"]), vec![hat.clone()], vec![], b, 1), 1)[0].stats.ap
        };
        assert_eq!((ap(true), ap(false)), (8, 7));
    }

    #[test]
    fn exo_closes_an_ap_deficit_on_a_ring_only() {
        let mut items = vec![item(1, "ring", None, vec![effect("Strength", 1)]), item(2, "hat", None, vec![effect("AP", 4)])];
        items.iter_mut().for_each(|it| it.level = 190);
        let mut cfg = config(vec![cond("ap", 12, 100)], &["ring1", "hat"]);
        cfg.exo = ExoConfig { ap: true, mp: false, range: false, summons: false, only_on_ring: true, max_count: 1 };
        let mut f = Forge::new(cfg, items, vec![], base(200), 9);
        let r = &run(&mut f, 5)[0];
        assert_eq!(get_stat(&r.stats, "ap"), 12);
        assert_eq!(r.exo.get("ring1").map(|s| s.as_str()), Some("ap"));
        assert!(r.meets_required);
    }

    // AP and MP both one short, one exo allowed: the MP minimum's ley (100)
    // outweighs AP's (1), so the exo goes to MP whatever the line order.
    #[test]
    fn a_single_exo_goes_to_the_minimum_with_the_heavier_ley() {
        let items = || {
            let mut v = vec![item(1, "ring", None, vec![effect("Strength", 1)]), item(2, "hat", None, vec![effect("Vitality", 10)])];
            v.iter_mut().for_each(|it| it.level = 190);
            v
        };
        let mut f = Forge::new(config(vec![cond("vitality", 1, 1)], &["ring1", "hat"]), items(), vec![], base(200), 9);
        let r = &run(&mut f, 3)[0];
        let (ap, mp) = (get_stat(&r.stats, "ap"), get_stat(&r.stats, "mp"));

        let mut cfg = config(vec![cond("ap", ap + 1, 1), cond("mp", mp + 1, 100)], &["ring1", "hat"]);
        cfg.exo = ExoConfig { ap: true, mp: true, range: false, summons: false, only_on_ring: true, max_count: 1 };
        let mut f = Forge::new(cfg, items(), vec![], base(200), 9);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.exo.get("ring1").map(|s| s.as_str()), Some("mp"), "{:?}", r.exo);
        assert_eq!(get_stat(&r.stats, "mp"), mp + 1);
    }

    // AP two short (one exo can't close it), MP one short, same ley: the exo
    // that closes a minimum wins, so one minimum is met instead of none.
    #[test]
    fn a_single_exo_prefers_the_minimum_it_closes() {
        let items = || {
            let mut v = vec![item(1, "ring", None, vec![effect("Strength", 1)]), item(2, "hat", None, vec![effect("Vitality", 10)])];
            v.iter_mut().for_each(|it| it.level = 190);
            v
        };
        let mut f = Forge::new(config(vec![cond("vitality", 1, 1)], &["ring1", "hat"]), items(), vec![], base(200), 9);
        let r = &run(&mut f, 3)[0];
        let (ap, mp) = (get_stat(&r.stats, "ap"), get_stat(&r.stats, "mp"));

        let mut cfg = config(vec![cond("ap", ap + 2, 50), cond("mp", mp + 1, 50)], &["ring1", "hat"]);
        cfg.exo = ExoConfig { ap: true, mp: true, range: false, summons: false, only_on_ring: true, max_count: 1 };
        let mut f = Forge::new(cfg, items(), vec![], base(200), 9);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.exo.get("ring1").map(|s| s.as_str()), Some("mp"), "{:?}", r.exo);
    }

    // A pinned weapon that needs one more MP than the build has, and an AP
    // minimum one short: the MP exo makes the weapon wearable, which the
    // AP minimum can never outweigh.
    #[test]
    fn an_exo_meets_a_worn_items_mp_condition() {
        let items = |cond_mp: Option<i64>| {
            let mut weapon = item(3, "weapon", None, vec![effect("Strength", 50)]);
            if let Some(v) = cond_mp {
                weapon.conditions = Some(vec![CatalogCondition { stat: "MP".to_string(), operator: ">".to_string(), value: v, alternatives: vec![] }]);
            }
            let mut v = vec![item(1, "ring", None, vec![effect("Strength", 1)]), weapon];
            v.iter_mut().for_each(|it| it.level = 190);
            v
        };
        let mut cfg = config(vec![cond("strength", 1, 1)], &["ring1", "weapon"]);
        cfg.required_items = vec![3];
        let mut f = Forge::new(cfg, items(None), vec![], base(200), 9);
        let r = &run(&mut f, 3)[0];
        let (ap, mp) = (get_stat(&r.stats, "ap"), get_stat(&r.stats, "mp"));

        let mut cfg = config(vec![cond("ap", ap + 1, 100)], &["ring1", "weapon"]);
        cfg.required_items = vec![3];
        cfg.exo = ExoConfig { ap: true, mp: true, range: false, summons: false, only_on_ring: true, max_count: 1 };
        let mut f = Forge::new(cfg, items(Some(mp)), vec![], base(200), 9);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.equipped.get("weapon"), Some(&3));
        assert_eq!(r.exo.get("ring1").map(|s| s.as_str()), Some("mp"), "{:?}", r.exo);
        assert!(r.conditions_ok);
    }

    // A pinned hat that needs AP below what +1 AP would give, and an AP
    // minimum one short. The search's line-by-line pick adds the AP exo and
    // unequips the hat; the build handed out has every combination scored in
    // full, so it keeps the hat wearable and skips that exo.
    #[test]
    fn the_build_handed_out_skips_an_exo_that_breaks_a_worn_items_condition() {
        let items = |cond_ap: Option<i64>| {
            let mut hat = item(2, "hat", None, vec![effect("Vitality", 50)]);
            if let Some(v) = cond_ap {
                hat.conditions = Some(vec![CatalogCondition { stat: "AP".to_string(), operator: "<".to_string(), value: v, alternatives: vec![] }]);
            }
            let mut v = vec![item(1, "ring", None, vec![effect("Strength", 1)]), hat];
            v.iter_mut().for_each(|it| it.level = 190);
            v
        };
        let mut cfg = config(vec![cond("vitality", 1, 1)], &["ring1", "hat"]);
        cfg.required_items = vec![2];
        let mut f = Forge::new(cfg, items(None), vec![], base(200), 9);
        let ap = get_stat(&run(&mut f, 3)[0].stats, "ap");

        let mut cfg = config(vec![cond("ap", ap + 1, 1)], &["ring1", "hat"]);
        cfg.required_items = vec![2];
        cfg.exo = ExoConfig { ap: true, mp: true, range: false, summons: false, only_on_ring: true, max_count: 1 };
        let mut f = Forge::new(cfg, items(Some(ap + 1)), vec![], base(200), 9);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.equipped.get("hat"), Some(&2));
        assert!(r.exo.is_empty(), "{:?}", r.exo);
        assert!(r.conditions_ok);
        assert_eq!(get_stat(&r.stats, "ap"), ap);
    }

    #[test]
    fn exo_closes_a_summons_deficit_and_only_when_asked() {
        let items = || {
            let mut v = vec![item(1, "ring", None, vec![effect("Strength", 1)]), item(2, "hat", None, vec![effect("Summons", 1)])];
            v.iter_mut().for_each(|it| it.level = 190);
            v
        };
        let goal = || config(vec![cond("summons", 3, 100)], &["ring1", "hat"]);
        let summons = |r: &BuildResult| get_stat(&r.stats, "summons");

        let mut cfg = goal();
        cfg.exo = ExoConfig { ap: true, mp: true, range: true, summons: true, only_on_ring: true, max_count: 1 };
        let mut f = Forge::new(cfg, items(), vec![], base(200), 9);
        let r = &run(&mut f, 5)[0];
        let without = summons(r) - 1;
        assert_eq!(r.exo.get("ring1").map(|s| s.as_str()), Some("summons"));
        assert!(r.meets_required, "{:?}", r.exo);
        assert!(f.verify(r).is_ok());

        let mut cfg = goal();
        cfg.exo = ExoConfig { ap: true, mp: true, range: true, summons: false, only_on_ring: true, max_count: 1 };
        let mut f = Forge::new(cfg, items(), vec![], base(200), 9);
        let r = &run(&mut f, 5)[0];
        assert!(r.exo.is_empty(), "{:?}", r.exo);
        assert_eq!(summons(r), without);
    }

    #[test]
    fn an_exo_never_doubles_a_line_the_item_already_has() {
        // 2 Range on one item weigh 102, past the 101 limit; 2 AP weigh 200.
        let ring = item(1, "ring", None, vec![effect("Range", 1), effect("AP", 1)]);
        let mut cfg = config(vec![cond("ap", 12, 100), cond("range", 6, 100)], &["ring1"]);
        cfg.exo = ExoConfig { ap: true, mp: false, range: true, summons: false, only_on_ring: true, max_count: 2 };
        let mut f = Forge::new(cfg, vec![ring], vec![], base(1), 9);
        let r = &run(&mut f, 3)[0];
        assert!(r.exo.is_empty(), "{:?}", r.exo);
        assert!(!r.meets_required);
    }

    #[test]
    fn the_exo_moves_to_the_item_without_that_line() {
        // A set ring is worn once, so the Range ring cannot simply be doubled.
        let with_range = item(1, "ring", Some(5), vec![effect("Range", 1)]);
        let bare = item(2, "ring", None, vec![effect("Strength", 1)]);
        let sets = vec![CatalogSet { ankama_id: 5, items: vec![1], bonuses: HashMap::new(), dofus_id: None }];
        let mut cfg = config(vec![cond("range", 2, 100)], &["ring1", "ring2"]);
        cfg.exo = ExoConfig { ap: false, mp: false, range: true, summons: false, only_on_ring: true, max_count: 1 };
        let mut f = Forge::new(cfg, vec![with_range, bare], sets, base(1), 9);
        let r = &run(&mut f, 3)[0];
        let host = r.exo.keys().next().expect("one exo");
        assert_eq!(r.equipped.get(host), Some(&2));
        assert_eq!(get_stat(&r.stats, "range"), 2);
        assert!(r.meets_required);
    }

    #[test]
    fn every_damage_and_resistance_stat_the_ui_offers_is_scored() {
        let cases = [
            ("pushbackDamage", "Pushback Damage"),
            ("pushbackResist", "Pushback Resistance"),
            ("trapDamage", "Trap Damage"),
            ("trapPower", "Power (traps)"),
            ("reflectedDamage", "reflected damage"),
            ("meleeResistPercent", "% Melee Resistance"),
            ("rangedResistPercent", "% Ranged Resistance"),
            ("mpSteal", "Steals MP"),
            ("summons", "Summons"),
        ];
        for (key, effect_name) in cases {
            let mut items = vec![item(1, "hat", None, vec![effect(effect_name, 5)]), item(2, "hat", None, vec![effect("Vitality", 1)])];
            items.iter_mut().for_each(|it| it.level = 190);
            let mut f = Forge::new(config(vec![cond(key, 5, 10)], &["hat"]), items, vec![], base(200), 3);
            let r = &run(&mut f, 3)[0];
            assert!(r.meets_required, "{key} from \"{effect_name}\" was not reached: {} met {}/{} hat {:?}", get_stat(&r.stats, key), r.requirements_met, r.requirements_total, r.equipped.get("hat"));
            assert_eq!(r.equipped.get("hat"), Some(&1), "{key}");
        }
    }

    #[test]
    fn transcendence_rune_rank_follows_the_existing_line() {
        // 10 earth damage weighs 50 (> Ra 21, > Pa 41, <= Tra 61): only the
        // smallest rank fits. A bare item takes the biggest one.
        let mut heavy = item(1, "hat", None, vec![effect("Earth Damage", 10)]);
        let mut bare = item(2, "cape", None, vec![effect("Vitality", 1)]);
        heavy.level = 190;
        bare.level = 190;
        let mut cfg = config(vec![cond("earthDamage", 0, 10)], &["hat", "cape"]);
        cfg.transcendence = true;
        let mut f = Forge::new(cfg, vec![heavy, bare], vec![], base(200), 11);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.runes.get("hat").map(|x| x.value), Some(2));
        assert_eq!(r.runes.get("cape").map(|x| x.value), Some(6));
        assert_eq!(get_stat(&r.stats, "earthDamage"), 18);
    }

    // 3 MP Parry weighs 21, and 21 + the Ra rune's 80 is exactly 101.
    #[test]
    fn a_transcendence_rank_fits_up_to_a_total_density_of_101() {
        let rank = |line: i64| {
            let mut hat = item(1, "hat", None, vec![effect("MP Parry", line)]);
            hat.level = 190;
            let mut cfg = config(vec![cond("mpParry", 0, 1)], &["hat"]);
            cfg.transcendence = true;
            Forge::new(cfg, vec![hat], vec![], base(200), 1).items[0].runes.first().map(|r| r.1)
        };
        assert_eq!([3, 4, 5, 6, 8, 9].map(rank), [Some(6), Some(4), Some(4), Some(2), Some(2), None]);
    }

    #[test]
    fn runes_close_a_resistance_goal_items_cannot() {
        let mut items: Vec<CatalogItem> = ["hat", "cape", "amulet", "belt", "boots"]
            .iter()
            .enumerate()
            .map(|(i, s)| item(i as i64 + 1, s, None, vec![effect("% Fire Resistance", 6)]))
            .collect();
        items.iter_mut().for_each(|it| it.level = 190);
        let mut cfg = config(vec![cond("fireResPercent", 40, 30)], &["hat", "cape", "amulet", "belt", "boots"]);
        cfg.transcendence = true;
        let mut f = Forge::new(cfg, items, vec![], base(200), 12);
        let r = &run(&mut f, 5)[0];
        assert_eq!(get_stat(&r.stats, "fireResPercent"), 40);
        assert!(r.meets_required);
        assert_eq!(r.runes.len(), 5);
    }

    #[test]
    fn respects_item_conditions_with_multiword_stats() {
        let mut gated = item(1, "hat", None, vec![effect("Vitality", 500)]);
        gated.conditions = Some(vec![CatalogCondition { stat: "% Critical".to_string(), operator: ">".to_string(), value: 20, alternatives: vec![] }]);
        let items = vec![gated, item(2, "hat", None, vec![effect("Vitality", 100)])];
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat"]), items, vec![], base(1), 6);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.equipped.get("hat"), Some(&2));
    }

    #[test]
    fn banned_items_never_appear() {
        let items = vec![item(1, "hat", None, vec![effect("Vitality", 500)]), item(2, "hat", None, vec![effect("Vitality", 100)])];
        let mut cfg = config(vec![cond("vitality", 0, 1)], &["hat"]);
        cfg.banned_items = vec![1];
        let mut f = Forge::new(cfg, items, vec![], base(1), 6);
        assert!(run(&mut f, 5).iter().all(|r| r.equipped.get("hat") != Some(&1)));
    }

    // Two pieces equal on everything the order scores: after the final tidy
    // pass the one without maluses on ignored stats is worn, listed first or
    // not, with and without catalog pruning, at the same score.
    #[test]
    fn tidy_prefers_the_piece_without_maluses() {
        for prune in [true, false] {
            let items = vec![
                item(1, "hat", None, vec![effect("Vitality", 100), effect("Lock", -30), effect("Dodge", -30)]),
                item(2, "hat", None, vec![effect("Vitality", 100)]),
                item(3, "cape", None, vec![effect("Vitality", 50), effect("Initiative", -300)]),
            ];
            let mut cfg = config(vec![cond("vitality", 0, 1)], &["hat", "cape"]);
            cfg.prune = prune;
            let mut f = Forge::new(cfg, items, vec![], base(1), 6);
            f.hall.clear();
            f.merge_into_hall(vec![f.make({
                let mut g = f.fixed;
                g[ALL_SLOTS.iter().position(|&s| s == "hat").unwrap()] = 0;
                g[ALL_SLOTS.iter().position(|&s| s == "cape").unwrap()] = 2;
                g
            })]);
            let before = f.best_score();
            f.tidy(1000.0, &ticking());
            let best = &f.results()[0];
            f.verify(best).unwrap();
            assert_eq!(best.equipped.get("hat"), Some(&2), "prune {prune}");
            assert_eq!(best.equipped.get("cape"), Some(&3), "no cleaner cape: kept");
            assert!(f.best_score() >= before);
        }
    }

    #[test]
    fn locked_slot_keeps_its_item_and_runes() {
        let items = vec![item(1, "hat", None, vec![effect("Vitality", 10)]), item(2, "cape", None, vec![effect("Vitality", 20)])];
        let mut b = base(1);
        b.equipped.insert("hat".to_string(), 1);
        let mut runes = HashMap::new();
        runes.insert("Vitality".to_string(), 30);
        b.runes.insert("hat".to_string(), runes);
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1)], &["cape"]), items, vec![], b, 6);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.equipped.get("hat"), Some(&1));
        assert_eq!(get_stat(&r.stats, "vitality"), 60);
        assert!(!r.runes.contains_key("hat"));
    }

    fn passive(id: i64, effects: Vec<ItemEffect>) -> PassiveEffects {
        PassiveEffects { id, effects }
    }

    #[test]
    fn a_counted_passive_can_decide_the_build_and_the_report_includes_it() {
        // Dofus 1: 1 AP on the item. Dofus 2: nothing on the item, 2 AP from its passive.
        let items = vec![item(1, "dofus", None, vec![effect("AP", 1)]), item(2, "dofus", None, vec![effect("Vitality", 1)])];
        let open = ["dofus1"];
        let mut f = Forge::new(config(vec![cond("ap", 0, 10)], &open), items.clone(), vec![], base(1), 3);
        assert_eq!(run(&mut f, 3)[0].equipped.get("dofus1"), Some(&1), "without passives the AP item wins");

        let mut cfg = config(vec![cond("ap", 0, 10)], &open);
        cfg.passive_effects = vec![passive(2, vec![effect("AP", 2)])];
        let mut f = Forge::new(cfg, items, vec![], base(1), 3);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.equipped.get("dofus1"), Some(&2));
        // BASE_AP (6, level < 100) + the passive's 2: the exact recomputation agrees.
        assert_eq!(r.stats.ap, 8);
    }

    // Client 3.8.4.9: "Characters cannot have more than 12 AP with their
    // equipment bonuses, but they can exceed this limit in fights thanks to
    // temporary bonuses" (6 MP and 6 Range say the same).
    #[test]
    fn a_combat_passive_goes_past_the_equipment_caps() {
        let items = vec![lvl(item(1, "cape", None, vec![effect("AP", 7), effect("MP", 5), effect("Range", 8)])), item(2, "dofus", None, vec![effect("Vitality", 1)])];
        let mut cfg = config(vec![cond("ap", 13, 10), cond("mp", 8, 10), cond("range", 9, 10)], &["cape", "dofus1"]);
        cfg.passive_effects = vec![passive(2, vec![effect("AP", 1), effect("MP", 2), effect("Range", 3)])];
        let mut f = Forge::new(cfg, items, vec![], base(200), 1);
        let r = &run(&mut f, 3)[0];
        // 7 base + 7 AP and 3 base + 5 MP are cut to 12 and 6 first.
        assert_eq!((r.stats.ap, r.stats.mp, r.stats.range), (13, 8, 9));
        assert_eq!((r.stats.ap_raw, r.stats.mp_raw, r.stats.range_raw), (15, 10, 11));
        assert!(r.meets_required);
    }

    #[test]
    fn a_passive_penalty_comes_off_the_cap_and_a_lowered_cap_still_cuts_passives() {
        let dofus = item(2, "dofus", None, vec![effect("Vitality", 1)]);
        let ap = |bonus: i64, caps: Option<[i64; 4]>| {
            let mut cape = lvl(item(1, "cape", None, vec![effect("AP", 7)]));
            cape.stat_caps = caps;
            let mut cfg = config(vec![cond("ap", 0, 10)], &["cape", "dofus1"]);
            cfg.passive_effects = vec![passive(2, vec![effect("AP", bonus)])];
            let f = Forge::new(cfg, vec![cape, dofus.clone()], vec![], base(200), 1);
            let mut g = [-1i32; NSLOT];
            g[1] = 0;
            g[DOFUS_FIRST] = 1;
            f.to_result(&g).stats.ap
        };
        assert_eq!(ap(-1, None), 11);
        assert_eq!(ap(2, None), 14);
        assert_eq!(ap(2, Some([7, 6, 6, 6])), 7);
        assert_eq!(ap(2, Some([12, 4, 6, 6])), 14);
    }

    #[test]
    fn a_pet_bonus_goes_past_the_equipment_caps() {
        let items = vec![lvl(item(1, "cape", None, vec![effect("AP", 5)])), pet(2, "Pet", vec![effect("Vitality", 1)])];
        let mut cfg = config(vec![cond("ap", 13, 10), cond("vitality", 0, 1)], &["cape", "companion"]);
        cfg.pet_bonuses = vec![bonus("vit", 1, vec![effect("Vitality", 100)], 0), bonus("ap", 1, vec![effect("AP", 1)], 0)];
        let mut f = Forge::new(cfg, items, vec![], base(200), 1);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.pet_bonus.as_ref().map(|p| p.id.as_str()), Some("ap"));
        assert_eq!(r.stats.ap, 13);
    }

    #[test]
    fn equip_conditions_ignore_combat_passives() {
        let needs = |stat: &str, operator: &str, value: i64| {
            let mut it = lvl(item(1, "hat", None, vec![effect("Wisdom", 10)]));
            it.conditions = Some(vec![CatalogCondition { stat: stat.into(), operator: operator.into(), value, alternatives: vec![] }]);
            it
        };
        let check = |hat: CatalogItem, bonus: ItemEffect, own: Vec<ItemEffect>| {
            let mut cfg = config(vec![cond("wisdom", 0, 1)], &["hat", "dofus1"]);
            cfg.passive_effects = vec![passive(2, vec![bonus])];
            let f = Forge::new(cfg, vec![hat, item(2, "dofus", None, own)], vec![], base(200), 1);
            let mut g = [-1i32; NSLOT];
            g[0] = 0;
            g[DOFUS_FIRST] = 1;
            f.to_result(&g)
        };
        // 11 AP on the sheet, 12 in a fight: "AP < 12" holds.
        let r = check(needs("AP", "<", 12), effect("AP", 1), vec![effect("AP", 4)]);
        assert_eq!((r.stats.ap, r.conditions_ok), (12, true));
        assert!(!check(needs("AP", ">", 11), effect("AP", 1), vec![effect("AP", 4)]).conditions_ok);
        // The points reach the threshold themselves, not counting the +400.
        let r = check(needs("Agility", ">", 150), effect("Agility", 400), vec![effect("AP", 1)]);
        assert!(r.conditions_ok);
        assert_eq!(r.allocated.agility, 151);
    }

    #[test]
    fn an_exo_and_a_passive_reach_past_the_cap_together() {
        let items = vec![lvl(item(1, "ring", None, vec![effect("Vitality", 1)])), lvl(item(2, "cape", None, vec![effect("AP", 4)])), item(3, "dofus", None, vec![effect("Vitality", 1)])];
        let mut cfg = config(vec![cond("ap", 13, 10)], &["ring1", "cape", "dofus1"]);
        cfg.exo = ExoConfig { ap: true, mp: false, range: false, summons: false, only_on_ring: true, max_count: 1 };
        cfg.passive_effects = vec![passive(3, vec![effect("AP", 1)])];
        let mut f = Forge::new(cfg, items, vec![], base(200), 1);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.stats.ap, 13);
        assert_eq!(r.exo.values().collect::<Vec<_>>(), ["ap"]);
    }

    #[test]
    fn pruning_keeps_an_ap_passive_a_bigger_ap_line_would_dominate() {
        let items = vec![lvl(item(1, "cape", None, vec![effect("AP", 5)])), lvl(item(2, "shield", None, vec![effect("AP", 2)])), lvl(item(3, "shield", None, vec![effect("Vitality", 1)]))];
        let mut cfg = config(vec![cond("ap", 13, 10)], &["cape", "shield"]);
        cfg.passive_effects = vec![passive(3, vec![effect("AP", 1)])];
        let mut f = Forge::new(cfg, items, vec![], base(200), 1);
        let r = &run(&mut f, 3)[0];
        assert_eq!((r.stats.ap, r.equipped.get("shield")), (13, Some(&3)));
    }

    #[test]
    fn pruning_keeps_the_gear_line_an_equip_condition_needs() {
        let mut cape = lvl(item(1, "cape", None, vec![effect("Wisdom", 500)]));
        cape.conditions = Some(vec![CatalogCondition { stat: "MP".into(), operator: ">".into(), value: 3, alternatives: vec![] }]);
        let items = vec![cape, lvl(item(2, "shield", None, vec![effect("Wisdom", 5)])), lvl(item(3, "shield", None, vec![effect("MP", 1)]))];
        let mut cfg = config(vec![cond("mp", 4, 10), cond("wisdom", 0, 1)], &["cape", "shield"]);
        cfg.passive_effects = vec![passive(2, vec![effect("MP", 1)])];
        let mut f = Forge::new(cfg, items, vec![], base(200), 1);
        let r = &run(&mut f, 3)[0];
        // The passive MP of shield 2 does not let the cape be worn.
        assert_eq!((r.equipped.get("cape"), r.equipped.get("shield"), r.conditions_ok), (Some(&1), Some(&3), true));
    }

    #[test]
    fn a_passive_never_changes_the_rune_rank_of_its_item() {
        let items = vec![item(1, "hat", None, vec![effect("Strength", 10)])];
        let mut cfg = config(vec![cond("strength", 0, 1)], &["hat"]);
        cfg.transcendence = true;
        let f = Forge::new(cfg.clone(), items.clone(), vec![], base(1), 1);
        let plain = f.items[0].runes.clone();
        cfg.passive_effects = vec![passive(1, vec![effect("Strength", 200)])];
        let f = Forge::new(cfg, items, vec![], base(1), 1);
        assert_eq!(f.items[0].runes, plain);
        assert_eq!(f.items[0].vec[STR], 210);
    }

    #[test]
    fn passive_damage_feeds_every_element_and_resistances_keep_their_cap() {
        let items = vec![item(1, "dofus", None, vec![effect("% Fire Resistance", 45)])];
        let mut cfg = config(vec![cond("fireDamage", 0, 1), cond("fireResPercent", 0, 1)], &["dofus1"]);
        cfg.passive_effects = vec![passive(1, vec![effect("Damage", 7), effect("% Fire Resistance", 20)])];
        let mut f = Forge::new(cfg, items, vec![], base(1), 1);
        let r = &run(&mut f, 2)[0];
        assert_eq!(r.stats.fire_damage, 7);
        assert_eq!(r.stats.fire_res_percent, 50);
    }

    #[test]
    fn required_item_is_in_every_build_even_when_weaker() {
        let items = vec![item(1, "hat", None, vec![effect("Vitality", 10)]), item(2, "hat", None, vec![effect("Vitality", 500)]), item(3, "cape", None, vec![effect("Vitality", 50)])];
        let mut cfg = config(vec![cond("vitality", 0, 1)], &["hat", "cape"]);
        cfg.required_items = vec![1];
        let mut f = Forge::new(cfg, items, vec![], base(1), 7);
        f.temper(2000.0, &ticking());
        let results = run(&mut f, 10);
        assert!(!results.is_empty());
        assert!(results.iter().all(|r| r.equipped.get("hat") == Some(&1)));
        assert_eq!(results[0].equipped.get("cape"), Some(&3));
    }

    #[test]
    fn required_item_above_the_level_limit_is_still_worn() {
        let mut high = item(1, "hat", None, vec![effect("Vitality", 10)]);
        high.level = 200;
        let items = vec![high, item(2, "hat", None, vec![effect("Vitality", 20)])];
        let mut cfg = config(vec![cond("vitality", 0, 1)], &["hat"]);
        cfg.max_level = 50;
        cfg.required_items = vec![1];
        let mut f = Forge::new(cfg, items, vec![], base(50), 3);
        assert!(run(&mut f, 3).iter().all(|r| r.equipped.get("hat") == Some(&1)));
    }

    #[test]
    fn required_item_still_gets_a_forge_rune_unlike_a_locked_one() {
        let items = vec![item(1, "hat", None, vec![effect("Vitality", 10)]), item(2, "hat", None, vec![effect("Vitality", 300)])];
        let mut cfg = config(vec![cond("vitality", 0, 1)], &["hat"]);
        cfg.transcendence = true;
        cfg.required_items = vec![1];
        let mut f = Forge::new(cfg, items, vec![], base(1), 5);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.equipped.get("hat"), Some(&1));
        assert_eq!(r.runes.get("hat").map(|x| x.stat.as_str()), Some("Vitality"));
    }

    #[test]
    fn required_rings_and_dofus_take_interchangeable_slots_and_the_rest_stays_searchable() {
        let mut items = vec![
            item(1, "ring", None, vec![effect("Vitality", 1)]),
            item(2, "ring", None, vec![effect("Vitality", 2)]),
            item(10, "dofus", None, vec![effect("Vitality", 1)]),
        ];
        let mut prysma = item(11, "dofus", None, vec![effect("Vitality", 1)]);
        prysma.item_type = "Prysmaradite".to_string();
        items.push(prysma);
        for id in 20..26 {
            items.push(item(id, "dofus", None, vec![effect("Vitality", 100 + id)]));
        }
        let open = ["ring1", "ring2", "dofus1", "dofus2", "dofus3", "dofus4", "dofus5", "dofus6"];
        let mut cfg = config(vec![cond("vitality", 0, 1)], &open);
        cfg.required_items = vec![1, 2, 10, 11];
        let mut f = Forge::new(cfg, items, vec![], base(1), 9);
        f.temper(3000.0, &ticking());
        let r = &f.results()[0];
        let rings: HashSet<i64> = [r.equipped["ring1"], r.equipped["ring2"]].into_iter().collect();
        assert_eq!(rings, HashSet::from([1, 2]));
        assert_eq!(r.equipped.get("dofus1"), Some(&11), "the Prysmaradite sits in the first Dofus slot");
        let dofus: Vec<i64> = (1..=6).filter_map(|n| r.equipped.get(&format!("dofus{n}")).copied()).collect();
        assert!(dofus.contains(&10));
        // The four free Dofus slots hold the four strongest others.
        assert!([22, 23, 24, 25].iter().all(|id| dofus.contains(id)), "{dofus:?}");
    }

    #[test]
    fn required_item_never_takes_a_locked_slot() {
        let items = vec![item(1, "hat", None, vec![effect("Vitality", 10)]), item(2, "hat", None, vec![effect("Vitality", 20)]), item(3, "cape", None, vec![effect("Vitality", 1)])];
        let mut b = base(1);
        b.equipped.insert("hat".to_string(), 2);
        let mut cfg = config(vec![cond("vitality", 0, 1)], &["cape"]);
        cfg.required_items = vec![1];
        let mut f = Forge::new(cfg, items, vec![], b, 4);
        assert!(run(&mut f, 3).iter().all(|r| r.equipped.get("hat") == Some(&2)));
    }

    #[test]
    fn a_required_set_piece_ranks_its_set_first() {
        let pinned = item(1, "hat", Some(77), vec![effect("Vitality", 1)]);
        let partner = item(2, "cape", Some(77), vec![effect("Vitality", 1)]);
        let loose = item(3, "cape", None, vec![effect("Vitality", 40)]);
        let mut bonuses = HashMap::new();
        bonuses.insert("2".to_string(), vec![effect("Vitality", 500)]);
        let sets = vec![CatalogSet { ankama_id: 77, items: vec![1, 2], bonuses, dofus_id: None }];
        let mut cfg = config(vec![cond("vitality", 0, 1)], &["hat", "cape"]);
        cfg.required_items = vec![1];
        let f = Forge::new(cfg, vec![pinned, partner, loose], sets, base(1), 2);
        assert_eq!(f.set_rank.first(), Some(&0), "the pinned piece's set is worth completing");
        assert_eq!(f.results()[0].equipped.get("cape"), Some(&2));
    }

    #[test]
    fn temper_finds_the_best_single_slot_swaps() {
        let items: Vec<CatalogItem> = (0..60).map(|i| item(i, if i % 2 == 0 { "hat" } else { "cape" }, None, vec![effect("Vitality", i)])).collect();
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat", "cape"]), items, vec![], base(1), 13);
        f.temper(5000.0, &ticking());
        let r = &f.results()[0];
        assert_eq!(r.equipped.get("hat"), Some(&58));
        assert_eq!(r.equipped.get("cape"), Some(&59));
    }

    #[test]
    fn stoking_never_loses_the_best_piece() {
        let items: Vec<CatalogItem> = (0..60).map(|i| item(i, if i % 2 == 0 { "hat" } else { "cape" }, None, vec![effect("Vitality", i)])).collect();
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat", "cape"]), items, vec![], base(1), 21);
        run(&mut f, 10);
        let before = f.best_score();
        f.stoke();
        assert!(f.best_score() >= before);
        f.run_generation();
        assert!(f.best_score() >= before);
        assert!(f.report().evaluations > 0);
    }

    #[test]
    fn tempering_escapes_a_two_slot_trap() {
        // A 2-piece set beats the loose pair only when both pieces are worn,
        // so no single-slot swap from the loose pair reaches it.
        let mut items = vec![
            item(1, "hat", Some(5), vec![effect("Vitality", 10)]),
            item(2, "cape", Some(5), vec![effect("Vitality", 10)]),
            item(3, "hat", None, vec![effect("Vitality", 60)]),
            item(4, "cape", None, vec![effect("Vitality", 60)]),
        ];
        items.iter_mut().for_each(|it| it.level = 1);
        let mut bonuses = HashMap::new();
        bonuses.insert("2".to_string(), vec![effect("Vitality", 500)]);
        let sets = vec![CatalogSet { ankama_id: 5, items: vec![1, 2], bonuses, dofus_id: None }];
        let mut cfg = config(vec![cond("vitality", 0, 1)], &["hat", "cape"]);
        cfg.islands = 1;
        let mut f = Forge::new(cfg, items, sets, base(1), 4);
        let mut g = f.fixed;
        g[0] = 2;
        g[1] = 3;
        f.hall = vec![f.make(g)];
        let tick = std::cell::Cell::new(0.0);
        let now = || {
            tick.set(tick.get() + 1.0);
            tick.get()
        };
        f.temper(5000.0, &now);
        assert_eq!(get_stat(&f.results()[0].stats, "vitality"), 520);
    }

    #[test]
    fn targeted_kick_closes_a_small_gap() {
        // The only fire-resistance hat is weak overall, so value-ranked
        // tempering never tries it; the targeted kick does.
        let mut items: Vec<CatalogItem> = (0..80).map(|i| item(i, "hat", None, vec![effect("Vitality", 100 + i)])).collect();
        items.push(item(500, "hat", None, vec![effect("% Fire Resistance", 5), effect("Vitality", 1)]));
        items.push(item(501, "cape", None, vec![effect("% Fire Resistance", 5)]));
        items.iter_mut().for_each(|it| it.level = 1);
        let mut cfg = config(vec![cond("fireResPercent", 10, 30), cond("vitality", 0, 1)], &["hat", "cape"]);
        cfg.islands = 1;
        let mut f = Forge::new(cfg, items, vec![], base(1), 31);
        assert!(f.short_pools[0].contains(&80), "stat pool merged into short pool");
        let mut g = f.fixed;
        g[0] = 79;
        g[1] = 81;
        f.hall = vec![f.make(g)];
        f.temper(4000.0, &ticking());
        let r = &f.results()[0];
        assert!(r.meets_required);
        assert_eq!(r.equipped.get("hat"), Some(&500));
    }

    #[test]
    #[ignore]
    fn diagnose_user_order() {
        let items: Vec<CatalogItem> = serde_json::from_str(&std::fs::read_to_string("../public/data/en/equipment.json").unwrap()).unwrap();
        let sets: Vec<CatalogSet> = serde_json::from_str(&std::fs::read_to_string("../public/data/en/sets.json").unwrap()).unwrap();
        let set_names: HashMap<i64, String> = serde_json::from_str::<Vec<serde_json::Value>>(&std::fs::read_to_string("../public/data/en/sets.json").unwrap())
            .unwrap()
            .iter()
            .map(|v| (v["ankama_id"].as_i64().unwrap(), v["name"].as_str().unwrap_or("").to_string()))
            .collect();
        let stats = vec![
            StatConfig { stat: "ap".into(), goal: 12, weight: 500, max: Some(12), absolute: false },
            StatConfig { stat: "mp".into(), goal: 6, weight: 500, max: Some(6), absolute: false },
            StatConfig { stat: "range".into(), goal: 6, weight: 250, max: Some(6), absolute: false },
            StatConfig { stat: "maxHp".into(), goal: 5000, weight: 1, max: None, absolute: false },
            StatConfig { stat: "strength".into(), goal: 1350, weight: 5, max: None, absolute: false },
            StatConfig { stat: "earthDamage".into(), goal: 180, weight: 25, max: None, absolute: false },
            StatConfig { stat: "fireResPercent".into(), goal: 40, weight: 30, max: Some(50), absolute: false },
            StatConfig { stat: "earthResPercent".into(), goal: 40, weight: 30, max: Some(50), absolute: false },
            StatConfig { stat: "waterResPercent".into(), goal: 40, weight: 30, max: Some(50), absolute: false },
            StatConfig { stat: "airResPercent".into(), goal: 40, weight: 30, max: Some(50), absolute: false },
            StatConfig { stat: "neutralResPercent".into(), goal: 20, weight: 30, max: Some(50), absolute: false },
        ];
        let mut cfg = config(stats, &ALL_SLOTS);
        cfg.exo = ExoConfig { ap: true, mp: true, range: true, summons: false, only_on_ring: true, max_count: 2 };
        cfg.assume_fully_scrolled = true;
        cfg.islands = 1;
        let f = Forge::new(cfg, items, sets, base(200), 1);
        let pool_sizes: Vec<String> = f.free_slots.iter().map(|&s| format!("{}:{}", ALL_SLOTS[s], f.pools[s].len())).collect();
        println!("pool sizes {}", pool_sizes.join(" "));
        let wanted = ["Erotegg Set", "Count Harebourg Set", "Eternal Gardens Sanctuary Set", "Rhineetle Set"];
        let mut wanted_idx = Vec::new();
        for (rank, &st) in f.set_rank.iter().enumerate() {
            let name = &set_names[&f.set_data[st].ankama_id];
            if wanted.contains(&name.as_str()) {
                println!("set rank {rank}: {name}");
                wanted_idx.push(st);
            }
        }
        println!("ranked sets: {}", f.set_rank.len());
        let alloy = f.alloy(&wanted_idx[..wanted_idx.len().min(3)]);
        println!("alloy of top-3 wanted sets: score {}", alloy.score);
        let polished = f.ascend(alloy, true, f64::INFINITY, &ticking());
        println!("alloy polished (full pools): score {}", polished.score);
        let ids = [34327, 14168, 34329, 14077, 32234, 19983, 14078, 32235, 32236, 33035, 0, 7043, 7115, 7754, 21996, 694, 29136];
        let optimum: HashMap<String, i64> = ALL_SLOTS.iter().zip(ids).filter(|(_, id)| *id != 0).map(|(s, id)| (s.to_string(), id)).collect();
        let (r, _) = f.assess(&optimum);
        println!("optimum score {}", r.unwrap().score);
        let mut g = f.fixed;
        for &s in &f.free_slots {
            if let Some(id) = optimum.get(ALL_SLOTS[s]) {
                g[s] = f.items.iter().position(|it| it.ankama_id == *id).unwrap() as i32;
            }
        }
        let polished_opt = f.ascend(f.make(g), true, f64::INFINITY, &ticking());
        println!("optimum after full polish: score {}", polished_opt.score);
    }

    #[test]
    fn dominated_items_leave_the_pool_but_set_items_stay() {
        let mut items = vec![
            item(1, "hat", None, vec![effect("Vitality", 100), effect("Strength", 50)]),
            item(2, "hat", None, vec![effect("Vitality", 80), effect("Strength", 50)]),
            item(3, "hat", Some(9), vec![effect("Vitality", 10)]),
            item(4, "ring", None, vec![effect("Vitality", 100)]),
            item(5, "ring", None, vec![effect("Vitality", 90)]),
            item(6, "ring", None, vec![effect("Vitality", 80)]),
        ];
        items.iter_mut().for_each(|it| it.level = 1);
        let mut bonuses = HashMap::new();
        bonuses.insert("2".to_string(), vec![effect("Vitality", 1)]);
        let sets = vec![CatalogSet { ankama_id: 9, items: vec![3], bonuses, dofus_id: None }];
        let f = Forge::new(config(vec![cond("vitality", 0, 1), cond("strength", 0, 1)], &["hat", "ring1", "ring2"]), items, sets, base(1), 3);
        let ids = |s: usize| -> Vec<i64> { f.pools[s].iter().map(|&i| f.items[i as usize].ankama_id).collect() };
        assert_eq!(ids(0), vec![1, 3]);
        assert_eq!(ids(RING1), vec![4, 5]);
    }

    #[test]
    fn a_prysmaradite_always_sits_in_the_first_dofus_slot() {
        let mut prysma = item(7, "dofus", None, vec![effect("Vitality", 300)]);
        prysma.item_type = "Prysmaradite".to_string();
        let items = vec![item(1, "dofus", None, vec![effect("Vitality", 200)]), item(2, "dofus", None, vec![effect("Vitality", 100)]), prysma];
        let f = Forge::new(config(vec![cond("vitality", 0, 1)], &["dofus1", "dofus2", "dofus3"]), items, vec![], base(1), 2);
        let mut g = f.fixed;
        g[DOFUS_FIRST] = 0;
        g[DOFUS_FIRST + 1] = 1;
        g[DOFUS_FIRST + 2] = 2;
        let r = f.to_result(&g);
        assert_eq!(r.equipped.get("dofus1"), Some(&7));
        assert_eq!(get_stat(&r.stats, "vitality"), 600);
    }

    #[test]
    fn migrants_carry_over_between_forges() {
        let items: Vec<CatalogItem> = (0..40).map(|i| item(i, if i % 2 == 0 { "hat" } else { "cape" }, None, vec![effect("Vitality", i)])).collect();
        let cfg = || config(vec![cond("vitality", 0, 1)], &["hat", "cape"]);
        let mut a = Forge::new(cfg(), items.clone(), vec![], base(1), 1);
        a.temper(5000.0, &ticking());
        let mut b = Forge::new(cfg(), items, vec![], base(1), 2);
        b.inject(&a.emigrants());
        assert_eq!(b.best_score(), a.best_score());
    }

    #[test]
    fn same_seed_same_search() {
        let items: Vec<CatalogItem> = (0..40).map(|i| item(i, if i % 2 == 0 { "hat" } else { "cape" }, None, vec![effect("Vitality", i * 7 % 23), effect("Wisdom", i * 5 % 17)])).collect();
        let cfg = || config(vec![cond("vitality", 0, 1), cond("wisdom", 0, 3)], &["hat", "cape"]);
        let mut a = Forge::new(cfg(), items.clone(), vec![], base(1), 42);
        let mut b = Forge::new(cfg(), items, vec![], base(1), 42);
        assert_eq!(run(&mut a, 20)[0].equipped, run(&mut b, 20)[0].equipped);
    }

    #[test]
    fn an_item_limit_below_the_level_floor_still_finds_gear() {
        let mut hat = item(1, "hat", None, vec![effect("Vitality", 40)]);
        hat.level = 40;
        let mut cfg = config(vec![cond("vitality", 0, 1)], &["hat"]);
        cfg.max_level = 50;
        let mut f = Forge::new(cfg, vec![hat], vec![], base(200), 3);
        assert_eq!(run(&mut f, 3)[0].equipped.get("hat"), Some(&1));
    }

    #[test]
    fn never_offers_gear_above_the_character_level() {
        let mut hat = item(1, "hat", None, vec![effect("Vitality", 100)]);
        hat.level = 50;
        let hat_slot = ALL_SLOTS.iter().position(|s| *s == "hat").unwrap();
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat"]), vec![hat.clone()], vec![], base(20), 1);
        assert!(f.pools[hat_slot].is_empty());
        assert!(run(&mut f, 3).iter().all(|r| !r.equipped.contains_key("hat")));
        let f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat"]), vec![hat], vec![], base(50), 1);
        assert_eq!(f.pools[hat_slot].len(), 1);
    }

    #[test]
    fn exo_leaves_the_only_rune_host_to_the_rune() {
        // The hat takes a Vitality rune; the cape's Vitality 400 is too heavy
        // for any rank, so the exo belongs on the cape.
        let hat = item(1, "hat", None, vec![effect("Strength", 1)]);
        let cape = item(2, "cape", None, vec![effect("Vitality", 400)]);
        let mut cfg = config(vec![cond("ap", BASE_AP + 1, 100), cond("vitality", 0, 1)], &["hat", "cape"]);
        cfg.transcendence = true;
        cfg.exo = ExoConfig { ap: true, mp: false, range: false, summons: false, only_on_ring: false, max_count: 1 };
        let mut f = Forge::new(cfg, vec![hat, cape], vec![], base(1), 5);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.exo.get("cape").map(|s| s.as_str()), Some("ap"));
        assert_eq!(r.runes.get("hat").map(|x| x.stat.as_str()), Some("Vitality"));
        assert_eq!(get_stat(&r.stats, "ap"), BASE_AP + 1);
        assert_eq!(get_stat(&r.stats, "vitality"), 500);
        assert!(r.meets_required);
    }

    #[test]
    fn a_missed_minimum_without_ley_still_counts_as_unmet() {
        let hat = item(1, "hat", None, vec![effect("Strength", 10), effect("Vitality", 5)]);
        let mut f = Forge::new(config(vec![cond("strength", 100, 0), cond("vitality", 0, 1)], &["hat"]), vec![hat], vec![], base(1), 3);
        let r = &run(&mut f, 3)[0];
        assert_eq!((r.requirements_met, r.requirements_total), (0, 1));
        assert!(!r.meets_required);
    }

    #[test]
    fn a_minimum_with_ley_zero_still_binds() {
        // 500 Vitality missing the Wisdom, against 10 meeting it.
        let items = vec![item(1, "hat", None, vec![effect("Vitality", 500)]), item(2, "hat", None, vec![effect("Vitality", 10), effect("Wisdom", 10)])];
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1), cond("wisdom", 10, 0)], &["hat"]), items, vec![], base(1), 3);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.equipped.get("hat"), Some(&2));
        assert!(r.meets_required);
        assert_eq!(r.score, 10.0, "past it, the minimum earns nothing");
    }

    #[test]
    fn points_cover_a_minimum_with_ley_zero() {
        let hat = item(1, "hat", None, vec![effect("Vitality", 1)]);
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1), cond("wisdom", 30, 0)], &["hat"]), vec![hat], vec![], base(200), 3);
        let r = &run(&mut f, 3)[0];
        assert!(r.stats.wisdom >= 30, "wisdom {}", r.stats.wisdom);
        assert!(r.meets_required);
    }

    #[test]
    fn a_stat_without_a_minimum_has_no_hidden_minimum_of_zero() {
        let items = vec![item(1, "hat", None, vec![effect("Strength", 300), effect("% Fire Resistance", -3)]), item(2, "hat", None, vec![effect("Strength", 40)])];
        let mut f = Forge::new(config(vec![cond("strength", 10, 1), cond("fireResPercent", 0, 30)], &["hat"]), items, vec![], base(1), 3);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.equipped.get("hat"), Some(&1));
        assert!(r.meets_required);
        assert_eq!(r.score, 290.0 - 90.0);
    }

    // The negative stat takes off more than the surplus adds, yet a build
    // meeting the order still comes before one that misses it by a point.
    #[test]
    fn a_build_meeting_the_order_ranks_first_even_below_zero() {
        let items = vec![item(1, "hat", None, vec![effect("Strength", 100), effect("Dodge", -50)]), item(2, "hat", None, vec![effect("Strength", 99)])];
        let mut f = Forge::new(config(vec![cond("strength", 100, 1), cond("dodge", 0, 100)], &["hat"]), items, vec![], base(1), 3);
        let results = run(&mut f, 3);
        assert_eq!((results[0].equipped.get("hat"), results[0].score, results[0].meets_required), (Some(&1), -5000.0, true));
        assert_eq!((results[1].equipped.get("hat"), results[1].score, results[1].meets_required), (Some(&2), -1.0, false));
        assert_eq!(f.best_score(), -5000.0);
    }

    #[test]
    fn runes_leave_room_for_the_exo_they_counted_on() {
        let hat = item(1, "hat", None, vec![effect("Strength", 1)]);
        let cape = item(2, "cape", None, vec![effect("Strength", 1)]);
        let mut cfg = config(vec![cond("ap", BASE_AP + 1, 100), cond("vitality", 0, 1)], &["hat", "cape"]);
        cfg.transcendence = true;
        cfg.exo = ExoConfig { ap: true, mp: false, range: false, summons: false, only_on_ring: false, max_count: 1 };
        let mut f = Forge::new(cfg, vec![hat, cape], vec![], base(1), 5);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.exo.len(), 1);
        assert_eq!(r.runes.len(), 1);
        assert_eq!(get_stat(&r.stats, "ap"), BASE_AP + 1);
        assert!(r.meets_required);
    }

    fn pro(cfg: &mut OptimizerConfig, max: usize, res: i64) {
        cfg.pro_exo_max = max;
        cfg.pro_exo_weight = 6 * res;
    }
    fn exotic(r: &BuildResult) -> Vec<(String, String, i64)> {
        let mut v: Vec<_> = r.runes.iter().filter(|(_, x)| x.exotic).map(|(s, x)| (s.clone(), x.stat.clone(), x.value)).collect();
        v.sort();
        v
    }

    #[test]
    fn pro_exo_closes_a_resistance_goal_no_item_has() {
        let hat = item(1, "hat", None, vec![effect("Strength", 1), effect("Range", 1)]);
        let mut cfg = config(vec![cond("earthResPercent", 5, 30)], &["hat"]);
        pro(&mut cfg, 1, 5);
        let mut f = Forge::new(cfg, vec![hat], vec![], base(1), 3);
        let r = &run(&mut f, 3)[0];
        assert_eq!(exotic(r), vec![("hat".to_string(), "% Earth Resistance".to_string(), 5)]);
        assert_eq!(get_stat(&r.stats, "earthResPercent"), 5);
        assert!(r.meets_required);
    }

    #[test]
    fn pro_exo_is_off_unless_asked() {
        let hat = item(1, "hat", None, vec![effect("Strength", 1), effect("Range", 1)]);
        let mut f = Forge::new(config(vec![cond("earthResPercent", 5, 30)], &["hat"]), vec![hat], vec![], base(1), 3);
        let r = &run(&mut f, 3)[0];
        assert!(r.runes.is_empty());
        assert!(!r.meets_required);
    }

    #[test]
    fn pro_exos_stay_within_the_build_limit_and_the_cap() {
        let items: Vec<CatalogItem> = ["hat", "cape", "amulet", "belt", "boots"].iter().enumerate().map(|(i, s)| item(i as i64 + 1, s, None, vec![effect("Strength", 1), effect("Range", 1)])).collect();
        let mut cfg = config(vec![cond("earthResPercent", 50, 30)], &["hat", "cape", "amulet", "belt", "boots"]);
        pro(&mut cfg, 2, 3);
        let mut f = Forge::new(cfg, items, vec![], base(1), 4);
        let r = &run(&mut f, 3)[0];
        let ex = exotic(r);
        assert_eq!(ex.len(), 2);
        assert!(ex.iter().all(|(_, stat, v)| stat == "% Earth Resistance" && *v == 3));
        assert_eq!(get_stat(&r.stats, "earthResPercent"), 6);
    }

    #[test]
    fn pro_exo_takes_the_smallest_value_that_reaches_the_cap() {
        let hat = item(1, "hat", None, vec![effect("Strength", 1), effect("Range", 1)]);
        let mut cfg = config(vec![StatConfig { stat: "earthResPercent".into(), goal: 3, weight: 30, max: Some(3), absolute: false }], &["hat"]);
        pro(&mut cfg, 1, 5);
        let mut f = Forge::new(cfg, vec![hat], vec![], base(1), 5);
        let r = &run(&mut f, 3)[0];
        assert_eq!(exotic(r), vec![("hat".to_string(), "% Earth Resistance".to_string(), 3)]);
    }

    #[test]
    fn pro_damage_exo_follows_the_weight_budget() {
        // % spell damage weighs 15: a budget of 5% resistance (30) buys 2%,
        // one of 2% resistance (12) buys none.
        for (res, want) in [(5, Some(2)), (4, Some(1)), (2, None)] {
            let hat = item(1, "hat", None, vec![effect("Strength", 1), effect("Range", 1)]);
            let mut cfg = config(vec![cond("spellDamagePercent", 0, 75)], &["hat"]);
            pro(&mut cfg, 1, res);
            let mut f = Forge::new(cfg, vec![hat], vec![], base(1), 6);
            let r = &run(&mut f, 3)[0];
            assert_eq!(r.runes.get("hat").map(|x| x.value), want, "budget {res}");
        }
    }

    #[test]
    fn pro_exo_only_goes_on_an_item_with_a_heavy_line() {
        // The cape has no AP, MP, Range or Summons line: no pro exo there,
        // and the hat keeps its Range next to the exo.
        let bare = item(1, "cape", None, vec![effect("Strength", 1)]);
        let heavy = item(2, "hat", None, vec![effect("Strength", 1), effect("Range", 1)]);
        let mut cfg = config(vec![cond("earthResPercent", 10, 30)], &["cape", "hat"]);
        pro(&mut cfg, 2, 5);
        let mut f = Forge::new(cfg, vec![bare, heavy], vec![], base(1), 8);
        let r = &run(&mut f, 3)[0];
        assert_eq!(exotic(r), vec![("hat".to_string(), "% Earth Resistance".to_string(), 5)]);
        assert_eq!(get_stat(&r.stats, "range"), 1);
    }

    #[test]
    fn pro_exo_only_uses_the_lines_allowed() {
        let hat = item(1, "hat", None, vec![effect("Strength", 1), effect("Range", 1)]);
        let mut cfg = config(vec![cond("earthResPercent", 5, 30), cond("spellDamagePercent", 0, 75)], &["hat"]);
        pro(&mut cfg, 1, 5);
        cfg.pro_exo_lines = vec!["spellDamagePercent".into()];
        let mut f = Forge::new(cfg, vec![hat], vec![], base(1), 8);
        let r = &run(&mut f, 3)[0];
        assert_eq!(exotic(r), vec![("hat".to_string(), "% Spell Damage".to_string(), 2)]);
    }

    #[test]
    fn pro_exo_stops_at_the_cap_the_player_set() {
        let hat = item(1, "hat", None, vec![effect("Strength", 1), effect("Range", 1)]);
        let mut cfg = config(vec![cond("earthResPercent", 0, 30)], &["hat"]);
        pro(&mut cfg, 1, 5);
        cfg.pro_exo_caps.insert("earthResPercent".into(), 3);
        let mut f = Forge::new(cfg, vec![hat], vec![], base(1), 8);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.runes.get("hat").map(|x| x.value), Some(3));
    }

    #[test]
    fn pro_exo_weight_reaches_the_101_limit_but_never_past_it() {
        let hat = item(1, "hat", None, vec![effect("Strength", 1), effect("Range", 1)]);
        let mut cfg = config(vec![cond("earthResPercent", 0, 30)], &["hat"]);
        pro(&mut cfg, 1, 5);
        cfg.pro_exo_weight = 500;
        let mut f = Forge::new(cfg, vec![hat], vec![], base(1), 8);
        let r = &run(&mut f, 3)[0];
        assert_eq!(r.runes.get("hat").map(|x| x.value), Some(16));
    }

    // The hat already has 13% Earth Resistance: +5% would weigh (13+5)*6 =
    // 108, past the 101 limit, but +3% weighs 96. The line used to be dropped
    // whole; now the hat takes the biggest value that fits.
    #[test]
    fn pro_exo_takes_a_smaller_value_when_the_full_one_passes_the_101_limit() {
        let hat = item(1, "hat", None, vec![effect("Range", 1), effect("% Earth Resistance", 13)]);
        let mut cfg = config(vec![cond("earthResPercent", 20, 30)], &["hat"]);
        pro(&mut cfg, 1, 5);
        let mut f = Forge::new(cfg, vec![hat], vec![], base(1), 8);
        let r = &run(&mut f, 3)[0];
        assert_eq!(exotic(r), vec![("hat".to_string(), "% Earth Resistance".to_string(), 3)]);
    }

    #[test]
    fn pro_exo_leaves_the_rune_host_to_its_rune() {
        // The hat takes a Vitality rune; the cape's Vitality 400 is too heavy
        // for any rank, so the pro exo goes on the cape.
        let hat = item(1, "hat", None, vec![effect("Strength", 1), effect("Range", 1)]);
        let cape = item(2, "cape", None, vec![effect("Vitality", 400), effect("Summons", 1)]);
        let mut cfg = config(vec![cond("earthResPercent", 5, 30), cond("vitality", 0, 1)], &["hat", "cape"]);
        cfg.transcendence = true;
        pro(&mut cfg, 1, 5);
        let mut f = Forge::new(cfg, vec![hat, cape], vec![], base(1), 7);
        let r = &run(&mut f, 3)[0];
        assert_eq!(exotic(r), vec![("cape".to_string(), "% Earth Resistance".to_string(), 5)]);
        assert_eq!(r.runes.get("hat").map(|x| (x.stat.as_str(), x.exotic)), Some(("Vitality", false)));
        assert!(r.meets_required);
    }

    // Dofus 3.8: hard caps (AP/MP/Range/Summons) and primordial sets, mirroring
    // src/engine/__tests__/dracoforgeGate.test.ts's already-validated real-game
    // assertions (same set/Dofus ankama ids) at this crate's own layer.

    #[test]
    fn effect_caps_takes_the_lowest_across_sources_and_ignores_a_negative_value() {
        assert_eq!(effect_caps(&[effect("AP Max.", 8), effect("AP Max.", 7), effect("MP Max.", 4)]), [7, 4, 6, 6]);
        assert_eq!(effect_caps(&[effect("AP Max.", -7)]), [12, 6, 6, 6]);
    }

    #[test]
    fn an_item_stat_cap_limits_the_final_value_but_keeps_the_raw_total() {
        let mut cape = item(1, "cape", None, vec![effect("AP", 5), effect("MP", 4)]);
        cape.stat_caps = Some([7, 4, 6, 6]);
        let f = Forge::new(config(vec![cond("ap", 0, 1)], &["cape"]), vec![cape], vec![], base(200), 1);
        let mut g = [-1i32; NSLOT];
        g[1] = 0;
        let r = f.to_result(&g);
        assert_eq!(r.stats.ap_raw, 12);
        assert_eq!(r.stats.ap, 7);
        assert_eq!(r.stats.mp_raw, 7);
        assert_eq!(r.stats.mp, 4);
        assert!(!r.stats.unknown_stats.contains_key("AP Max."));
    }

    #[test]
    fn an_item_cap_is_read_from_its_effects_when_the_host_sends_none() {
        let cape = item(1, "cape", None, vec![effect("AP", 5), effect("AP Max.", 8)]);
        let f = Forge::new(config(vec![cond("ap", 0, 1)], &["cape"]), vec![cape], vec![], base(200), 1);
        let mut g = [-1i32; NSLOT];
        g[1] = 0;
        assert_eq!(f.to_result(&g).stats.ap, 8);
    }

    #[test]
    fn pruning_keeps_an_uncapped_item_a_capped_one_beats_on_paper() {
        let capped = item(1, "cape", None, vec![effect("Strength", 50), effect("MP", 1), effect("MP Max.", 3)]);
        let free = item(2, "cape", None, vec![effect("Strength", 40), effect("MP", 1)]);
        let worse = item(3, "cape", None, vec![effect("Strength", 30), effect("MP", 1)]);
        let mut cfg = config(vec![cond("strength", 0, 1), cond("mp", 4, 500)], &["cape"]);
        cfg.prune = true;
        let f = Forge::new(cfg, vec![capped, free, worse], vec![], base(1), 1);
        assert_eq!(f.pools[1], vec![0, 1], "the plain item stays, and pruning still drops what it beats");
    }

    // Worn with its set, a primordial Dofus gives nothing of its own: it is no
    // sixth better Dofus, so the weakest one still has a use.
    #[test]
    fn pruning_does_not_count_a_primordial_dofus_as_a_better_one() {
        let kept = |dofus_id: Option<i64>| {
            let mut items: Vec<CatalogItem> = (1..=6).map(|id| item(id, "dofus", None, vec![effect("Strength", 50)])).collect();
            items.push(item(7, "dofus", None, vec![effect("Strength", 40)]));
            let mut cfg = config(vec![cond("strength", 0, 1)], &["dofus1", "dofus2", "dofus3", "dofus4", "dofus5", "dofus6"]);
            cfg.prune = true;
            let sets = vec![CatalogSet { ankama_id: 1122, items: vec![], bonuses: HashMap::new(), dofus_id }];
            Forge::new(cfg, items, sets, base(200), 1).pools[DOFUS_FIRST].contains(&6)
        };
        assert!(kept(Some(1)));
        assert!(!kept(None));
    }

    #[test]
    fn a_kept_converted_ring_is_not_offered_to_the_other_ring_slot() {
        let ring = item(1, "ring", None, vec![effect("Strength", 40)]);
        let mut copy = item(2, "ring", None, vec![effect("Intelligence", 90)]);
        copy.identity_id = Some(1);
        copy.forge_locked = true;
        let mut cfg = config(vec![cond("strength", 0, 1), cond("intelligence", 0, 1)], &["ring1", "ring2"]);
        cfg.locked_slots.push("ring1".into());
        let mut b = base(1);
        b.equipped.insert("ring1".into(), 2);
        let f = Forge::new(cfg, vec![ring, copy], vec![], b, 1);
        assert_eq!(f.fixed[RING1], 1);
        assert_eq!(f.pools[RING2], vec![0]);
    }

    #[test]
    fn set_tier_caps_apply_only_the_active_tier() {
        let pieces = [
            item(1, "hat", Some(9), vec![effect("MP", 3), effect("Range", 5)]),
            item(2, "cape", Some(9), vec![]),
            item(3, "amulet", Some(9), vec![]),
        ];
        let mut bonuses = HashMap::new();
        bonuses.insert("2".to_string(), vec![effect("MP Max.", 4)]);
        bonuses.insert("3".to_string(), vec![effect("MP Max.", 2), effect("Range Max.", 2)]);
        let sets = vec![CatalogSet { ankama_id: 9, items: vec![1, 2, 3], bonuses, dofus_id: None }];
        let f = Forge::new(config(vec![cond("mp", 0, 1)], &["hat", "cape", "amulet"]), pieces.to_vec(), sets, base(200), 1);
        let mut g = [-1i32; NSLOT];
        g[0] = 0;
        g[1] = 1;
        assert_eq!(f.to_result(&g).stats.mp, 4);
        g[2] = 2;
        let r3 = f.to_result(&g);
        assert_eq!(r3.stats.mp, 2);
        assert_eq!(r3.stats.range, 2);
    }

    #[test]
    fn primordial_set_grants_its_dofus_passive_once_either_way_and_never_doubles_its_native_stat() {
        // Real set 1122 / Dofus 739 (src/engine/primordial.ts's PRIMORDIAL_DOFUS).
        // The Dofus's combat passive (here Wisdom) is the same bonus whether it
        // comes from the item itself (physically worn) or the set's grant
        // (2pc, Dofus left off) — it must total once, never zero, never twice.
        let pieces = [
            item(1, "hat", Some(1122), vec![]),
            item(2, "cape", Some(1122), vec![]),
            item(3, "amulet", Some(1122), vec![]),
        ];
        let dofus = item(739, "dofus", None, vec![effect("% Critical", 10)]);
        let mut bonuses = HashMap::new();
        bonuses.insert("2".to_string(), vec![effect("% Critical", 10)]);
        bonuses.insert("3".to_string(), vec![effect("% Critical", 10)]);
        let sets = vec![CatalogSet { ankama_id: 1122, items: vec![1, 2, 3], bonuses, dofus_id: Some(739) }];
        let mut cfg = config(vec![cond("critChance", 0, 1)], &["hat", "cape", "amulet", "dofus1"]);
        cfg.passive_effects = vec![PassiveEffects { id: 739, effects: vec![effect("Wisdom", 5)] }];
        let f = Forge::new(cfg, vec![pieces[0].clone(), pieces[1].clone(), pieces[2].clone(), dofus], sets, base(200), 1);

        let mut g = [-1i32; NSLOT];
        g[0] = 0;
        g[1] = 1;
        let without_dofus = f.to_result(&g);
        assert_eq!(get_stat(&without_dofus.stats, "critChance"), 10);
        assert_eq!(get_stat(&without_dofus.stats, "wisdom"), 5, "the granted passive applies for free while the Dofus itself is unworn");

        g[DOFUS_FIRST] = 3;
        let with_dofus = f.to_result(&g);
        assert_eq!(get_stat(&with_dofus.stats, "critChance"), 10, "wearing the Dofus too must not double its native stat");
        assert_eq!(get_stat(&with_dofus.stats, "wisdom"), 5, "the same passive, this time from the Dofus item itself, not doubled by the set's grant");
    }

    #[test]
    fn physically_equipping_the_primordial_dofus_never_double_counts_its_native_stat_even_with_a_three_piece_tier() {
        // Real set 1121 / Dofus 7754. Its own three-piece tier carries both the
        // native AP (shared with the two-piece tier) and one extra AP.
        let pieces = [
            item(1, "hat", Some(1121), vec![]),
            item(2, "cape", Some(1121), vec![]),
            item(3, "amulet", Some(1121), vec![]),
        ];
        let dofus = item(7754, "dofus", None, vec![effect("AP", 1)]);
        let mut bonuses = HashMap::new();
        bonuses.insert("2".to_string(), vec![effect("AP", 1)]);
        bonuses.insert("3".to_string(), vec![effect("AP", 2)]);
        let sets = vec![CatalogSet { ankama_id: 1121, items: vec![1, 2, 3], bonuses, dofus_id: Some(7754) }];
        let f = Forge::new(config(vec![cond("ap", 0, 1)], &["hat", "cape", "amulet", "dofus1"]), vec![pieces[0].clone(), pieces[1].clone(), pieces[2].clone(), dofus], sets, base(200), 1);

        let mut g = [-1i32; NSLOT];
        g[0] = 0;
        g[1] = 1;
        g[DOFUS_FIRST] = 3;
        let with_dofus = f.to_result(&g);

        g[2] = 2;
        let three = f.to_result(&g);
        assert_eq!(three.stats.ap_raw, with_dofus.stats.ap_raw + 1, "the three-piece tier's own extra AP is the only gain once the native AP is deduped");
    }

    // Dofus 3.8 Dracorunas: identity_id-based equality/dedup and the forged
    // item overrides (forge_runes/forge_pro_runes/forge_locked). Mirrors the
    // beta optimizer crate's own, already-validated logic.

    #[test]
    fn obtainable_bans_every_forged_variant_of_an_unobtainable_base_item() {
        let mut forged = item(99999, "hat", None, vec![]);
        forged.identity_id = Some(6894);
        assert!(!obtainable(&forged));
    }

    #[test]
    fn forge_locked_item_takes_no_transcendence_rune_or_exo() {
        let mut hat = item(1, "hat", None, vec![effect("Strength", 1)]);
        hat.forge_locked = true;
        let mut cfg = config(vec![cond("strength", 0, 1)], &["hat"]);
        cfg.transcendence = true;
        let f = Forge::new(cfg, vec![hat], vec![], base(1), 1);
        assert!(f.items[0].runes.is_empty(), "the conservative Dracorunas lock blocks the generic transcendence table too");
        assert_eq!(f.items[0].exo_free, 0);
    }

    #[test]
    fn a_piece_the_game_does_not_magesmith_takes_no_rune_or_exo() {
        let mut fixed = item(1, "ring", None, vec![effect("Strength", 60)]);
        fixed.enhanceable = Some(false);
        fixed.level = 190;
        let mut host = item(2, "ring", None, vec![effect("Strength", 50)]);
        host.level = 190;
        let mut cfg = config(vec![cond("ap", 8, 1000), cond("strength", 0, 1)], &["ring1"]);
        cfg.transcendence = true;
        cfg.pro_exo_max = 1;
        cfg.exo = ExoConfig { ap: true, mp: false, range: false, summons: false, only_on_ring: true, max_count: 1 };
        let mut f = Forge::new(cfg.clone(), vec![fixed.clone(), host], vec![], base(200), 1);
        assert!(f.items[0].runes.is_empty() && f.items[0].exo_free == 0 && !f.items[0].pro_host);
        let r = &run(&mut f, 3)[0];
        assert_eq!((r.equipped.get("ring1"), r.exo.len(), r.stats.ap), (Some(&2), 1, 8));
        let r = &run(&mut Forge::new(cfg, vec![fixed], vec![], base(200), 1), 3)[0];
        assert!(r.exo.is_empty() && r.runes.is_empty());
    }

    #[test]
    fn forge_runes_override_replaces_the_generic_transcendence_table() {
        let mut hat = item(1, "hat", None, vec![effect("Strength", 1)]);
        hat.forge_runes = Some(vec![CatalogRune { stat: "Agility".to_string(), value: 20 }]);
        let mut cfg = config(vec![cond("strength", 0, 1), cond("agility", 0, 1)], &["hat"]);
        cfg.transcendence = true;
        let f = Forge::new(cfg, vec![hat], vec![], base(1), 1);
        assert_eq!(f.items[0].runes, vec![(AGI, 20)]);
    }

    // An Ebony Dracorune turns an elemental damage rune into general Damage. A
    // rune without a name is dropped on load, and its points with it.
    #[test]
    fn a_general_damage_rune_keeps_its_name() {
        let mut hat = item(1, "hat", None, vec![effect("Damage", 7)]);
        hat.level = 190;
        hat.forge_runes = Some(vec![CatalogRune { stat: "Damage".to_string(), value: 4 }]);
        let mut cfg = config(vec![cond("damage", 11, 1)], &["hat"]);
        cfg.transcendence = true;
        let mut f = Forge::new(cfg, vec![hat], vec![], base(200), 1);
        let r = &run(&mut f, 5)[0];
        let rune = r.runes.get("hat").expect("a rune");
        assert_eq!((rune.stat.as_str(), rune.value), ("Damage", 4));
        assert_eq!(r.stats.damage, 11, "the reported stats carry the rune the goal counted");
        assert!(r.meets_required);
    }

    // General Damage reaches every element, whatever adds it: an item, a rune
    // on an Ebony piece or a pet's legendary bonus.
    #[test]
    fn a_general_damage_rune_counts_toward_elemental_goals() {
        let mut hat = item(1, "hat", None, vec![effect("Damage", 7)]);
        hat.level = 190;
        hat.forge_runes = Some(vec![CatalogRune { stat: "Damage".to_string(), value: 4 }, CatalogRune { stat: "Strength".to_string(), value: 1 }]);
        let mut cfg = config(vec![cond("earthDamage", 11, 10), cond("fireDamage", 0, 10), cond("strength", 0, 1)], &["hat"]);
        cfg.transcendence = true;
        let mut f = Forge::new(cfg, vec![hat], vec![], base(200), 1);
        f.deepen_runes();
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.runes.get("hat").map(|x| (x.stat.as_str(), x.value)), Some(("Damage", 4)));
        assert_eq!((r.stats.earth_damage, r.stats.fire_damage), (11, 11));
        assert!(r.meets_required);
    }

    #[test]
    fn damage_mode_values_a_general_damage_rune() {
        let mut hat = lvl(item(1, "hat", None, vec![effect("Damage", 7)]));
        hat.forge_runes = Some(vec![CatalogRune { stat: "Damage".to_string(), value: 4 }]);
        // No minimum reads the rune: the spells alone make it worth placing.
        let mut cfg = config(vec![cond("ap", 6, 1)], &["hat"]);
        cfg.transcendence = true;
        cfg.damage = damage_order(DamageHit::Normal, "earth", 30.0, 36.0, 10);
        let mut f = Forge::new(cfg, vec![hat], vec![], base(200), 1);
        let r = &run(&mut f, 5)[0];
        assert_eq!(r.runes.get("hat").map(|x| x.value), Some(4), "{:?}", r.runes);
    }

    #[test]
    fn a_pet_bonus_with_general_damage_reaches_the_elements() {
        let mut cfg = config(vec![cond("earthDamage", 12, 10)], &["companion"]);
        cfg.pet_bonuses = vec![bonus("damage", 1, vec![effect("Damage", 12)], 0)];
        let mut f = Forge::new(cfg, vec![pet(1, "Pet", vec![effect("Vitality", 1)])], vec![], base(200), 1);
        let r = &run(&mut f, 5)[0];
        assert!(r.meets_required, "{:?}", r.pet_bonus);
        assert_eq!(r.stats.earth_damage, 12);
    }

    #[test]
    fn every_rune_the_engine_can_place_has_the_name_of_its_stat() {
        let placed = TRANSCENDENCE.iter().chain(MORE_TRANSCENDENCE.iter()).map(|(stat, _)| *stat).chain(PRO_LINES);
        for stat in placed.chain(["damage"]) {
            let i = FIELDS.iter().position(|f| *f == stat).unwrap();
            let name = rune_stat_name(i);
            assert_eq!(dense(&raw_effects_block(&[effect(name, 1)], false))[i], 1, "{stat} is reported as '{name}'");
        }
    }

    #[test]
    fn forge_pro_runes_offers_its_fixed_menu_even_when_the_generic_table_has_none() {
        let mut hat = item(1, "hat", None, vec![effect("Range", 1)]);
        hat.forge_pro_runes = Some(vec![CatalogRune { stat: "% Fire Resistance".to_string(), value: 3 }]);
        let mut cfg = config(vec![cond("fireResPercent", 0, 1)], &["hat"]);
        cfg.pro_exo_max = 1;
        // Restricts the generic budget-bought table to a line nothing matches,
        // so only the item's own fixed forge_pro_runes menu can still offer.
        cfg.pro_exo_lines = vec!["Nonexistent Stat".to_string()];
        let f = Forge::new(cfg, vec![hat], vec![], base(1), 1);
        let mut g = [-1i32; NSLOT];
        g[0] = 0;
        let r = f.to_result(&g);
        assert_eq!(r.runes.get("hat").map(|x| (x.stat.as_str(), x.value, x.exotic)), Some(("% Fire Resistance", 3, true)));
    }

    #[test]
    fn two_forged_ring_variants_of_the_same_base_ring_never_both_count_for_its_set() {
        let ring_a = item(1, "ring", Some(5), vec![]);
        let mut ring_b = item(2, "ring", Some(5), vec![]);
        ring_b.identity_id = Some(1);
        let mut bonuses = HashMap::new();
        bonuses.insert("2".to_string(), vec![effect("Vitality", 1000)]);
        let sets = vec![CatalogSet { ankama_id: 5, items: vec![1, 2], bonuses, dofus_id: None }];
        let f = Forge::new(config(vec![cond("vitality", 0, 1)], &["ring1", "ring2"]), vec![ring_a, ring_b], sets, base(1), 1);
        let mut g = [-1i32; NSLOT];
        g[RING1] = 0;
        g[RING2] = 1;
        assert!(!f.valid(&g), "two different forged copies of the same ring are still the same ring");
    }

    #[test]
    fn required_identity_lets_the_search_pick_the_best_forged_variant_of_a_required_item() {
        let base_item = item(1, "hat", None, vec![effect("Strength", 50)]);
        let mut variant = item(2, "hat", None, vec![effect("Strength", 200)]);
        variant.identity_id = Some(1);
        let mut cfg = config(vec![cond("strength", 0, 1)], &["hat"]);
        cfg.required_items = vec![1];
        let mut f = Forge::new(cfg, vec![base_item, variant], vec![], base(1), 9);
        let results = run(&mut f, 10);
        assert!(
            results.iter().all(|r| r.equipped.get("hat") == Some(&2)),
            "requiring the base item's ankama_id should still let the Forge pick its stronger forged variant"
        );
    }

    #[test]
    fn the_search_picks_the_strongest_forged_variant_of_a_free_set_item_automatically() {
        let base_item = item(1, "hat", Some(9), vec![effect("Vitality", 10)]);
        let mut strong_variant = item(2, "hat", Some(9), vec![effect("Vitality", 500)]);
        strong_variant.identity_id = Some(1);
        let cape = item(3, "cape", Some(9), vec![effect("Vitality", 10)]);
        let mut bonuses = HashMap::new();
        bonuses.insert("2".to_string(), vec![effect("Vitality", 1000)]);
        let sets = vec![CatalogSet { ankama_id: 9, items: vec![1, 2, 3], bonuses, dofus_id: None }];
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat", "cape"]), vec![base_item, strong_variant, cape], sets, base(1), 11);
        let best = &run(&mut f, 30)[0];
        assert_eq!(best.equipped.get("hat"), Some(&2), "the stronger forged variant should win the slot on its own merit, not just when required");
    }

    // ── Equip conditions ────────────────────────────────────────────────

    fn asks(mut it: CatalogItem, conds: &[(&str, &str, i64)]) -> CatalogItem {
        it.conditions = Some(conds.iter().map(|(stat, op, value)| CatalogCondition { stat: stat.to_string(), operator: op.to_string(), value: *value, alternatives: vec![] }).collect());
        it
    }

    // Trophies' "Set bonus < 2" counts sets, not pieces: one whole set is
    // fine, a second active set is not.
    #[test]
    fn a_trophy_takes_one_active_set_of_any_size_but_not_two() {
        let set = |id: i64, items: Vec<i64>| {
            let bonuses = HashMap::from([("2".to_string(), vec![effect("Vitality", 50)])]);
            CatalogSet { ankama_id: id, items, bonuses, dofus_id: None }
        };
        let items = vec![
            item(1, "hat", Some(9), vec![]),
            item(2, "cape", Some(9), vec![]),
            item(3, "boots", Some(9), vec![]),
            item(4, "amulet", Some(8), vec![]),
            item(5, "belt", Some(8), vec![]),
            asks(item(6, "dofus", None, vec![effect("Vitality", 100)]), &[("Set bonus", "<", 2)]),
        ];
        let f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat", "cape", "boots", "amulet", "belt", "dofus1"]), items, vec![set(9, vec![1, 2, 3]), set(8, vec![4, 5])], base(1), 1);
        let ok = |worn: &[(&str, i64)]| f.assess(&worn.iter().map(|(s, id)| (s.to_string(), *id)).collect()).0.unwrap().conditions_ok;
        let one = [("dofus1", 6), ("hat", 1), ("cape", 2), ("boots", 3)];
        assert!(ok(&one), "one set of three pieces");
        assert!(ok(&[&one[..], &[("amulet", 4)]].concat()), "a lone piece of a second set has no bonus");
        assert!(!ok(&[&one[..], &[("amulet", 4), ("belt", 5)]].concat()), "two active sets");
    }

    fn one_of(mut it: CatalogItem, options: &[(&str, &str, i64)]) -> CatalogItem {
        let mut read = asks(it.clone(), options).conditions.unwrap();
        let mut first = read.remove(0);
        first.alternatives = read;
        it.conditions.get_or_insert_default().push(first);
        it
    }

    // "AP < 12 or MP < 6": 12/5 and 11/6 are legal, 12/6 is not.
    #[test]
    fn an_or_condition_holds_through_any_alternative() {
        let hat = one_of(item(1, "hat", None, vec![effect("Vitality", 100)]), &[("AP", "<", 12), ("MP", "<", 6)]);
        let items = vec![hat, item(2, "amulet", None, vec![effect("AP", 5)]), item(3, "boots", None, vec![effect("MP", 3)]), item(4, "boots", None, vec![effect("MP", 2)]), item(5, "amulet", None, vec![effect("AP", 4)])];
        let f = Forge::new(config(vec![cond("vitality", 0, 1)], &["hat", "amulet", "boots"]), items, vec![], base(200), 1);
        let ok = |amulet: i64, boots: i64| {
            let r = f.assess(&HashMap::from([("hat".to_string(), 1), ("amulet".to_string(), amulet), ("boots".to_string(), boots)])).0.unwrap();
            (r.stats.ap, r.stats.mp, r.conditions_ok)
        };
        assert_eq!(ok(2, 4), (12, 5, true));
        assert_eq!(ok(5, 3), (11, 6, true));
        assert_eq!(ok(2, 3), (12, 6, false));
    }

    // "Strength > 299 and (Intelligence, Chance or Agility > 299)" on an
    // Intelligence order: the points go to Intelligence and Strength only.
    #[test]
    fn points_go_to_one_alternative_the_one_the_order_wants() {
        let mut sceptre = one_of(asks(item(1, "weapon", None, vec![effect("Strength", 200), effect("Intelligence", 60)]), &[("Strength", ">", 299)]), &[("Chance", ">", 299), ("Intelligence", ">", 299), ("Agility", ">", 299)]);
        sceptre.level = 190;
        let mut f = Forge::new(config(vec![cond("intelligence", 0, 5)], &["weapon"]), vec![sceptre], vec![], base(200), 1);
        let r = &run(&mut f, 3)[0];
        assert!(r.conditions_ok);
        assert_eq!((r.equipped.get("weapon"), r.allocated.strength), (Some(&1), 100));
        assert_eq!((r.allocated.chance, r.allocated.agility), (0, 0));
        assert!(r.stats.intelligence > 299);
    }

    // Nothing in the order wants any of them: the cheapest one is covered.
    #[test]
    fn points_cover_the_closest_alternative() {
        let mut bow = one_of(item(1, "weapon", None, vec![effect("Vitality", 200), effect("Agility", 150)]), &[("Intelligence", ">", 199), ("Agility", ">", 199)]);
        bow.level = 190;
        let mut f = Forge::new(config(vec![cond("vitality", 0, 1)], &["weapon"]), vec![bow], vec![], base(200), 1);
        let r = &run(&mut f, 3)[0];
        assert!(r.conditions_ok);
        assert_eq!((r.allocated.intelligence, r.allocated.agility), (0, 50));
    }

    // An older catalog has no alternatives, and an unknown one is left out.
    #[test]
    fn points_reach_an_alternative_without_counting_passives() {
        let mut bow = one_of(item(1, "weapon", None, vec![effect("Vitality", 200), effect("Agility", 150)]), &[("Intelligence", ">", 199), ("Agility", ">", 199)]);
        bow.level = 190;
        let mut cfg = config(vec![cond("vitality", 0, 1)], &["weapon", "dofus1"]);
        cfg.passive_effects = vec![passive(2, vec![effect("Agility", 400)])];
        let f = Forge::new(cfg, vec![bow, item(2, "dofus", None, vec![effect("AP", 1)])], vec![], base(200), 1);
        let r = f.assess(&HashMap::from([("weapon".to_string(), 1), ("dofus1".to_string(), 2)])).0.unwrap();
        assert!(r.conditions_ok);
        assert_eq!((r.allocated.intelligence, r.allocated.agility), (0, 50));
    }

    #[test]
    fn conditions_read_with_and_without_alternatives() {
        let old: CatalogCondition = serde_json::from_str(r#"{"stat":"AP","operator":"<","value":12}"#).unwrap();
        assert!(old.alternatives.is_empty());
        let new: CatalogCondition = serde_json::from_str(r#"{"stat":"AP","operator":"<","value":12,"or":[{"stat":"MP","operator":"<","value":6}]}"#).unwrap();
        assert_eq!(new.alternatives[0].stat, "MP");
        let hat = one_of(item(1, "hat", None, vec![effect("AP", 5)]), &[("Kamas", ">", 5), ("AP", "<", 12)]);
        let f = Forge::new(config(vec![cond("ap", 0, 1)], &["hat"]), vec![hat], vec![], base(200), 1);
        assert!(!f.assess(&HashMap::from([("hat".to_string(), 1)])).0.unwrap().conditions_ok);
    }
}
