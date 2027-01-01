// Exact search for damage-mode orders: a depth-first branch and bound over
// the free slots, next to the evolutionary search. It only ever hands the
// Forge builds scored by the Forge's own evaluation; the bounds only decide
// what it may skip.
//
// The bound. Damage is M(x)·H(x) with M = (100 + range%)(100 + spell%)/10⁴
// and H the sum of the hits. With every crit chance fixed at the most the
// branch can still reach (p_hi), H is linear in the stats and never below
// the real H (a crit never hits less than a normal hit). A product of
// positive linear functions is log-concave, so its tangent plane in log
// space at any point x0 bounds it everywhere:
//
//   ln damage(x) ≤ ln M(x0) + ln H(x0; p_hi) + W(p_hi)·(x − x0)
//
// W is linear, so what the open slots can add is a sum of per-slot maxima,
// plus the characteristic points spent where W pays most. Set bonuses: k
// more pieces of a set add their bonus less what those k pieces give up
// against the best piece of their slots, taken on the cheapest slots. The
// minimums enter through Lagrange multipliers (any λ ≥ 0 keeps the bound
// valid; a subgradient descent at the root picks good ones) and each one
// also prunes on its own optimistic sum, exos and points included; points a
// minimum surely needs (Vitality for an HP minimum) are taken off what the
// damage may spend. x0 is the best build known when the search starts.
// The crit chance is split in bands of a few points, each bounded with its
// highest p and its lowest crit chance as one more relaxed minimum; one band
// over every crit chance is tried first. Item conditions prune too.
//
// The whole tree is out of reach on a real catalog (each 1% the bound comes
// down multiplies it by about 8), so the Forge searches neighbourhoods of its
// best build: a few groups of slots searched exactly, the rest kept (see
// `exact_step`).
//
// Orders it cannot bound exactly (weapon hits, melee and ranged lines mixed,
// transcendence or pro exos, pet bonuses, passives, strict caps) never run
// it: the Forge behaves exactly as before for them.

use super::*;
use crate::damage::ProductForm;
use std::hash::{BuildHasherDefault, Hasher};
use crate::optimizer_types::DamageHit;

// Interchangeable slots are enumerated as combinations, so the same build
// is never visited twice.
#[derive(Clone, Copy, PartialEq)]
enum Kind {
    Single,
    Rings,
    Dofus,
}

struct Group {
    kind: Kind,
    slots: Vec<usize>,
    // Index 0 is the empty slot; items follow, best first.
    cands: Vec<i32>,
    // The slot must hold one of its items (a reopened required piece).
    required: bool,
}

// A linear measure of a build: a minimum, or the crit chance.
struct Lin {
    coef: Vec<(usize, f64)>,
    konst: f64,
    goal: f64,
    exo: f64,
    // Per allocated point of each characteristic.
    chars: [f64; 6],
    // Most the points can add.
    points: f64,
}

// One value function (a linear measure or a damage level) over one group.
#[derive(Default, Clone)]
struct Table {
    // [idx] -> the candidate's value; 0 for the empty slot.
    raw: Vec<f64>,
    // The whole group, not started: its best value, the smallest part of it
    // (what a set piece would replace) and the candidates making it up.
    whole: f64,
    floor: f64,
    picks: Vec<usize>,
    // Least any one slot of the group can add (≤ 0).
    least: f64,
    // Rings: [j] -> best ring at idx ≥ j (j ≥ 1).
    suf1: Vec<f64>,
    // Dofus: [j] -> the best values (≥ 0, descending) among idx > j.
    tops: Vec<[f64; 6]>,
}

// What the open slots below a node are, for the set bonuses.
#[derive(Clone, Copy, PartialEq)]
enum Rest {
    // Every group after this one.
    After(usize),
    // The rings group's second ring (any ring) and every group after it.
    Ring2(usize),
}

#[derive(Clone)]
struct Frame {
    pos: usize,
    acc: Vec<f64>,
    sets: Vec<(usize, u8)>,
    genes: [i32; NSLOT],
    prev: usize,
    order: Vec<(f64, u32)>,
    cursor: usize,
    // Positions left after this one.
    left: usize,
}

// One way an item condition can hold.
#[derive(Clone, Copy)]
enum Check {
    // Cannot be told from the stats bounded here (set count, "=").
    Maybe,
    Never,
    // Measure `d` above (`true`) or below a value.
    Above(usize, f64),
    Below(usize, f64),
    // Fewer sets than this with an active bonus (2 pieces or more).
    FewerSets(i64),
}

// Hashes the node caches' keys (value fn and set packed in one u64).
#[derive(Default)]
struct KeyHasher(u64);

impl Hasher for KeyHasher {
    fn finish(&self) -> u64 {
        self.0
    }
    fn write(&mut self, bytes: &[u8]) {
        for &b in bytes {
            self.0 = (self.0 ^ b as u64).wrapping_mul(0x100_0000_01B3);
        }
    }
    fn write_u64(&mut self, v: u64) {
        self.0 = (v ^ v >> 29).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    }
}

// A candidate at a node: the projections below it (its piece in), the
// node's sets (its piece not yet counted), its piece's set, its position
// and index.
#[derive(Clone, Copy)]
struct Cand<'a> {
    acc: &'a [f64],
    sets: &'a [(usize, u8)],
    set: Option<usize>,
    pos: usize,
    j: usize,
}

// Set-bonus parts for one node, computed as the candidates ask for them.
struct NodeSets {
    rest: Rest,
    // [value fn] -> gain of every set at the node's pieces
    base: Vec<Option<f64>>,
    // (value fn, set) -> gain with one more piece of it, less without it
    extra: HashMap<u64, f64, BuildHasherDefault<KeyHasher>>,
}

// The builds whose crit chance falls in levels lo..=hi: bounded with every
// p at level hi, the crit chance they need (`goal`) relaxed with a
// multiplier.
struct Band {
    hi: usize,
    goal: f64,
}

pub(crate) struct Search {
    groups: Vec<Group>,
    // position -> (group, k-th slot of it)
    positions: Vec<(usize, usize)>,
    ndim: usize,
    lins: Vec<Lin>,
    cc_lin: usize,
    // [group] -> projections of its candidates, flattened by ndim
    proj: Vec<Vec<f64>>,
    // [group][idx] -> the candidate's set
    sets_of: Vec<Vec<Option<usize>>>,
    // [set][count] -> projections of the bonus at that count
    tier: Vec<Vec<Vec<f64>>>,
    // [set] -> where its tiers sit in tier_val (sets with members only)
    set_at: Vec<usize>,
    // [value fn][set_at * (NSLOT + 1) + count] -> the tier's value
    tier_val: Vec<Vec<f64>>,
    // [set] -> groups holding members: (group, their candidate indices)
    members: Vec<Vec<(usize, Vec<usize>)>>,
    // Damage levels: crit chance lo..lo+levels
    lo_cc: i64,
    levels: usize,
    // [level] -> p per distinct base crit, H(x0; p), weight per point
    p: Vec<Vec<f64>>,
    c: Vec<f64>,
    wchar: Vec<[f64; 6]>,
    damage_chars: [bool; 6],
    ln_m0: f64,
    p0: Vec<f64>,
    // Crit bands: the damage value functions after the linear measures.
    bands: Vec<Band>,
    // Bands by root bound, highest first.
    band_order: Vec<usize>,
    // [band] -> the bound's constant part with no points set aside.
    band_const: Vec<f64>,
    // [band][measure] -> multipliers of the minimums and of the band's
    // lowest crit chance, folded into the band's value.
    lambda: Vec<Vec<f64>>,
    // [value fn][group] -> price of one slot of the group for set pieces.
    prices: Vec<Vec<f64>>,
    // [value fn][group]
    tables: Vec<Vec<Table>>,
    // [value fn][group] -> Σ whole over later groups
    after: Vec<Vec<f64>>,
    // [value fn][group] -> gain of every set, none worn, over groups ≥ it
    set_after: Vec<Vec<f64>>,
    // [value fn] -> the same over the second ring and the groups after rings
    set_ring2: Vec<f64>,
    rings: Option<usize>,
    // [item] -> its conditions: groups that must all hold, each through any
    // of its checks. Empty for most items.
    conds: Vec<Vec<Vec<Check>>>,
    // Groups the search chooses; the others keep the pieces of the root.
    open_group: Vec<bool>,
    // Base stats and fixed pieces, before any group.
    base: Option<Frame>,
    // [value fn][group] -> Σ least over the slots of later groups
    least_after: Vec<Vec<f64>>,
    budget: i64,
    stack: Vec<Frame>,
    pub(crate) incumbent: f64,
    // The neighbourhood search: build it is around, when it started, how
    // many there were, and the choice's random state.
    centre: [i32; NSLOT],
    hood_start: u64,
    round: u64,
    rng: u64,
    pub(crate) found: Vec<[i32; NSLOT]>,
    pub(crate) done: bool,
    pub(crate) nodes: u64,
    pub(crate) leaves: u64,
}

// Damage projections after the linear measures: the multipliers' log
// slope, the hits' part that never crits, and one part per base crit.
const P_M: usize = 0;
const P_A: usize = 1;
const P_B: usize = 2;
const TUNE_STEPS: usize = 80;
const PRICE_STEPS: usize = 60;
// Crit levels per band.
const BAND_WIDTH: usize = 4;
// Nodes a neighbourhood may take before the next one.
const HOOD_NODES: u64 = 200_000;

impl Forge {
    /// Whether the exact search can bound this order (see the module note).
    pub(crate) fn exact_form(&self) -> Option<ProductForm> {
        let d = self.damage.as_ref()?;
        let form = d.product_form()?;
        if self.pro_max > 0 || !self.pets.is_empty() || self.fixed_illegal {
            return None;
        }
        if self.targets.iter().any(|t| t.absolute || t.goal <= 0) {
            return None;
        }
        if self.set_grants.iter().flatten().any(|g| g.passive.iter().any(|&v| v != 0)) {
            return None;
        }
        // A crit must never hit less than the normal hit of its lines.
        if form.groups.iter().any(|g| g.base_crit > 0 && (g.crit_base < g.norm_base || g.crit_lines < g.norm_lines)) {
            return None;
        }
        for &s in &self.free_slots {
            for &i in &self.pools[s] {
                let it = &self.items[i as usize];
                if !it.runes.is_empty() || it.passive.is_some() || it.pro_runes.as_ref().is_some_and(|r| !r.is_empty()) {
                    return None;
                }
                // The set bound reads Dofus slots as one group without set pieces.
                if s >= DOFUS_FIRST && it.set.is_some() {
                    return None;
                }
            }
        }
        Some(form)
    }

    // The stats of build `g` with points `alloc`, general Damage not yet
    // folded into the elements (as the items carry it).
    fn raw_stats(&self, g: &[i32; NSLOT], alloc: &[i64; 6]) -> Vec60 {
        let worn = self.worn(g, NSLOT);
        let mut pre = worn.pre;
        for &(st, n) in &worn.sets[..worn.set_len] {
            add_into(&mut pre, &self.set_bonus[st][n]);
        }
        for c in 0..6 {
            pre[VIT + c] += alloc[c];
        }
        pre
    }

    fn target_lin(&self, t: &Target) -> Lin {
        let mut coef = vec![(t.idx, 1.0)];
        let mut chars = [0.0; 6];
        let mut konst = 0.0;
        match t.idx {
            i if (VIT..=AGI).contains(&i) => chars[i - VIT] = 1.0,
            MAXHP => {
                coef.push((VIT, 1.0));
                chars[0] = 1.0;
                konst = base_hp(self.level) as f64;
            }
            INITIATIVE => {
                for (c, w) in chars.iter_mut().enumerate().skip(2) {
                    coef.push((VIT + c, 1.0));
                    *w = 1.0;
                }
            }
            DODGE | LOCK => {
                coef.push((AGI, 0.1));
                chars[5] = 0.1;
            }
            PODS => {
                coef.push((STR, 5.0));
                chars[2] = 5.0;
            }
            PROSPECTING => {
                coef.push((CHA, 0.1));
                chars[4] = 0.1;
            }
            i if (AP_REDUCTION..=MP_PARRY).contains(&i) => {
                coef.push((WIS, 0.1));
                chars[1] = 0.1;
            }
            _ => {}
        }
        if t.add_power {
            coef.push((POWER, 1.0));
        }
        let exo = self.exo_max > 0
            && match t.idx {
                AP => self.exo_ap,
                MP => self.exo_mp,
                RANGE => self.exo_range,
                SUMMONS => self.exo_summons,
                _ => false,
            };
        let budget = stat_budget(self.level);
        let points = (0..6).filter(|&c| chars[c] > 0.0).map(|c| chars[c] * Forge::affordable(c, 0, budget) as f64).sum();
        Lin { coef, konst, goal: t.goal as f64, exo: if exo { 1.0 } else { 0.0 }, chars, points }
    }

    pub(crate) fn exact_build(&self, start: &[i32; NSLOT], seed: u64) -> Option<Box<Search>> {
        let form = self.exact_form()?;
        let x0 = self.raw_stats(start, &self.evaluate(start).alloc);
        let mut folded = x0;
        for i in ELEM_DMG_FIRST..=ELEM_DMG_LAST {
            folded[i] += folded[DAMAGE];
        }
        let s0 = (100 + folded[form.kind]) as f64;
        let r0 = form.range.map_or(100.0, |r| (100 + folded[r]) as f64);
        if s0 <= 0.0 || r0 <= 0.0 {
            return None;
        }

        // Distinct base crit chances of the lines that crit: one p each.
        let mut crits: Vec<i64> = form.groups.iter().filter(|g| g.base_crit > 0).map(|g| g.base_crit).collect();
        crits.sort_unstable();
        crits.dedup();
        let nb = crits.len();

        let mut lins: Vec<Lin> = self.targets.iter().map(|t| self.target_lin(t)).collect();
        let cc_lin = lins.len();
        lins.push(Lin { coef: vec![(form.crit_chance, 1.0)], konst: 0.0, goal: f64::NEG_INFINITY, exo: 0.0, chars: [0.0; 6], points: 0.0 });
        // Item conditions on stats: one measure per stat, no minimum.
        let mut cond_lin: HashMap<usize, usize> = HashMap::new();
        let mut conds: Vec<Vec<Vec<Check>>> = vec![Vec::new(); self.items.len()];
        let used = self.free_slots.iter().flat_map(|&s| self.pools[s].iter().copied()).chain(self.fixed.iter().copied().filter(|&i| i >= 0));
        for i in used {
            let item = &self.items[i as usize];
            if item.conds.is_empty() || !conds[i as usize].is_empty() {
                continue;
            }
            conds[i as usize] = cond_groups(&item.conds)
                .map(|grp| {
                    grp.iter()
                        .map(|c| match (c.kind, c.op) {
                            (CondKind::Level, op) => if compare(self.level, op, c.value) { Check::Maybe } else { Check::Never },
                            (CondKind::ActiveSets, b'<') => Check::FewerSets(c.value),
                            (CondKind::ActiveSets, b'l') => Check::FewerSets(c.value + 1),
                            // A minimum of the order already asks for more.
                            (CondKind::Stat(st), b'<' | b'l') if self.targets.iter().any(|t| t.idx == st && !t.add_power && t.goal >= c.value + i64::from(c.op == b'l')) => Check::Never,
                            (CondKind::Stat(st), op @ (b'>' | b'g' | b'<' | b'l')) => {
                                let d = *cond_lin.entry(st).or_insert_with(|| {
                                    let mut lin = self.target_lin(&condition_target((st, 0)));
                                    lin.goal = f64::NEG_INFINITY;
                                    lins.push(lin);
                                    lins.len() - 1
                                });
                                match op {
                                    b'>' => Check::Above(d, (c.value + 1) as f64),
                                    b'g' => Check::Above(d, c.value as f64),
                                    b'<' => Check::Below(d, (c.value - 1) as f64),
                                    _ => Check::Below(d, c.value as f64),
                                }
                            }
                            _ => Check::Maybe,
                        })
                        .collect()
                })
                .collect();
        }
        let nl = lins.len();
        let ndim = nl + P_B + nb;
        let (pm, pa) = (nl + P_M, nl + P_A);

        // Projections: coefficient lists per dimension.
        let mut coefs: Vec<Vec<(usize, f64)>> = lins.iter().map(|l| l.coef.clone()).collect();
        coefs.resize(ndim, Vec::new());
        coefs[pm].push((form.kind, 1.0 / s0));
        if let Some(r) = form.range {
            coefs[pm].push((r, 1.0 / r0));
        }
        let mut achar = [0.0; 6];
        let mut bchar = vec![[0.0; 6]; nb];
        for g in &form.groups {
            let ch = g.ch_field - VIT;
            let fixed = [g.fixed, form.best, form.damage];
            coefs[pa].push((g.ch_field, g.norm_base / 100.0));
            coefs[pa].push((form.power, g.norm_base / 100.0));
            achar[ch] += g.norm_base / 100.0;
            for &f in &fixed {
                coefs[pa].push((f, g.norm_lines));
            }
            if g.base_crit > 0 {
                let k = crits.iter().position(|&c| c == g.base_crit).unwrap();
                let db = (g.crit_base - g.norm_base) / 100.0;
                let pb = nl + P_B + k;
                coefs[pb].push((g.ch_field, db));
                coefs[pb].push((form.power, db));
                bchar[k][ch] += db;
                for &f in &fixed {
                    coefs[pb].push((f, g.crit_lines - g.norm_lines));
                }
                coefs[pb].push((form.crit_damage, g.crit_lines));
            }
        }
        let project = |v: &Vec60| -> Vec<f64> { coefs.iter().map(|c| c.iter().map(|&(j, w)| w * v[j] as f64).sum()).collect() };

        // Damage levels: every crit chance where some p still moves.
        let (lo_cc, hi_cc) = if form.hit == DamageHit::Expected && nb > 0 { (-crits[nb - 1], 100 - crits[0]) } else { (0, 0) };
        let levels = (hi_cc - lo_cc + 1) as usize;
        let p: Vec<Vec<f64>> = (0..levels)
            .map(|l| {
                crits
                    .iter()
                    .map(|&bc| match form.hit {
                        DamageHit::Crit => 1.0,
                        DamageHit::Normal => 0.0,
                        DamageHit::Expected => ((bc + lo_cc + l as i64) as f64 / 100.0).clamp(0.0, 1.0),
                    })
                    .collect()
            })
            .collect();
        let power = folded[form.power];
        let c: Vec<f64> = p
            .iter()
            .map(|pl| {
                form.groups
                    .iter()
                    .map(|g| {
                        let s = (100 + folded[g.ch_field] + power + g.bonus) as f64 / 100.0;
                        let f = (folded[g.fixed] + folded[form.best]) as f64;
                        let normal = g.norm_base * s + g.norm_lines * f;
                        match crits.iter().position(|&c| c == g.base_crit).filter(|_| g.base_crit > 0) {
                            Some(k) => normal + pl[k] * (g.crit_base * s + g.crit_lines * (f + folded[form.crit_damage] as f64) - normal),
                            None => normal,
                        }
                    })
                    .sum()
            })
            .collect();
        if c.iter().any(|&h| h <= 0.0) {
            return None;
        }
        let wchar: Vec<[f64; 6]> = (0..levels)
            .map(|l| {
                let mut w = achar;
                for k in 0..nb {
                    for ch in 0..6 {
                        w[ch] += p[l][k] * bchar[k][ch];
                    }
                }
                w.map(|v| v / c[l])
            })
            .collect();
        let damage_chars = std::array::from_fn(|ch| wchar.iter().any(|w| w[ch] != 0.0));

        // Groups: every free slot, rings and Dofus as combinations when they
        // share one pool.
        let mut groups: Vec<Group> = Vec::new();
        let single = |s: usize| Group { kind: Kind::Single, slots: vec![s], cands: Vec::new(), required: self.required_identity[s].is_some() };
        let (mut rings, mut dofus) = (Vec::new(), Vec::new());
        for &s in &self.free_slots {
            match s {
                RING1 | RING2 => rings.push(s),
                s if s >= DOFUS_FIRST => dofus.push(s),
                s => groups.push(single(s)),
            }
        }
        for (slots, kind) in [(rings, Kind::Rings), (dofus, Kind::Dofus)] {
            if slots.len() > 1 && slots.iter().all(|&s| self.pools[s] == self.pools[slots[0]] && self.required_identity[s].is_none()) {
                groups.push(Group { kind, slots, cands: Vec::new(), required: false });
            } else {
                groups.extend(slots.into_iter().map(single));
            }
        }
        groups.retain(|g| !self.pools[g.slots[0]].is_empty());
        for g in groups.iter_mut() {
            g.cands = std::iter::once(-1).chain(self.pools[g.slots[0]].iter().copied()).collect();
        }

        let mut bands: Vec<Band> = (0..levels)
            .step_by(BAND_WIDTH)
            .map(|lo| Band { hi: (lo + BAND_WIDTH - 1).min(levels - 1), goal: if lo == 0 { f64::NEG_INFINITY } else { (lo_cc + lo as i64 - 1) as f64 } })
            // A crit chance minimum rules out the bands below it.
            .filter_map(|b| match self.targets.iter().filter(|t| t.idx == form.crit_chance && !t.add_power).map(|t| t.goal).max() {
                Some(min) if lo_cc + (b.hi as i64) < min && b.hi + 1 < levels => None,
                Some(min) => Some(Band { goal: b.goal.max(min as f64), ..b }),
                None => Some(b),
            })
            .collect();
        // One more band over every crit chance, p at its highest: a single
        // bound valid for the whole tree, tried first.
        if bands.len() > 1 {
            let goal = bands.iter().map(|b| b.goal).fold(f64::INFINITY, f64::min);
            bands.push(Band { hi: levels - 1, goal });
        }
        let nbands = bands.len();
        let mut search = Search {
            positions: Vec::new(),
            ndim,
            lins,
            cc_lin,
            proj: Vec::new(),
            sets_of: Vec::new(),
            tier: self.set_bonus.iter().map(|tiers| tiers.iter().map(&project).collect()).collect(),
            members: vec![Vec::new(); self.set_bonus.len()],
            set_at: vec![usize::MAX; self.set_bonus.len()],
            tier_val: Vec::new(),
            lo_cc,
            levels,
            p,
            c,
            wchar,
            damage_chars,
            ln_m0: (s0 * r0 / 10_000.0).ln(),
            p0: project(&x0),
            bands: Vec::new(),
            band_order: Vec::new(),
            band_const: Vec::new(),
            lambda: Vec::new(),
            prices: Vec::new(),
            tables: Vec::new(),
            after: Vec::new(),
            set_after: Vec::new(),
            set_ring2: Vec::new(),
            rings: None,
            conds,
            least_after: Vec::new(),
            open_group: Vec::new(),
            base: None,
            budget: stat_budget(self.level),
            stack: Vec::new(),
            incumbent: 0.0,
            centre: [-2; NSLOT],
            hood_start: 0,
            round: 0,
            rng: 0x9E37_79B9_7F4A_7C15 ^ seed.wrapping_add(1).wrapping_mul(0xD1B5_4A32_D192_ED03),
            found: Vec::new(),
            done: false,
            nodes: 0,
            leaves: 0,
            groups: Vec::new(),
        };

        // Candidates best first by damage at the start build's crit chance,
        // groups whose choice weighs most first.
        search.bands = bands;
        search.lambda = vec![vec![0.0; nl]; nbands];
        let fv = nl + search.band_of(search.level_of(folded[form.crit_chance] as f64));
        let value_of = |i: i32| if i < 0 { 0.0 } else { search.value(fv, &project(&self.items[i as usize].vec)) };
        for g in groups.iter_mut() {
            let mut items: Vec<(f64, i32)> = g.cands[1..].iter().map(|&i| (value_of(i), i)).collect();
            items.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap());
            g.cands = std::iter::once(-1).chain(items.iter().map(|&(_, i)| i)).collect();
        }
        let weight = |g: &Group| {
            let mut v: Vec<f64> = g.cands[1..].iter().map(|&i| value_of(i)).collect();
            v.sort_by(|a, b| b.partial_cmp(a).unwrap());
            v.iter().take(g.slots.len()).map(|x| x.max(0.0)).sum::<f64>() / g.slots.len() as f64
        };
        let mut weighted: Vec<(f64, Group)> = groups.into_iter().map(|g| (weight(&g), g)).collect();
        weighted.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap());
        search.groups = weighted.into_iter().map(|(_, g)| g).collect();
        search.rings = search.groups.iter().position(|g| g.kind == Kind::Rings);
        search.proj = search.groups.iter().map(|g| g.cands.iter().flat_map(|&i| if i < 0 { vec![0.0; ndim] } else { project(&self.items[i as usize].vec) }).collect()).collect();
        search.sets_of = search.groups.iter().map(|g| g.cands.iter().map(|&i| if i < 0 { None } else { self.items[i as usize].set }).collect()).collect();
        for gi in 0..search.groups.len() {
            for k in 1..search.groups[gi].cands.len() {
                if let Some(st) = search.sets_of[gi][k] {
                    match search.members[st].iter_mut().find(|(g, _)| *g == gi) {
                        Some((_, idx)) => idx.push(k),
                        None => search.members[st].push((gi, vec![k])),
                    }
                }
            }
        }
        search.open_group = vec![true; search.groups.len()];
        search.positions = search.groups.iter().enumerate().flat_map(|(gi, g)| (0..g.slots.len()).map(move |k| (gi, k))).collect();
        if search.positions.is_empty() {
            return None;
        }

        // Root: base stats and fixed pieces.
        let mut acc = project(&self.base_pre);
        let mut sets: Vec<(usize, u8)> = Vec::new();
        for &i in self.fixed.iter().filter(|&&i| i >= 0) {
            let it = &self.items[i as usize];
            for (a, b) in acc.iter_mut().zip(project(&it.vec)) {
                *a += b;
            }
            if let Some(st) = it.set {
                search.add_set(&mut acc, &mut sets, st);
            }
        }
        search.build_tables(false);
        let target = self.hall.iter().filter(|h| h.score > 0.0 && h.score < TIER_MET / 2.0).map(|h| h.score).fold(1e-9, f64::max).ln();
        // Every third band is tuned; the ones between start from the last
        // tuned multipliers (any λ ≥ 0 keeps a bound) and take a short pass.
        for b in 0..nbands {
            if b % 3 != 0 && b + 1 != nbands {
                search.lambda[b] = search.lambda[b - 1].clone();
            }
            search.tune(b, &acc, target, if b % 3 == 0 || b + 1 == nbands { TUNE_STEPS } else { TUNE_STEPS / 8 });
        }
        search.build_tables(true);
        search.band_const = (0..nbands).map(|b| search.band_constant(b, [0; 6])).collect();
        let roots: Vec<f64> = (0..nbands).map(|b| search.root_bound(b, &acc, &sets)).collect();
        search.band_order = (0..if nbands > 1 { nbands - 1 } else { nbands }).collect();
        search.band_order.sort_by(|&a, &b| roots[b].partial_cmp(&roots[a]).unwrap());

        let mut genes = self.fixed;
        for g in &search.groups {
            for &s in &g.slots {
                genes[s] = -1;
            }
        }
        let left = search.positions.len() - 1;
        search.base = Some(Frame { pos: 0, acc, sets, genes, prev: 0, order: Vec::new(), cursor: usize::MAX, left });
        Some(Box::new(search))
    }
}

impl Search {
    /// Limits the search to the groups in `open`, every other group keeping
    /// its pieces in `genes`, and starts it over with no aspiration: a
    /// neighbourhood of `genes` searched exactly.
    fn restrict(&mut self, forge: &Forge, genes: &[i32; NSLOT], open: Vec<bool>) {
        let base = self.base.clone().unwrap();
        let (mut acc, mut sets, mut root) = (base.acc, base.sets, base.genes);
        for (gi, g) in self.groups.iter().enumerate() {
            for &s in &g.slots {
                if open[gi] || genes[s] < 0 {
                    continue;
                }
                root[s] = genes[s];
                let it = &forge.items[genes[s] as usize];
                if let Some((g2, k)) = self.groups.iter().enumerate().find_map(|(g2, g)| g.cands.iter().position(|&c| c == genes[s]).map(|k| (g2, k))) {
                    for (a, p) in acc.iter_mut().zip(&self.proj[g2][k * self.ndim..(k + 1) * self.ndim]) {
                        *a += p;
                    }
                }
                if let Some(st) = it.set {
                    self.add_set(&mut acc, &mut sets, st);
                }
            }
        }
        self.open_group = open;
        self.positions = self.groups.iter().enumerate().filter(|&(gi, _)| self.open_group[gi]).flat_map(|(gi, g)| (0..g.slots.len()).map(move |k| (gi, k))).collect();
        self.build_sums();
        self.stack.clear();
        self.done = self.positions.is_empty();
        if !self.done {
            let left = self.positions.len() - 1;
            self.stack.push(Frame { pos: 0, acc, sets, genes: root, prev: 0, order: Vec::new(), cursor: usize::MAX, left });
        }
    }

    // Opens the next neighbourhood of `genes`: groups at random, 2 at first
    // and one more each time as many neighbourhoods as there are groups
    // went by without a better build.
    fn next_hood(&mut self, forge: &Forge, genes: &[i32; NSLOT]) {
        let ng = self.groups.len();
        if self.centre != *genes {
            self.round = 0;
        }
        let k = (2 + self.round as usize / ng).min(ng);
        self.round += 1;
        let mut open = vec![false; ng];
        let mut chosen = 0;
        while chosen < k {
            self.rng ^= self.rng << 13;
            self.rng ^= self.rng >> 7;
            self.rng ^= self.rng << 17;
            let gi = (self.rng % ng as u64) as usize;
            if !open[gi] {
                open[gi] = true;
                chosen += 1;
            }
        }
        self.centre = *genes;
        self.hood_start = self.nodes;
        self.restrict(forge, genes, open);
    }

    fn level_of(&self, cc: f64) -> usize {
        if self.levels == 1 {
            return 0;
        }
        let cc = (cc - 1e-9).ceil() as i64;
        (cc.clamp(self.lo_cc, self.lo_cc + self.levels as i64 - 1) - self.lo_cc) as usize
    }

    fn band_of(&self, level: usize) -> usize {
        self.bands.iter().position(|b| b.hi >= level).unwrap_or(self.bands.len() - 1)
    }

    fn nf(&self) -> usize {
        self.lins.len() + self.bands.len()
    }

    // The minimum of measure `d` in band `b`: the band's crit chance for the
    // crit measure.
    fn goal(&self, b: usize, d: usize) -> f64 {
        if d == self.cc_lin {
            self.bands[b].goal
        } else {
            self.lins[d].goal
        }
    }

    // Value function `f` (a linear measure, or a band after them, its λ
    // folded in) of projections `v`.
    #[inline]
    fn value(&self, f: usize, v: &[f64]) -> f64 {
        let nl = self.lins.len();
        if f < nl {
            return v[f];
        }
        let b = f - nl;
        let mut out = self.damage_value(self.bands[b].hi, v);
        for (d, &w) in self.lambda[b].iter().enumerate() {
            out += w * v[d];
        }
        out
    }

    // The tangent's linear part at damage level `l`.
    #[inline]
    fn damage_value(&self, l: usize, v: &[f64]) -> f64 {
        let nl = self.lins.len();
        let mut h = v[nl + P_A];
        for (k, &p) in self.p[l].iter().enumerate() {
            h += p * v[nl + P_B + k];
        }
        v[nl + P_M] + h / self.c[l]
    }

    fn add_set(&self, acc: &mut [f64], sets: &mut Vec<(usize, u8)>, st: usize) {
        let n = match sets.iter_mut().find(|(s, _)| *s == st) {
            Some((_, n)) => {
                *n += 1;
                *n as usize
            }
            None => {
                sets.push((st, 1));
                1
            }
        };
        let (now, before) = (&self.tier[st][n.min(NSLOT)], &self.tier[st][(n - 1).min(NSLOT)]);
        for d in 0..self.ndim {
            acc[d] += now[d] - before[d];
        }
    }

    fn build_table(&self, f: usize, gi: usize) -> Table {
        let g = &self.groups[gi];
        let n = g.cands.len();
        let raw: Vec<f64> = (0..n).map(|k| if k == 0 { 0.0 } else { self.value(f, &self.proj[gi][k * self.ndim..(k + 1) * self.ndim]) }).collect();
        let mut t = Table { raw, ..Default::default() };
        t.least = t.raw.iter().skip(1).fold(0.0f64, |a, &x| a.min(x));
        let v = &t.raw;
        match g.kind {
            Kind::Single => {
                let (mut best, mut at) = (f64::NEG_INFINITY, 0);
                for (k, &x) in v.iter().enumerate().skip(1) {
                    if x > best {
                        (best, at) = (x, k);
                    }
                }
                if !g.required && best < 0.0 {
                    (best, at) = (0.0, 0);
                }
                (t.whole, t.floor, t.picks) = (best, best, vec![at]);
            }
            Kind::Rings => {
                let mut suf1 = vec![f64::NEG_INFINITY; n + 1];
                let mut arg1 = vec![0usize; n + 1];
                for k in (1..n).rev() {
                    (suf1[k], arg1[k]) = if v[k] >= suf1[k + 1] { (v[k], k) } else { (suf1[k + 1], arg1[k + 1]) };
                }
                // Best pair a ≤ b (the same ring twice only outside a set), one ring, or none.
                let (mut whole, mut floor, mut picks) = (0.0f64, 0.0f64, vec![0, 0]);
                if suf1[1] > whole {
                    (whole, floor, picks) = (suf1[1], 0.0, vec![arg1[1], 0]);
                }
                for a in 1..n {
                    let (mut second, mut b) = (suf1[a + 1], arg1[a + 1]);
                    if self.sets_of[gi][a].is_none() && v[a] > second {
                        (second, b) = (v[a], a);
                    }
                    if v[a] + second > whole {
                        (whole, floor, picks) = (v[a] + second, v[a].min(second), vec![a, b]);
                    }
                }
                (t.whole, t.floor, t.picks) = (whole, floor.max(0.0), picks);
                t.suf1 = suf1;
            }
            Kind::Dofus => {
                let mut tops = vec![[0.0f64; 6]; n];
                let mut cur = [0.0f64; 6];
                let mut cur_at = [0usize; 6];
                for k in (0..n).rev() {
                    tops[k] = cur;
                    let x = v[k].max(0.0);
                    if k >= 1 && x > cur[5] {
                        let mut at = 5;
                        while at > 0 && cur[at - 1] < x {
                            cur[at] = cur[at - 1];
                            cur_at[at] = cur_at[at - 1];
                            at -= 1;
                        }
                        cur[at] = x;
                        cur_at[at] = k;
                    }
                }
                let m = g.slots.len().min(6);
                t.whole = tops[0][..m].iter().sum();
                t.floor = tops[0][m - 1];
                t.picks = cur_at[..m].iter().copied().filter(|&k| k > 0).collect();
                t.tops = tops;
            }
        }
        t
    }

    // The tables of every value function; with `prices`, the slot prices
    // of the set bound are tuned too.
    fn build_tables(&mut self, prices: bool) {
        let ng = self.groups.len();
        self.tables = (0..self.nf()).map(|f| (0..ng).map(|gi| self.build_table(f, gi)).collect()).collect();
        let used: Vec<usize> = (0..self.tier.len()).filter(|&st| !self.members[st].is_empty()).collect();
        for (at, &st) in used.iter().enumerate() {
            self.set_at[st] = at;
        }
        self.tier_val = (0..self.nf()).map(|f| used.iter().flat_map(|&st| (0..=NSLOT).map(move |c| (st, c))).map(|(st, c)| self.value(f, &self.tier[st][c])).collect()).collect();
        self.prices = vec![vec![0.0; ng]; self.nf()];
        if prices {
            self.build_sums();
            for f in 0..self.nf() {
                self.tune_prices(f);
            }
        }
        self.build_sums();
    }

    // What the open groups after each one add, from the tables.
    fn build_sums(&mut self) {
        let ng = self.groups.len();
        let suffix = |per: &Vec<Table>, part: &dyn Fn(usize, &Table) -> f64| {
            let mut out = vec![0.0; ng];
            let mut sum = 0.0;
            for gi in (0..ng).rev() {
                out[gi] = sum;
                if self.open_group[gi] {
                    sum += part(gi, &per[gi]);
                }
            }
            out
        };
        self.after = self.tables.iter().map(|per| suffix(per, &|_, t| t.whole)).collect();
        self.least_after = self.tables.iter().map(|per| suffix(per, &|gi, t| t.least * self.groups[gi].slots.len() as f64)).collect();
        if self.prices.is_empty() {
            self.prices = vec![vec![0.0; ng]; self.nf()];
        }
        let used: Vec<usize> = (0..self.tier.len()).filter(|&st| self.members[st].iter().any(|&(g, _)| self.open_group[g])).collect();
        let all = |f: usize, rest: Rest| used.iter().map(|&st| self.set_gain(f, st, 0, rest)).sum::<f64>() + self.price_constant(f, rest);
        let set_after = (0..self.nf()).map(|f| (0..=ng).map(|gi| all(f, Rest::After(gi.wrapping_sub(1)))).collect()).collect();
        let set_ring2 = match self.rings {
            Some(r) => (0..self.nf()).map(|f| all(f, Rest::Ring2(r))).collect(),
            None => Vec::new(),
        };
        (self.set_after, self.set_ring2) = (set_after, set_ring2);
    }

    // Open slots of group `g2` under `rest`, and the value a set piece there
    // competes with.
    fn open(&self, f: usize, g2: usize, rest: Rest) -> (usize, f64) {
        if !self.open_group[g2] {
            return (0, 0.0);
        }
        let t = &self.tables[f][g2];
        match rest {
            Rest::After(gi) if gi == usize::MAX || g2 > gi => (self.groups[g2].slots.len(), t.floor),
            Rest::Ring2(gi) if g2 > gi => (self.groups[g2].slots.len(), t.floor),
            Rest::Ring2(gi) if g2 == gi => (1, t.suf1[1].max(0.0)),
            _ => (0, 0.0),
        }
    }

    // Σ price × open slots: what the set pieces' prices give back.
    fn price_constant(&self, f: usize, rest: Rest) -> f64 {
        (0..self.groups.len()).map(|g2| self.prices[f][g2] * self.open(f, g2, rest).0 as f64).sum()
    }

    // Most `k` more pieces of set `st`, worn `n` times, can add over the open
    // slots `rest`: the bonus they reach less what each piece gives up
    // against the best its slots can hold and the slot's price, on the
    // cheapest slots; 0 when no more pieces pay off. The prices are a
    // Lagrangian relaxation of "one piece per slot" across sets: any prices
    // ≥ 0 keep it an upper bound, once `price_constant` is added.
    // `After(usize::MAX)` is every group.
    fn set_gain(&self, f: usize, st: usize, n: usize, rest: Rest) -> f64 {
        self.set_pick(f, st, n, rest, None)
    }

    // set_gain; the groups of the pieces it takes go to `picks`.
    fn set_pick(&self, f: usize, st: usize, n: usize, rest: Rest, picks: Option<&mut Vec<usize>>) -> f64 {
        let n = n.min(NSLOT);
        let mut costs = [(0.0f64, 0usize); NSLOT];
        let mut len = 0;
        for (g2, idx) in &self.members[st] {
            let (cap, floor) = self.open(f, *g2, rest);
            if cap == 0 {
                continue;
            }
            let t = &self.tables[f][*g2];
            let price = self.prices[f][*g2];
            // The `cap` (at most 2) cheapest pieces of this group.
            let (mut a, mut b) = (f64::INFINITY, f64::INFINITY);
            for &k in idx {
                let c = floor - t.raw[k] + price;
                if c < a {
                    (a, b) = (c, a);
                } else if c < b {
                    b = c;
                }
            }
            for c in [a, b].into_iter().take(cap.min(2)).filter(|c| c.is_finite()) {
                if len < NSLOT {
                    costs[len] = (c, *g2);
                    len += 1;
                }
            }
        }
        if len == 0 {
            return 0.0;
        }
        let costs = &mut costs[..len];
        costs.sort_unstable_by(|a, b| a.0.partial_cmp(&b.0).unwrap());
        let tiers = &self.tier_val[f][self.set_at[st] * (NSLOT + 1)..];
        let base = tiers[n];
        let (mut best, mut take) = (0.0f64, 0);
        let mut paid = 0.0;
        for (k, cost) in costs.iter().enumerate().take(NSLOT - n) {
            paid += cost.0;
            let gain = tiers[n + k + 1] - base - paid;
            if gain > best {
                (best, take) = (gain, k + 1);
            }
        }
        if let Some(p) = picks {
            p.extend(costs[..take].iter().map(|&(_, g)| g));
        }
        best
    }

    // Subgradient descent on the slot prices of value function `f` at the
    // root, no set worn: keeps the prices whose set part was lowest.
    fn tune_prices(&mut self, f: usize) {
        let used: Vec<usize> = (0..self.tier.len()).filter(|&st| !self.members[st].is_empty()).collect();
        if used.len() < 2 {
            return;
        }
        let ng = self.groups.len();
        let rest = Rest::After(usize::MAX);
        let scale = self.tables[f].iter().map(|t| t.floor.abs()).sum::<f64>() / ng as f64;
        let mut best = (f64::INFINITY, self.prices[f].clone());
        for it in 0..PRICE_STEPS {
            let mut load = vec![0.0; ng];
            let mut total = self.price_constant(f, rest);
            let mut picks = Vec::new();
            for &st in &used {
                total += self.set_pick(f, st, 0, rest, Some(&mut picks));
            }
            for g in picks {
                load[g] += 1.0;
            }
            if total < best.0 {
                best = (total, self.prices[f].clone());
            }
            let step = 0.2 * scale / (1.0 + it as f64).sqrt();
            let mut moved = false;
            for (g, &load) in load.iter().enumerate() {
                let sub = self.groups[g].slots.len() as f64 - load;
                let next = (self.prices[f][g] - step * sub.signum() * (sub != 0.0) as u8 as f64).max(0.0);
                moved |= next != self.prices[f][g];
                self.prices[f][g] = next;
            }
            if !moved {
                break;
            }
        }
        self.prices[f] = best.1;
    }

    // The root's optimistic value of `f`, before points and exos.
    fn root_value(&self, f: usize, acc: &[f64], sets: &[(usize, u8)]) -> f64 {
        let all = Rest::After(usize::MAX);
        let mut v = self.value(f, acc) + self.tables[f].iter().map(|t| t.whole).sum::<f64>() + self.set_after[f][0];
        for &(st, n) in sets {
            v += self.set_gain(f, st, n as usize, all) - self.set_gain(f, st, 0, all);
        }
        v
    }

    // The root's bound of band `b`, minimums ignored (their λ kept).
    fn root_bound(&self, b: usize, acc: &[f64], sets: &[(usize, u8)]) -> f64 {
        self.root_value(self.lins.len() + b, acc, sets) + self.band_const[b]
    }

    // What band `b`'s bound adds to the optimistic value: the tangent's
    // constant, the points (from `from` already placed) and the λ terms.
    fn band_constant(&self, b: usize, from: [i64; 6]) -> f64 {
        let hi = self.bands[b].hi;
        self.ln_m0 + self.c[hi].ln() + self.points(b, from).0 + self.lagrange_constant(b) - self.damage_value(hi, &self.p0)
    }

    // What the rest of group `gi` can add after its k-th slot took idx `j`.
    fn group_rest(&self, f: usize, gi: usize, k: usize, j: usize) -> f64 {
        let g = &self.groups[gi];
        let t = &self.tables[f][gi];
        let m = g.slots.len() - k - 1;
        if m == 0 {
            return 0.0;
        }
        match g.kind {
            Kind::Single => 0.0,
            // Any second ring (the set bound reads the same open slot); none
            // after an empty first ring.
            Kind::Rings if j == 0 => 0.0,
            Kind::Rings => t.suf1[1].max(0.0),
            Kind::Dofus => {
                if j == 0 {
                    return 0.0;
                }
                t.tops[j][..m.min(6)].iter().sum()
            }
        }
    }

    fn node_sets(&self, pos: usize) -> NodeSets {
        let (gi, k) = self.positions[pos];
        let g = &self.groups[gi];
        let rest = if g.kind == Kind::Rings && k + 1 < g.slots.len() { Rest::Ring2(gi) } else { Rest::After(gi) };
        NodeSets { rest, base: vec![None; self.nf()], extra: HashMap::default() }
    }

    // Set-bonus part of `f` below a candidate at a node with `sets` worn,
    // the candidate's own set (if any) counted.
    fn sets_part(&self, f: usize, ns: &mut NodeSets, sets: &[(usize, u8)], cand_set: Option<usize>) -> f64 {
        let base = match ns.base[f] {
            Some(v) => v,
            None => {
                let mut v = match ns.rest {
                    Rest::After(gi) => self.set_after[f][gi + 1],
                    Rest::Ring2(_) => self.set_ring2[f],
                };
                for &(st, n) in sets {
                    v += self.set_gain(f, st, n as usize, ns.rest) - self.set_gain(f, st, 0, ns.rest);
                }
                ns.base[f] = Some(v);
                v
            }
        };
        let Some(st) = cand_set else { return base };
        let key = (f as u64) << 32 | st as u64;
        let extra = match ns.extra.get(&key) {
            Some(&v) => v,
            None => {
                let n = sets.iter().find(|(s, _)| *s == st).map_or(0, |&(_, n)| n as usize);
                let v = self.set_gain(f, st, n + 1, ns.rest) - self.set_gain(f, st, n, ns.rest);
                ns.extra.insert(key, v);
                v
            }
        };
        base + extra
    }

    // Optimistic value of `f` below a candidate (idx `j` at `pos`, already in
    // `acc`), before points and exos.
    fn optimistic(&self, f: usize, ns: &mut NodeSets, c: &Cand) -> f64 {
        let Cand { acc, sets, set: cand_set, pos, j } = *c;
        let (gi, k) = self.positions[pos];
        self.value(f, acc) + self.group_rest(f, gi, k, j) + self.after[f][gi] + self.sets_part(f, ns, sets, cand_set)
    }

    // Most the points add to band `b` (its λ included), from the points
    // already placed in `from`, and where they go.
    fn points(&self, b: usize, from: [i64; 6]) -> (f64, [i64; 6]) {
        let mut w = self.wchar[self.bands[b].hi];
        for (d, lin) in self.lins.iter().enumerate() {
            for (wc, ch) in w.iter_mut().zip(lin.chars) {
                *wc += self.lambda[b][d] * ch;
            }
        }
        let mut alloc = from;
        let spent: i64 = (0..6).map(|c| point_cost(CHARS[c], alloc[c])).sum();
        let mut free = self.budget - spent;
        let mut total: f64 = (0..6).map(|c| w[c] * alloc[c] as f64).sum();
        // Greedy by gain per point (each characteristic's price only rises),
        // the last partial step counted whole: never below the best split.
        loop {
            let mut pick: Option<(usize, i64, i64, f64)> = None;
            for c in 0..6 {
                if w[c] <= 0.0 {
                    continue;
                }
                let unit = point_cost(CHARS[c], alloc[c] + 1) - point_cost(CHARS[c], alloc[c]);
                let room = if c >= 2 && alloc[c] < 300 { 100 - alloc[c] % 100 } else { i64::MAX / 4 };
                let ratio = w[c] / unit as f64;
                if pick.is_none_or(|p| ratio > p.3) {
                    pick = Some((c, room, unit, ratio));
                }
            }
            let Some((c, room, unit, ratio)) = pick else { break };
            let n = (free / unit).min(room);
            alloc[c] += n;
            free -= n * unit;
            total += w[c] * n as f64;
            if n < room {
                total += ratio * free as f64;
                break;
            }
        }
        (total, alloc)
    }

    // Σ λ (constant + exo − minimum) over the minimums of band `b`.
    fn lagrange_constant(&self, b: usize) -> f64 {
        self.lins
            .iter()
            .enumerate()
            .filter(|&(d, _)| self.lambda[b][d] > 0.0)
            .map(|(d, lin)| self.lambda[b][d] * (lin.konst + lin.exo - self.goal(b, d)))
            .sum()
    }

    // Band `b`'s root bound without set bonuses, and the measures of the
    // relaxed problem's best build (points and exos included).
    fn tune_bound(&self, b: usize, acc: &[f64]) -> (f64, Vec<f64>) {
        let f = self.lins.len() + b;
        let hi = self.bands[b].hi;
        let tables: Vec<Table> = (0..self.groups.len()).map(|gi| self.build_table(f, gi)).collect();
        let mut x = acc.to_vec();
        for (gi, t) in tables.iter().enumerate() {
            for &k in t.picks.iter().filter(|&&k| k > 0) {
                let pj = &self.proj[gi][k * self.ndim..(k + 1) * self.ndim];
                for d in 0..self.ndim {
                    x[d] += pj[d];
                }
            }
        }
        let (points, alloc) = self.points(b, [0; 6]);
        let bound = self.value(f, acc) + tables.iter().map(|t| t.whole).sum::<f64>() + points + self.lagrange_constant(b) + self.ln_m0 + self.c[hi].ln() - self.damage_value(hi, &self.p0);
        let have = self.lins.iter().enumerate().map(|(d, lin)| x[d] + lin.konst + lin.exo + (0..6).map(|c| lin.chars[c] * alloc[c] as f64).sum::<f64>()).collect();
        (bound, have)
    }

    // Subgradient descent on band `b`'s multipliers at the root: each step
    // takes the best build of the relaxed problem and moves every λ toward
    // the minimums it misses or overshoots (Polyak steps toward `target`,
    // the best build's log-damage, each minimum measured relative to
    // itself). Keeps the λ whose bound was lowest. Set bonuses stay out.
    fn tune(&mut self, b: usize, acc: &[f64], target: f64, steps: usize) {
        let nl = self.lins.len();
        let goals: Vec<usize> = (0..nl).filter(|&d| self.goal(b, d) > 0.0).collect();
        if goals.is_empty() {
            return;
        }
        let mut best = (f64::INFINITY, self.lambda[b].clone());
        let (mut alpha, mut stale) = (1.0, 0);
        for _ in 0..steps {
            let (bound, have) = self.tune_bound(b, acc);
            if bound < best.0 - 1e-7 {
                best = (bound, self.lambda[b].clone());
                stale = 0;
            } else {
                stale += 1;
                if stale >= 8 {
                    alpha /= 2.0;
                    stale = 0;
                }
            }
            let gap = bound - target;
            let mut g = vec![0.0; nl];
            let mut norm = 0.0;
            for &d in &goals {
                let goal = self.goal(b, d);
                g[d] = (have[d] - goal) / goal.max(1.0);
                if self.lambda[b][d] <= 0.0 && g[d] > 0.0 {
                    g[d] = 0.0;
                }
                norm += g[d] * g[d];
            }
            if norm <= 0.0 || alpha < 1e-6 {
                break;
            }
            let step = alpha * gap.max(1e-4) / norm;
            for &d in &goals {
                let goal = self.goal(b, d);
                self.lambda[b][d] = (self.lambda[b][d] - step * g[d] / goal.max(1.0)).max(0.0);
            }
        }
        self.lambda[b] = best.1;
    }

    // Upper bound on the log-damage of anything below a candidate: the
    // first band above `target` (bands highest first at the root), or the
    // highest band bound when none is. None when no build below it can meet
    // every minimum.
    fn bound(&self, ns: &mut NodeSets, c: &Cand, target: f64, needed: [i64; 6]) -> Option<f64> {
        let nl = self.lins.len();
        let band_ub = |b: usize, ns: &mut NodeSets, amounts: [i64; 6]| {
            let konst = if amounts == [0; 6] { self.band_const[b] } else { self.band_constant(b, amounts) };
            self.optimistic(nl + b, ns, c) + konst
        };
        if self.bands.len() > 1 {
            let ub = band_ub(self.bands.len() - 1, ns, needed);
            if ub <= target {
                return Some(ub);
            }
        }
        let mut amounts = needed;
        let mut reserved: [i64; 6] = std::array::from_fn(|c| point_cost(CHARS[c], needed[c]));
        for (d, lin) in self.lins.iter().enumerate() {
            if !lin.goal.is_finite() {
                continue;
            }
            let gear = self.optimistic(d, ns, c) + lin.konst + lin.exo;
            if gear + lin.points < lin.goal - 1e-9 {
                return None;
            }
            let short = lin.goal - gear;
            if short > 1e-9 {
                let mut feeding = (0..6).filter(|&c| lin.chars[c] > 0.0);
                if let (Some(c), None) = (feeding.next(), feeding.next()) {
                    if !self.damage_chars[c] {
                        let amount = (short / lin.chars[c] - 1e-9).ceil() as i64;
                        amounts[c] = amounts[c].max(amount);
                        reserved[c] = point_cost(CHARS[c], amounts[c]);
                    }
                }
            }
        }
        if reserved.iter().sum::<i64>() > self.budget {
            return None;
        }
        let cc = if self.bands.len() > 1 { self.optimistic(self.cc_lin, ns, c) } else { f64::INFINITY };
        let mut top = f64::NEG_INFINITY;
        for &b in &self.band_order {
            let band = &self.bands[b];
            if band.goal > cc + 1e-9 {
                continue;
            }
            let ub = band_ub(b, ns, amounts);
            if ub > target {
                return Some(ub);
            }
            top = top.max(ub);
        }
        Some(top)
    }

    // Whether every condition of the items in `genes` can still hold below
    // a candidate: a "more than" within reach of the optimistic value, a
    // "less than" above the least the stat can end at.
    // The characteristic points the conditions surely need come back.
    fn conditions_possible(&self, genes: &[i32; NSLOT], ns: &mut NodeSets, cand: &Cand) -> Option<[i64; 6]> {
        let Cand { acc, sets, set: cand_set, pos, .. } = *cand;
        let (gi, k) = self.positions[pos];
        let active = sets.iter().filter(|&&(st, n)| n as usize + usize::from(cand_set == Some(st)) >= 2).count() as i64;
        let mut amounts = [0i64; 6];
        for &i in genes.iter().filter(|&&i| i >= 0) {
            for grp in &self.conds[i as usize] {
                if let [Check::Above(d, v)] = grp[..] {
                    let lin = &self.lins[d];
                    let mut feeding = (0..6).filter(|&c| lin.chars[c] > 0.0);
                    if let (Some(c), None, [_]) = (feeding.next(), feeding.next(), &lin.coef[..]) {
                        let gear = self.optimistic(d, ns, cand) + lin.konst + lin.exo;
                        let short = v - gear;
                        if short > 1e-9 {
                            amounts[c] = amounts[c].max((short / lin.chars[c] - 1e-9).ceil() as i64);
                        }
                        continue;
                    }
                }
                let holds = grp.iter().any(|c| match *c {
                    Check::Maybe => true,
                    Check::Never => false,
                    Check::Above(d, v) => {
                        let lin = &self.lins[d];
                        self.optimistic(d, ns, cand) + lin.konst + lin.exo + lin.points >= v - 1e-9
                    }
                    Check::Below(d, v) => {
                        let rest = (self.groups[gi].slots.len() - k - 1) as f64 * self.tables[d][gi].least;
                        acc[d] + self.lins[d].konst + rest + self.least_after[d][gi] <= v + 1e-9
                    }
                    Check::FewerSets(v) => active < v,
                });
                if !holds {
                    return None;
                }
            }
        }
        let spent: i64 = (0..6).map(|c| point_cost(CHARS[c], amounts[c])).sum();
        (spent <= self.budget).then_some(amounts)
    }

    // Candidate indices position `pos` may take after `prev` in its group:
    // items best first, then the empty slot.
    fn allowed(&self, pos: usize, prev: usize) -> Vec<usize> {
        let (gi, k) = self.positions[pos];
        let g = &self.groups[gi];
        let n = g.cands.len();
        match (g.kind, k) {
            (Kind::Single, _) | (_, 0) => (1..n).chain((!g.required).then_some(0)).collect(),
            (_, _) if prev == 0 => vec![0],
            (Kind::Rings, _) => (prev..n).chain(std::iter::once(0)).collect(),
            (Kind::Dofus, _) => (prev + 1..n).chain(std::iter::once(0)).collect(),
        }
    }

    // The projections below a candidate, into `acc`, and its set.
    fn child_acc(&self, frame: &Frame, j: usize, acc: &mut [f64]) -> Option<usize> {
        let (gi, _) = self.positions[frame.pos];
        acc.copy_from_slice(&frame.acc);
        if j == 0 {
            return None;
        }
        let pj = &self.proj[gi][j * self.ndim..(j + 1) * self.ndim];
        for d in 0..self.ndim {
            acc[d] += pj[d];
        }
        let st = self.sets_of[gi][j]?;
        let n = frame.sets.iter().find(|(s, _)| *s == st).map_or(0, |&(_, n)| n as usize) + 1;
        let (now, before) = (&self.tier[st][n.min(NSLOT)], &self.tier[st][(n - 1).min(NSLOT)]);
        for d in 0..self.ndim {
            acc[d] += now[d] - before[d];
        }
        Some(st)
    }

    // The node below a candidate: its projections and sets.
    fn child(&self, forge: &Forge, frame: &Frame, j: usize) -> (Vec<f64>, Vec<(usize, u8)>, Option<usize>) {
        let (gi, _) = self.positions[frame.pos];
        let item = self.groups[gi].cands[j];
        let mut acc = frame.acc.clone();
        let mut sets = frame.sets.clone();
        let mut cand_set = None;
        if item >= 0 {
            let pj = &self.proj[gi][j * self.ndim..(j + 1) * self.ndim];
            for d in 0..self.ndim {
                acc[d] += pj[d];
            }
            cand_set = forge.items[item as usize].set;
            if let Some(st) = cand_set {
                self.add_set(&mut acc, &mut sets, st);
            }
        }
        (acc, sets, cand_set)
    }

    /// Runs until `budget` nodes are spent or the tree is done; builds
    /// better than the incumbent go to `found`.
    pub(crate) fn run(&mut self, forge: &Forge, budget: u64) {
        let stop = self.nodes + budget;
        while self.nodes < stop {
            let Some(top) = self.stack.last() else {
                self.done = true;
                return;
            };
            let target = self.incumbent.max(1e-9).ln() + 1e-12;
            if top.cursor == usize::MAX {
                // Expand: bound every candidate, keep the ones that can still win.
                let frame = self.stack.pop().unwrap();
                let (gi, k) = self.positions[frame.pos];
                let slot = self.groups[gi].slots[k];
                let mut ns = self.node_sets(frame.pos);
                let mut order: Vec<(f64, u32)> = Vec::new();
                let mut acc = vec![0.0; self.ndim];
                for j in self.allowed(frame.pos, frame.prev) {
                    self.nodes += 1;
                    let cand_set = self.child_acc(&frame, j, &mut acc);
                    // The set part reads the node's sets before the candidate's piece.
                    let mut genes = frame.genes;
                    genes[slot] = self.groups[gi].cands[j];
                    let c = Cand { acc: &acc, sets: &frame.sets, set: cand_set, pos: frame.pos, j };
                    let Some(needed) = self.conditions_possible(&genes, &mut ns, &c) else { continue };
                    let Some(ub) = self.bound(&mut ns, &c, target, needed) else { continue };
                    if ub <= target {
                        continue;
                    }
                    if !forge.valid(&genes) {
                        continue;
                    }
                    if frame.left == 0 {
                        self.leaves += 1;
                        let ind = forge.make(genes);
                        if ind.score > self.incumbent + 1e-9 && ind.score < TIER_MET / 2.0 {
                            self.incumbent = ind.score;
                            self.found.push(genes);
                        }
                        continue;
                    }
                    order.push((ub, j as u32));
                }
                order.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap());
                self.stack.push(Frame { order, cursor: 0, ..frame });
                continue;
            }
            // Descend into the next candidate still worth it.
            let top = self.stack.last_mut().unwrap();
            let Some(&(ub, j)) = top.order.get(top.cursor) else {
                self.stack.pop();
                continue;
            };
            top.cursor += 1;
            if ub <= target {
                // Sorted: nothing after it can win either.
                top.cursor = top.order.len();
                continue;
            }
            let top = self.stack.last().unwrap();
            let (gi, k) = self.positions[top.pos];
            let (acc, sets, _) = self.child(forge, top, j as usize);
            let mut genes = top.genes;
            genes[self.groups[gi].slots[k]] = self.groups[gi].cands[j as usize];
            let next = top.pos + 1;
            let prev = if self.positions[next].0 == gi { j as usize } else { 0 };
            let left = top.left - 1;
            self.stack.push(Frame { pos: next, acc, sets, genes, prev, order: Vec::new(), cursor: usize::MAX, left });
        }
    }
}

impl Forge {
    /// Runs the exact search for up to `budget` nodes: neighbourhoods of the
    /// best build met so far, a few groups of slots chosen at random and
    /// searched exactly, the rest kept. `seed` drives the choice, so
    /// parallel Forges search different ones. Builds it finds join the hall
    /// and the first island. Returns the nodes it visited: 0 when the order
    /// has no exact search (see `exact_form`) or no build meets it yet.
    pub fn exact_step(&mut self, budget: u64, seed: u64) -> u64 {
        if self.exact_done {
            return 0;
        }
        if self.exact.is_none() && self.exact_form().is_none() {
            self.exact_done = true;
            return 0;
        }
        let best = self.hall.iter().filter(|h| h.score > 0.0 && h.score < TIER_MET / 2.0).max_by(|a, b| a.score.partial_cmp(&b.score).unwrap()).map(|h| (h.genes, h.score));
        let Some((genes, score)) = best else { return 0 };
        if self.exact.is_none() {
            match self.exact_build(&genes, seed) {
                Some(s) => self.exact = Some(s),
                None => {
                    self.exact_done = true;
                    return 0;
                }
            }
        }
        let mut s = self.exact.take().unwrap();
        s.incumbent = s.incumbent.max(score);
        if s.done || s.nodes - s.hood_start > HOOD_NODES || s.centre != genes {
            s.next_hood(self, &genes);
        }
        let before = s.nodes;
        s.run(self, budget);
        let found: Vec<Individual> = s.found.drain(..).map(|g| self.make(g)).collect();
        if !found.is_empty() {
            self.settle_into_population(&found);
            self.merge_into_hall(found);
            self.reported.take();
        }
        let spent = (s.nodes - before).max(1);
        self.exact = Some(s);
        spent
    }

    /// Whether this order runs the exact search (damage mode it can bound).
    pub fn has_exact(&self) -> bool {
        !self.exact_done && (self.exact.is_some() || self.exact_form().is_some())
    }

    /// Nodes and leaves the exact search has visited, and whether it is done.
    pub fn exact_stats(&self) -> (u64, u64, bool) {
        self.exact.as_ref().map_or((0, 0, self.exact_done), |s| (s.nodes, s.leaves, self.exact_done))
    }
}

#[cfg(test)]
impl Forge {
    // The whole tree at once, to the end: every group open around `genes`.
    fn exact_all(&mut self, genes: &[i32; NSLOT]) -> Box<Search> {
        let mut s = self.exact_build(genes, 0).expect("the order has an exact search");
        s.restrict(self, genes, vec![true; s.groups.len()]);
        while !s.done {
            s.run(self, u64::MAX);
        }
        s
    }
}

#[cfg(test)]
impl Search {
    // The bound below each piece of `genes` on its way down the tree (after
    // a restrict with every group open), or None where the search would cut
    // it.
    fn path_bounds(&self, forge: &Forge, genes: &[i32; NSLOT]) -> Vec<Option<f64>> {
        let mut frame = self.stack[0].clone();
        let mut want: Vec<usize> = Vec::new();
        for g in &self.groups {
            let mut idx: Vec<usize> = g.slots.iter().map(|&s| g.cands.iter().position(|&c| c == genes[s]).expect("a pool item")).collect();
            if g.kind != Kind::Single {
                idx.sort_by_key(|&k| if k == 0 { usize::MAX } else { k });
            }
            want.extend(idx);
        }
        let mut out = Vec::new();
        for (pos, &j) in want.iter().enumerate() {
            frame.pos = pos;
            let (gi, k) = self.positions[pos];
            if !self.allowed(pos, frame.prev).contains(&j) {
                out.push(None);
                break;
            }
            let mut ns = self.node_sets(pos);
            let (acc, sets, cand_set) = self.child(forge, &frame, j);
            let mut next = frame.genes;
            next[self.groups[gi].slots[k]] = self.groups[gi].cands[j];
            let c = Cand { acc: &acc, sets: &frame.sets, set: cand_set, pos, j };
            let needed = self.conditions_possible(&next, &mut ns, &c);
            out.push(needed.and_then(|n| self.bound(&mut ns, &c, f64::INFINITY, n)));
            frame.prev = if pos + 1 < self.positions.len() && self.positions[pos + 1].0 == gi { j } else { 0 };
            (frame.acc, frame.sets, frame.genes) = (acc, sets, next);
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::optimizer_types::{CatalogCondition, CatalogItem, CatalogSet, DamageConfig, DamageHit, DamageLine, DamageSpell, ExoConfig, OptimizerBuildBase, OptimizerConfig, StatConfig};

    const SLOTS: [&str; 5] = ["hat", "belt", "amulet", "boots", "ring"];
    const STATS: [(&str, i64); 8] = [("Strength", 60), ("Earth Damage", 12), ("Power", 40), ("% Critical", 6), ("Critical Damage", 10), ("AP", 1), ("% Spell Damage", 6), ("Vitality", 200)];

    struct Rng(u64);
    impl Rng {
        fn next(&mut self, n: u64) -> u64 {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 7;
            self.0 ^= self.0 << 17;
            self.0 % n
        }
    }

    // A small random catalog: five items per slot with two or three random
    // stats, two sets across the slots, an item asking for little AP.
    fn catalog(seed: u64) -> (Vec<CatalogItem>, Vec<CatalogSet>) {
        let mut rng = Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1);
        let mut items = Vec::new();
        let mut members: [Vec<i64>; 2] = [Vec::new(), Vec::new()];
        for (si, slot) in SLOTS.iter().enumerate() {
            for k in 0..5 {
                let id = (si * 10 + k + 1) as i64;
                let effects = (0..2 + rng.next(2))
                    .map(|_| {
                        let (stat, top) = STATS[rng.next(STATS.len() as u64) as usize];
                        ItemEffect { stat: stat.to_string(), min: 1 + rng.next(top as u64) as i64, max: 0, effect_id: None }
                    })
                    .collect();
                let set = match rng.next(4) {
                    0 => Some(0),
                    1 => Some(1),
                    _ => None,
                };
                if let Some(st) = set {
                    members[st].push(id);
                }
                let conditions = (si == 0 && k == 0).then(|| vec![CatalogCondition { stat: "AP".to_string(), operator: "<".to_string(), value: 9, alternatives: vec![] }]);
                items.push(CatalogItem {
                    ankama_id: id, name: format!("Item {id}"), level: 190, item_type: "Misc".to_string(), slot: slot.to_string(), effects, conditions, set_id: set.map(|s| 100 + s as i64),
                    identity_id: None, forge_runes: None, forge_pro_runes: None, forge_locked: false, stat_caps: None, restriction: None, only_set: None, enhanceable: None, crit_chance: None, crit_bonus: None, max_range: None,
                });
            }
        }
        let bonus = |stat: &str, v: i64| vec![ItemEffect { stat: stat.to_string(), min: v, max: 0, effect_id: None }];
        let sets = vec![
            CatalogSet { ankama_id: 100, items: members[0].clone(), bonuses: HashMap::from([("2".to_string(), bonus("Strength", 40)), ("3".to_string(), bonus("Power", 90))]), dofus_id: None },
            CatalogSet { ankama_id: 101, items: members[1].clone(), bonuses: HashMap::from([("2".to_string(), bonus("% Critical", 15)), ("3".to_string(), bonus("Earth Damage", 25))]), dofus_id: None },
        ];
        (items, sets)
    }

    fn order(ap: i64) -> OptimizerConfig {
        OptimizerConfig {
            stats: if ap > 0 { vec![StatConfig { stat: "ap".to_string(), goal: ap, weight: 0, max: None, absolute: false }] } else { vec![] },
            exo: ExoConfig { ap: false, mp: false, range: false, summons: false, only_on_ring: true, max_count: 0 },
            max_level: 200,
            locked_slots: ALL_SLOTS.iter().filter(|s| !["hat", "belt", "amulet", "boots", "ring1", "ring2"].contains(s)).map(|s| s.to_string()).collect(),
            assume_fully_scrolled: false,
            banned_items: vec![],
            banned_types: vec![],
            required_items: vec![],
            passive_effects: vec![],
            pro_exo_max: 0,
            pro_exo_weight: 30,
            pro_exo_lines: vec![],
            pro_exo_caps: HashMap::new(),
            damage: Some(DamageConfig {
                hit: DamageHit::Expected,
                spells: vec![DamageSpell {
                    crit_chance: 15,
                    normal: vec![DamageLine { element: "earth".into(), base: 30.0, share: 1.0 }],
                    crit: vec![DamageLine { element: "earth".into(), base: 38.0, share: 1.0 }],
                    ..Default::default()
                }],
            }),
            pet_bonuses: vec![],
            transcendence: false,
            islands: 2,
            prune: false,
        }
    }

    fn forge(seed: u64, ap: i64) -> Forge {
        let (items, sets) = catalog(seed);
        let base = OptimizerBuildBase { level: 200, allocated: Default::default(), scrolled: Default::default(), equipped: HashMap::new(), runes: HashMap::new() };
        let mut f = Forge::new(order(ap), items, sets, base, seed);
        for _ in 0..3 {
            f.run_generation();
        }
        f
    }

    // Every valid build of the free slots that meets the order, and its score.
    fn every_build(f: &Forge) -> Vec<([i32; NSLOT], f64)> {
        let mut out = Vec::new();
        let slots = f.free_slots.clone();
        let mut genes = f.fixed;
        fn walk(f: &Forge, slots: &[usize], at: usize, genes: &mut [i32; NSLOT], out: &mut Vec<([i32; NSLOT], f64)>) {
            if at == slots.len() {
                if f.valid(genes) {
                    let score = f.make(*genes).score;
                    if score > 0.0 && score < TIER_MET / 2.0 {
                        out.push((*genes, score));
                    }
                }
                return;
            }
            for i in std::iter::once(-1).chain(f.pools[slots[at]].iter().copied()) {
                genes[slots[at]] = i;
                walk(f, slots, at + 1, genes, out);
            }
        }
        walk(f, &slots, 0, &mut genes, &mut out);
        out
    }

    fn start(f: &Forge) -> [i32; NSLOT] {
        f.hall.iter().find(|h| h.score > 0.0 && h.score < TIER_MET / 2.0).expect("a met build").genes
    }

    #[test]
    fn the_bounds_never_cut_a_build_that_scores_more() {
        for seed in 1..=6 {
            let f = forge(seed, 8);
            let Some(_) = f.hall.iter().find(|h| h.score > 0.0 && h.score < TIER_MET / 2.0) else { continue };
            let mut s = f.exact_build(&start(&f), 0).expect("supported");
            s.restrict(&f, &start(&f), vec![true; s.groups.len()]);
            for (genes, score) in every_build(&f) {
                for (pos, ub) in s.path_bounds(&f, &genes).into_iter().enumerate() {
                    let ub = ub.unwrap_or_else(|| panic!("seed {seed}: a build scoring {score} cut at position {pos}"));
                    assert!(ub >= score.ln() - 1e-9, "seed {seed}: bound {} under {score} at position {pos}", ub.exp());
                }
            }
        }
    }

    #[test]
    fn the_whole_tree_finds_the_best_build_that_meets_the_order() {
        for seed in 1..=6 {
            for ap in [0, 8] {
                let mut f = forge(seed, ap);
                let all = every_build(&f);
                let Some(&(_, best)) = all.iter().max_by(|a, b| a.1.partial_cmp(&b.1).unwrap()) else { continue };
                let from = start(&f);
                let s = f.exact_all(&from);
                let found = s.incumbent.max(f.make(from).score);
                assert!((found - best).abs() < 1e-6 * best, "seed {seed} ap {ap}: found {found}, best {best}");
                for g in &s.found {
                    let e = f.evaluate(g);
                    assert!(e.meets_required && e.conditions_ok, "seed {seed}: a build off the order");
                }
            }
        }
    }

    #[test]
    fn exact_steps_feed_the_forge_results() {
        let mut f = forge(3, 8);
        let best = every_build(&f).into_iter().map(|(_, s)| s).fold(0.0, f64::max);
        assert!(f.has_exact());
        for _ in 0..200 {
            assert!(f.exact_step(5_000, 1) > 0);
        }
        let r = f.results().into_iter().find(|r| r.meets_required).expect("a met build");
        f.verify(&r).unwrap();
        assert!((r.score - best).abs() < 1e-6 * best, "results {} best {best}", r.score);
    }

    #[test]
    fn orders_it_cannot_bound_keep_the_plain_search() {
        let (items, sets) = catalog(1);
        let mut cfg = order(0);
        cfg.damage = None;
        let base = OptimizerBuildBase { level: 200, allocated: Default::default(), scrolled: Default::default(), equipped: HashMap::new(), runes: HashMap::new() };
        let mut f = Forge::new(cfg.clone(), items.clone(), sets.clone(), base.clone(), 1);
        assert!(f.exact_form().is_none());
        cfg.damage = Some(DamageConfig { hit: DamageHit::Expected, spells: vec![DamageSpell { weapon: true, ..Default::default() }] });
        let g = Forge::new(cfg, items, sets, base, 1);
        assert!(g.exact_form().is_none());
        f.run_generation();
        assert!(!f.has_exact());
        assert_eq!(f.exact_step(1_000, 0), 0);
    }
}
