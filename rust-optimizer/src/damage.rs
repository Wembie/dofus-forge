// Damage mode: the average damage of a set of spells, read straight from a
// build's dense stats with the game's formula
//
//   (base × (100 + characteristic + power) / 100 + fixed damage)
//     × (100 + % melee or ranged) / 100 × (100 + % spell) / 100
//
// (fixed damage takes Critical Damage on a critical hit). Lines that scale
// the same way (element, melee/ranged, base critical chance, % spell or %
// weapon, the entry's own power) are summed once at construction, so
// scoring a build is one pass over a handful of groups however many spells
// the order holds. Rolls are averaged and nothing is floored: the search
// needs a smooth measure, the sheet shows exact hits. For a resisted element the wire supplies both
// endpoints and we score each after rounding: a fixed resistance can block
// a low roll while a high roll still lands.
//
// A weapon hit takes its lines from the weapon of the build being scored:
// the groups of every weapon of the catalog are built up front, and the
// Forge names the worn one (set_weapon) before it scores a build. A weapon
// hit reads % Weapon Damage instead of % Spell Damage, adds the weapon's
// critical bonus to the roll of its critical lines, and crits only when the
// weapon can (its own critical chance above 0). A weapon's element transform
// is a setting of the player's sheet, not of the weapon: it is not applied.

use std::cell::Cell;
use std::collections::HashMap;

use crate::forge::{Vec60, FIELDS, NF};
use crate::optimizer_types::{CatalogItem, DamageConfig, DamageHit, DamageSpell, ElementResistance};
use crate::stat_map::weapon_attack_ids;

// Element → its elemental Damage stat and the characteristic scaling it.
const ELEMENTS: [(&str, &str, &str); 5] = [
    ("neutral", "neutralDamage", "strength"),
    ("earth", "earthDamage", "strength"),
    ("fire", "fireDamage", "intelligence"),
    ("water", "waterDamage", "chance"),
    ("air", "airDamage", "agility"),
];
// Characteristic totals come in Vitality, Wisdom, Strength, Intelligence,
// Chance, Agility order.
const CHARS: [&str; 6] = ["vitality", "wisdom", "strength", "intelligence", "chance", "agility"];

// Push back, attract and advance: attack lines that deal no damage.
const MOVE_IDS: [i64; 3] = [225, 255, 258];

fn field(name: &str) -> usize {
    FIELDS.iter().position(|f| *f == name).unwrap_or_else(|| panic!("unknown stat {name}"))
}

// The element a weapon attack line hits with ("best": the player's best),
// by its stat name, as weaponDamageRows (src/features/spells/weaponRows.ts)
// reads it. Passive elemental Damage lines ("Earth Damage") are no hit.
fn attack_element(stat: &str) -> Option<&'static str> {
    Some(match stat {
        "Neutral damage" | "Neutral steal" => "neutral",
        "Earth damage" | "Earth steal" => "earth",
        "Fire damage" | "Fire steal" => "fire",
        "Water damage" | "Water steal" => "water",
        "Air damage" | "Air steal" => "air",
        "best-element damage" | "best-element steal" => "best",
        _ => return None,
    })
}

/// A weapon's attack as damage mode reads it: its damage (and steal) lines,
/// critical chance and bonus, and range.
#[derive(Clone, Debug, PartialEq)]
pub struct WeaponAttack {
    lines: Vec<(&'static str, i64, i64)>, // (element, minimum roll, maximum roll)
    crit_chance: i64,
    crit_bonus: f64,
    range: &'static str, // "melee", "ranged" or ""
    level: i64,
}

impl WeaponAttack {
    /// Bare hands, as the game's Punch: 6-7 neutral, +3 on a critical, 5% base.
    pub fn fist() -> WeaponAttack {
        WeaponAttack { lines: vec![("neutral", 6, 7)], crit_chance: 5, crit_bonus: 3.0, range: "melee", level: 0 }
    }

    /// The attack of a weapon-slot item; None for any other item.
    pub fn of(item: &CatalogItem) -> Option<WeaponAttack> {
        if item.slot != "weapon" {
            return None;
        }
        let ids = weapon_attack_ids();
        // Same selection as weaponAttackEffects + isDamageLine: an attack id
        // (no movement) when the line has one, else a plain element hit name.
        let lines = item
            .effects
            .iter()
            .filter(|e| match e.effect_id {
                Some(id) => ids.contains(&id) && !MOVE_IDS.contains(&id),
                None => attack_element(&e.stat).is_some_and(|el| el != "best"),
            })
            .filter_map(|e| {
                let top = if e.max > 0 { e.max } else { e.min };
                attack_element(&e.stat).map(|el| (el, e.min, top))
            })
            .collect();
        let max_range = item.max_range.unwrap_or(0);
        Some(WeaponAttack {
            lines,
            crit_chance: item.crit_chance.unwrap_or(0),
            crit_bonus: item.crit_bonus.unwrap_or(0) as f64,
            range: if max_range == 0 { "" } else if max_range <= 1 { "melee" } else { "ranged" },
            level: item.level,
        })
    }

    fn key(&self) -> (Vec<(&'static str, i64, i64)>, i64, u64, &'static str) {
        (self.lines.clone(), self.crit_chance, self.crit_bonus.to_bits(), self.range)
    }
}

#[derive(Clone, Debug)]
struct Group {
    fixed: usize,         // elemental Damage stat (generic Damage already folded in)
    ch: usize,            // characteristic, as an index into the six totals
    ch_field: usize,      // the same characteristic as a dense stat
    range: Option<usize>, // % Melee or % Ranged Damage
    kind: usize,          // % Spell Damage, or % Weapon Damage for a weapon hit
    bonus: i64,           // Power only these lines get
    base_crit: i64,       // the spell's own critical chance; 0: it never crits
    resisted: Option<(f64, ElementResistance)>, // single unweighted endpoint and its target
    norm_base: f64,       // Σ weight × average roll
    norm_lines: f64,      // Σ weight × lines: each takes the fixed damage once
    crit_base: f64,
    crit_lines: f64,
}

// Adds one weighted line to the group that scales like it (a new group when
// none does). Lines of an element the damage does not know are dropped.
#[allow(clippy::too_many_arguments)]
fn add_line(groups: &mut Vec<Group>, elem: &str, range: Option<usize>, base_crit: i64, kind: usize, bonus: i64, crit: bool, w: f64, roll: f64, resistance: Option<ElementResistance>) {
    let Some(&(_, fixed, ch)) = ELEMENTS.iter().find(|(e, _, _)| *e == elem) else { return };
    let Some(ch) = CHARS.iter().position(|c| *c == ch) else { return };
    let fixed = field(fixed);
    let k = match groups.iter().position(|g| resistance.is_none() && g.resisted.is_none() && g.fixed == fixed && g.ch == ch && g.range == range && g.base_crit == base_crit && g.kind == kind && g.bonus == bonus) {
        Some(k) => k,
        None => {
            groups.push(Group { fixed, ch, ch_field: field(CHARS[ch]), range, kind, bonus, base_crit, resisted: resistance.map(|r| (roll, r)), norm_base: 0.0, norm_lines: 0.0, crit_base: 0.0, crit_lines: 0.0 });
            groups.len() - 1
        }
    };
    let g = &mut groups[k];
    if crit {
        g.crit_base += w * roll;
        g.crit_lines += w;
    } else {
        g.norm_base += w * roll;
        g.norm_lines += w;
    }
}

fn range_field(range: &str) -> Option<usize> {
    match range {
        "melee" => Some(field("meleeDamagePercent")),
        "ranged" => Some(field("rangedDamagePercent")),
        _ => None,
    }
}

/// One group of lines as product_form() hands it out: the same fields the
/// damage reads, `base_crit` 0 when it never crits in this hit mode.
#[derive(Clone, Debug)]
pub(crate) struct LinearGroup {
    pub ch_field: usize,
    pub fixed: usize,
    pub bonus: i64,
    pub base_crit: i64,
    pub norm_base: f64,
    pub norm_lines: f64,
    pub crit_base: f64,
    pub crit_lines: f64,
}

#[derive(Clone, Debug)]
pub(crate) struct ProductForm {
    pub hit: DamageHit,
    pub range: Option<usize>,
    pub kind: usize,
    pub power: usize,
    pub best: usize,
    pub damage: usize,
    pub crit_chance: usize,
    pub crit_damage: usize,
    pub groups: Vec<LinearGroup>,
}

// A weapon hit of the order, normalized weight included.
struct WeaponEntry<'a> {
    w: f64,
    spell: &'a DamageSpell,
    best: Option<&'static str>,
}

pub struct DamageModel {
    hit: DamageHit,
    groups: Vec<Group>,
    // [weapon] -> the groups its hits add; weapon 0 is bare hands. Only
    // bare hands (and no group at all) when the order has no weapon hit.
    weapons: Vec<Vec<Group>>,
    weapon_level: Vec<i64>,
    // [catalog item] -> its weapon (0 for anything but a weapon); empty
    // without a catalog or a weapon hit.
    weapon_of: Vec<u32>,
    // The weapon of the build being scored.
    current: Cell<u32>,
    weapon_hits: bool,
    has_resistances: bool,
    power: usize,
    best: usize,
    spell_pct: usize,
    crit_chance: usize,
    crit_damage: usize,
    damage: usize,
    /// Bit per dense stat the damage reads (generic Damage included, as it
    /// reaches every element), whichever weapon the build wears.
    pub mask: u64,
}

impl DamageModel {
    /// None when no spell has a damage line left. Weapon hits, if any, are
    /// made bare-handed: with_weapons() reads the catalog's weapons.
    pub fn new(config: &DamageConfig) -> Option<DamageModel> {
        DamageModel::build(config, Vec::new())
    }

    /// The model with the weapons of `catalog` (indexed like it) for the
    /// order's weapon hits.
    pub fn with_weapons(config: &DamageConfig, catalog: &[CatalogItem]) -> Option<DamageModel> {
        let uses = config.spells.iter().any(|s| s.weapon && s.weight > 0.0);
        DamageModel::build(config, if uses { catalog.iter().map(WeaponAttack::of).collect() } else { Vec::new() })
    }

    fn build(config: &DamageConfig, attacks: Vec<Option<WeaponAttack>>) -> Option<DamageModel> {
        let counted = |s: &&DamageSpell| s.weight > 0.0 && (s.weapon || !s.normal.is_empty());
        let total: f64 = config.spells.iter().filter(counted).map(|s| s.weight).sum();
        if total <= 0.0 {
            return None;
        }
        let spell_pct = field("spellDamagePercent");
        let weapon_pct = field("weaponDamagePercent");
        let mut groups: Vec<Group> = Vec::new();
        let mut entries: Vec<WeaponEntry> = Vec::new();
        for s in config.spells.iter().filter(counted) {
            let w = s.weight / total;
            if s.weapon {
                let best = s.best_element.as_deref().and_then(|b| ELEMENTS.iter().find(|(e, _, _)| *e == b)).map(|(e, _, _)| *e);
                entries.push(WeaponEntry { w, spell: s, best });
                continue;
            }
            let range = range_field(&s.range);
            let crits = s.crit_chance > 0 && !s.crit.is_empty();
            let base_crit = if crits { s.crit_chance } else { 0 };
            for l in s.normal.iter().filter(|l| l.base > 0.0 && l.share > 0.0) {
                add_line(&mut groups, &l.element, range, base_crit, spell_pct, s.power, false, w * l.share, l.base + s.flat, s.resistance(&l.element));
            }
            for l in s.crit.iter().filter(|l| crits && l.base > 0.0 && l.share > 0.0) {
                add_line(&mut groups, &l.element, range, base_crit, spell_pct, s.power, true, w * l.share, l.base + s.flat, s.resistance(&l.element));
            }
        }
        groups.retain(|g| g.norm_lines > 0.0 || g.crit_lines > 0.0);
        if groups.is_empty() && entries.is_empty() {
            return None;
        }

        // Every distinct weapon attack once: a weapon's Dracorune copies hit alike.
        let mut distinct = vec![WeaponAttack::fist()];
        let mut weapon_of = Vec::new();
        if !entries.is_empty() {
            let mut seen: HashMap<_, u32> = HashMap::new();
            weapon_of = attacks
                .into_iter()
                .map(|a| match a {
                    None => 0,
                    Some(a) => match seen.get(&a.key()) {
                        Some(&k) => {
                            let d = &mut distinct[k as usize];
                            d.level = d.level.min(a.level);
                            k
                        }
                        None => {
                            let k = distinct.len() as u32;
                            seen.insert(a.key(), k);
                            distinct.push(a);
                            k
                        }
                    },
                })
                .collect();
        }
        let weapons: Vec<Vec<Group>> = if entries.is_empty() {
            vec![Vec::new()]
        } else {
            distinct
                .iter()
                .map(|a| {
                    let mut out = Vec::new();
                    let range = range_field(a.range);
                    let base_crit = a.crit_chance.max(0);
                    for e in &entries {
                        for &(el, min, max) in &a.lines {
                            let Some(elem) = (if el == "best" { e.best } else { Some(el) }) else { continue };
                            let res = e.spell.resistance(elem);
                            let mut add_roll = |roll: f64, weight: f64| {
                                let base = roll + e.spell.flat;
                                if base > 0.0 {
                                    add_line(&mut out, elem, range, base_crit, weapon_pct, e.spell.power, false, weight, base, res);
                                }
                                if base_crit > 0 && base + a.crit_bonus > 0.0 {
                                    add_line(&mut out, elem, range, base_crit, weapon_pct, e.spell.power, true, weight, base + a.crit_bonus, res);
                                }
                            };
                            if res.is_some() && min != max {
                                add_roll(min as f64, e.w / 2.0);
                                add_roll(max as f64, e.w / 2.0);
                            } else {
                                add_roll((min + max) as f64 / 2.0, e.w);
                            }
                        }
                    }
                    out.retain(|g| g.norm_lines > 0.0 || g.crit_lines > 0.0);
                    out
                })
                .collect()
        };
        let weapon_level = distinct.iter().map(|a| a.level).collect();

        let mut model = DamageModel {
            has_resistances: groups.iter().chain(weapons.iter().flatten()).any(|g| g.resisted.is_some()),
            hit: config.hit,
            groups,
            weapons,
            weapon_level,
            weapon_of,
            current: Cell::new(0),
            weapon_hits: !entries.is_empty(),
            power: field("power"),
            best: field("bestElemDamage"),
            spell_pct,
            crit_chance: field("critChance"),
            crit_damage: field("critDamage"),
            damage: field("damage"),
            mask: 0,
        };
        let every = || model.groups.iter().chain(model.weapons.iter().flatten());
        let crits = model.hit != DamageHit::Normal && every().any(|g| g.base_crit > 0);
        let mut mask = 1u64 << model.power | 1 << model.best | 1 << model.spell_pct | 1 << model.damage;
        for g in every() {
            mask |= 1 << g.fixed | 1 << g.ch_field | 1 << g.kind;
            if let Some(r) = g.range {
                mask |= 1 << r;
            }
        }
        if crits {
            mask |= 1 << model.crit_damage;
            if model.hit == DamageHit::Expected {
                mask |= 1 << model.crit_chance;
            }
        }
        model.mask = mask;
        Some(model)
    }

    /// The order has weapon hits: the weapon worn changes the damage.
    pub fn weapon_hits(&self) -> bool {
        self.weapon_hits
    }

    /// Names the weapon (catalog index, or < 0 for bare hands) of the build
    /// the next calls score.
    pub fn set_weapon(&self, item: i32) {
        if !self.weapon_of.is_empty() {
            self.current.set(if item >= 0 { self.weapon_of.get(item as usize).copied().unwrap_or(0) } else { 0 });
        }
    }

    /// Whether this catalog item is a weapon whose hits deal damage to the order.
    pub fn hits_with(&self, item: usize) -> bool {
        self.weapon_of.get(item).is_some_and(|&k| k != 0 && !self.weapons[k as usize].is_empty())
    }

    fn active(&self) -> impl Iterator<Item = &Group> {
        self.groups.iter().chain(self.weapons[self.current.get() as usize].iter())
    }

    /// Average damage per spell for these stats and characteristic totals.
    pub fn value(&self, pre: &Vec60, ch: &[i64; 6]) -> f64 {
        let (plain, resisted) = self.totals(pre, ch, 0);
        plain + resisted
    }

    pub fn value_with_final(&self, pre: &Vec60, ch: &[i64; 6], final_pct: i64) -> f64 {
        let (plain, resisted) = self.totals(pre, ch, final_pct);
        plain * (100 + final_pct) as f64 / 100.0 + resisted
    }

    fn totals(&self, pre: &Vec60, ch: &[i64; 6], final_pct: i64) -> (f64, f64) {
        let power = pre[self.power];
        let best = pre[self.best];
        let mut total = 0.0;
        let mut resisted = 0.0;
        for g in self.active() {
            let kind = (100 + pre[g.kind]).max(0) as f64;
            let scale = (100 + ch[g.ch] + power + g.bonus).max(0) as f64 / 100.0;
            let fixed = (pre[g.fixed] + best) as f64;
            let range = g.range.map_or(100.0, |r| (100 + pre[r]).max(0) as f64);
            if let Some((roll, res)) = g.resisted {
                let crit = g.crit_lines > 0.0;
                let chance = match self.hit {
                    _ if g.base_crit == 0 => 0.0,
                    DamageHit::Normal => 0.0,
                    DamageHit::Crit => 1.0,
                    DamageHit::Expected => ((g.base_crit + pre[self.crit_chance]) as f64 / 100.0).clamp(0.0, 1.0),
                };
                let scaled = (roll * (100 + ch[g.ch] + power + g.bonus) as f64 / 100.0).floor();
                let before_pct = scaled + fixed + if crit { pre[self.crit_damage] as f64 } else { 0.0 };
                let raw = (before_pct * range * kind * (100 + final_pct).max(0) as f64 / 1_000_000.0).floor();
                let hit = ((raw - res.fixed as f64).max(0.0) * (100 - res.percent) as f64 / 100.0).floor().max(0.0);
                resisted += hit * if crit { g.crit_lines * chance } else { g.norm_lines * (1.0 - chance) };
                continue;
            }
            let normal = (g.norm_base * scale + g.norm_lines * fixed).max(0.0);
            let hit = if g.base_crit == 0 || self.hit == DamageHit::Normal {
                normal
            } else {
                let crit = (g.crit_base * scale + g.crit_lines * (fixed + pre[self.crit_damage] as f64)).max(0.0);
                match self.hit {
                    DamageHit::Crit => crit,
                    _ => {
                        let p = ((g.base_crit + pre[self.crit_chance]) as f64 / 100.0).clamp(0.0, 1.0);
                        normal + (crit - normal) * p
                    }
                }
            };
            total += hit * range * kind / 10_000.0;
        }
        (total, resisted)
    }

    /// Damage per unit of every stat it reads, at these totals, in one pass.
    /// The formula is linear in any one stat between its floors (a negative
    /// multiplier or hit counts as 0) and the 100% critical cap, so
    /// `slope × amount` is the exact gain of a rune unless it crosses one:
    /// None when some floor is close enough for a rune to reach it. Also
    /// returns how much critical chance stays linear (below every critting
    /// spell's 100%; negative when one sits below 0%).
    pub fn slopes(&self, pre: &Vec60, ch: &[i64; 6]) -> Option<([f64; NF], i64)> {
        // Resisted endpoints have additional floors. Price runes by rescoring them.
        if self.has_resistances {
            return None;
        }
        // The biggest single rune: 20 of a characteristic.
        const MARGIN: i64 = 25;
        let power = pre[self.power];
        let best = pre[self.best];
        let mut out = [0.0; NF];
        let mut crit_room = i64::MAX;
        for g in self.active() {
            let kind = 100 + pre[g.kind];
            let scale = 100 + ch[g.ch] + power + g.bonus;
            let range = g.range.map_or(100, |r| 100 + pre[r]);
            if kind < MARGIN || scale < MARGIN || range < MARGIN {
                return None;
            }
            let (kind, scale, range) = (kind as f64, scale as f64 / 100.0, range as f64);
            let fixed = (pre[g.fixed] + best) as f64;
            let normal = g.norm_base * scale + g.norm_lines * fixed;
            // (hit, d hit / d scale, d hit / d fixed, d hit / d Critical Damage, d hit / d critical chance)
            let (hit, d_scale, d_fixed, d_cd, d_cc) = if g.base_crit == 0 || self.hit == DamageHit::Normal {
                (normal, g.norm_base, g.norm_lines, 0.0, 0.0)
            } else {
                let crit = g.crit_base * scale + g.crit_lines * (fixed + pre[self.crit_damage] as f64);
                if crit <= 0.0 {
                    return None;
                }
                match self.hit {
                    DamageHit::Crit => (crit, g.crit_base, g.crit_lines, g.crit_lines, 0.0),
                    _ => {
                        let chance = g.base_crit + pre[self.crit_chance];
                        crit_room = crit_room.min(if chance < 0 { -1 } else { 100 - chance });
                        let p = (chance as f64 / 100.0).clamp(0.0, 1.0);
                        let mix = |n: f64, c: f64| n + (c - n) * p;
                        (mix(normal, crit), mix(g.norm_base, g.crit_base), mix(g.norm_lines, g.crit_lines), g.crit_lines * p, (crit - normal) / 100.0)
                    }
                }
            };
            if normal <= 0.0 {
                return None;
            }
            let m = range * kind / 10_000.0;
            out[g.ch_field] += d_scale / 100.0 * m;
            out[self.power] += d_scale / 100.0 * m;
            out[g.fixed] += d_fixed * m;
            out[self.best] += d_fixed * m;
            out[self.damage] += d_fixed * m;
            out[self.crit_damage] += d_cd * m;
            out[self.crit_chance] += d_cc * m;
            if let Some(r) = g.range {
                out[r] += hit * kind / 10_000.0;
            }
            out[g.kind] += hit * range / 10_000.0;
        }
        Some((out, crit_room))
    }

    /// The damage as `(100 + range%) (100 + spell%) / 10⁴ × Σ hits`, one
    /// multiplier shared by every line, for the exact search's bounds. None
    /// when weapon hits make the lines depend on the worn weapon, or when
    /// lines take different multipliers (melee and ranged spells mixed).
    pub(crate) fn product_form(&self) -> Option<ProductForm> {
        if self.weapon_hits || self.has_resistances {
            return None;
        }
        let first = self.groups.first()?;
        if self.groups.iter().any(|g| g.range != first.range || g.kind != first.kind) {
            return None;
        }
        Some(ProductForm {
            hit: self.hit,
            range: first.range,
            kind: first.kind,
            power: self.power,
            best: self.best,
            damage: self.damage,
            crit_chance: self.crit_chance,
            crit_damage: self.crit_damage,
            groups: self
                .groups
                .iter()
                .map(|g| LinearGroup {
                    ch_field: g.ch_field,
                    fixed: g.fixed,
                    bonus: g.bonus,
                    base_crit: if self.hit == DamageHit::Normal { 0 } else { g.base_crit },
                    norm_base: g.norm_base,
                    norm_lines: g.norm_lines,
                    crit_base: g.crit_base,
                    crit_lines: g.crit_lines,
                })
                .collect(),
        })
    }

    /// The stat whose slope holds only within the room slopes() reports.
    pub fn crit_chance(&self) -> usize {
        self.crit_chance
    }

    // A typical build of this level for the groups of these weapons: half
    // the points in each characteristic they read, 30% critical chance.
    fn typical(&self, level: i64, weapons: &[u32]) -> (Vec60, [i64; 6]) {
        let mut pre = [0i64; NF];
        let mut ch = [0i64; 6];
        for g in self.groups.iter().chain(weapons.iter().flat_map(|&k| self.weapons[k as usize].iter())) {
            ch[g.ch] = 100 + crate::characteristics::stat_budget(level) / 2;
        }
        pre[self.crit_chance] = 30;
        (pre, ch)
    }

    // Damage of a typical build of this level wearing weapon `k`.
    fn typical_value(&self, level: i64, k: u32, weapons: &[u32]) -> f64 {
        let (pre, ch) = self.typical(level, weapons);
        let before = self.current.replace(k);
        let v = self.value(&pre, &ch);
        self.current.set(before);
        v
    }

    /// Damage a weapon's hits add over bare hands around a typical build of
    /// this level (0 for anything but a weapon): its worth when the search
    /// ranks items up front.
    pub fn weapon_worth(&self, item: usize, level: i64) -> f64 {
        match self.weapon_of.get(item) {
            Some(&k) if k != 0 => self.typical_value(level, k, &[k, 0]) - self.typical_value(level, 0, &[k, 0]),
            _ => 0.0,
        }
    }

    /// Damage per unit of each stat around a typical build of this level:
    /// a linear stand-in where the search ranks items and sets up front.
    /// With weapon hits, the build wears the weapon of its level that deals
    /// the most.
    pub fn unit_weights(&self, level: i64) -> [f64; NF] {
        let mut weapon = 0u32;
        if self.weapons.len() > 1 {
            let mut top = f64::NEG_INFINITY;
            for k in 0..self.weapons.len() as u32 {
                if self.weapon_level[k as usize] <= level {
                    let v = self.typical_value(level, k, &[k]);
                    if v > top {
                        (top, weapon) = (v, k);
                    }
                }
            }
        }
        let before = self.current.replace(weapon);
        let (pre, ch) = self.typical(level, &[weapon]);
        let base = self.value(&pre, &ch);
        let step = 10i64;
        let mut out = [0.0; NF];
        for (i, w) in out.iter_mut().enumerate() {
            if self.mask & 1 << i == 0 {
                continue;
            }
            let (mut p, mut c) = (pre, ch);
            p[i] += step;
            if let Some(k) = CHARS.iter().position(|n| *n == FIELDS[i]) {
                c[k] += step;
            }
            if i == self.damage {
                for (_, fixed, _) in ELEMENTS {
                    p[field(fixed)] += step;
                }
            }
            *w = (self.value(&p, &c) - base) / step as f64;
        }
        self.current.set(before);
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::optimizer_types::{DamageLine, DamageSpell};
    use crate::types::ItemEffect;

    fn line(element: &str, base: f64) -> DamageLine {
        DamageLine { element: element.into(), base, share: 1.0 }
    }
    fn spell(normal: Vec<DamageLine>, crit: Vec<DamageLine>, crit_chance: i64, range: &str) -> DamageSpell {
        DamageSpell { crit_chance, range: range.into(), normal, crit, ..Default::default() }
    }
    fn stats(pairs: &[(&str, i64)]) -> Vec60 {
        let mut v = [0; NF];
        for (k, x) in pairs {
            v[field(k)] = *x;
        }
        v
    }

    #[test]
    fn matches_the_sheet_formula() {
        let m = DamageModel::new(&DamageConfig { hit: DamageHit::Normal, spells: vec![spell(vec![line("earth", 30.0)], vec![], 0, "ranged")] }).unwrap();
        let pre = stats(&[("power", 50), ("earthDamage", 20), ("rangedDamagePercent", 10), ("spellDamagePercent", 5)]);
        let ch = [0, 0, 250, 0, 0, 0];
        // (30 × (100 + 250 + 50) / 100 + 20) × 1.10 × 1.05
        assert!((m.value(&pre, &ch) - (30.0 * 4.0 + 20.0) * 1.10 * 1.05).abs() < 1e-9);
    }

    #[test]
    fn expected_mixes_the_hits_by_critical_chance() {
        let s = spell(vec![line("fire", 20.0)], vec![line("fire", 25.0)], 15, "melee");
        let pre = stats(&[("critChance", 35), ("critDamage", 10), ("fireDamage", 5)]);
        let ch = [0, 0, 0, 100, 0, 0];
        let at = |hit| DamageModel::new(&DamageConfig { hit, spells: vec![s.clone()] }).unwrap().value(&pre, &ch);
        let (normal, crit) = (20.0 * 2.0 + 5.0, 25.0 * 2.0 + 15.0);
        assert!((at(DamageHit::Normal) - normal).abs() < 1e-9);
        assert!((at(DamageHit::Crit) - crit).abs() < 1e-9);
        assert!((at(DamageHit::Expected) - (normal * 0.5 + crit * 0.5)).abs() < 1e-9);
    }

    #[test]
    fn averages_spells_and_reads_only_what_scales_them() {
        let config = DamageConfig {
            hit: DamageHit::Normal,
            spells: vec![spell(vec![line("water", 10.0)], vec![], 0, ""), spell(vec![line("water", 30.0)], vec![], 0, "")],
        };
        let m = DamageModel::new(&config).unwrap();
        assert!((m.value(&[0; NF], &[0; 6]) - 20.0).abs() < 1e-9);
        assert!(m.mask & 1 << field("chance") != 0 && m.mask & 1 << field("waterDamage") != 0);
        assert!(m.mask & 1 << field("strength") == 0 && m.mask & 1 << field("critDamage") == 0);
        let w = m.unit_weights(200);
        assert!(w[field("chance")] > 0.0 && w[field("damage")] > 0.0 && w[field("agility")] == 0.0);
    }

    #[test]
    fn slopes_price_every_rune_exactly() {
        let spells = vec![
            spell(vec![line("earth", 30.0), line("fire", 12.0)], vec![line("earth", 36.0), line("fire", 15.0)], 20, "ranged"),
            spell(vec![line("air", 40.0)], vec![line("air", 48.0)], 10, "melee"),
            spell(vec![line("water", 25.0)], vec![], 0, ""),
        ];
        let pre = stats(&[("power", 120), ("earthDamage", 30), ("airDamage", 12), ("bestElemDamage", 4), ("critChance", 40), ("critDamage", 25), ("meleeDamagePercent", 8), ("rangedDamagePercent", 6), ("spellDamagePercent", 11)]);
        let ch = [0, 0, 700, 300, 150, 420];
        for hit in [DamageHit::Normal, DamageHit::Crit, DamageHit::Expected] {
            let m = DamageModel::new(&DamageConfig { hit, spells: spells.clone() }).unwrap();
            let (slopes, room) = m.slopes(&pre, &ch).unwrap();
            let now = m.value(&pre, &ch);
            for i in (0..NF).filter(|&i| m.mask & 1 << i != 0) {
                for amount in [1, 6, 20].into_iter().filter(|&a| i != m.crit_chance() || a <= room) {
                    let (mut p, mut c) = (pre, ch);
                    p[i] += amount;
                    if let Some(k) = CHARS.iter().position(|n| *n == FIELDS[i]) {
                        c[k] += amount;
                    }
                    if FIELDS[i] == "damage" {
                        for (_, fixed, _) in ELEMENTS {
                            p[field(fixed)] += amount;
                        }
                    }
                    let exact = m.value(&p, &c) - now;
                    assert!((slopes[i] * amount as f64 - exact).abs() < 1e-9, "{hit:?} {} +{amount}: {} vs {exact}", FIELDS[i], slopes[i] * amount as f64);
                }
            }
        }
    }

    #[test]
    fn resistance_applies_to_each_roll_before_weighting_and_crit_mixing() {
        // Two earth endpoints, 10 and 30, and an unresisted fire line. The
        // critical has the same rolls plus 10 Critical Damage on every line.
        let half = |base| DamageLine { share: 0.5, ..line("earth", base) };
        let lines = vec![half(10.0), half(30.0), line("fire", 5.0)];
        let mut s = spell(lines.clone(), lines, 25, "");
        s.resistances.insert("earth".into(), ElementResistance { fixed: 20, percent: 30 });
        let model = DamageModel::new(&DamageConfig { hit: DamageHit::Expected, spells: vec![s] }).unwrap();
        let pre = stats(&[("critDamage", 10)]);
        // Normal: (0+7)/2 + 5. Critical: (0+14)/2 + 15.
        assert_eq!(model.value(&pre, &[0; 6]), 8.5 * 0.75 + 22.0 * 0.25);
        // Final damage is applied before fixed resistance: at +50%,
        // normal earth is (0+17)/2, critical earth is (7+28)/2.
        let boosted = (8.5 + 7.5) * 0.75 + (17.5 + 22.5) * 0.25;
        assert_eq!(model.value_with_final(&pre, &[0; 6], 50), boosted);
        assert!(model.slopes(&pre, &[0; 6]).is_none());
        assert!(model.product_form().is_none());
    }

    #[test]
    fn resisted_weapon_uses_its_own_element_endpoints_and_critical_bonus() {
        let bow = weapon_item(1, &[("Fire damage", 198, 10, 30)], 50, 5, 5);
        let mut hit = weapon_hit();
        hit.resistances.insert("fire".into(), ElementResistance { fixed: 20, percent: -25 });
        let model = DamageModel::with_weapons(&DamageConfig { hit: DamageHit::Expected, spells: vec![hit] }, &[bow]).unwrap();
        model.set_weapon(0);
        // The low endpoint is blocked. High normal and critical are 12 and 18.
        assert_eq!(model.value(&[0; NF], &[0; 6]), 7.5);
        model.set_weapon(-1);
        assert_eq!(model.value(&[0; NF], &[0; 6]), 6.5 + 3.0 * 0.05);
    }

    #[test]
    fn random_outcomes_count_by_their_odds() {
        // Topkaj: 16, 19 or 22, a third each.
        let odds = |base: f64| DamageLine { element: "fire".into(), base, share: 1.0 / 3.0 };
        let m = DamageModel::new(&DamageConfig { hit: DamageHit::Normal, spells: vec![spell(vec![odds(16.0), odds(19.0), odds(22.0)], vec![], 0, "")] }).unwrap();
        let pre = stats(&[("fireDamage", 9)]);
        assert!((m.value(&pre, &[0; 6]) - (19.0 + 9.0)).abs() < 1e-9);
    }

    fn weapon_item(id: i64, lines: &[(&str, i64, i64, i64)], crit_chance: i64, crit_bonus: i64, max_range: i64) -> CatalogItem {
        let effects = lines.iter().map(|&(stat, id, min, max)| ItemEffect { stat: stat.into(), min, max, effect_id: Some(id) }).collect();
        CatalogItem {
            ankama_id: id, name: String::new(), level: 100, item_type: "Axe".into(), slot: "weapon".into(), effects, conditions: None, set_id: None,
            identity_id: None, forge_runes: None, forge_pro_runes: None, forge_locked: false, stat_caps: None, restriction: None, only_set: None, enhanceable: None,
            crit_chance: Some(crit_chance), crit_bonus: Some(crit_bonus), max_range: Some(max_range),
        }
    }
    fn weapon_hit() -> DamageSpell {
        DamageSpell { weapon: true, ..Default::default() }
    }

    #[test]
    fn a_weapon_hit_follows_the_candidates_weapon() {
        // An earth axe (melee, 20-30 plus a passive +Earth Damage that is no hit,
        // and a push that deals nothing), a ranged fire bow, and a hat.
        let axe = weapon_item(1, &[("Earth damage", 194, 20, 30), ("Earth Damage", 112, 7, 0), ("Pushes back cell", 225, 2, 0)], 0, 0, 1);
        let bow = weapon_item(2, &[("Fire damage", 198, 10, 0)], 0, 0, 5);
        let mut hat = weapon_item(3, &[("Air damage", 189, 50, 50)], 0, 0, 1);
        hat.slot = "hat".into();
        let config = DamageConfig { hit: DamageHit::Normal, spells: vec![weapon_hit()] };
        let m = DamageModel::with_weapons(&config, &[axe, bow, hat]).unwrap();
        assert!(m.weapon_hits() && m.hits_with(0) && m.hits_with(1) && !m.hits_with(2));
        let pre = stats(&[("earthDamage", 10), ("fireDamage", 4), ("meleeDamagePercent", 20), ("rangedDamagePercent", 10), ("weaponDamagePercent", 15), ("spellDamagePercent", 50)]);
        let ch = [0, 0, 100, 200, 0, 0];
        m.set_weapon(0);
        assert!((m.value(&pre, &ch) - (25.0 * 2.0 + 10.0) * 1.20 * 1.15).abs() < 1e-9);
        m.set_weapon(1);
        assert!((m.value(&pre, &ch) - (10.0 * 3.0 + 4.0) * 1.10 * 1.15).abs() < 1e-9);
        // No weapon: bare hands, 6-7 neutral (Strength), melee.
        m.set_weapon(-1);
        assert!((m.value(&pre, &ch) - (6.5 * 2.0) * 1.20 * 1.15).abs() < 1e-9);
        // Every weapon's stats are read, % Weapon Damage with them.
        for s in ["weaponDamagePercent", "earthDamage", "fireDamage", "neutralDamage", "intelligence", "meleeDamagePercent", "rangedDamagePercent"] {
            assert!(m.mask & 1 << field(s) != 0, "{s}");
        }
        assert!(m.mask & 1 << field("airDamage") == 0);
        // Without a catalog the hit is bare-handed.
        let bare = DamageModel::new(&config).unwrap();
        bare.set_weapon(0);
        assert!((bare.value(&pre, &ch) - (6.5 * 2.0) * 1.20 * 1.15).abs() < 1e-9);
    }

    #[test]
    fn a_weapon_hit_weighs_against_the_spells() {
        let axe = weapon_item(1, &[("Earth steal", 221, 30, 0)], 0, 0, 1);
        let config = DamageConfig {
            hit: DamageHit::Normal,
            spells: vec![DamageSpell { weight: 3.0, ..spell(vec![line("earth", 10.0)], vec![], 0, "") }, DamageSpell { weight: 1.0, ..weapon_hit() }],
        };
        let m = DamageModel::with_weapons(&config, &[axe]).unwrap();
        m.set_weapon(0);
        // Three casts of a 10 and one steal of 30: 15 per entry on average.
        assert!((m.value(&[0; NF], &[0; 6]) - 15.0).abs() < 1e-9);
    }

    #[test]
    fn flat_and_power_bonuses_apply_to_their_entry_only() {
        let pre = stats(&[("power", 50), ("earthDamage", 20)]);
        let ch = [0, 0, 150, 0, 0, 0];
        let plain = spell(vec![line("earth", 30.0)], vec![], 0, "");
        let boosted = DamageSpell { flat: 12.0, power: 300, ..plain.clone() };
        let m = DamageModel::new(&DamageConfig { hit: DamageHit::Normal, spells: vec![plain.clone(), boosted] }).unwrap();
        let a = 30.0 * 3.0 + 20.0;
        let b = 42.0 * 6.0 + 20.0;
        assert!((m.value(&pre, &ch) - (a + b) / 2.0).abs() < 1e-9);
        // Weapon Skill's power on a weapon hit.
        let axe = weapon_item(1, &[("Earth damage", 194, 20, 20)], 0, 0, 0);
        let skill = DamageModel::with_weapons(&DamageConfig { hit: DamageHit::Normal, spells: vec![DamageSpell { power: 300, flat: 2.0, ..weapon_hit() }] }, &[axe]).unwrap();
        skill.set_weapon(0);
        assert!((skill.value(&pre, &ch) - (22.0 * 6.0 + 20.0)).abs() < 1e-9);
        // Zero bonuses change nothing.
        let same = DamageModel::new(&DamageConfig { hit: DamageHit::Normal, spells: vec![DamageSpell { flat: 0.0, power: 0, ..plain.clone() }] }).unwrap();
        let before = DamageModel::new(&DamageConfig { hit: DamageHit::Normal, spells: vec![plain] }).unwrap();
        assert_eq!(same.value(&pre, &ch).to_bits(), before.value(&pre, &ch).to_bits());
    }

    #[test]
    fn a_weapon_crits_with_its_own_chance_and_bonus() {
        let sword = weapon_item(1, &[("Fire damage", 198, 20, 0)], 15, 5, 1);
        let hammer = weapon_item(2, &[("Fire damage", 198, 20, 0)], 0, 5, 1);
        let pre = stats(&[("critChance", 35), ("critDamage", 10), ("fireDamage", 5)]);
        let ch = [0, 0, 0, 100, 0, 0];
        let (normal, crit) = ((20.0 + 1.0) * 2.0 + 5.0, (20.0 + 5.0 + 1.0) * 2.0 + 15.0);
        for (hit, sword_hit) in [(DamageHit::Normal, normal), (DamageHit::Crit, crit), (DamageHit::Expected, normal * 0.5 + crit * 0.5)] {
            let spells = vec![DamageSpell { flat: 1.0, ..weapon_hit() }];
            let m = DamageModel::with_weapons(&DamageConfig { hit, spells }, &[sword.clone(), hammer.clone()]).unwrap();
            m.set_weapon(0);
            assert!((m.value(&pre, &ch) - sword_hit).abs() < 1e-9, "{hit:?}");
            // A weapon without a critical chance never crits.
            m.set_weapon(1);
            assert!((m.value(&pre, &ch) - (21.0 * 2.0 + 5.0)).abs() < 1e-9, "{hit:?}");
        }
    }

    #[test]
    fn a_best_element_weapon_line_takes_the_orders_element() {
        let staff = weapon_item(1, &[("best-element damage", 248, 10, 10)], 0, 0, 3);
        let ch = [0, 0, 0, 0, 100, 0];
        let with = DamageModel::with_weapons(&DamageConfig { hit: DamageHit::Normal, spells: vec![DamageSpell { best_element: Some("water".into()), ..weapon_hit() }] }, std::slice::from_ref(&staff)).unwrap();
        with.set_weapon(0);
        assert!((with.value(&[0; NF], &ch) - 20.0).abs() < 1e-9);
        let without = DamageModel::with_weapons(&DamageConfig { hit: DamageHit::Normal, spells: vec![weapon_hit()] }, &[staff]).unwrap();
        without.set_weapon(0);
        assert_eq!(without.value(&[0; NF], &ch), 0.0);
    }

    #[test]
    fn weapon_slopes_price_every_rune_exactly() {
        let axe = weapon_item(1, &[("Earth damage", 194, 20, 30), ("Air steal", 224, 8, 10)], 20, 6, 1);
        let spells = vec![
            DamageSpell { flat: 4.0, power: 100, ..spell(vec![line("earth", 30.0)], vec![line("earth", 36.0)], 20, "ranged") },
            DamageSpell { weight: 2.0, power: 300, ..weapon_hit() },
        ];
        let pre = stats(&[("power", 120), ("earthDamage", 30), ("airDamage", 12), ("critChance", 40), ("critDamage", 25), ("meleeDamagePercent", 8), ("rangedDamagePercent", 6), ("spellDamagePercent", 11), ("weaponDamagePercent", 9)]);
        let ch = [0, 0, 700, 300, 150, 420];
        for hit in [DamageHit::Normal, DamageHit::Crit, DamageHit::Expected] {
            let m = DamageModel::with_weapons(&DamageConfig { hit, spells: spells.clone() }, std::slice::from_ref(&axe)).unwrap();
            m.set_weapon(0);
            let (slopes, room) = m.slopes(&pre, &ch).unwrap();
            let now = m.value(&pre, &ch);
            for i in (0..NF).filter(|&i| m.mask & 1 << i != 0) {
                for amount in [1, 6, 20].into_iter().filter(|&a| i != m.crit_chance() || a <= room) {
                    let (mut p, mut c) = (pre, ch);
                    p[i] += amount;
                    if let Some(k) = CHARS.iter().position(|n| *n == FIELDS[i]) {
                        c[k] += amount;
                    }
                    if FIELDS[i] == "damage" {
                        for (_, fixed, _) in ELEMENTS {
                            p[field(fixed)] += amount;
                        }
                    }
                    let exact = m.value(&p, &c) - now;
                    assert!((slopes[i] * amount as f64 - exact).abs() < 1e-9, "{hit:?} {} +{amount}", FIELDS[i]);
                }
            }
        }
    }

    #[test]
    fn typical_weights_wear_the_best_weapon_of_the_level() {
        let mut low = weapon_item(1, &[("Fire damage", 198, 10, 10)], 0, 0, 1);
        low.level = 50;
        let high = weapon_item(2, &[("Water damage", 214, 60, 60)], 0, 0, 1); // level 100
        let m = DamageModel::with_weapons(&DamageConfig { hit: DamageHit::Normal, spells: vec![weapon_hit()] }, &[low, high]).unwrap();
        let at_60 = m.unit_weights(60);
        assert!(at_60[field("intelligence")] > 0.0 && at_60[field("chance")] == 0.0);
        let at_200 = m.unit_weights(200);
        assert!(at_200[field("chance")] > 0.0 && at_200[field("intelligence")] == 0.0);
        assert!(m.weapon_worth(1, 200) > m.weapon_worth(0, 200));
    }

    #[test]
    fn no_damage_line_means_no_model() {
        assert!(DamageModel::new(&DamageConfig { hit: DamageHit::Expected, spells: vec![] }).is_none());
        assert!(DamageModel::new(&DamageConfig { hit: DamageHit::Expected, spells: vec![spell(vec![line("light", 9.0)], vec![], 0, "")] }).is_none());
    }
}
