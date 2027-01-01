// Hard orders against the real catalog, every Forge feature at once: tight
// minimums, strict caps, required / banned / locked items with runes,
// counted passives, exos, transcendence, pro exos, pet legendary bonuses,
// damage mode in each hit, low levels and an impossible order. Every result
// goes through verify() (the exact compute_stats sheet, damage included) and
// the order's own rules are checked on top.
// Not run by default (real catalog, ~minutes):
//   cargo test --release --test hard_orders -- --ignored --nocapture --test-threads 4
use dofus_forge_optimizer::forge::Forge;
use dofus_forge_optimizer::optimizer_types::{
    BuildResult, CatalogItem, CatalogSet, DamageConfig, DamageHit, DamageLine, DamageSpell, ExoConfig, OptimizerBuildBase, OptimizerConfig, PassiveEffects, PetBonusConfig, StatConfig,
};
use dofus_forge_optimizer::stats::get_stat;
use dofus_forge_optimizer::types::ItemEffect;
use std::collections::HashMap;
use std::sync::OnceLock;
use std::time::Instant;

const REQUIRED_AMULET: i64 = 11720; // Celestial Bearbarian Amulet, level 198, +1 AP
const LOCKED_HAT: i64 = 12116; // Celestial Bearbarian Headdress, level 195
const CRIMSON_DOFUS: i64 = 694;

fn catalog() -> &'static (Vec<CatalogItem>, Vec<CatalogSet>) {
    static DATA: OnceLock<(Vec<CatalogItem>, Vec<CatalogSet>)> = OnceLock::new();
    DATA.get_or_init(|| {
        let items = serde_json::from_str(&std::fs::read_to_string("../public/data/en/equipment.json").unwrap()).unwrap();
        let sets = serde_json::from_str(&std::fs::read_to_string("../public/data/en/sets.json").unwrap()).unwrap();
        (items, sets)
    })
}

fn item_of(id: i64) -> &'static CatalogItem {
    catalog().0.iter().find(|i| i.ankama_id == id).unwrap_or_else(|| panic!("item {id} not in the catalog"))
}

fn c(stat: &str, goal: i64, weight: i64, max: Option<i64>) -> StatConfig {
    StatConfig { stat: stat.into(), goal, weight, max, absolute: false }
}
fn strict(stat: &str, goal: i64, weight: i64, max: i64) -> StatConfig {
    StatConfig { stat: stat.into(), goal, weight, max: Some(max), absolute: true }
}
fn eff(stat: &str, v: i64) -> ItemEffect {
    ItemEffect { stat: stat.into(), min: v, max: v, effect_id: None }
}
fn line(element: &str, base: f64, share: f64) -> DamageLine {
    DamageLine { element: element.into(), base, share }
}
fn spell(normal: Vec<DamageLine>, crit: Vec<DamageLine>, crit_chance: i64, range: &str) -> DamageSpell {
    DamageSpell { crit_chance, range: range.into(), normal, crit, ..Default::default() }
}
// The eleven pet bonuses with a stat, every setting, as the page sends them.
fn all_pet_bonuses() -> Vec<PetBonusConfig> {
    let b = |id: &str, value: i64, effects: Vec<ItemEffect>, final_damage: i64| PetBonusConfig { id: id.into(), value, effects, final_damage };
    vec![
        b("bakushana.koalak", 1, vec![eff("AP", 1)], 0),
        b("kwakarticho.leopena", 1, vec![eff("AP", 1)], 0),
        b("kwakarticho.piwi", 1, vec![eff("MP", 1)], 0),
        b("poukachi.thoronduddleswell", 1, vec![eff("MP", 2)], 0),
        b("magicrabe.bambooto", 1, vec![eff("Range", 3)], 0),
        b("poukachi.neye", 1, vec![eff("Range", 3)], 0),
        b("magicrabe.bwork", 1, vec![eff("% Melee Damage", 3)], 0),
        b("magicrabe.bwork", 2, vec![eff("% Ranged Damage", 3)], 0),
        b("magicrabe.kozaru", 1, vec![eff("Lock", 7), eff("Dodge", 7)], 0),
        b("magicrabe.strich", 1, vec![eff("Lock", 10)], 0),
        b("magicrabe.strich", 2, vec![eff("Dodge", 10)], 0),
        b("magicrabe.kanig", 1, vec![], 5),
        b("magicrabe.kanig", 2, vec![], 10),
        b("magicrabe.kanig", 3, vec![], 15),
        b("poukachi.boowolf", 1, vec![], 5),
        b("poukachi.boowolf", 2, vec![], 10),
        b("poukachi.boowolf", 3, vec![], 15),
    ]
}

fn base_config(stats: Vec<StatConfig>) -> OptimizerConfig {
    OptimizerConfig {
        stats,
        exo: ExoConfig { ap: true, mp: true, range: true, summons: false, only_on_ring: true, max_count: 3 },
        max_level: 200,
        locked_slots: vec![],
        assume_fully_scrolled: true,
        banned_items: vec![],
        banned_types: vec![],
        required_items: vec![],
        passive_effects: vec![],
        pro_exo_max: 2,
        pro_exo_weight: 30,
        pro_exo_lines: vec![],
        pro_exo_caps: HashMap::new(),
        damage: None,
        pet_bonuses: vec![],
        transcendence: true,
        islands: 24,
        prune: true,
    }
}
fn base(level: i64) -> OptimizerBuildBase {
    OptimizerBuildBase { level, allocated: Default::default(), scrolled: Default::default(), equipped: HashMap::new(), runes: HashMap::new() }
}

// A browser-like run: generations with the periodic hammer, then tempering.
fn forge(label: &str, config: OptimizerConfig, base: OptimizerBuildBase, seed: u64, gens: u64) -> (Forge, Vec<BuildResult>) {
    let (items, sets) = catalog();
    let start = Instant::now();
    let mut f = Forge::new(config, items.clone(), sets.clone(), base, seed);
    let clock = Instant::now();
    let now = || clock.elapsed().as_secs_f64() * 1000.0;
    for g in 0..gens {
        f.run_generation();
        if g % 30 == 29 {
            f.temper(250.0, &now);
        }
    }
    f.temper(2000.0, &now);
    let results = f.results();
    assert!(!results.is_empty(), "[{label}] no result");
    for r in &results {
        if let Err(e) = f.verify(r) {
            panic!("[{label}] seed {seed}: {e}");
        }
    }
    let r = &results[0];
    println!(
        "[{label}] seed {seed} {:.1}s score {:.1} met {}/{} meets {} points {}/{} pet {:?}",
        start.elapsed().as_secs_f64(),
        r.score,
        r.requirements_met,
        r.requirements_total,
        r.meets_required,
        r.stats.points_spent,
        r.stats.points_budget,
        r.pet_bonus.as_ref().map(|p| format!("{}:{}", p.id, p.value))
    );
    (f, results)
}

// Rules every result of every order must keep.
fn check_rules(label: &str, config: &OptimizerConfig, level: i64, results: &[BuildResult]) {
    for r in results {
        for (slot, id) in &r.equipped {
            let it = item_of(*id);
            let exempt = slot.starts_with("dofus") || slot == "companion" || slot == "sidekick";
            assert!(exempt || it.level <= config.max_level.min(level), "[{label}] {slot} {} is level {}", it.name, it.level);
            assert!(!config.banned_items.contains(id), "[{label}] banned item {id} worn in {slot}");
        }
        for id in &config.required_items {
            assert!(r.equipped.values().any(|v| v == id), "[{label}] required item {id} missing");
        }
        for st in config.stats.iter().filter(|s| s.absolute) {
            let mut v = get_stat(&r.stats, &st.stat);
            if ["strength", "intelligence", "chance", "agility"].contains(&st.stat.as_str()) {
                v += r.stats.power;
            }
            if r.meets_required {
                assert!(v <= st.max.unwrap(), "[{label}] {} = {v} over its strict cap {}", st.stat, st.max.unwrap());
            }
        }
        match (&r.pet_bonus, r.equipped.get("companion")) {
            (Some(p), Some(id)) => {
                let t = &item_of(*id).item_type;
                assert!(t == "Pet" || t == "Petsmount", "[{label}] pet bonus {} on a {t}", p.id);
                assert!(config.pet_bonuses.iter().any(|b| b.id == p.id && b.value == p.value), "[{label}] pet bonus {} was not on offer", p.id);
            }
            (Some(p), None) => panic!("[{label}] pet bonus {} with no mount slot item", p.id),
            _ => {}
        }
        let left = r.stats.points_budget - r.stats.points_spent;
        assert!(left == 0 || config.stats.iter().any(|s| s.absolute && (s.stat == "maxHp" || s.stat == "vitality")) || !r.conditions_ok, "[{label}] {left} points left unspent");
    }
}

fn cra_air_and_fire_spells() -> Vec<DamageSpell> {
    vec![
        // Persecuting Arrow's sure hit (steal), Lashing / Retreat / Piercing Arrow, a fire and an earth spell.
        spell(vec![line("air", 36.0, 1.0)], vec![line("air", 43.5, 1.0)], 15, "ranged"),
        spell(vec![line("air", 16.5, 1.0)], vec![line("air", 21.0, 1.0)], 5, "ranged"),
        spell(vec![line("air", 26.5, 1.0)], vec![line("air", 32.0, 1.0)], 10, "ranged"),
        spell(vec![line("air", 40.0, 1.0)], vec![line("air", 48.0, 1.0)], 20, "ranged"),
        spell(vec![line("fire", 36.0, 1.0)], vec![line("fire", 43.5, 1.0)], 15, "ranged"),
        spell(vec![line("earth", 38.0, 1.0)], vec![line("earth", 45.5, 1.0)], 15, "melee"),
        // Topkaj-like random draw.
        spell(vec![line("fire", 16.0, 1.0 / 3.0), line("fire", 19.0, 1.0 / 3.0), line("fire", 22.0, 1.0 / 3.0)], vec![], 0, "melee"),
    ]
}

#[test]
#[ignore]
fn tank_with_strict_caps_pro_exos_and_every_forge_option() {
    let mut cfg = base_config(vec![
        strict("ap", 12, 500, 12),
        c("mp", 6, 500, Some(6)),
        c("range", 3, 100, Some(6)),
        c("maxHp", 5500, 2, None),
        c("lock", 40, 20, None),
        strict("neutralResPercent", 45, 30, 50),
        strict("earthResPercent", 45, 30, 50),
        strict("fireResPercent", 45, 30, 50),
        strict("waterResPercent", 45, 30, 50),
        strict("airResPercent", 45, 30, 50),
    ]);
    cfg.pro_exo_max = 3;
    cfg.pet_bonuses = all_pet_bonuses();
    let (_, results) = forge("tank", cfg.clone(), base(200), 1, 150);
    check_rules("tank", &cfg, 200, &results);
}

#[test]
#[ignore]
fn required_banned_locked_runes_and_counted_passives() {
    // First run: the best pieces it would wear, so banning them forces a detour.
    let mut cfg = base_config(vec![c("ap", 12, 500, Some(12)), c("mp", 6, 500, Some(6)), c("range", 5, 200, Some(6)), c("agility", 1100, 5, None), c("airDamage", 100, 25, None), c("power", 0, 4, None)]);
    let (_, first) = forge("agility-free", cfg.clone(), base(200), 2, 90);
    let banned: Vec<i64> = ["cape", "boots", "belt"].iter().filter_map(|s| first[0].equipped.get(*s).copied()).collect();
    cfg.banned_items = banned.clone();
    cfg.required_items = vec![REQUIRED_AMULET];
    cfg.locked_slots = vec!["hat".into()];
    cfg.passive_effects = vec![PassiveEffects { id: CRIMSON_DOFUS, effects: vec![eff("Power", 150)] }];
    cfg.pet_bonuses = all_pet_bonuses();
    let mut b = base(200);
    b.equipped.insert("hat".into(), LOCKED_HAT);
    b.runes.insert("hat".into(), HashMap::from([("Vitality".to_string(), 50)]));
    let (_, results) = forge("agility-constrained", cfg.clone(), b, 2, 150);
    check_rules("agility-constrained", &cfg, 200, &results);
    for r in &results {
        assert_eq!(r.equipped.get("hat"), Some(&LOCKED_HAT), "the locked hat moved");
        assert!(!r.runes.contains_key("hat") && !r.exo.contains_key("hat"), "the locked hat got forged");
    }
    // A +150 Power passive on a Dofus this order loves: it is worn.
    assert!(results[0].equipped.values().any(|&id| id == CRIMSON_DOFUS), "the counted Crimson Dofus passive was not worth wearing");
    println!("banned {banned:?} kept out, amulet {REQUIRED_AMULET} required, hat {LOCKED_HAT} locked");
}

#[test]
#[ignore]
fn damage_mode_every_hit_with_pets_pro_exos_and_tight_minimums() {
    for hit in [DamageHit::Normal, DamageHit::Crit, DamageHit::Expected] {
        let mut cfg = base_config(vec![
            c("ap", 12, 500, Some(12)),
            c("mp", 6, 500, Some(6)),
            c("range", 6, 250, Some(6)),
            c("maxHp", 4500, 1, None),
            c("neutralResPercent", 25, 30, Some(50)),
            c("earthResPercent", 25, 30, Some(50)),
            c("fireResPercent", 25, 30, Some(50)),
            c("waterResPercent", 25, 30, Some(50)),
            c("airResPercent", 25, 30, Some(50)),
        ]);
        cfg.damage = Some(DamageConfig { hit, spells: cra_air_and_fire_spells() });
        cfg.pet_bonuses = all_pet_bonuses();
        cfg.pro_exo_max = 2;
        let label = format!("damage-{hit:?}");
        let (_, results) = forge(&label, cfg.clone(), base(200), 3, 150);
        check_rules(&label, &cfg, 200, &results);
        assert!(results[0].meets_required, "[{label}] misses a minimum");
    }
}

#[test]
#[ignore]
fn damage_mode_at_level_70_without_scrolls_or_pets_on_offer() {
    let mut cfg = base_config(vec![c("ap", 9, 500, Some(12)), c("mp", 4, 500, Some(6)), c("maxHp", 800, 1, None)]);
    cfg.max_level = 70;
    cfg.assume_fully_scrolled = false;
    cfg.damage = Some(DamageConfig { hit: DamageHit::Expected, spells: vec![spell(vec![line("fire", 18.0, 1.0)], vec![line("fire", 22.0, 1.0)], 10, "ranged"), spell(vec![line("water", 14.0, 1.0)], vec![line("water", 17.0, 1.0)], 10, "melee")] });
    let (_, results) = forge("damage-level70", cfg.clone(), base(70), 4, 120);
    check_rules("damage-level70", &cfg, 70, &results);
    assert!(results.iter().all(|r| r.pet_bonus.is_none()), "a pet bonus with none on offer");
}

#[test]
#[ignore]
fn damage_mode_crit_with_a_strict_critical_cap() {
    let mut cfg = base_config(vec![c("ap", 12, 500, Some(12)), c("mp", 6, 500, Some(6)), strict("critChance", 0, 1, 40)]);
    cfg.damage = Some(DamageConfig { hit: DamageHit::Expected, spells: cra_air_and_fire_spells() });
    cfg.pet_bonuses = all_pet_bonuses();
    let (_, results) = forge("damage-critcap", cfg.clone(), base(200), 5, 120);
    check_rules("damage-critcap", &cfg, 200, &results);
}

#[test]
#[ignore]
fn an_impossible_order_ends_cleanly_with_its_best_attempt() {
    let mut cfg = base_config(vec![
        c("ap", 12, 500, Some(12)),
        c("mp", 6, 500, Some(6)),
        c("range", 6, 250, Some(6)),
        c("maxHp", 9000, 1, None),
        c("agility", 2500, 5, None),
        c("neutralResPercent", 50, 30, Some(50)),
        c("earthResPercent", 50, 30, Some(50)),
        c("fireResPercent", 50, 30, Some(50)),
        c("waterResPercent", 50, 30, Some(50)),
        c("airResPercent", 50, 30, Some(50)),
    ]);
    cfg.damage = Some(DamageConfig { hit: DamageHit::Crit, spells: cra_air_and_fire_spells() });
    cfg.pet_bonuses = all_pet_bonuses();
    let (_, results) = forge("impossible", cfg.clone(), base(200), 6, 80);
    check_rules("impossible", &cfg, 200, &results);
    assert!(!results[0].meets_required && results[0].score < 0.0);
}

#[test]
#[ignore]
fn the_same_seed_forges_the_same_piece() {
    let mut cfg = base_config(vec![c("ap", 12, 500, Some(12)), c("mp", 6, 500, Some(6)), c("range", 6, 250, Some(6)), c("maxHp", 4500, 1, None)]);
    cfg.damage = Some(DamageConfig { hit: DamageHit::Expected, spells: cra_air_and_fire_spells() });
    cfg.pet_bonuses = all_pet_bonuses();
    let run = || {
        let (items, sets) = catalog();
        let mut f = Forge::new(cfg.clone(), items.clone(), sets.clone(), base(200), 9);
        for _ in 0..60 {
            f.run_generation();
        }
        f.results().into_iter().map(|r| (r.score, r.equipped.into_iter().collect::<std::collections::BTreeMap<_, _>>(), r.pet_bonus.map(|p| p.id))).collect::<Vec<_>>()
    };
    assert_eq!(run(), run());
}

#[test]
#[ignore]
fn hard_damage_order_seeds_agree() {
    let mut bests = Vec::new();
    for seed in 11..=14u64 {
        let mut cfg = base_config(vec![
            c("ap", 12, 500, Some(12)),
            c("mp", 6, 500, Some(6)),
            c("range", 6, 250, Some(6)),
            c("maxHp", 4500, 1, None),
            c("airResPercent", 30, 30, Some(50)),
            c("fireResPercent", 30, 30, Some(50)),
        ]);
        cfg.damage = Some(DamageConfig { hit: DamageHit::Expected, spells: cra_air_and_fire_spells() });
        cfg.pet_bonuses = all_pet_bonuses();
        let (_, results) = forge("seeds", cfg.clone(), base(200), seed, 250);
        check_rules("seeds", &cfg, 200, &results);
        bests.push(results[0].score);
    }
    let top = bests.iter().cloned().fold(f64::MIN, f64::max);
    let gap = bests.iter().map(|b| (top - b) / top * 100.0).fold(0.0, f64::max);
    println!("[seeds] best per seed {bests:?} worst gap {gap:.2}%");
    assert!(gap < 2.0, "seeds disagree by {gap:.2}%");
}
