// Wire types for the optimizer boundary — mirrors src/data/loaders.ts's
// AppItem/AppCondition/AppSet and src/features/optimizer/types.ts exactly.
// Deserialize-only where the JS side only ever sends them (catalog data,
// config, build base); Serialize-only for BuildResult, the only thing sent
// back to JS. Unused catalog fields (image_url, description, ability, ap_cost,
// ...) are simply omitted — serde ignores unknown JSON fields
// by default, so the full catalog JSON still deserializes fine.

use crate::types::{AllocatedCharacteristics, ItemEffect, ScrolledCharacteristics, StatBlock};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Deserialize)]
pub struct CatalogCondition {
    pub stat: String,
    pub operator: String,
    pub value: i64,
    /// Other ways to meet this condition: any one of them is enough.
    #[serde(default, rename = "or")]
    pub alternatives: Vec<CatalogCondition>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CatalogItem {
    pub ankama_id: i64,
    pub name: String,
    pub level: i64,
    #[serde(rename = "type")]
    pub item_type: String,
    pub slot: String,
    pub effects: Vec<ItemEffect>,
    #[serde(default)]
    pub conditions: Option<Vec<CatalogCondition>>,
    pub set_id: Option<i64>,
    /// Dofus 3.8 Dracorunas: the base item id a forged variant still shares
    /// its identity with (equality, uniqueness and lock checks use this
    /// instead of `ankama_id` once set). `None` pre-gate, same as today.
    #[serde(default)]
    pub identity_id: Option<i64>,
    /// Transcendence runes this exact variant can still take after forging
    /// (overrides the engine's own rune table for the item).
    #[serde(default)]
    pub forge_runes: Option<Vec<CatalogRune>>,
    /// Pro forgemagie exo lines this exact variant can still take.
    #[serde(default)]
    pub forge_pro_runes: Option<Vec<CatalogRune>>,
    /// A forged variant whose Dracorunas conversion blocked any further
    /// forgemagie (the conservative lock in dracorunes.ts's `dracoruneIssue`).
    #[serde(default)]
    pub forge_locked: bool,
    /// Dofus 3.8 hard caps this item enforces: [ap, mp, range, summons].
    #[serde(default)]
    pub stat_caps: Option<[i64; 4]>,
    /// Why a player cannot wear it, or not for good ("unequippable",
    /// "temporary"). Such an item is never offered.
    #[serde(default)]
    pub restriction: Option<String>,
    /// The only set whose pieces may be worn together with this one.
    #[serde(default)]
    pub only_set: Option<i64>,
    /// `Some(false)`: the game takes no magesmithy on this piece of gear.
    #[serde(default)]
    pub enhanceable: Option<bool>,
    /// A weapon's own critical chance (%); 0 or absent: its hits never crit.
    #[serde(default)]
    pub crit_chance: Option<i64>,
    /// A weapon's critical bonus: added to the roll of each of its lines on a critical hit.
    #[serde(default)]
    pub crit_bonus: Option<i64>,
    /// A weapon's maximum range: 1 is a melee weapon, more a ranged one.
    #[serde(default)]
    pub max_range: Option<i64>,
}

/// One transcendence rune or pro exo line a forged item variant still carries.
#[derive(Debug, Clone, Deserialize)]
pub struct CatalogRune {
    pub stat: String,
    pub value: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CatalogSet {
    pub ankama_id: i64,
    pub items: Vec<i64>,
    pub bonuses: HashMap<String, Vec<ItemEffect>>,
    /// Dofus 3.8 primordial sets: the Dofus item id this set grants once two
    /// distinct pieces are worn (src/engine/primordial.ts's PRIMORDIAL_DOFUS).
    #[serde(default)]
    pub dofus_id: Option<i64>,
}

/// One Forge requirement: reach `goal` (deficits cost `weight` per missing
/// unit), keep earning `weight` per unit above it up to `max`. A soft max
/// just stops counting past it; an `absolute` max rejects any build that
/// exceeds it.
#[derive(Debug, Clone, Deserialize)]
pub struct StatConfig {
    pub stat: String,
    pub goal: i64,
    pub weight: i64,
    #[serde(default)]
    pub max: Option<i64>,
    #[serde(default)]
    pub absolute: bool,
}

/// Exo forgemagie the Forge may add on its own (one +1 AP/MP/Range per
/// item, only where it closes a goal deficit).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExoConfig {
    pub ap: bool,
    pub mp: bool,
    pub range: bool,
    /// Older orders (and builds of the app) never send it: off.
    #[serde(default)]
    pub summons: bool,
    pub only_on_ring: bool,
    pub max_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OptimizerConfig {
    pub stats: Vec<StatConfig>,
    pub exo: ExoConfig,
    pub max_level: i64,
    /// Wire format is an array of slot-id strings (the worker spreads the JS
    /// `Set<SlotId>` into `[...lockedSlots]` before postMessage), not a set.
    pub locked_slots: Vec<String>,
    pub assume_fully_scrolled: bool,
    #[serde(default)]
    pub banned_items: Vec<i64>,
    #[serde(default)]
    pub banned_types: Vec<String>,
    /// Items every build must wear (Ankama ids). Each one takes a slot it
    /// fits that is not locked; the Forge searches the other slots around
    /// it and may still forgemagie it.
    #[serde(default)]
    pub required_items: Vec<i64>,
    /// Combat passives to count, already resolved by the page for the chosen
    /// assumption: each item's total passive bonus as plain effects. Added to
    /// the item's own stats once, so evaluating a build costs the same.
    #[serde(default)]
    pub passive_effects: Vec<PassiveEffects>,
    /// Let the Forge add official transcendence runes to the items it picks.
    #[serde(default = "default_true")]
    pub transcendence: bool,
    /// Islands this Forge runs (a run splits its islands across Workers).
    #[serde(default = "default_islands")]
    pub islands: usize,
    /// Drop candidates another item of the same slot beats on every scored stat.
    #[serde(default = "default_true")]
    pub prune: bool,
    /// Pro forgemagie: how many items per build may take one exotic % res
    /// or % damage line (0 = off). Never on an item that already carries a
    /// transcendence rune or an AP/MP/range exo.
    #[serde(default)]
    pub pro_exo_max: usize,
    /// A pro exo's weight (6 to 101): 30 buys 5% resistance (weight 6 per
    /// point) or 2% damage (weight 15).
    #[serde(default = "default_pro_weight")]
    pub pro_exo_weight: i64,
    /// Stat keys a pro exo may add; empty allows every pro line.
    #[serde(default)]
    pub pro_exo_lines: Vec<String>,
    /// Highest value a pro exo may reach on a stat key (e.g. 3% resistance
    /// although the weight buys 5); a stat left out takes what the weight buys.
    #[serde(default)]
    pub pro_exo_caps: HashMap<String, i64>,
    /// Damage mode: once every minimum is met, a build scores the average
    /// damage of these spells instead of the weighted surplus of its stats.
    #[serde(default)]
    pub damage: Option<DamageConfig>,
    /// Pet legendary bonuses to try: any build wearing a Pet or Petsmount in
    /// the mount slot takes whichever of these scores best for it.
    #[serde(default)]
    pub pet_bonuses: Vec<PetBonusConfig>,
}

/// One pet legendary bonus at one setting, as plain effects.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PetBonusConfig {
    pub id: String,
    pub value: i64,
    #[serde(default)]
    pub effects: Vec<ItemEffect>,
    /// % final damage (Kanig, Boowolf): multiplies the damage of damage mode.
    #[serde(default)]
    pub final_damage: i64,
}

/// The pet legendary bonus a build takes.
#[derive(Debug, Clone, Serialize)]
pub struct PetBonusChoice {
    pub id: String,
    pub value: i64,
}

/// Which hit damage mode maximizes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum DamageHit {
    Normal,
    Crit,
    /// Normal and critical hits mixed by the build's chance to crit.
    Expected,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DamageConfig {
    pub hit: DamageHit,
    pub spells: Vec<DamageSpell>,
}

#[derive(Debug, Clone, Copy, Deserialize)]
pub struct ElementResistance {
    pub fixed: i64,
    pub percent: i64,
}

/// One spell at the character's grade, reduced to its instant damage lines,
/// or a hit with the weapon of the build being scored. Every field past
/// `crit` is optional: left out, the entry scores as it always did.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DamageSpell {
    /// Share of the average (e.g. casts per turn).
    #[serde(default = "default_spell_weight")]
    pub weight: f64,
    /// Base critical chance (%); 0: the spell never crits.
    #[serde(default)]
    pub crit_chance: i64,
    /// "melee", "ranged" or "" (neither % applies).
    #[serde(default)]
    pub range: String,
    pub normal: Vec<DamageLine>,
    /// Critical lines; empty for a spell that cannot crit.
    #[serde(default)]
    pub crit: Vec<DamageLine>,
    /// A weapon hit: the lines, critical chance, critical bonus and range
    /// come from the weapon the candidate build wears (bare hands when it
    /// wears none), and % Weapon Damage applies instead of % Spell Damage.
    /// `normal`, `crit`, `crit_chance` and `range` are ignored.
    #[serde(default)]
    pub weapon: bool,
    /// Added to the base roll of every line of this entry (a spell whose
    /// damage grows with each cast).
    #[serde(default)]
    pub flat: f64,
    /// Power this entry alone gets (Weapon Skill's on weapon hits, a buff
    /// cast earlier in the turn).
    #[serde(default)]
    pub power: i64,
    /// The element a weapon's best-element line hits with; such a line is
    /// left out without it.
    #[serde(default)]
    pub best_element: Option<String>,
    #[serde(default)]
    pub resistances: HashMap<String, ElementResistance>,
}

impl DamageSpell {
    pub fn resistance(&self, element: &str) -> Option<ElementResistance> {
        self.resistances.get(element).copied().filter(|r| r.fixed != 0 || r.percent != 0)
    }
}

impl Default for DamageSpell {
    fn default() -> Self {
        DamageSpell { weight: default_spell_weight(), crit_chance: 0, range: String::new(), normal: vec![], crit: vec![], weapon: false, flat: 0.0, power: 0, best_element: None, resistances: HashMap::new() }
    }
}

/// One damage line: its element and average base roll.
#[derive(Debug, Clone, Deserialize)]
pub struct DamageLine {
    pub element: String,
    pub base: f64,
    /// Odds of a random outcome (Topkaj: one of three values); 1 for a line that always hits.
    #[serde(default = "default_share")]
    pub share: f64,
}

fn default_spell_weight() -> f64 {
    1.0
}

fn default_share() -> f64 {
    1.0
}

fn default_pro_weight() -> i64 {
    30
}

fn default_true() -> bool {
    true
}

fn default_islands() -> usize {
    8
}

/// The passive bonus one item brings while worn.
#[derive(Debug, Clone, Deserialize)]
pub struct PassiveEffects {
    pub id: i64,
    pub effects: Vec<ItemEffect>,
}

/// A transcendence rune, or a pro exo line, the Forge chose for one item.
#[derive(Debug, Clone, Serialize)]
pub struct RuneChoice {
    pub stat: String,
    pub value: i64,
    /// A pro forgemagie exo line rather than a transcendence rune.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub exotic: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OptimizerBuildBase {
    pub level: i64,
    pub allocated: AllocatedCharacteristics,
    pub scrolled: ScrolledCharacteristics,
    /// `Partial<Record<SlotId, number>>` on the wire — a plain object keyed
    /// by slot id string.
    pub equipped: HashMap<String, i64>,
    /// `Partial<Record<SlotId, RuneMap>>` — slot -> stat name -> flat bonus.
    #[serde(default)]
    pub runes: HashMap<String, HashMap<String, i64>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildResult {
    pub equipped: HashMap<String, i64>,
    pub stats: StatBlock,
    pub score: f64,
    pub meets_required: bool,
    pub conditions_ok: bool,
    pub allocated: AllocatedCharacteristics,
    pub scrolled: ScrolledCharacteristics,
    /// slot -> "ap" | "mp" | "range" | "summons": exo runes the Forge chose to add.
    pub exo: HashMap<String, String>,
    /// slot -> transcendence rune the Forge chose for that item.
    pub runes: HashMap<String, RuneChoice>,
    pub requirements_met: usize,
    pub requirements_total: usize,
    /// The pet legendary bonus the worn Pet or Petsmount takes, if any.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pet_bonus: Option<PetBonusChoice>,
}
