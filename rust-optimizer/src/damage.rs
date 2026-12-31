// Damage mode: the average damage of a set of spells, read straight from a
// build's dense stats with the game's formula
//
//   (base × (100 + characteristic + power) / 100 + fixed damage)
//     × (100 + % melee or ranged) / 100 × (100 + % spell) / 100
//
// (fixed damage takes Critical Damage on a critical hit). Lines that scale
// the same way (element, melee/ranged, base critical chance) are summed once
// at construction, so scoring a build is one pass over a handful of groups
// however many spells the order holds. Rolls are averaged and nothing is
// floored: the search needs a smooth measure, the sheet shows exact hits.

use crate::forge::{Vec60, FIELDS, NF};
use crate::optimizer_types::{DamageConfig, DamageHit};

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

fn field(name: &str) -> usize {
    FIELDS.iter().position(|f| *f == name).unwrap_or_else(|| panic!("unknown stat {name}"))
}

#[derive(Clone, Debug)]
struct Group {
    fixed: usize,         // elemental Damage stat (generic Damage already folded in)
    ch: usize,            // characteristic, as an index into the six totals
    ch_field: usize,      // the same characteristic as a dense stat
    range: Option<usize>, // % Melee or % Ranged Damage
    base_crit: i64,       // the spell's own critical chance; 0: it never crits
    norm_base: f64,       // Σ weight × average roll
    norm_lines: f64,      // Σ weight × lines: each takes the fixed damage once
    crit_base: f64,
    crit_lines: f64,
}

pub struct DamageModel {
    hit: DamageHit,
    groups: Vec<Group>,
    power: usize,
    best: usize,
    spell_pct: usize,
    crit_chance: usize,
    crit_damage: usize,
    damage: usize,
    /// Bit per dense stat the damage reads (generic Damage included, as it
    /// reaches every element).
    pub mask: u64,
}

impl DamageModel {
    /// None when no spell has a damage line left.
    pub fn new(config: &DamageConfig) -> Option<DamageModel> {
        let total: f64 = config.spells.iter().filter(|s| s.weight > 0.0 && !s.normal.is_empty()).map(|s| s.weight).sum();
        if total <= 0.0 {
            return None;
        }
        let mut groups: Vec<Group> = Vec::new();
        let mut group = |elem: &str, range: Option<usize>, base_crit: i64| -> Option<usize> {
            let &(_, fixed, ch) = ELEMENTS.iter().find(|(e, _, _)| *e == elem)?;
            let (fixed, ch) = (field(fixed), CHARS.iter().position(|c| *c == ch)?);
            Some(match groups.iter().position(|g| g.fixed == fixed && g.ch == ch && g.range == range && g.base_crit == base_crit) {
                Some(k) => k,
                None => {
                    groups.push(Group { fixed, ch, ch_field: field(CHARS[ch]), range, base_crit, norm_base: 0.0, norm_lines: 0.0, crit_base: 0.0, crit_lines: 0.0 });
                    groups.len() - 1
                }
            })
        };
        let mut entries: Vec<(usize, bool, f64, f64)> = Vec::new(); // (group, crit line, weight, roll)
        for s in config.spells.iter().filter(|s| s.weight > 0.0 && !s.normal.is_empty()) {
            let w = s.weight / total;
            let range = match s.range.as_str() {
                "melee" => Some(field("meleeDamagePercent")),
                "ranged" => Some(field("rangedDamagePercent")),
                _ => None,
            };
            let crits = s.crit_chance > 0 && !s.crit.is_empty();
            let base_crit = if crits { s.crit_chance } else { 0 };
            for l in s.normal.iter().filter(|l| l.base > 0.0 && l.share > 0.0) {
                if let Some(k) = group(&l.element, range, base_crit) {
                    entries.push((k, false, w * l.share, l.base));
                }
            }
            for l in s.crit.iter().filter(|l| crits && l.base > 0.0 && l.share > 0.0) {
                if let Some(k) = group(&l.element, range, base_crit) {
                    entries.push((k, true, w * l.share, l.base));
                }
            }
        }
        for (k, crit, w, roll) in entries {
            let g = &mut groups[k];
            if crit {
                g.crit_base += w * roll;
                g.crit_lines += w;
            } else {
                g.norm_base += w * roll;
                g.norm_lines += w;
            }
        }
        groups.retain(|g| g.norm_lines > 0.0 || g.crit_lines > 0.0);
        if groups.is_empty() {
            return None;
        }
        let mut model = DamageModel {
            hit: config.hit,
            groups,
            power: field("power"),
            best: field("bestElemDamage"),
            spell_pct: field("spellDamagePercent"),
            crit_chance: field("critChance"),
            crit_damage: field("critDamage"),
            damage: field("damage"),
            mask: 0,
        };
        let crits = model.hit != DamageHit::Normal && model.groups.iter().any(|g| g.base_crit > 0);
        let mut mask = 1u64 << model.power | 1 << model.best | 1 << model.spell_pct | 1 << model.damage;
        for g in &model.groups {
            mask |= 1 << g.fixed | 1 << g.ch_field;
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

    /// Average damage per spell for these stats and characteristic totals.
    pub fn value(&self, pre: &Vec60, ch: &[i64; 6]) -> f64 {
        let kind = (100 + pre[self.spell_pct]).max(0) as f64;
        let power = pre[self.power];
        let best = pre[self.best];
        let mut total = 0.0;
        for g in &self.groups {
            let scale = (100 + ch[g.ch] + power).max(0) as f64 / 100.0;
            let fixed = (pre[g.fixed] + best) as f64;
            let range = g.range.map_or(100.0, |r| (100 + pre[r]).max(0) as f64);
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
        total
    }

    /// Damage per unit of every stat it reads, at these totals, in one pass.
    /// The formula is linear in any one stat between its floors (a negative
    /// multiplier or hit counts as 0) and the 100% critical cap, so
    /// `slope × amount` is the exact gain of a rune unless it crosses one:
    /// None when some floor is close enough for a rune to reach it. Also
    /// returns how much critical chance stays linear (below every critting
    /// spell's 100%; negative when one sits below 0%).
    pub fn slopes(&self, pre: &Vec60, ch: &[i64; 6]) -> Option<([f64; NF], i64)> {
        // The biggest single rune: 20 of a characteristic.
        const MARGIN: i64 = 25;
        let kind = 100 + pre[self.spell_pct];
        let power = pre[self.power];
        let best = pre[self.best];
        if kind < MARGIN {
            return None;
        }
        let kind = kind as f64;
        let mut out = [0.0; NF];
        let mut crit_room = i64::MAX;
        for g in &self.groups {
            let scale = 100 + ch[g.ch] + power;
            let range = g.range.map_or(100, |r| 100 + pre[r]);
            if scale < MARGIN || range < MARGIN {
                return None;
            }
            let (scale, range) = (scale as f64 / 100.0, range as f64);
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
            out[self.spell_pct] += hit * range / 10_000.0;
        }
        Some((out, crit_room))
    }

    /// The stat whose slope holds only within the room slopes() reports.
    pub fn crit_chance(&self) -> usize {
        self.crit_chance
    }

    /// Damage per unit of each stat around a typical build of this level:
    /// a linear stand-in where the search ranks items and sets up front.
    pub fn unit_weights(&self, level: i64) -> [f64; NF] {
        let mut pre = [0i64; NF];
        let mut ch = [0i64; 6];
        for g in &self.groups {
            ch[g.ch] = 100 + crate::characteristics::stat_budget(level) / 2;
        }
        pre[self.crit_chance] = 30;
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
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::optimizer_types::{DamageLine, DamageSpell};

    fn line(element: &str, base: f64) -> DamageLine {
        DamageLine { element: element.into(), base, share: 1.0 }
    }
    fn spell(normal: Vec<DamageLine>, crit: Vec<DamageLine>, crit_chance: i64, range: &str) -> DamageSpell {
        DamageSpell { weight: 1.0, crit_chance, range: range.into(), normal, crit }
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
    fn random_outcomes_count_by_their_odds() {
        // Topkaj: 16, 19 or 22, a third each.
        let odds = |base: f64| DamageLine { element: "fire".into(), base, share: 1.0 / 3.0 };
        let m = DamageModel::new(&DamageConfig { hit: DamageHit::Normal, spells: vec![spell(vec![odds(16.0), odds(19.0), odds(22.0)], vec![], 0, "")] }).unwrap();
        let pre = stats(&[("fireDamage", 9)]);
        assert!((m.value(&pre, &[0; 6]) - (19.0 + 9.0)).abs() < 1e-9);
    }

    #[test]
    fn no_damage_line_means_no_model() {
        assert!(DamageModel::new(&DamageConfig { hit: DamageHit::Expected, spells: vec![] }).is_none());
        assert!(DamageModel::new(&DamageConfig { hit: DamageHit::Expected, spells: vec![spell(vec![line("light", 9.0)], vec![], 0, "")] }).is_none());
    }
}
