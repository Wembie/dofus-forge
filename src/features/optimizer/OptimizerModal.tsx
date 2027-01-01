import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Trans, useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Anvil,
  ArrowLeft,
  Ban,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  Flame,
  History,
  Infinity as InfinityIcon,
  Link2,
  Lock,
  Minus,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Share2,
  Trash2,
  Undo2,
  Unlock,
  Wind,
  X,
} from "lucide-react";
import { ALL_SLOTS, useBuildStore, type SlotId } from "@/store/buildStore.ts";
import { useDataStore } from "@/store/dataStore.ts";
import { dracoforgeGateOpen } from "@/data/versionGate.ts";
import type { AppItem } from "@/data/loaders.ts";
import { CHARACTERISTICS } from "@/engine/types.ts";
import { ClassPicker } from "@/features/class-picker/ClassPicker.tsx";
import { useClassName } from "@/features/class-picker/useClassName.ts";
import { ForgeScene, ScoreHistory } from "@/features/optimizer/ForgeParts.tsx";

// The furnace and the chart redraw only when their own values change, not on
// a pin, a veto or a log line (the scene's SVG is costly to reconcile on phones).
const FurnaceScene = memo(ForgeScene);
const ScoreChart = memo(ScoreHistory);
import { ForgeAccountInvite } from "@/features/optimizer/ForgeAccountInvite.tsx";
import type { BuildResult, ForgeCustom, ForgeIntensity, ForgeRequirement, OptimizerStatKey } from "@/features/optimizer/types.ts";
import {
  LEY_PRESETS,
  OPTIMIZER_STATS,
  POWER_BOOSTED,
  STAT_GROUPS,
  leyPreset,
  matchingPreset,
  runeStatLabelKey,
  type OptimizerStatMeta,
} from "@/features/optimizer/statList.ts";
import {
  ALL_DRACORUNE_KINDS,
  CUSTOM_CAPS,
  CUSTOM_STALLS,
  DOFUS_KINDS,
  MAX_GOAL,
  MAX_LEY,
  PRO_CAP_MAX,
  PRO_LINES,
  activatedReq,
  clampLevel,
  emptyReq,
  isActive,
  normalizeCap,
  proValue,
  TRANSCENDENCE_STATS,
  damagePassiveMode,
  targetResistances,
} from "@/features/optimizer/forgeConfig.ts";
import { searchItems, slotNameKey, slotsFor, useForgePicks, type RequiredPlacement } from "@/features/optimizer/forgePicks.ts";
import {
  withOverrides,
  PASSIVE_MODES,
  PASSIVE_SECTIONS,
  forgePassiveState,
  forgePassiveBonus,
  forgePassiveItems,
  passiveSection,
  rankLegendaryBonuses,
  type ForgePassiveMode,
  type PassiveSection,
} from "@/features/optimizer/forgePassives.ts";
import {
  HW,
  INTENSITY,
  META_MAP,
  forgeSettings,
  SLOT_LABEL_KEY,
  fingerprint,
  formatCount,
  requirementChecks,
  surplusRows,
  topCandidates,
  buildFaults,
  TURBO_MB,
  turboAvailable,
  useForge,
  type Forge as ForgeState,
} from "@/features/optimizer/useForge.ts";

import { bonusParts } from "@/features/passives/passiveLabels.ts";
import { ControlRow } from "@/features/passives/PassivesPanel.tsx";
import { ITEM_PASSIVES, controlRoom } from "@/engine/passives.ts";
import { legendaryBonusOf } from "@/engine/petLegendary.ts";
import { CROQUETTE_ICON, conditionText, runeIconUrl, signatureRuneUrl, statIconUrl, transcendenceIconUrl } from "@/features/equipment/statDisplay.ts";
import { ItemHoverTooltip } from "@/features/equipment/ItemHoverTooltip.tsx";
import { forgeSlotRunes } from "@/engine/runes.ts";
import { combinedEffects, DRACORUNE_IDS, dracoDisplayEffects, dracoruneShownKind, transformDracorune } from "@/engine/dracorunes.ts";
import { useFocusTrap } from "@/ui/useFocusTrap.ts";
import { useBodyScrollLock } from "@/ui/useBodyScrollLock.ts";
import { useToastStore } from "@/store/toastStore.ts";
import { isTouchScreen, pieceGestures } from "@/features/optimizer/pieceGestures.ts";
import { buildSnapshotFromState } from "@/features/share/codec.ts";
import { decodeOrder, encodeOrder } from "@/features/optimizer/forgeShare.ts";
import { CANDIDATE_CHOICES, diffCandidate, dracoruneLabel, type CandidateDiff, type PieceSwap } from "@/features/optimizer/forgeCompare.ts";
import { recentGoals, relativeAge, type RecentForge } from "@/features/optimizer/recentForges.ts";
import type { DracoBuildResult } from "@/features/optimizer/dracoCatalog.ts";
import {
  DAMAGE_ELEMENTS,
  DAMAGE_HITS,
  ELEMENT_ICON,
  NO_STATS,
  castCap,
  castsOf,
  chargeTierHits,
  comboTotals,
  extraHits,
  spellHits,
  suggestedSpells,
  withItems,
  type DamageSpell,
} from "@/features/optimizer/forgeDamage.ts";
import type { ElemKey, TargetResistances } from "@/features/spells/spellDamage.ts";
import type { StatBlock } from "@/engine/types.ts";
import { fmtRange } from "@/features/spells/spellCalc.ts";
import { equippedSpellEffects } from "@/features/spells/itemSpellModifiers.ts";
import { RotationPanel } from "./RotationPanel.tsx";
import { rotationSpells } from "./rotation.ts";
import { weaponDamageSpell, WEAPON_SKILL_ID } from "./comboSim.ts";
import { AUTO_PASSES, forgedSheet } from "./autoCombo.ts";
import { langPathPrefix } from "@/i18n/langPath.ts";
import "./forge.css";

// The engine ranks a build that cannot be worn, or goes over a strict cap,
// below any quality (TIER_CONDITION in forge.rs): that is no number to show.
const NO_QUALITY = -9e8;
const group = (n: number, lang: string) => (n <= NO_QUALITY ? "—" : Math.round(n).toLocaleString(lang));

/** Number typed freely and committed on blur or Enter, like the production order fields. */
function NumberInput({
  value,
  label,
  placeholder,
  min = 0,
  max = MAX_GOAL,
  onCommit,
}: {
  value: number | null;
  label: string;
  placeholder: string;
  min?: number;
  max?: number;
  onCommit: (value: number | null) => void;
}) {
  const shown = value == null || value === 0 ? "" : String(value);
  const [raw, setRaw] = useState(shown);
  useEffect(() => setRaw(shown), [shown]);
  return (
    <input
      inputMode="numeric"
      aria-label={label}
      title={label}
      placeholder={placeholder}
      value={raw}
      onChange={(e) => setRaw((min < 0 && e.target.value.startsWith("-") ? "-" : "") + e.target.value.replace(/\D/g, ""))}
      onBlur={() => {
        const n = parseInt(raw, 10);
        // A value the order turned down (a cap of 0) or clamped to the one it
        // had changes nothing: show what is stored, not what was typed.
        setRaw(shown);
        onCommit(Number.isNaN(n) ? null : Math.max(min, Math.min(max, n)));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

function GoalRow({
  meta,
  req,
  onChange,
  minimumsOnly = false,
}: {
  meta: OptimizerStatMeta;
  req: ForgeRequirement;
  onChange: (next: ForgeRequirement) => void;
  /** Damage mode: a minimum and a cap, no ley (damage is what earns past the minimum). */
  minimumsOnly?: boolean;
}) {
  const { t } = useTranslation();
  const name = t(meta.tKey);
  if (!isActive(req))
    return (
      <li className="fg-goal is-off">
        <img src={statIconUrl(meta.icon)} alt="" />
        <span>{name}</span>
        <button
          aria-label={t("fg_add", { name })}
          title={t("optimizer_activate_hint")}
          onClick={() => onChange(activatedReq(meta.key))}
        >
          <Plus size={15} />
        </button>
      </li>
    );
  const preset = matchingPreset(meta.key, req.weight);
  const contradiction = req.strictCap && req.cap != null && req.cap < req.minimum;
  return (
    <li className={"fg-goal" + (minimumsOnly ? " is-min-only" : "")}>
      <img src={statIconUrl(meta.icon)} alt="" />
      <span className="fg-goal-name">
        {name}
        {contradiction && (
          <AlertTriangle size={13} aria-label={t("optimizer_cap_below_min_hint")}>
            <title>{t("optimizer_cap_below_min_hint")}</title>
          </AlertTriangle>
        )}
        {(meta.key === "power" || meta.key === "damage") && (
          <AlertTriangle size={13} aria-label={t(meta.key === "power" ? "fg_power_hint" : "fg_damage_hint")}>
            <title>{t(meta.key === "power" ? "fg_power_hint" : "fg_damage_hint")}</title>
          </AlertTriangle>
        )}
      </span>
      <label className="fg-num">
        <span>{t("optimizer_min_val_label")}</span>
        <NumberInput
          value={req.minimum}
          label={t("fg_min_of", { name })}
          placeholder="—"
          onCommit={(v) => onChange({ ...req, minimum: v ?? 0 })}
        />
      </label>
      <label className="fg-num">
        <span>{t("fg_cap")}</span>
        <NumberInput
          value={req.cap}
          label={t("fg_cap_of", { name })}
          placeholder="∞"
          onCommit={(v) => onChange({ ...req, cap: normalizeCap(v) })}
        />
      </label>
      <button
        className={"fg-lock" + (req.strictCap ? " is-strict" : "")}
        aria-pressed={req.strictCap}
        aria-label={t("fg_strict_of", { name })}
        title={req.strictCap ? t("optimizer_cap_strict_hint") : t("optimizer_cap_soft_hint")}
        onClick={() => onChange({ ...req, strictCap: !req.strictCap })}
      >
        {req.strictCap ? <Lock size={14} /> : <Unlock size={14} />}
      </button>
      {!minimumsOnly && (<>
      <label className="fg-num">
        <span>{t("optimizer_ley")}</span>
        <NumberInput
          value={req.weight}
          label={t("fg_ley_of", { name })}
          placeholder="0"
          max={MAX_LEY}
          onCommit={(v) => onChange({ ...req, weight: v ?? 0 })}
        />
      </label>
      <div className="fg-presets" role="group" aria-label={t("fg_ley_levels_of", { name })}>
        {LEY_PRESETS.map((_, level) => (
          <button
            key={level}
            aria-pressed={preset >= level && preset !== -1}
            aria-label={t("optimizer_ley_preset", { n: level + 1, value: leyPreset(meta.key, level) })}
            title={t("optimizer_ley_preset", { n: level + 1, value: leyPreset(meta.key, level) })}
            onClick={() => onChange({ ...req, weight: leyPreset(meta.key, level) })}
          />
        ))}
      </div>
      </>)}
      <button
        className="fg-remove"
        aria-label={t("fg_remove", { name })}
        onClick={() => onChange(emptyReq(meta.key))}
      >
        <X size={15} />
      </button>
    </li>
  );
}

// Rows the scale shows before "show all": a long order would bury the goals below it.
const SCALE_ROWS = 10;

/** How much each active stat is worth next to the lightest one, from their leys. */
function LeyScale({ reqs }: { reqs: ForgeRequirement[] }) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const weighted = reqs.filter((r) => r.weight > 0).sort((a, b) => b.weight - a.weight);
  if (weighted.length < 2) return null;
  const lightest = weighted[weighted.length - 1],
    light = META_MAP.get(lightest.stat),
    maxLog = Math.log10(weighted[0].weight + 1);
  const ratio = (n: number) => (n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10));
  // Only stats the scale can draw count toward "show all".
  const rows = weighted.filter((r) => META_MAP.has(r.stat));
  return (
    <section className="fg-scale" aria-label={t("optimizer_scale_title")}>
      <h4>{t("optimizer_scale_title")}</h4>
      <p>{t("optimizer_scale_hint")}</p>
      <ul>
        {(showAll ? rows : rows.slice(0, SCALE_ROWS)).map((r) => {
          const meta = META_MAP.get(r.stat)!;
          return (
            <li key={r.stat}>
              <img src={statIconUrl(meta.icon)} alt="" />
              <span>{t(meta.tKey)}</span>
              <i>
                <b style={{ width: `${Math.max(4, (Math.log10(r.weight + 1) / maxLog) * 100)}%` }} />
              </i>
              <small>
                ≈ {ratio(r.weight / lightest.weight)} {light ? t(light.tKey) : ""}
              </small>
            </li>
          );
        })}
      </ul>
      {rows.length > SCALE_ROWS && (
        <button type="button" className="fg-scale-toggle" aria-expanded={showAll} onClick={() => setShowAll((x) => !x)}>
          <ChevronDown size={14} className={showAll ? "is-open" : ""} aria-hidden="true" />
          {showAll ? t("optimizer_scale_less") : t("optimizer_scale_more", { n: rows.length - SCALE_ROWS })}
        </button>
      )}
    </section>
  );
}

/** What the Forge ranks pieces by: the order's stats, or the damage of the chosen spells. */
function SearchMode({ forge }: { forge: ForgeState }) {
  const { t } = useTranslation();
  const on = forge.config.damage.on;
  return (
    <div className="fg-mode">
      <span id="fg-mode-label">{t("fg_mode")}</span>
      <div className="fg-segment" role="radiogroup" aria-labelledby="fg-mode-label">
        <button role="radio" aria-checked={!on} onClick={() => forge.setDamage({ on: false })}>
          {t("fg_mode_stats")}
        </button>
        <button role="radio" aria-checked={on} onClick={() => forge.setDamage({ on: true })}>
          {t("fg_mode_damage")}
        </button>
      </div>
      <p>{t(on ? "fg_mode_damage_hint" : "fg_mode_stats_hint")}</p>
    </div>
  );
}

const hitRange = (r: [number, number]) => fmtRange(r[0], r[1]);

/** Reads the order's spells as a set of worn items leaves them. */
function useWornSpells({ itemsById, level }: ForgeState) {
  return useCallback(
    (equipped: ForgeState["equipped"]) => {
      const effects = equippedSpellEffects(equipped, (id) => itemsById.get(id));
      return (s: DamageSpell) => withItems(s, level, effects);
    },
    [itemsById, level],
  );
}

/** What a spell deals outside the hit damage mode counts, as short notes. */
function useSpellNotes() {
  const { t } = useTranslation();
  return (s: DamageSpell, stats: StatBlock, resistances?: TargetResistances): string[] => {
    const notes: string[] = [];
    if (s.source === "delayed") notes.push(t("fg_damage_source_delayed"));
    if (s.source === "secondary") notes.push(t("fg_damage_source_secondary"));
    if (s.normal.some((l) => l.share < 1)) notes.push(t("fg_damage_random"));
    for (const x of s.extras) {
      if (x.kind === "charged") {
        x.bonuses.forEach((bonus, i) => notes.push(t("fg_damage_extra_charged_tier", { n: i + 1, range: hitRange(chargeTierHits(s, bonus, stats, resistances)) })));
        continue;
      }
      const range = hitRange(extraHits(s, x, stats, resistances));
      if (x.kind === "delayed") notes.push(t("fg_damage_extra_delayed", { range, turns: x.turns }));
      else if (x.kind === "secondary") notes.push(t("fg_damage_extra_secondary", { range }));
      else notes.push(t("fg_damage_extra_poison", { range, turns: x.turns }));
    }
    return notes;
  };
}

/** How the order's own magesmithy rules shape a damage piece, in one line. */
function MagesmithySummary({ forge }: { forge: ForgeState }) {
  const { t } = useTranslation();
  const c = forge.config;
  const parts: string[] = [];
  if (c.transcendence) parts.push(t("fg_damage_fm_runes"));
  if (c.proExo && c.proExoLines.length) {
    const lines = PRO_LINES.filter((l) => c.proExoLines.includes(l.id)).map((l) => {
      const label = l.id === "resElemental" ? t("fg_pro_line_res") : t(OPTIMIZER_STATS.find((s) => s.key === l.id)!.tKey);
      return `${c.proExoCaps[l.id] ?? proValue(l.weight)} % ${label}`;
    });
    parts.push(t("fg_damage_fm_pro", { count: c.proExoMax, lines: lines.join(", ") }));
  }
  if (c.exo.maxCount > 0 && (c.exo.ap || c.exo.mp || c.exo.range || c.exo.summons)) parts.push(t("fg_damage_fm_exo"));
  return <p className="fg-lead">{t("fg_damage_magesmithy", { list: parts.length ? parts.join(" · ") : t("fg_damage_fm_none") })}</p>;
}

function DamageRules({ forge }: { forge: ForgeState }) {
  const { t } = useTranslation();
  const { damage } = forge.config;
  const { setDamage } = forge;
  const buffHint = useId();
  function setResistance(element: ElemKey, field: "fixed" | "percent", value: number | null) {
    const current = damage.resistances?.[element] ?? { fixed: 0, percent: 0 };
    setDamage({ resistances: { ...damage.resistances, [element]: { ...current, [field]: value ?? 0 } } });
  }
  return (
    <fieldset className="fg-damage-rules">
      <legend>{t("fg_damage_counts")}</legend>
      <label className="fg-check">
        <input type="checkbox" checked={damagePassiveMode(forge.config) !== "off"} onChange={e => setDamage({ passives: e.target.checked })} />
        {t("fg_damage_count_passives")}
      </label>
      <label className="fg-check">
        <input type="checkbox" aria-describedby={buffHint} checked={damage.buffs !== false} onChange={e => setDamage({ buffs: e.target.checked })} />
        {t("fg_damage_count_buffs")}
      </label>
      <p id={buffHint} className="fg-check-hint">{t("fg_damage_count_buffs_hint")}</p>
      <label className="fg-check">
        <input type="checkbox" checked={damage.useResistances === true} onChange={e => setDamage({ useResistances: e.target.checked })} />
        {t("fg_damage_count_resistances")}
      </label>
      {damage.useResistances && (
        <table>
          <thead><tr><th scope="col">{t("sim_resistance")}</th><th scope="col">{t("fg_damage_res_percent")}</th><th scope="col">{t("sim_fixed")}</th></tr></thead>
          <tbody>
            {DAMAGE_ELEMENTS.map(element => (
              <tr key={element}>
                <th scope="row">{t(`elem_${element}`)}</th>
                {(["percent", "fixed"] as const).map(field => (
                  <td key={field}>
                    <NumberInput value={damage.resistances?.[element]?.[field] ?? 0} placeholder="0"
                      label={t(field === "percent" ? "sim_percent_label" : "sim_fixed_label", { element: t(`elem_${element}`) })}
                      min={field === "percent" ? -100 : 0} max={field === "percent" ? 100 : MAX_GOAL}
                      onCommit={value => setResistance(element, field, value)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <button type="button" className="fg-link" onClick={() => setDamage({ passives: false, buffs: false, useResistances: false })}>
        {t("fg_damage_benchmark_rules")}
      </button>
    </fieldset>
  );
}

/** Automatic combo (beta): the Forger also looks for the turn's best rotation, boosts included, in several passes. */
function AutoComboToggle({ forge }: { forge: ForgeState }) {
  const { t } = useTranslation();
  const hintId = useId();
  const on = forge.config.damage.auto === true;
  return (
    <div className="fg-auto-combo">
      <label className="fg-check">
        <input type="checkbox" checked={on} aria-describedby={hintId} onChange={(e) => forge.setDamage({ auto: e.target.checked })} />
        {t("fg_auto_combo")}
        <span className="fg-beta-badge">{t("fg_auto_combo_beta")}</span>
      </label>
      <div id={hintId} className="fg-check-hint">
        <p>{t("fg_auto_combo_hint", { passes: AUTO_PASSES })}</p>
        <p className="fg-auto-combo-slow">{t("fg_auto_combo_slow", { passes: AUTO_PASSES })}</p>
        <p>{t("fg_auto_combo_beta_note")}</p>
      </div>
    </div>
  );
}

/** The rotation the automatic combo settled on, as the kept pass's best piece plays it. */
function AutoComboSummary({ forge }: { forge: ForgeState }) {
  const { t, i18n } = useTranslation();
  const rotation = forge.autoRotation;
  if (!rotation) return null;
  const casts = rotation.casts.map((c) => (c.times > 1 ? `${c.spell.spell.name} ${t("fg_damage_casts_times", { n: c.times })}` : c.spell.spell.name));
  return (
    <p className="fg-note fg-auto-combo-result" role="status">
      <b>{t("fg_auto_combo_result")}</b> {casts.join(" → ")} · {t("fg_auto_combo_result_total", { value: Math.round(rotation.total).toLocaleString(i18n.language), ap: rotation.ap })}
    </p>
  );
}

/** Every spell of the class that deals damage, hardest hitting first with the build as it stands. */
function DamageSpells({ forge }: { forge: ForgeState }) {
  const { t, i18n } = useTranslation();
  const { damage } = forge.config;
  const resistances = targetResistances(damage);
  const stats = forge.currentStats ?? NO_STATS;
  const notesOf = useSpellNotes();
  const worn = useWornSpells(forge);
  const rows = useMemo(
    () =>
      forge.damageCatalog
        .map(worn(forge.equipped))
        .map((s) => ({ s, h: spellHits(s, stats, damage.hit, resistances) }))
        .sort((a, b) => b.h.average - a.h.average),
    [forge.damageCatalog, forge.equipped, worn, stats, damage.hit, resistances],
  );
  const [filterElement, setFilterElement] = useState<ElemKey | null>(null);
  const [showRest, setShowRest] = useState(false);
  const [openNotes, setOpenNotes] = useState<Set<number>>(new Set());
  if (!forge.spellsLoaded) return <p className="fg-lead">{t("fg_damage_loading")}</p>;
  const chosen = new Set(damage.spells);
  const set = forge.pickSpells;
  const own = forge.damageChosen.map((s) => s.spell.id);
  const toggle = (id: number) => set(chosen.has(id) ? own.filter((x) => x !== id) : [...own, id]);
  const elements = DAMAGE_ELEMENTS.filter((e) => forge.damageCatalog.some((s) => s.elements.includes(e)));
  const picked = forge.damageChosen.length;
  const casts = (s: DamageSpell) => castsOf(s, damage.casts);
  const combo = comboTotals(forge.damageChosen, damage.casts);
  const comboDamage = Math.round(rows.reduce((sum, { s, h }) => (chosen.has(s.spell.id) ? sum + casts(s) * h.average : sum), 0));
  const buildAp = forge.currentStats?.ap ?? 0;
  const clearFilter = () => {
    setFilterElement(null);
    setShowRest(false);
  };
  // Pressing the element on show again only shows every spell: the picks stay.
  const pickElement = (e: ElemKey) => {
    if (filterElement === e) return clearFilter();
    set(suggestedSpells(forge.damageCatalog, [e]));
    setFilterElement(e);
    setShowRest(false);
  };
  const shown = filterElement ? rows.filter(({ s }) => s.elements.includes(filterElement)) : rows;
  const rest = filterElement ? rows.filter(({ s }) => !s.elements.includes(filterElement)) : [];
  const toggleNotes = (id: number) =>
    setOpenNotes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const renderRow = ({ s, h }: (typeof rows)[number]) => {
    const notes = notesOf(s, stats, resistances);
    const collapsible = s.extras.some((x) => x.kind === "charged");
    const notesOpen = !collapsible || openNotes.has(s.spell.id);
    const n = casts(s);
    return (
      <li key={s.spell.id} className={chosen.has(s.spell.id) ? "is-on" : ""}>
        <label className="fg-check">
          <input type="checkbox" aria-label={s.spell.name} checked={chosen.has(s.spell.id)} onChange={() => toggle(s.spell.id)} />
          {s.spell.image_url ? <img className="fg-damage-icon" src={s.spell.image_url} alt="" width={28} height={28} loading="lazy" /> : <i className="fg-damage-icon" />}
          <span className="fg-damage-name">
            <b>{s.spell.name}</b>
            <small>
              {s.elements.map((e) => (
                <img key={e} src={statIconUrl(ELEMENT_ICON[e])} alt={t(`elem_${e}`)} title={t(`elem_${e}`)} width={13} height={13} />
              ))}
              <img src={statIconUrl("ap")} alt="" width={13} height={13} />
              {t("fg_damage_ap", { n: s.ap })}
              {" · "}
              {h.crit && <img src={statIconUrl("crit")} alt="" width={13} height={13} />}
              {h.crit ? t("fg_damage_crit_pct", { n: h.critPct }) : t("fg_damage_no_crit")}
              {notes.length > 0 && collapsible && (
                <button
                  type="button"
                  className="fg-damage-notes-toggle"
                  aria-expanded={notesOpen}
                  aria-label={t(notesOpen ? "fg_damage_filter_less" : "fg_damage_notes_show")}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleNotes(s.spell.id);
                  }}
                >
                  <ChevronDown size={12} className={notesOpen ? "is-open" : ""} aria-hidden="true" />
                </button>
              )}
            </small>
            {notes.length > 0 && notesOpen && <small className="fg-damage-notes">{notes.join(" · ")}</small>}
          </span>
          <span className="fg-damage-hit">
            <small>{t("fg_damage_normal")}</small>
            {hitRange(h.normal)}
          </span>
          <span className="fg-damage-hit is-crit">
            <small>{t("fg_damage_crit")}</small>
            {h.crit ? hitRange(h.crit) : "—"}
          </span>
        </label>
        {chosen.has(s.spell.id) && (
          <span className="fg-damage-casts" role="group" aria-label={t("fg_damage_casts_group", { spell: s.spell.name })}>
            <button type="button" aria-label={t("fg_damage_casts_less", { spell: s.spell.name })} disabled={n <= 1} onClick={() => forge.setCasts(s.spell.id, n - 1)}>
              <Minus size={14} aria-hidden="true" />
            </button>
            <output aria-live="polite">{t("fg_damage_casts_times", { n })}</output>
            <button type="button" aria-label={t("fg_damage_casts_more", { spell: s.spell.name })} disabled={n >= castCap(s)} onClick={() => forge.setCasts(s.spell.id, n + 1)}>
              <Plus size={14} aria-hidden="true" />
            </button>
          </span>
        )}
      </li>
    );
  };
  return (
    <div className="fg-damage">
      <h4 id="fg-damage-hit">{t("fg_damage_hit")}</h4>
      <div className="fg-segment" role="radiogroup" aria-labelledby="fg-damage-hit">
        {DAMAGE_HITS.map((h) => (
          <button key={h} role="radio" aria-checked={damage.hit === h} onClick={() => forge.setDamage({ hit: h })}>
            {t(`fg_damage_hit_${h}`)}
          </button>
        ))}
      </div>
      <p className="fg-lead">{t(`fg_damage_hit_${damage.hit}_hint`)}</p>
      <AutoComboToggle forge={forge} />
      <div className="fg-damage-pick" role="group" aria-label={t("fg_damage_pick")}>
        <span>{t("fg_damage_pick")}</span>
        {forge.playedElements.length > 0 && (
          <button className="fg-link" onClick={() => { set(suggestedSpells(forge.damageCatalog, forge.playedElements)); clearFilter(); }}>
            {t("fg_damage_pick_build")}
          </button>
        )}
        {elements.map((e) => (
          <button
            key={e}
            className={"fg-link" + (filterElement === e ? " is-active" : "")}
            aria-pressed={filterElement === e}
            aria-label={t("fg_damage_pick_only", { element: t(`elem_${e}`) })}
            onClick={() => pickElement(e)}
          >
            <img src={statIconUrl(ELEMENT_ICON[e])} alt="" width={14} height={14} />
            {t(`elem_${e}`)}
          </button>
        ))}
        <button className="fg-link" onClick={() => { set(forge.damageCatalog.map((s) => s.spell.id)); clearFilter(); }}>
          {t("fg_damage_pick_all")}
        </button>
        <button className="fg-link" onClick={() => { set([]); clearFilter(); }}>
          {t("fg_damage_pick_none")}
        </button>
      </div>
      <p className={"fg-damage-count" + (picked ? "" : " is-empty")} aria-live="polite">
        {picked
          ? `${t("fg_damage_combo", { count: combo.casts, ap: combo.ap })} · ${t("fg_damage_combo_damage", { n: comboDamage.toLocaleString(i18n.language) })}`
          : t("fg_damage_none_picked")}
        {!forge.currentStats && ` · ${t("fg_damage_no_build")}`}
      </p>
      {picked > 0 && forge.currentStats && combo.ap > buildAp && (
        <p className="fg-damage-over">{t("fg_damage_combo_over_ap", { ap: buildAp })}</p>
      )}
      <ul className="fg-damage-spells">{shown.map(renderRow)}</ul>
      {rest.length > 0 && (
        <>
          <button type="button" className="fg-damage-rest-toggle" aria-expanded={showRest} onClick={() => setShowRest((x) => !x)}>
            <ChevronDown size={14} className={showRest ? "is-open" : ""} aria-hidden="true" />
            {t(showRest ? "fg_damage_filter_less" : "fg_damage_filter_more", { n: rest.length })}
          </button>
          {showRest && <ul className="fg-damage-spells fg-damage-spells-rest">{rest.map(renderRow)}</ul>}
        </>
      )}
      <p className="fg-lead">{t("fg_damage_rules")}</p>
      <MagesmithySummary forge={forge} />
    </div>
  );
}

const sheetOf = forgedSheet;

/** A forged piece's hits for each averaged spell, next to the build as it stands, strongest first. */
function DamageHits({ forge, result, limit }: { forge: ForgeState; result: BuildResult; limit?: number }) {
  const { t } = useTranslation();
  const hit = forge.config.damage.hit;
  const resistances = targetResistances(forge.config.damage);
  const before = forge.currentStats ?? NO_STATS;
  const worn = useWornSpells(forge);
  const rows = useMemo(() => {
    const forged = worn(forge.realResult(result).equipped);
    const current = worn(forge.equipped);
    return forge.damageChosen
      .map((s) => ({ s, now: spellHits(forged(s), sheetOf(result), hit, resistances), was: spellHits(current(s), before, hit, resistances) }))
      .sort((a, b) => b.now.average - a.now.average);
  }, [forge.damageChosen, forge.equipped, worn, result, before, hit, resistances]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows.length) return null;
  const shown = limit ? rows.slice(0, limit) : rows;
  return (
    <ul className="fg-damage-hits" aria-label={t("fg_damage_hits")}>
      {shown.map(({ s, now, was }) => (
        <li key={s.spell.id}>
          {s.spell.image_url ? <img className="fg-damage-icon" src={s.spell.image_url} alt="" width={24} height={24} loading="lazy" /> : <i className="fg-damage-icon" />}
          <span className="fg-damage-name">
            <b>
              {s.spell.name}
              {castsOf(s, forge.config.damage.casts) > 1 && ` ${t("fg_damage_casts_times", { n: castsOf(s, forge.config.damage.casts) })}`}
            </b>
            <small title={t("fg_damage_before_now")}>
              {Math.round(was.average)} → <b>{Math.round(now.average)}</b>
              {now.crit ? ` · ${t("fg_damage_crit_pct", { n: now.critPct })}` : ""}
            </small>
          </span>
          <span className="fg-damage-hit">
            <small>{t("fg_damage_normal")}</small>
            {hitRange(now.normal)}
          </span>
          <span className="fg-damage-hit is-crit">
            <small>{t("fg_damage_crit")}</small>
            {now.crit ? hitRange(now.crit) : "—"}
          </span>
        </li>
      ))}
      {limit != null && rows.length > limit && <li className="fg-muted">{t("fg_damage_more", { count: rows.length - limit })}</li>}
    </ul>
  );
}

/** With the forged gear and its AP, the turn's rotations of the class's spells and weapon that deal the most. */
function ForgedRotation({ forge, result }: { forge: ForgeState; result: BuildResult }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const selectedClass = useBuildStore((s) => s.selectedClass);
  const weaponTransform = useBuildStore((s) => s.weaponTransforms.weapon ?? null);
  const spellData = useDataStore((s) => s.spells);
  const equipped = forge.realResult(result).equipped;
  const stats = sheetOf(result);
  const spells = useMemo(() => {
    if (!open) return [];
    const own = selectedClass ? spellData.get(selectedClass)?.spells ?? [] : [];
    const common = (spellData.get("common")?.spells ?? []).filter((s) => s.id === WEAPON_SKILL_ID);
    const effects = equippedSpellEffects(equipped, (id) => forge.itemsById.get(id));
    const weaponId = equipped.weapon;
    const weaponItem = weaponId != null ? forge.itemsById.get(weaponId) : undefined;
    const sameWeapon = weaponId != null && weaponId === forge.equipped.weapon;
    const weapon = weaponItem ? weaponDamageSpell(weaponItem, sameWeapon ? weaponTransform : null) : null;
    return [...rotationSpells([...own, ...common], forge.level, effects), ...(weapon ? [weapon] : [])];
  }, [open, selectedClass, spellData, equipped, forge.itemsById, forge.equipped.weapon, forge.level, weaponTransform]);
  return (
    <>
      <button className="fg-disclosure" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronDown size={15} />
        {t(open ? "optimizer_rotation_hide" : "optimizer_rotation_show")}
      </button>
      {open && <RotationPanel spells={spells} stats={stats} hit={forge.config.damage.hit} ap={stats.ap} buffs={forge.config.damage.buffs} resistances={targetResistances(forge.config.damage)} />}
    </>
  );
}

/**
 * Average hit per cast of the order's combo with a piece (as the engine scores it), and how far
 * it is from the build as it stands.
 */
function damageGain(forge: ForgeState, worn: ReturnType<typeof useWornSpells>, result: BuildResult): { now: number; pct: number | null } {
  const { hit, casts } = forge.config.damage;
  const spells = forge.damageChosen;
  if (!spells.length) return { now: result.score, pct: null };
  const total = comboTotals(spells, casts).casts;
  const mean = (equipped: ForgeState["equipped"], stats: StatBlock) => {
    const cast = worn(equipped);
    return spells.reduce((t, s) => t + castsOf(s, casts) * spellHits(cast(s), stats, hit, targetResistances(forge.config.damage)).average, 0) / total;
  };
  const now = mean(forge.realResult(result).equipped, sheetOf(result));
  const was = forge.currentStats ? mean(forge.equipped, forge.currentStats) : 0;
  return { now, pct: was > 0 ? Math.round(((now - was) / was) * 100) : null };
}

/** The stat goals, grouped; in damage mode only their minimums and caps. */
function StatGroups({ forge, minimumsOnly }: { forge: ForgeState; minimumsOnly: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      {STAT_GROUPS.map((g) => {
        const active = g.statKeys.filter((k) => {
            const r = forge.config.stats.find((s) => s.stat === k);
            return r && isActive(r);
          }).length,
          open = forge.expandedGroups.has(g.key);
        return (
          <div className="fg-group" key={g.key}>
            <button className="fg-group-head" aria-expanded={open} onClick={() => forge.toggleGroup(g.key)}>
              <span>{t(g.tKey)}</span>
              {active > 0 && <b>{active}</b>}
              <ChevronDown size={16} />
            </button>
            {open &&
              g.sections.map((section, i) => (
                <div key={section.tKey ?? i}>
                  {section.tKey && <h5>{t(section.tKey)}</h5>}
                  <ul>
                    {/* Vitality is not a goal: HP already covers it. */}
                    {section.statKeys.filter((key) => key !== "vitality").map((key) => {
                      const meta = META_MAP.get(key),
                        req = forge.config.stats.find((s) => s.stat === key);
                      return meta && req ? (
                        <GoalRow key={key} meta={meta} req={req} onChange={forge.updateReq} minimumsOnly={minimumsOnly} />
                      ) : null;
                    })}
                  </ul>
                </div>
              ))}
          </div>
        );
      })}
    </>
  );
}

function Goals({ forge }: { forge: ForgeState }) {
  const { t } = useTranslation();
  const damageOn = forge.config.damage.on;
  const [tab, setTab] = useState<"spells" | "minimums">("spells");
  const minimums = forge.config.stats.filter((r) => r.minimum > 0).length;
  const clear = (
    <button className="fg-link is-danger" onClick={() => forge.setConfig((c) => ({ ...c, stats: OPTIMIZER_STATS.map((s) => emptyReq(s.key)) }))}>
      {t("optimizer_clear_stats")}
    </button>
  );
  if (!damageOn)
    return (
      <section className="fg-goals" aria-labelledby="fg-goals-title">
        <header className="fg-step">
          <h3 id="fg-goals-title">{t("fg_goals_title")}</h3>
          {clear}
        </header>
        <p className="fg-lead">
          <Trans i18nKey="fg_lead" components={{ b: <b /> }} />
        </p>
        <StatGroups forge={forge} minimumsOnly={false} />
        <LeyScale reqs={forge.activeReqs} />
      </section>
    );
  return (
    <section className="fg-goals" aria-labelledby="fg-goals-title">
      <header className="fg-step">
        <h3 id="fg-goals-title">{t("fg_damage_goals_title")}</h3>
        {tab === "minimums" && clear}
      </header>
      <div className="fg-tabs" role="tablist" aria-label={t("fg_damage_goals_title")}>
        <button role="tab" id="fg-tab-spells" aria-controls="fg-panel-spells" aria-selected={tab === "spells"} onClick={() => setTab("spells")}>
          {t("fg_tab_spells", { count: forge.damageChosen.length })}
        </button>
        <button role="tab" id="fg-tab-minimums" aria-controls="fg-panel-minimums" aria-selected={tab === "minimums"} onClick={() => setTab("minimums")}>
          {t("fg_tab_minimums", { count: minimums })}
        </button>
      </div>
      {tab === "spells" ? (
        <div role="tabpanel" id="fg-panel-spells" aria-labelledby="fg-tab-spells">
          <DamageRules forge={forge} />
          <DamageSpells forge={forge} />
        </div>
      ) : (
        <div role="tabpanel" id="fg-panel-minimums" aria-labelledby="fg-tab-minimums">
          <p className="fg-lead">
            <Trans i18nKey="fg_damage_goals_lead" components={{ b: <b /> }} />
          </p>
          <StatGroups forge={forge} minimumsOnly />
        </div>
      )}
    </section>
  );
}

/** A piece's rune: its transcendence art when it has one, and the generic rune if the art fails to load. */
function RuneBadge({ stat, exotic }: { stat: string; exotic?: boolean }) {
  const src = (exotic && transcendenceIconUrl(stat)) || runeIconUrl(stat) || signatureRuneUrl();
  return (
    <img
      className="fg-badge"
      src={src}
      alt=""
      onError={(e) => {
        const fallback = signatureRuneUrl();
        if (!e.currentTarget.src.endsWith(fallback)) e.currentTarget.src = fallback;
      }}
    />
  );
}

function ItemArt({ item, size = 32, eager = false }: { item?: AppItem; size?: number; eager?: boolean }) {
  return item?.image_url ? (
    <img className="fg-item-art" src={item.image_url} alt="" width={size} height={size} loading={eager ? "eager" : "lazy"} decoding="async" />
  ) : (
    <span className="fg-item-art" style={{ width: size, height: size }} />
  );
}

/** Items every piece must wear, and items no piece may wear. */
function Picks({ forge }: { forge: ForgeState }) {
  const { t } = useTranslation(),
    listId = useId();
  const required = useForgePicks((s) => s.required),
    banned = useForgePicks((s) => s.banned),
    { require, ban, release, toggleRequired, clearRequired, clearBanned } = useForgePicks.getState();
  const [query, setQuery] = useState(""),
    [active, setActive] = useState(0);
  const setNames = useMemo(() => new Map((forge.sets ?? []).map((s) => [s.ankama_id, s.name])), [forge.sets]);
  const results = useMemo(() => searchItems(forge.equipment ?? [], setNames, query), [forge.equipment, setNames, query]);
  const worn = ALL_SLOTS.map((slot) => forge.itemsById.get(forge.equipped[slot] ?? -1)).filter(
    (it, i, all): it is AppItem => it != null && all.indexOf(it) === i,
  );
  const issue = (p: RequiredPlacement) =>
    p.status === "no_slot"
      ? t("optimizer_items_no_slot")
      : p.status === "prysmaradite"
        ? t("optimizer_items_prysmaradite")
        : p.status === "unknown"
          ? t("optimizer_items_unknown")
          : null;
  function pin(item: AppItem) {
    require(item.ankama_id);
    setQuery("");
  }
  return (
    <section className="fg-rule" aria-label={t("optimizer_items_title")}>
      <h4>{t("fg_picks_title")}</h4>
      <p>{t("fg_picks_hint")}</p>
      <label className="fg-check" title={t("fg_use_legendary_hint")}>
        <input
          type="checkbox"
          checked={forge.config.legendary}
          onChange={(e) => forge.setConfig((c) => ({ ...c, legendary: e.target.checked }))}
        />
        {t("fg_use_legendary")}
      </label>
      <label className="fg-search">
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          role="combobox"
          aria-expanded={query.trim().length >= 2}
          aria-controls={listId}
          aria-label={t("optimizer_items_search")}
          placeholder={t("fg_search_placeholder")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Enter" && results[active]) {
              e.preventDefault();
              pin(results[active]);
            } else if (e.key === "Escape" && query) {
              e.stopPropagation();
              setQuery("");
            }
          }}
        />
      </label>
      {query.trim().length >= 2 && (
        <ul id={listId} className="fg-results-list" role="listbox" aria-label={t("fg_found")}>
          {!results.length && <li className="fg-muted">{t("optimizer_items_no_match")}</li>}
          {results.map((item, i) => {
            const isPinned = required.includes(item.ankama_id),
              isBanned = banned.includes(item.ankama_id),
              set = item.set_id != null ? setNames.get(item.set_id) : undefined;
            return (
              <li key={item.ankama_id} role="option" aria-selected={i === active} onMouseMove={() => setActive(i)}>
                <ItemArt item={item} />
                <span>
                  <b>{item.name}</b>
                  <small>
                    {t("sets_bracket_single", { level: item.level })} · {t(slotNameKey(slotsFor(item)[0]))}
                    {set && ` · ${set}`}
                  </small>
                </span>
                <button
                  aria-pressed={isPinned}
                  aria-label={isPinned ? t("fg_unpin_item", { name: item.name }) : t("fg_pin_item", { name: item.name })}
                  onClick={() => (isPinned ? release(item.ankama_id) : pin(item))}
                >
                  <Pin size={14} /> {t("optimizer_items_pin")}
                </button>
                <button
                  className="is-danger"
                  aria-pressed={isBanned}
                  aria-label={isBanned ? t("fg_allow_item", { name: item.name }) : t("fg_ban_item", { name: item.name })}
                  onClick={() => (isBanned ? release(item.ankama_id) : ban(item.ankama_id))}
                >
                  <Ban size={14} /> {t("fg_ban")}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {worn.length > 0 && (
        <div className="fg-worn" role="group" aria-label={t("fg_worn_aria")}>
          <span>{t("fg_worn")}</span>
          {worn.map((item) => {
            const on = required.includes(item.ankama_id),
              off = banned.includes(item.ankama_id);
            return (
              <button
                key={item.ankama_id}
                className={off ? "is-banned" : undefined}
                aria-pressed={on}
                aria-label={on ? t("fg_unpin_item", { name: item.name }) : t("fg_pin_item", { name: item.name })}
                aria-description={off ? t("fg_worn_banned") : undefined}
                title={`${item.name}\n${t(isTouchScreen() ? "fg_worn_hint_touch" : "fg_worn_hint")}`}
                {...pieceGestures(
                  () => toggleRequired(item.ankama_id),
                  () => (off ? release(item.ankama_id) : ban(item.ankama_id)),
                )}
              >
                <ItemArt item={item} size={30} />
                {on && <Pin size={11} className="fg-pin-mark" />}
                {off && <Ban size={11} className="fg-pin-mark fg-ban-mark" />}
              </button>
            );
          })}
        </div>
      )}
      {forge.placements.length > 0 && (
        <div className="fg-picked">
          <h5>
            {t("fg_pinned_count", { n: forge.placements.length })}
            <button className="fg-link" onClick={clearRequired}>
              {t("optimizer_items_clear")}
            </button>
          </h5>
          <ul>
            {forge.placements.map((p) => {
              const problem = issue(p),
                name = p.item?.name ?? `#${p.id}`;
              return (
                <li key={p.id} className={problem ? "is-problem" : ""}>
                  <ItemArt item={p.item} size={28} />
                  <span>
                    <b>{name}</b>
                    <small>
                      {problem ? (
                        <>
                          <AlertTriangle size={12} /> {problem}
                        </>
                      ) : p.status === "kept" ? (
                        t("optimizer_items_kept")
                      ) : (
                        p.slot && t("optimizer_items_goes_to", { slot: t(slotNameKey(p.slot)) })
                      )}
                      {!problem && p.overLevel && p.item && (
                        <em> · {t("optimizer_items_over_level", { level: p.item.level })}</em>
                      )}
                    </small>
                  </span>
                  <button aria-label={t("fg_unpin_item", { name })} onClick={() => release(p.id)}>
                    <X size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {banned.length > 0 && (
        <div className="fg-picked is-banned">
          <h5>
            {t("fg_banned_count", { n: banned.length })}
            <button className="fg-link" onClick={clearBanned}>
              {t("optimizer_items_clear")}
            </button>
          </h5>
          <ul>
            {banned.map((id) => {
              const item = forge.itemsById.get(id),
                name = item?.name ?? `#${id}`;
              return (
                <li key={id}>
                  <ItemArt item={item} size={28} />
                  <span>
                    <b>{name}</b>
                  </span>
                  <button aria-label={t("fg_allow_item", { name })} onClick={() => release(id)}>
                    <X size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

function PassivesRule({ forge }: { forge: ForgeState }) {
  const { t } = useTranslation();
  const panelId = useId();
  const mode = forge.config.passives,
    on = mode !== "off",
    excluded = useMemo(() => new Set(forge.config.passiveExcluded), [forge.config.passiveExcluded]);
  const candidates = forge.config.companionBonusCandidates;
  function toggleCandidate(id: string) {
    const next = candidates.includes(id) ? candidates.filter((c) => c !== id) : [...candidates, id];
    forge.setConfig((c) => ({ ...c, companionBonusCandidates: next }));
  }
  const [companionOpen, setCompanionOpen] = useState(false);
  const rankedCompanionBonuses = useMemo(() => rankLegendaryBonuses(forge.activeReqs), [forge.activeReqs]);
  const sections = useMemo(() => {
    const out = new Map<PassiveSection, AppItem[]>(PASSIVE_SECTIONS.map((s) => [s, []]));
    for (const id of forgePassiveItems()) {
      const item = forge.itemsById.get(id);
      if (item) out.get(passiveSection(item))!.push(item);
    }
    for (const list of out.values()) list.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
    return out;
  }, [forge.itemsById]);
  const overrides = forge.config.passiveOverrides;
  const adjustedCount = new Set(Object.keys(overrides).map((id) => id.split(".")[0])).size;
  const state = useMemo(
    () => withOverrides(forgePassiveState(on ? mode : "max", forge.plannerPassives), overrides),
    [on, mode, forge.plannerPassives, overrides],
  );
  const [openSection, setOpenSection] = useState<PassiveSection | null>(null);
  const [tuning, setTuning] = useState<number | null>(null);
  const setOverride = (control: string, value: number) =>
    forge.setConfig((c) => ({ ...c, passiveOverrides: { ...c.passiveOverrides, [control]: value } }));
  const clearOverrides = (id: number) =>
    forge.setConfig((c) => ({
      ...c,
      passiveOverrides: Object.fromEntries(Object.entries(c.passiveOverrides).filter(([k]) => k.split(".")[0] !== String(id))),
    }));
  function include(ids: number[], yes: boolean) {
    const next = new Set(excluded);
    for (const id of ids) {
      if (yes) next.delete(id);
      else next.add(id);
    }
    forge.setConfig((c) => ({ ...c, passiveExcluded: [...next] }));
  }
  const setMode = (passives: ForgePassiveMode) => forge.setConfig((c) => ({ ...c, passives }));
  return (
    <section className="fg-rule fg-passives" aria-label={t("optimizer_passives")}>
      <h4>{t("tool_passives")}</h4>
      <label className="fg-check">
        <input type="checkbox" checked={on} onChange={(e) => setMode(e.target.checked ? "max" : "off")} />
        {t("optimizer_passives_count")}
      </label>
      {on && (
        <div className="fg-segment" role="radiogroup" aria-label={t("fg_passive_mode")}>
          {PASSIVE_MODES.filter((m): m is Exclude<ForgePassiveMode, "off"> => m !== "off").map((m) => (
            <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
              {t(`optimizer_passives_${m}`)}
            </button>
          ))}
        </div>
      )}
      <p>{t(`optimizer_passives_${mode}_hint`)}</p>
      {on && (
        <div className="fg-passive-summary">
          <span>{t("fg_passive_help")}</span>
          {adjustedCount > 0 && (
            <button className="fg-link" onClick={() => forge.setConfig((c) => ({ ...c, passiveOverrides: {} }))}>
              <RotateCcw size={13} aria-hidden="true" />
              {t("fg_passive_reset_all", { count: adjustedCount })}
            </button>
          )}
        </div>
      )}
      {on && <p>{t("fg_passive_combat_hint")}</p>}
      {on && (
        <div className="fg-passive-companion fg-passive-sections">
          <div className="fg-passive-head">
            <label className="fg-check">
              <input
                type="checkbox"
                checked={candidates.length > 0}
                ref={(el) => {
                  if (el) el.indeterminate = candidates.length > 0 && candidates.length < rankedCompanionBonuses.length;
                }}
                onChange={() =>
                  forge.setConfig((c) => ({
                    ...c,
                    companionBonusCandidates: candidates.length ? [] : rankedCompanionBonuses.map((r) => r.bonus.id),
                  }))
                }
              />
              <span className="sr-only">{t("optimizer_passive_companion")}</span>
            </label>
            <button
              className="fg-passive-disclosure"
              aria-expanded={companionOpen}
              aria-controls={`${panelId}-companion`}
              aria-label={t("optimizer_passive_companion_search")}
              onClick={() => setCompanionOpen((o) => !o)}
            >
              <span>{t("optimizer_passive_companion")}</span>
              <small>{t("fg_of", { n: candidates.length, total: rankedCompanionBonuses.length })}</small>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </div>
          {companionOpen && (
            <ul id={`${panelId}-companion`} className="fg-passive-items">
              <li className="fg-passive-empty">{t("fg_passive_companion_hint")}</li>
              {rankedCompanionBonuses.length === 0 && <li className="fg-passive-empty">{t("fg_passive_companion_empty")}</li>}
              {rankedCompanionBonuses.map(({ bonus, parts }) => {
                const picked = candidates.includes(bonus.id);
                return (
                  <li key={bonus.id} className={`fg-passive-item${picked ? "" : " is-off"}`}>
                    <label className="fg-check">
                      <input type="checkbox" checked={picked} onChange={() => toggleCandidate(bonus.id)} />
                      <img src={CROQUETTE_ICON} alt="" width={24} height={24} />
                      <span>{t(bonus.nameKey)}</span>
                    </label>
                    <span className="fg-bonus">
                      {bonusParts(parts).map((p) => (
                        <span key={p.key} className={p.negative ? "is-negative" : ""}>
                          <img src={statIconUrl(p.icon)} alt="" />
                          {p.value}
                          <span> {t(p.tKey)}</span>
                        </span>
                      ))}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {on && (
        <ul className="fg-passive-sections">
          {PASSIVE_SECTIONS.map((section) => {
            const items = sections.get(section)!;
            if (!items.length) return null;
            const ids = items.map((it) => it.ankama_id),
              count = ids.filter((id) => !excluded.has(id)).length,
              label = t(`optimizer_passive_section_${section}`),
              open = openSection === section;
            return (
              <li key={section} className={open ? "is-open" : undefined}>
                <div className="fg-passive-head">
                  <label className="fg-check">
                    <input
                      type="checkbox"
                      checked={count > 0}
                      ref={(el) => {
                        if (el) el.indeterminate = count > 0 && count < ids.length;
                      }}
                      onChange={() => include(ids, count < ids.length)}
                    />
                    <span className="sr-only">{label}</span>
                  </label>
                  <button
                    className="fg-passive-disclosure"
                    aria-expanded={open}
                    aria-controls={`${panelId}-${section}`}
                    aria-label={t("optimizer_passive_section_configure", { section: label })}
                    onClick={() => setOpenSection(open ? null : section)}
                  >
                    <span>{label}</span>
                    <small>{t("fg_of", { n: count, total: ids.length })}</small>
                    <ChevronDown size={16} aria-hidden="true" />
                  </button>
                </div>
                {open && (
                  <ul id={`${panelId}-${section}`} className="fg-passive-items">
                    {items.map((item) => {
                      const counted = !excluded.has(item.ankama_id),
                        parts = bonusParts(forgePassiveBonus(item.ankama_id, state)),
                        controls = ITEM_PASSIVES.get(item.ankama_id) ?? [],
                        adjusted = controls.some((ctl) => ctl.id in overrides),
                        tuned = tuning === item.ankama_id;
                      return (
                        <li key={item.ankama_id} className={`fg-passive-item${counted ? "" : " is-off"}${tuned ? " is-tuning" : ""}`}>
                          <label className="fg-check">
                            <input type="checkbox" checked={counted} onChange={() => include([item.ankama_id], !counted)} />
                            <ItemArt item={item} size={32} />
                            <span>
                              {item.name}
                            </span>
                          </label>
                          <span className="fg-bonus" aria-live="polite">
                            {parts.length === 0 ? (
                              <em>{t("optimizer_passive_not_set")}</em>
                            ) : (
                              parts.map((p) => (
                                <span key={p.key} className={p.negative ? "is-negative" : ""}>
                                  <img src={statIconUrl(p.icon)} alt="" />
                                  {p.value}
                                  <span> {t(p.tKey)}</span>
                                </span>
                              ))
                            )}
                          </span>
                          {controls.length > 0 && (
                            <button
                              className="fg-passive-tune"
                              aria-expanded={tuned}
                              aria-controls={`${panelId}-item-${item.ankama_id}`}
                              aria-label={t("fg_passive_tune", { name: item.name })}
                              onClick={() => setTuning(tuned ? null : item.ankama_id)}
                            >
                              <Settings2 size={14} aria-hidden="true" />
                              <span>{t("fg_passive_edit")}</span>
                              {adjusted && <small className="fg-passive-adjusted">{t("fg_passive_adjusted")}</small>}
                            </button>
                          )}
                          {tuned && (
                            <div className="fg-passive-controls" id={`${panelId}-item-${item.ankama_id}`}>
                              <div className="fg-passive-editor-head">
                                <span>{t("fg_passive_effect")}</span>
                                <button className="fg-link" aria-label={t("fg_passive_close", { name: item.name })} onClick={(e) => {
                                  e.currentTarget.closest(".fg-passive-item")?.querySelector<HTMLButtonElement>(".fg-passive-tune")?.focus();
                                  setTuning(null);
                                }}>
                                  <X size={14} aria-hidden="true" />
                                </button>
                              </div>
                              <fieldset disabled={!counted}>
                                <legend className="sr-only">{t("fg_passive_tune", { name: item.name })}</legend>
                                {controls.map((control) => (
                                  <ControlRow
                                    key={control.id}
                                    control={control}
                                    value={state[control.id] ?? 0}
                                    room={controlRoom(control, state)}
                                    onChange={setOverride}
                                  />
                                ))}
                              </fieldset>
                              {!counted && <p>{t("fg_passive_excluded_hint")}</p>}
                              <div className="fg-passive-editor-footer">
                                <span>{t(adjusted ? "fg_passive_custom_hint" : "fg_passive_default_hint", { mode: t(`optimizer_passives_${mode}`) })}</span>
                                {adjusted && (
                                  <button className="fg-link" onClick={() => clearOverrides(item.ankama_id)}>
                                    <RotateCcw size={13} aria-hidden="true" />
                                    {t("fg_passive_clear")}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type RuneOption<K extends string> = { id: K; name: string; icon: string | null; fallback?: string | null };

/** Which runes of a family the search may use: every one ticked by default, with All / None. */
function RuneChoices<K extends string>({
  title,
  options,
  chosen,
  onChange,
  emptyHint,
  collapsed = false,
}: {
  title: string;
  options: readonly RuneOption<K>[];
  chosen: readonly K[];
  onChange: (next: K[]) => void;
  emptyHint: string;
  collapsed?: boolean;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  // A long list stays folded, and out of the page, until the player opens it.
  const [unfolded, setUnfolded] = useState(false);
  const count = options.filter((o) => chosen.includes(o.id)).length;
  const toggle = (id: K, on: boolean) =>
    onChange(options.map((o) => o.id).filter((k) => (k === id ? on : chosen.includes(k))));
  const heading = (
    <>
      <span id={titleId}>{title}</span>
      <span className="fg-rune-pick-count">{t("fg_rune_pick_count", { n: count, total: options.length })}</span>
    </>
  );
  const body = (
    <>
      <div className="fg-rune-pick-actions">
        <button
          type="button"
          disabled={count === options.length}
          aria-label={t("fg_rune_pick_all_aria", { title })}
          onClick={() => onChange(options.map((o) => o.id))}
        >
          {t("fg_rune_pick_all")}
        </button>
        <button
          type="button"
          disabled={count === 0}
          aria-label={t("fg_rune_pick_none_aria", { title })}
          onClick={() => onChange([])}
        >
          {t("fg_rune_pick_none")}
        </button>
      </div>
      <ul className="fg-rune-pick-list" aria-labelledby={titleId}>
        {options.map((o) => (
          <li key={o.id}>
            <label className="fg-check">
              <input type="checkbox" checked={chosen.includes(o.id)} onChange={(e) => toggle(o.id, e.target.checked)} />
              {o.icon && (
                <img
                  src={o.icon}
                  alt=""
                  width={20}
                  height={20}
                  loading="lazy"
                  onError={(e) => {
                    if (o.fallback && !e.currentTarget.src.endsWith(o.fallback)) e.currentTarget.src = o.fallback;
                  }}
                />
              )}
              <span>{o.name}</span>
            </label>
          </li>
        ))}
      </ul>
      {count === 0 && <p className="fg-check-hint fg-rune-pick-empty">{emptyHint}</p>}
    </>
  );
  return collapsed ? (
    <details className="fg-check-more fg-rune-pick" open={unfolded} onToggle={(e) => setUnfolded(e.currentTarget.open)}>
      <summary className="fg-pro-lines-title">{heading}</summary>
      {unfolded && body}
    </details>
  ) : (
    <div className="fg-check-more fg-rune-pick">
      <h5 className="fg-pro-lines-title">{heading}</h5>
      {body}
    </div>
  );
}

function Rules({ forge }: { forge: ForgeState }) {
  const { t } = useTranslation();
  const { config, setConfig } = forge;
  const runesId = useId(),
    exosId = useId(),
    dracoId = useId();
  const dracoItems = useDataStore((s) => s.dracorunes);
  const dracoOptions: RuneOption<(typeof ALL_DRACORUNE_KINDS)[number]>[] = ALL_DRACORUNE_KINDS.map((kind) => {
    const item = dracoItems.get(DRACORUNE_IDS[kind]);
    return { id: kind, name: item?.name ?? t(`beta_draco_${kind}`), icon: item?.image_url ?? null };
  });
  const transOptions: RuneOption<string>[] = TRANSCENDENCE_STATS.map((stat) => {
    const key = runeStatLabelKey(stat);
    return { id: stat, name: key ? t(key) : stat, icon: transcendenceIconUrl(stat) ?? runeIconUrl(stat), fallback: runeIconUrl(stat) };
  });
  const [advanced, setAdvanced] = useState(config.intensity === "custom");
  // What the selects show: the player's own settings, or the preset's, so the
  // first change starts from what is running now.
  const shown: ForgeCustom = (() => {
    if (config.intensity === "custom") return config.custom;
    const s = forgeSettings(config);
    const near = (list: readonly number[], v: number) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
    return {
      threads: s.threads,
      capSec: Number.isFinite(s.capSec) ? near(CUSTOM_CAPS.filter((c) => c > 0), s.capSec) : 0,
      stallSec: Number.isFinite(s.stallSec) ? near(CUSTOM_STALLS, s.stallSec) : CUSTOM_STALLS[CUSTOM_STALLS.length - 1],
    };
  })();
  const setCustom = (patch: Partial<ForgeCustom>) =>
    setConfig((c) => ({ ...c, intensity: "custom", custom: { ...shown, ...patch } }));
  const duration = (secs: number) =>
    secs <= 0 ? t("fg_no_limit") : secs < 60 ? t("fg_secs", { n: secs }) : t("fg_mins", { n: Math.round((secs / 60) * 10) / 10 });
  const turboOk = turboAvailable(forgeSettings(config).threads);
  return (
    <section className="fg-rules" aria-labelledby="fg-rules-title">
      <header className="fg-step">
        <h3 id="fg-rules-title">{t("fg_rules_title")}</h3>
      </header>
      <section className="fg-rule" aria-label={t("optimizer_intensity")}>
        <h4>{t("forgeguide_intensity_title")}</h4>
        <div className="fg-segment" role="radiogroup" aria-label={t("optimizer_intensity")}>
          {([...Object.keys(INTENSITY), ...(config.intensity === "custom" ? ["custom"] : [])] as ForgeIntensity[]).map((k) => (
            <button
              key={k}
              role="radio"
              aria-checked={config.intensity === k}
              className={k === "eternal" ? "is-eternal" : ""}
              onClick={() => setConfig((c) => ({ ...c, intensity: k }))}
            >
              {k === "eternal" && <InfinityIcon size={14} />}
              {t(`optimizer_intensity_${k}`)}
            </button>
          ))}
        </div>
        <p>
          {config.intensity === "custom"
            ? t("optimizer_intensity_custom_hint", {
                threads: Math.min(HW, config.custom.threads),
                cap: duration(config.custom.capSec),
                stall: config.custom.stallSec,
              })
            : t(`optimizer_intensity_${config.intensity}_hint`)}
        </p>
        <button className="fg-link" aria-expanded={advanced} onClick={() => setAdvanced((a) => !a)}>
          <Settings2 size={14} aria-hidden="true" />
          {t("fg_advanced")}
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        {advanced && (
          <>
            <div className="fg-inline fg-advanced">
              <label className="fg-num">
                <span>{t("fg_adv_threads")}</span>
                <select value={Math.min(HW, shown.threads)} onChange={(e) => setCustom({ threads: Number(e.target.value) })}>
                  {Array.from({ length: HW }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="fg-num">
                <span>{t("fg_adv_cap")}</span>
                <select value={shown.capSec} onChange={(e) => setCustom({ capSec: Number(e.target.value) })}>
                  {CUSTOM_CAPS.map((s) => (
                    <option key={s} value={s}>
                      {duration(s)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="fg-num">
                <span>{t("fg_adv_stall")}</span>
                <select value={shown.stallSec} onChange={(e) => setCustom({ stallSec: Number(e.target.value) })}>
                  {CUSTOM_STALLS.map((s) => (
                    <option key={s} value={s}>
                      {duration(s)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p>{t("fg_adv_hint")}</p>
          </>
        )}
        <label className="fg-check">
          <input type="checkbox" checked={forge.turbo && turboOk} disabled={!turboOk} onChange={(e) => forge.setTurbo(e.target.checked)} />
          {t("fg_turbo")}
        </label>
        <p>{turboOk ? t("fg_turbo_hint", { mb: TURBO_MB }) : t("fg_turbo_unavailable")}</p>
        <h4 id="fg-candidates-count" className="fg-rule-sub">{t("fg_candidates_count")}</h4>
        <div className="fg-segment is-count" role="radiogroup" aria-labelledby="fg-candidates-count">
          {CANDIDATE_CHOICES.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={forge.candidateCount === n} onClick={() => forge.setCandidateCount(n)}>
              {n}
            </button>
          ))}
        </div>
        <p>{t("fg_candidates_count_hint")}</p>
      </section>
      <section className="fg-rule" aria-label={t("fg_level_chars")}>
        <h4>{t("fg_level_chars")}</h4>
        <div className="fg-inline">
          <label className="fg-num">
            <span>{t("optimizer_max_level")}</span>
            <NumberInput
              value={config.maxLevel}
              label={t("optimizer_max_level_hint")}
              placeholder="200"
              max={200}
              onCommit={(v) => setConfig((c) => ({ ...c, maxLevel: clampLevel(v) }))}
            />
          </label>
          <label className="fg-check" title={t("optimizer_assume_scrolled_hint")}>
            <input
              type="checkbox"
              checked={config.assumeFullyScrolled}
              onChange={(e) => setConfig((c) => ({ ...c, assumeFullyScrolled: e.target.checked }))}
            />
            {t("optimizer_assume_scrolled")}
          </label>
        </div>
      </section>
      <section className="fg-rule" aria-label={t("optimizer_slots")}>
        <h4>
          {t("fg_slots_title")}
          <button className="fg-link" aria-expanded={forge.showSlots} onClick={() => forge.setShowSlots((s) => !s)}>
            {t("fg_of", { n: forge.activeSlots, total: ALL_SLOTS.length })}
            <ChevronDown size={14} />
          </button>
        </h4>
        <p>{t("optimizer_slots_hint")}</p>
        {forge.showSlots && (
          <>
            <div className="fg-inline">
              <button className="fg-link" onClick={() => setConfig((c) => ({ ...c, lockedSlots: new Set<SlotId>() }))}>
                {t("optimizer_slot_mark_all")}
              </button>
              <button className="fg-link" onClick={() => setConfig((c) => ({ ...c, lockedSlots: new Set(ALL_SLOTS) }))}>
                {t("optimizer_slot_clear_all")}
              </button>
            </div>
            <div className="fg-slots">
              {ALL_SLOTS.map((slot) => (
                <label key={slot} className="fg-check">
                  <input type="checkbox" checked={!config.lockedSlots.has(slot)} onChange={() => forge.toggleSlot(slot)} />
                  {t(SLOT_LABEL_KEY[slot])}
                  {forge.pinnedSlots.has(slot) && (
                    <Pin size={12} aria-label={t("optimizer_slot_pinned", { name: forge.pinnedSlots.get(slot) })} />
                  )}
                </label>
              ))}
            </div>
          </>
        )}
      </section>
      <section className="fg-rule" aria-label={t("fg_dofus_kinds_title")}>
        <h4>{t("fg_dofus_kinds_title")}</h4>
        <p>{t("fg_dofus_kinds_hint")}</p>
        <div className="fg-inline">
          <button className="fg-link" onClick={() => setConfig((c) => ({ ...c, excludedKinds: [] }))}>
            {t("optimizer_slot_mark_all")}
          </button>
          <button className="fg-link" onClick={() => setConfig((c) => ({ ...c, excludedKinds: [...DOFUS_KINDS] }))}>
            {t("optimizer_slot_clear_all")}
          </button>
        </div>
        <div className="fg-inline">
          {DOFUS_KINDS.map((kind) => (
            <label key={kind} className="fg-check">
              <input
                type="checkbox"
                checked={!config.excludedKinds.includes(kind)}
                onChange={(e) =>
                  setConfig((c) => ({
                    ...c,
                    excludedKinds: e.target.checked
                      ? c.excludedKinds.filter((k) => k !== kind)
                      : DOFUS_KINDS.filter((k) => k === kind || c.excludedKinds.includes(k)),
                  }))
                }
              />
              {t(`item_type_${kind}`)}
            </label>
          ))}
        </div>
      </section>
      <section className="fg-rule" aria-label={t("optimizer_forgemagie")}>
        <h4>{t("magesmithy")}</h4>
        <p>{t("optimizer_forgemagie_hint")}</p>
        <div className="fg-forge-group" role="group" aria-labelledby={runesId}>
          <h5 id={runesId}>{t("fg_forge_runes")}</h5>
          <label className="fg-check">
            <input
              type="checkbox"
              checked={config.transcendence}
              onChange={(e) => setConfig((c) => ({ ...c, transcendence: e.target.checked }))}
            />
            {t("optimizer_transcendence")}
          </label>
          <p className="fg-check-hint">{t("optimizer_transcendence_hint")}</p>
          {config.transcendence && (
            <RuneChoices
              title={t("fg_trans_runes_pick")}
              options={transOptions}
              chosen={config.transcendenceRunes}
              onChange={(next) => setConfig((c) => ({ ...c, transcendenceRunes: next }))}
              emptyHint={t("fg_trans_runes_none")}
              collapsed
            />
          )}
          <label className="fg-check">
            <input
              type="checkbox"
              checked={config.proExo}
              onChange={(e) => setConfig((c) => ({ ...c, proExo: e.target.checked }))}
            />
            {t("fg_pro_exo")}
          </label>
          <p className="fg-check-hint">{t("fg_pro_exo_hint")}</p>
          {config.proExo && (
          <div className="fg-check-more">
            <div className="fg-inline">
              <label className="fg-num">
                <span>{t("fg_pro_max")}</span>
                <select
                  value={config.proExoMax}
                  onChange={(e) => setConfig((c) => ({ ...c, proExoMax: Number(e.target.value) }))}
                >
                  {Array.from({ length: 9 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <h5 className="fg-pro-lines-title">{t("fg_pro_lines")}</h5>
            <ul className="fg-pro-lines">
              {PRO_LINES.map((line) => {
                const value = Math.min(config.proExoCaps[line.id] ?? proValue(line.weight), PRO_CAP_MAX);
                const label =
                  line.id === "resElemental" ? t("fg_pro_line_res") : t(OPTIMIZER_STATS.find((s) => s.key === line.id)!.tKey);
                return (
                  <li key={line.id}>
                    <label className="fg-check">
                      <input
                        type="checkbox"
                        checked={config.proExoLines.includes(line.id)}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            proExoLines: e.target.checked
                              ? PRO_LINES.map((l) => l.id).filter((id) => id === line.id || c.proExoLines.includes(id))
                              : c.proExoLines.filter((id) => id !== line.id),
                          }))
                        }
                      />
                      {label}
                    </label>
                    <div
                      className="fg-pro-steps"
                      role="radiogroup"
                      aria-label={t("fg_pro_line_cap", { line: label })}
                      aria-disabled={!config.proExoLines.includes(line.id)}
                    >
                      {Array.from({ length: PRO_CAP_MAX }, (_, i) => i + 1).map((n) => (
                        <button
                          key={n}
                          role="radio"
                          aria-checked={value === n}
                          aria-label={t("fg_pro_up_to", { n })}
                          disabled={!config.proExoLines.includes(line.id)}
                          onClick={() => setConfig((c) => ({ ...c, proExoCaps: { ...c.proExoCaps, [line.id]: n } }))}
                        >
                          {n}
                        </button>
                      ))}
                      <span aria-hidden="true">%</span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="fg-check-hint">{t("fg_pro_rule")}</p>
          </div>
          )}
        </div>
        {dracoforgeGateOpen() && (
          <div className="fg-forge-group" role="group" aria-labelledby={dracoId}>
            <h5 id={dracoId}>{t("beta_tab_dracorunes")}</h5>
            <label className="fg-check">
              <input
                type="checkbox"
                checked={config.dracorunes}
                onChange={(e) => setConfig((c) => ({ ...c, dracorunes: e.target.checked }))}
              />
              {t("fg_dracorunes")}
            </label>
            <p className="fg-check-hint">{t("fg_dracorunes_hint")}</p>
            {config.dracorunes && (
              <RuneChoices
                title={t("fg_draco_kinds_pick")}
                options={dracoOptions}
                chosen={config.dracoruneKinds}
                onChange={(next) => setConfig((c) => ({ ...c, dracoruneKinds: next }))}
                emptyHint={t("fg_draco_kinds_none")}
              />
            )}
          </div>
        )}
        <div className="fg-forge-group" role="group" aria-labelledby={exosId}>
          <h5 id={exosId}>{t("fg_forge_exos")}</h5>
        <div className="fg-inline">
          {(["ap", "mp", "range", "summons"] as const).map((k) => (
            <label key={k} className="fg-check">
              <input
                type="checkbox"
                checked={config.exo[k]}
                onChange={(e) => setConfig((c) => ({ ...c, exo: { ...c.exo, [k]: e.target.checked } }))}
              />
              {t(`optimizer_exo_${k}`)}
            </label>
          ))}
        </div>
        <div className="fg-inline">
          <label className="fg-check">
            <input
              type="checkbox"
              checked={config.exo.onlyOnRing}
              onChange={(e) => setConfig((c) => ({ ...c, exo: { ...c.exo, onlyOnRing: e.target.checked } }))}
            />
            {t("optimizer_exo_only_ring")}
          </label>
          <label className="fg-num">
            <span>{t("optimizer_exo_max")}</span>
            <select
              value={config.exo.maxCount}
              onChange={(e) => setConfig((c) => ({ ...c, exo: { ...c.exo, maxCount: Number(e.target.value) } }))}
            >
              {[0, 1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="fg-check-hint">{t("fg_forge_exos_hint")}</p>
        </div>
      </section>
      <PassivesRule forge={forge} />
      <Picks forge={forge} />
    </section>
  );
}

const EXO_ICON = { ap: "ap", mp: "mp", range: "range", summons: "summons" } as const;

/** A forged piece: what it wears, how it scores against the order, and what to do with it. */
function ResultCard({
  forge,
  result,
  rank,
  ribbon,
  actions = true,
  allSpells = false,
  landing = false,
  diff,
  hero = false,
  subtitle,
  crowned = false,
}: {
  forge: ForgeState;
  result: BuildResult;
  rank: number;
  ribbon?: string;
  actions?: boolean;
  /** Damage mode: every averaged spell rather than the strongest few. */
  allSpells?: boolean;
  /** Drop the pieces into their places when the card appears. */
  landing?: boolean;
  /** Slots whose piece differs from the masterpiece's: highlighted, the rest muted. */
  diff?: ReadonlySet<SlotId>;
  /** The results view: the quality leads the card as its big number, with the goals met beside it; the pager names the candidate. */
  hero?: boolean;
  /** A short line under the card's name (results view). */
  subtitle?: string;
  /** The masterpiece: a crown by its name and an ember rule on top. */
  crowned?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const dracorunes = useDataStore((s) => s.dracorunes);
  const runeLabel = (stat: string) => {
    const k = runeStatLabelKey(stat);
    return k ? t(k) : stat;
  };
  // What each piece really is: a Dracoruna conversion comes back from the
  // search as a synthetic item id, absent from the catalog. Display only;
  // loadBuild gets the raw result and maps it itself.
  const real = forge.realResult(result);
  const pieces = ALL_SLOTS.map((slot) => ({ slot, item: forge.itemsById.get(real.equipped[slot] ?? -1) })).filter(
    (e): e is { slot: SlotId; item: AppItem } => e.item != null,
  );
  // Only a locked slot keeps the player's own forged runes in the result.
  const forged = (slot: SlotId) =>
    forge.config.lockedSlots.has(slot) && Object.values(forge.runes[slot] ?? {}).some((v) => v > 0);
  // The piece's magesmithy as "Load this build" will apply it (buildStore's
  // applyForgeResult): a kept slot keeps the player's runes, any other gets
  // the search's exo and rune.
  const slotRunes = (slot: SlotId): Record<string, number> =>
    forge.config.lockedSlots.has(slot) ? (forge.runes[slot] ?? {}) : forgeSlotRunes(real.exo[slot], real.runes[slot]);
  // A Dracoruna rewrites the piece's effects: the tooltip shows the converted
  // item and the rune's icon, like the planner slot and a published build.
  const hoveredCard = (slot: SlotId, item: AppItem) => {
    const draco = real.dracorunes?.[slot];
    if (!draco) return { item, dracoApplied: undefined, dracoOriginal: undefined, dracoTransformed: undefined };
    const effects = transformDracorune(item, slotRunes(slot), draco.rune);
    return {
      item: effects ? { ...item, effects: dracoDisplayEffects(item, slotRunes(slot), effects) } : item,
      dracoApplied: dracorunes.get(DRACORUNE_IDS[dracoruneShownKind(draco.rune)])?.image_url ?? null,
      dracoOriginal: effects ? combinedEffects(item, slotRunes(slot)) : undefined,
      dracoTransformed: effects ?? undefined,
    };
  };
  const [hovered, setHovered] = useState<{ slot: SlotId; item: AppItem; rect: DOMRect } | null>(null);
  const petBonus = result.petBonus ? legendaryBonusOf(result.petBonus.id) : null;
  // Minimums always show; ley-only stats fill the rest up to six (not in
  // damage mode, where the ley earns nothing).
  const damageOn = forge.config.damage.on;
  const worn = useWornSpells(forge);
  const gain = damageOn ? damageGain(forge, worn, result) : { now: 0, pct: null };
  const goals = forge.config.stats.filter((r) => r.minimum > 0).sort((a, b) => b.weight - a.weight),
    leyOnly = damageOn ? [] : forge.config.stats.filter((r) => r.minimum <= 0 && r.weight > 0).sort((a, b) => b.weight - a.weight),
    shown = [...goals, ...leyOnly].slice(0, Math.max(6, goals.length)),
    numbers = result.stats as unknown as Record<string, number>,
    pointsLeft = result.stats.pointsBudget - result.stats.pointsSpent,
    passives = pieces.some((p) => forge.countedPassivesRef.current.has(p.item.ankama_id));
  const goalsTotal = result.requirementsTotal || goals.length,
    goalsMet = result.meetsRequired ? goalsTotal : result.requirementsMet,
    // The engine scores a build meeting every minimum by its weighted surplus
    // only, so 0 there means each minimum is hit exactly, not a failure.
    exactFit = !damageOn && result.meetsRequired && Math.round(result.score) === 0,
    qualityExplain = damageOn
      ? "fg_damage_average_hint"
      : result.score < 0
        ? result.meetsRequired
          ? "forger_quality_explain_below"
          : "forger_quality_explain_missing"
        : exactFit
          ? goals.length
            ? "forger_quality_explain_exact"
            : "forger_quality_explain_empty"
          : "forger_quality_explain_surplus";
  const [explainOpen, setExplainOpen] = useState(false);
  const explainId = useId();
  const goalStatus = goals.length > 0 && (
    <span className={"fg-goal-status " + (result.meetsRequired ? "is-met" : "is-unmet")}>
      {result.meetsRequired ? <Check size={13} aria-hidden="true" /> : <X size={13} aria-hidden="true" />}
      {t(result.meetsRequired ? "forger_goals_met" : "forger_goals_unmet", { met: goalsMet, count: goalsTotal })}
    </span>
  );
  const quality = (
    <span className="fg-quality">
      <button type="button" className="fg-quality-toggle" aria-expanded={explainOpen} aria-controls={explainId} onClick={() => setExplainOpen((o) => !o)}>
        {t(damageOn ? "fg_damage_average" : "optimizer_quality")}
        <b className={result.score < 0 ? "is-negative" : ""}>{group(damageOn && result.score >= 0 ? gain.now : result.score, i18n.language)}</b>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {exactFit && goals.length > 0 && <small className="fg-quality-exact">{t("forger_quality_exact")}</small>}
      {damageOn && gain.pct != null && result.score >= 0 && (
        <em className={gain.pct < 0 ? "is-negative" : ""} title={t("fg_damage_before_now")}>
          {t("fg_damage_gain", { pct: `${gain.pct > 0 ? "+" : ""}${gain.pct}` })}
        </em>
      )}
    </span>
  );
  return (
    <article
      className={"fg-result" + (goals.length && !result.meetsRequired ? " is-unmet" : "") + (crowned ? " is-masterpiece" : "")}
      aria-label={`${t("optimizer_rank", { n: rank })}${ribbon ? ` · ${ribbon}` : ""}`}
    >
      {hero ? (
        <div className="fg-result-head is-hero">
          <span className="fg-result-name">
            <strong>
              {crowned && <CrownMark />}
              {ribbon ?? t("optimizer_rank", { n: rank })}
            </strong>
            {subtitle && <small>{subtitle}</small>}
            {passives && <small>{t("optimizer_with_passives")}</small>}
          </span>
          <span className="fg-result-score">
            {quality}
            {goalStatus}
          </span>
        </div>
      ) : (
        <div className="fg-result-head">
          <b className="fg-rank">{rank}</b>
          <span>
            <strong>{ribbon ?? t("optimizer_rank", { n: rank })}</strong>
            {goalStatus}
            {passives && <small>{t("optimizer_with_passives")}</small>}
          </span>
          {quality}
        </div>
      )}
      <p id={explainId} className="fg-quality-explain" hidden={!explainOpen}>
        {t(qualityExplain)}
      </p>
      <div className={"fg-pieces" + (landing ? " is-landing" : "")} {...(actions ? { role: "group", "aria-label": t(isTouchScreen() ? "fg_worn_hint_touch" : "fg_worn_hint") } : { "aria-hidden": true })}>
        {pieces.map(({ slot, item }, index) => {
          const exo = real.exo[slot],
            rune = real.runes[slot],
            pinned = forge.required.includes(item.ankama_id),
            banned = forge.banned.includes(item.ankama_id),
            differs = diff?.has(slot),
            Tag = actions && !forge.config.lockedSlots.has(slot) ? "button" : "span";
          // Like the worn pieces of the order: click pins the piece for the
          // next search, right click vetoes it (a second click undoes either).
          // During a search too: the running engine keeps its catalog, so the
          // pick counts when the player forges again.
          const pick =
            Tag === "button"
              ? {
                  type: "button" as const,
                  "aria-pressed": pinned,
                  "aria-label": pinned ? t("fg_unpin_item", { name: item.name }) : t("fg_pin_item", { name: item.name }),
                  "aria-description": [banned && t("fg_worn_banned"), differs && t("fg_tag_diff")].filter(Boolean).join(". ") || undefined,
                  ...pieceGestures(
                    () => (pinned ? forge.releaseItem(item.ankama_id) : forge.pinItem(item.ankama_id)),
                    () => (banned ? forge.releaseItem(item.ankama_id) : forge.banItem(item.ankama_id)),
                  ),
                }
              : {};
          return (
            <Tag
              key={slot}
              className={
                "fg-piece" +
                (pinned ? " is-pinned" : "") +
                (banned ? " is-banned" : "") +
                (exo || rune || forged(slot) ? " is-forged" : "") +
                (differs ? " is-diff" : "")
              }
              onMouseEnter={(e) => setHovered({ slot, item, rect: e.currentTarget.getBoundingClientRect() })}
              onMouseLeave={() => setHovered(null)}
              style={landing ? ({ "--piece-order": index } as CSSProperties) : undefined}
              {...pick}
            >
              <ItemArt item={item} size={34} eager />
              {exo && <img className="fg-badge" src={statIconUrl(EXO_ICON[exo])} alt="" />}
              {rune && <RuneBadge stat={rune.stat} exotic={rune.exotic} />}
              {!exo && !rune && forged(slot) && <img className="fg-badge" src={signatureRuneUrl()} alt="" />}
              {pinned && <Pin size={11} className="fg-pin-mark" />}
              {banned && <Ban size={11} className="fg-pin-mark fg-ban-mark" />}
            </Tag>
          );
        })}
      </div>
      {hovered && (
        <ItemHoverTooltip
          {...hoveredCard(hovered.slot, hovered.item)}
          anchor={hovered.rect}
          runes={slotRunes(hovered.slot)}
          legendary={hovered.slot === "companion" && petBonus ? { name: t(petBonus.nameKey), text: t(petBonus.textKey) } : null}
        />
      )}
      {shown.length > 0 && (
        <dl className="fg-result-stats">
          {shown.map((cfg) => {
            const meta = OPTIMIZER_STATS.find((s) => s.key === cfg.stat);
            if (!meta) return null;
            const own = numbers[cfg.stat] ?? 0,
              value = POWER_BOOSTED.has(cfg.stat) ? own + result.stats.power : own,
              ok = cfg.minimum <= 0 || value >= cfg.minimum;
            return (
              <div
                key={cfg.stat}
                className={ok ? "" : "is-unmet"}
                title={POWER_BOOSTED.has(cfg.stat) ? t("optimizer_power_included", { own, power: result.stats.power }) : undefined}
              >
                <dt>
                  <img src={statIconUrl(meta.icon)} alt="" />
                  {t(meta.tKey)}
                </dt>
                <dd>
                  <b>{value}</b>
                  {cfg.minimum > 0 && <small>/ {cfg.minimum}</small>}
                  {cfg.minimum > 0 && value > cfg.minimum && <em>+{value - cfg.minimum}</em>}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      {damageOn && <DamageHits forge={forge} result={result} limit={allSpells ? undefined : 4} />}
      {damageOn && allSpells && <ForgedRotation forge={forge} result={result} />}
      <button className="fg-disclosure" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronDown size={15} />
        {open ? t("fg_hide_pieces") : t("fg_show_pieces", { count: pieces.length })}
      </button>
      {open && (
        <ul className="fg-piece-list">
          {pieces.map(({ slot, item }) => {
            const exo = real.exo[slot],
              rune = real.runes[slot],
              pinned = forge.required.includes(item.ankama_id),
              passive = forge.countedPassivesRef.current.has(item.ankama_id),
              locked = forge.config.lockedSlots.has(slot),
              banned = forge.banned.includes(item.ankama_id),
              differs = diff?.has(slot);
            return (
              <li key={slot} className={differs ? "is-diff" : undefined}>
                <ItemArt item={item} size={30} />
                <span>
                  <b>{item.name}</b>
                  <small>
                    {t("cmp_name_level", { name: t(SLOT_LABEL_KEY[slot]), level: item.level })}
                    {differs && ` · ${t("fg_tag_diff")}`}
                    {pinned && ` · ${t("fg_tag_pinned")}`}
                    {locked && ` · ${t("fg_tag_kept")}`}
                    {forged(slot) && ` · ${t("fg_tag_runes")}`}
                    {exo && ` · ${t(`optimizer_exo_${exo}`)}`}
                    {rune &&
                      ` · ${t(rune.exotic ? "fg_pro_badge" : "optimizer_rune_badge", { value: rune.value, stat: runeLabel(rune.stat) })}`}
                    {passive && ` · ${t("optimizer_passive_badge")}`}
                    {slot === "companion" && result.petBonus && ` · ${t("fg_pet_bonus_badge", { name: t(legendaryBonusOf(result.petBonus.id)?.nameKey ?? result.petBonus.id) })}`}
                  </small>
                </span>
                {actions && !pinned && !locked && (
                  <button aria-label={t("fg_pin_next", { name: item.name })} onClick={() => forge.pinItem(item.ankama_id)}>
                    <Pin size={14} /> {t("optimizer_items_pin")}
                  </button>
                )}
                {actions && !pinned && !locked && !banned && (
                  <button className="is-danger" aria-label={t("fg_ban_item", { name: item.name })} onClick={() => forge.banItem(item.ankama_id)}>
                    <Ban size={14} /> {t("fg_ban")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="fg-card-foot">
        {pointsLeft > 0 && <small>{t("optimizer_points_left", { n: pointsLeft })}</small>}
        <button type="button" className="primary site-primary fg-load" onClick={() => forge.loadBuild(result)}>
          {t("optimizer_load_build")} →
        </button>
      </div>
    </article>
  );
}

function Checklist({ forge, result }: { forge: ForgeState; result: BuildResult }) {
  const { t } = useTranslation();
  const checks = requirementChecks(forge.activeReqs, result);
  if (!checks.length) return null;
  return (
    <ul className="fg-checklist" aria-label={t("fg_checklist")}>
      {checks.map(({ requirement: r, meta, value, ok }) => (
        <li key={r.stat} className={ok ? "is-ok" : "is-missing"}>
          {ok ? <Check size={14} aria-label={t("fg_met")} /> : <X size={14} aria-label={t("fg_missing")} />}
          <img src={statIconUrl(meta.icon)} alt="" />
          <span>{t(meta.tKey)}</span>
          <b>
            {value}
            <small> / {r.minimum}</small>
          </b>
        </li>
      ))}
    </ul>
  );
}

function Surplus({ forge, result }: { forge: ForgeState; result: BuildResult }) {
  const { t, i18n } = useTranslation();
  const { rows, total } = surplusRows(forge.activeReqs, result);
  if (!rows.length) return null;
  return (
    <section className="fg-surplus" aria-label={t("optimizer_surplus_title")}>
      <h4>
        {t("fg_surplus_title")}
        <span>{t("fg_surplus_total", { n: group(total, i18n.language) })}</span>
      </h4>
      <p>{t("optimizer_surplus_hint")}</p>
      <ul>
        {rows.map(({ r, raw, extra, worth, capped }) => {
          const meta = META_MAP.get(r.stat);
          if (!meta) return null;
          return (
            <li key={r.stat} title={t("optimizer_surplus_row", { value: raw, min: r.minimum })}>
              <img src={statIconUrl(meta.icon)} alt="" />
              <span>{t(meta.tKey)}</span>
              <b>
                {extra > 0 && "+"}
                {extra}
                {capped && <small> ({t("optimizer_surplus_capped")})</small>}
              </b>
              <em>{group(worth, i18n.language)}</em>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Forging({ forge }: { forge: ForgeState }) {
  const { t, i18n } = useTranslation();
  const best = forge.results[0],
    eternal = forge.config.intensity === "eternal";
  const stage = forge.tempering
    ? "optimizer_stage_tempering"
    : !best
      ? "optimizer_stage_lighting"
      : !best.meetsRequired
        ? "optimizer_stage_melting"
        : forge.heat > 0.5
          ? "optimizer_stage_shaping"
          : "optimizer_stage_cooling";
  const pct = Math.round(Math.max(0.04, Math.min(1, forge.tempering ? 0 : forge.heat)) * 100);
  // Once the fire has cooled halfway without a better piece, tempering (which
  // recombines every piece with every other) tends to find more than waiting.
  const temperNudge = !!best && !forge.tempering && !forge.settled && forge.heat <= 0.5;
  // The pieces the scene brings out of the quench. The best build holds still
  // while the Workers temper, so they are worked out once.
  const scenePieces = useMemo(() => {
    if (!forge.tempering || !best) return undefined;
    const { equipped } = forge.realResult(best);
    return ALL_SLOTS.flatMap((slot) => {
      const image = forge.itemsById.get(equipped[slot] ?? -1)?.image_url;
      return image ? [{ slot, image }] : [];
    });
  }, [forge.tempering, best, forge.itemsById]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dracorunes: the catalog is being prepared, the search has not started.
  const prep = forge.prep == null ? null : Math.round(forge.prep * 100);
  return (
    <div className="fg-forging">
      <section className="fg-furnace" aria-label={t("fg_furnace")}>
        <FurnaceScene heat={forge.tempering ? 0.2 : Math.max(0.1, forge.heat)} burst={forge.burst} stoking={!forge.bellowsReady} tempering={forge.tempering} pieces={scenePieces} />
        <div className="fg-heat">
          <p aria-live="polite">
            <Flame size={16} />
            <b>{prep == null ? t(stage) : t("fg_stage_dracorunes", { pct: prep })}</b>
            {eternal && <span>∞ {t("optimizer_intensity_eternal")}</span>}
            {forge.autoPass && <span className="fg-auto-pass">{t("fg_auto_pass", { pass: forge.autoPass.pass, max: forge.autoPass.max })}</span>}
          </p>
          <div
            role="progressbar"
            aria-valuenow={prep ?? pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t(prep == null ? "optimizer_heat" : "fg_prep_dracorunes")}
          >
            <i style={{ width: `${prep ?? pct}%` }} />
          </div>
          <small>{prep != null ? t("fg_prep_dracorunes_hint") : eternal ? t("optimizer_heat_eternal_hint") : t("optimizer_heat_hint")}</small>
        </div>
        <dl className="fg-counters">
          <div>
            <dt>{t("fg_time")}</dt>
            <dd>{forge.elapsed} s</dd>
          </div>
          <div title={t("optimizer_strikes_hint")}>
            <dt>{t("fg_tried")}</dt>
            <dd>{formatCount(forge.strikes, i18n.language)}</dd>
          </div>
          <div title={t(forge.config.damage.on ? "fg_damage_average_hint" : "optimizer_quality_hint")}>
            <dt>{t(forge.config.damage.on ? "fg_damage_average" : "optimizer_quality")}</dt>
            <dd className={best && best.score < 0 ? "is-negative" : ""}>{best ? group(best.score, i18n.language) : "—"}</dd>
          </div>
        </dl>
        {forge.settled && !forge.tempering && <p className="fg-note">{t("optimizer_plateau_hint")}</p>}
        {temperNudge && (
          <p className="fg-note fg-temper-nudge" role="status">
            {t("fg_temper_nudge")}
          </p>
        )}
        <div className="fg-actions">
          <button
            onClick={forge.stoke}
            disabled={!forge.bellowsReady || forge.tempering || !best}
            title={t("optimizer_bellows_hint")}
          >
            <Wind size={15} /> {t("optimizer_bellows")}
          </button>
          <button
            className={"primary site-primary" + (temperNudge ? " is-nudged" : "")}
            onClick={() => forge.finishForging()}
            disabled={!best || forge.tempering}
          >
            <Anvil size={15} /> {t("optimizer_temper_now")}
          </button>
          <button onClick={forge.extinguish}>{t("optimizer_extinguish")}</button>
        </div>
        <ScoreChart history={forge.scoreHistory} elapsed={forge.elapsed} />
      </section>
      <section className="fg-progress" aria-label={t("fg_progress")}>
        {best && <Checklist forge={forge} result={best} />}
        <section className="fg-log" aria-label={t("optimizer_log_title")}>
          <h4>{t("optimizer_log_title")}</h4>
          <ul aria-live="polite">
            {!forge.log.length && <li className="fg-muted">{t("optimizer_log_empty")}</li>}
            {forge.log.map((e) => (
              <li key={e.id} className={"tone-" + e.tone}>
                {e.text}
              </li>
            ))}
          </ul>
        </section>
        {best && (
          <>
            <h4 className="fg-subtitle">
              {t("optimizer_on_the_anvil")}
              <small>{t(isTouchScreen() ? "fg_anvil_picks_hint_touch" : "fg_anvil_picks_hint")}</small>
            </h4>
            <ResultCard forge={forge} result={best} rank={1} />
          </>
        )}
      </section>
    </div>
  );
}

/** A short name for a piece's magesmithy (exo, rune, Dracorune), so two copies of one item tell apart. */
function useMagesmithyLabel() {
  const { t } = useTranslation();
  return (real: DracoBuildResult, slot: SlotId): string => {
    const exo = real.exo[slot],
      rune = real.runes[slot],
      draco = real.dracorunes?.[slot];
    const runeKey = rune ? runeStatLabelKey(rune.stat) : null;
    return [
      exo && t(`optimizer_exo_${exo}`),
      rune && t(rune.exotic ? "fg_pro_badge" : "optimizer_rune_badge", { value: rune.value, stat: runeKey ? t(runeKey) : rune.stat }),
      draco && dracoruneLabel(t, draco.rune),
    ]
      .filter(Boolean)
      .join(" · ");
  };
}

/** The pieces a candidate swaps against the best build, as "from → to" rows. */
function PieceSwaps({ id, forge, base, candidate, swaps }: { id: string; forge: ForgeState; base: DracoBuildResult; candidate: DracoBuildResult; swaps: PieceSwap[] }) {
  const { t } = useTranslation();
  const label = useMagesmithyLabel();
  const side = (real: DracoBuildResult, slot: SlotId, itemId: number | null, className: string) => {
    const item = itemId == null ? undefined : forge.itemsById.get(itemId);
    const extra = item ? label(real, slot) : "";
    return (
      <span className={className}>
        <ItemArt item={item} size={26} />
        <span>
          <b>{item?.name ?? t("fg_swap_empty")}</b>
          {extra && <small>{extra}</small>}
        </span>
      </span>
    );
  };
  return (
    <section id={id} className="fg-swaps" aria-label={t("fg_swaps_title", { count: swaps.length })}>
      <ul>
        {swaps.map((s, i) => (
          <li key={`${s.slot}-${i}`}>
            <span className="fg-swap-slot">{t(SLOT_LABEL_KEY[s.slot])}</span>
            {side(base, s.fromSlot, s.from, "fg-swap-from")}
            <span className="fg-swap-arrow" role="img" aria-label={t("fg_swap_to")}>
              →
            </span>
            {side(candidate, s.slot, s.to, "fg-swap-to")}
          </li>
        ))}
      </ul>
    </section>
  );
}

type Candidate = { result: BuildResult; real: DracoBuildResult; diff: CandidateDiff | null };

/** A small flat crown, the masterpiece's mark (its plate and its card). */
function CrownMark() {
  return (
    <svg className="fg-crown" viewBox="0 0 12 9" aria-hidden="true" focusable="false">
      <path d="M1 8H11L11.5 2 8.5 4.6 6 1 3.5 4.6 0.5 2Z" />
    </svg>
  );
}

/**
 * Moves between the candidates one at a time: a row of numbered plates that
 * is the radio group (arrows, Home and End move the choice, only the chosen
 * plate is in the tab order).
 */
const CandidatePager = memo(function CandidatePager({
  names,
  qualities,
  selected,
  applied,
  onSelect,
}: {
  names: string[];
  qualities: string[];
  selected: number;
  applied: number | null;
  onSelect: (index: number) => void;
}) {
  const { t } = useTranslation();
  const plates = useRef<(HTMLButtonElement | null)[]>([]);
  const count = names.length;
  const onKey = (e: ReactKeyboardEvent, index: number) => {
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? (index + 1) % count
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? (index - 1 + count) % count
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? count - 1
              : null;
    if (next == null) return;
    e.preventDefault();
    onSelect(next);
    plates.current[next]?.focus();
  };
  return (
    <div className="fg-pager">
      <div role="radiogroup" aria-label={t("fg_pager_label")} className={"fg-plates" + (count > 10 ? " is-many" : "")}>
        {names.map((name, i) => (
          <button
            key={i}
            ref={(el) => {
              plates.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={i === selected}
            aria-label={t("fg_pager_dot", { name, quality: qualities[i] }) + (applied === i ? ` · ${t("fg_cand_applied")}` : "")}
            tabIndex={i === selected ? 0 : -1}
            className={"fg-plate" + (i === 0 ? " is-crowned" : "") + (applied === i ? " is-applied" : "")}
            onClick={() => onSelect(i)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <span className="fg-plate-face">
              {i === 0 && <CrownMark />}
              {i + 1}
            </span>
          </button>
        ))}
      </div>
      <p className="fg-pager-name" aria-live="polite">
        {names[selected]}
        {applied === selected && <small> · {t("fg_cand_applied")}</small>}
      </p>
    </div>
  );
});

/** For a runner-up: how many pieces it changes and the quality it gives up, with the swaps one click away. */
function CandidateChange({ forge, base, candidate, gap }: { forge: ForgeState; base: DracoBuildResult; candidate: Candidate; gap: number }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const swapsId = useId();
  const swaps = candidate.diff?.swaps ?? [];
  const what = t(forge.config.damage.on ? "fg_gap_damage" : "fg_gap_quality");
  const n = Math.abs(gap).toLocaleString(i18n.language);
  const gapText = gap < 0 ? t("fg_gap_less", { n, what }) : gap > 0 ? t("fg_gap_more", { n, what }) : t("fg_gap_same", { what });
  return (
    <>
      <p className="fg-change">
        <span>
          {swaps.length ? t("fg_change_pieces", { count: swaps.length }) : t("fg_swaps_none")} · {gapText}
        </span>
        {swaps.length > 0 && (
          <button type="button" className="fg-change-toggle" aria-expanded={open} aria-controls={swapsId} onClick={() => setOpen((o) => !o)}>
            {t(open ? "fg_change_hide" : "fg_change_show")}
            <ChevronDown size={13} aria-hidden="true" />
          </button>
        )}
      </p>
      {open && <PieceSwaps id={swapsId} forge={forge} base={base} candidate={candidate.real} swaps={swaps} />}
    </>
  );
}

/** A duration as the locale writes it: "45 s", "2 min 05 s". */
function formatDuration(seconds: number, lang: string): string {
  const unit = (unit: "second" | "minute", n: number) => new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay: "narrow" }).format(n);
  const whole = Math.max(0, Math.round(seconds));
  if (whole < 60) return unit("second", whole);
  const s = whole % 60;
  return s ? `${unit("minute", Math.floor(whole / 60))} ${unit("second", s)}` : unit("minute", whole / 60);
}

/**
 * The tempered forge at a glance: what the search spent as one quiet line,
 * and the ways to go on (reforge, start over, adjust) kept secondary to
 * "Load this build". The quality leads the candidate's own card below.
 */
function ForgedSummary({ forge }: { forge: ForgeState }) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const reopened = forge.reopenedAt != null ? new Date(forge.reopenedAt).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" }) : null;
  const { seconds, tried } = forge.forgeEffort;
  const effort = [seconds != null && formatDuration(seconds, i18n.language), tried != null && tried > 0 && t("fg_hero_tried", { n: formatCount(tried, i18n.language) })].filter(Boolean).join(" · ");
  return (
    <section className="fg-hero" aria-labelledby={headingId}>
      <div className="fg-hero-head">
        <h3 id={headingId}>{t("optimizer_forged_title")}</h3>
      </div>
      {effort && (
        <p className="fg-hero-effort" title={tried ? t("optimizer_strikes_hint") : undefined}>
          {effort}
        </p>
      )}
      {reopened && (
        <p className="fg-hero-reopened" role="status">
          <History size={14} aria-hidden="true" />
          {t("fg_recent_reopened", { date: reopened })}
          {forge.reopenedLevel != null && ` ${t("fg_recent_sets_level", { level: forge.reopenedLevel })}`}
        </p>
      )}
      <div className="fg-hero-actions" role="group" aria-label={t("fg_hero_actions")}>
        <button type="button" title={t("optimizer_reforge_hint")} onClick={() => forge.lightForge(forge.results)}>
          <Flame size={15} aria-hidden="true" /> {t("optimizer_reforge")}
        </button>
        <button type="button" onClick={() => forge.lightForge()}>
          <RotateCcw size={15} aria-hidden="true" /> {t("optimizer_forge_again")}
        </button>
        <button type="button" onClick={() => forge.setPhase("order")}>
          <Settings2 size={15} aria-hidden="true" /> {t("optimizer_adjust_order")}
        </button>
      </div>
    </section>
  );
}

/** Why the best piece falls short: a piece that cannot be worn, a strict cap it passes, or minimums it misses. */
function UnmetAdvice({ forge, best }: { forge: ForgeState; best: BuildResult }) {
  const { t } = useTranslation();
  const pieces = Object.values(forge.realResult(best).equipped).flatMap((id) => forge.itemsById.get(id) ?? []);
  const { unequippable, alone, conditions, caps } = buildFaults(forge.activeReqs, best, pieces, forge.reopenedLevel ?? forge.level, forge.passivesOf(best));
  const [broken] = conditions,
    [over] = caps;
  return (
    <p className="fg-note" role="status">
      {unequippable
        ? t("optimizer_unequippable_advice", { item: unequippable.name })
        : alone
          ? t("optimizer_only_set_advice", { item: alone.name })
          : broken
            ? t("optimizer_condition_advice", {
                item: broken.item.name,
                condition: conditionText(broken.condition, t),
              })
            : over
              ? t("optimizer_strict_cap_advice", { stat: t(over.meta.tKey), value: over.value, cap: over.cap })
              : t("optimizer_unmet_advice", { met: best.requirementsMet, total: best.requirementsTotal })}
    </p>
  );
}

/** How far a horizontal swipe must travel on the card to change candidate. */
const SWIPE_PX = 60;

function Forged({ forge }: { forge: ForgeState }) {
  const { t, i18n } = useTranslation();
  const masterpiece = forge.results[0];
  // The distinct candidates the player asked for; their differences with the
  // best build are worked out once per result list.
  const candidates = useMemo<Candidate[]>(() => {
    const top = topCandidates(forge.results, forge.candidateCount).map((result) => ({ result, real: forge.realResult(result) }));
    return top.map((c, i) => ({ ...c, diff: i === 0 ? null : diffCandidate(top[0].real, c.real) }));
  }, [forge.results, forge.candidateCount]); // eslint-disable-line react-hooks/exhaustive-deps
  const damageOn = forge.config.damage.on;
  const worn = useWornSpells(forge);
  const shown = useMemo(
    () => candidates.map(({ result }) => (damageOn && result.score >= 0 ? damageGain(forge, worn, result).now : result.score)),
    [candidates, damageOn, forge.damageChosen, forge.config.damage.hit, forge.config.damage.casts, forge.currentStats, forge.equipped, worn], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // `from`: the side the shown card slides in from (1 the right, -1 the left, 0 no slide).
  const [pick, setPick] = useState<{ list: Candidate[]; index: number; from: number }>({ list: candidates, index: 0, from: 0 });
  const current = pick.list === candidates;
  const selected = current ? Math.min(pick.index, candidates.length - 1) : 0;
  const from = current ? pick.from : 0;
  // Stable across picks, so the memoized number row only re-renders for its own props.
  const select = useCallback(
    (index: number, side?: number) =>
      setPick((p) => ({ list: candidates, index, from: side ?? Math.sign(index - (p.list === candidates ? p.index : 0)) })),
    [candidates],
  );
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const chosen = candidates[selected];
  const many = candidates.length > 1;
  const names = useMemo(
    () => candidates.map((_, i) => (i === 0 ? t("fg_pager_best") : t("fg_pager_of", { n: i + 1, count: candidates.length }))),
    [candidates, t],
  );
  const qualities = useMemo(() => shown.map((q) => group(q, i18n.language)), [shown, i18n.language]);
  const ribbon = (i: number, r: BuildResult) => (i === 0 ? t(r.meetsRequired ? "optimizer_masterpiece" : "optimizer_best_piece") : t("fg_pager_option", { n: i + 1 }));
  return (
    <div className="fg-forged">
      <ForgedSummary forge={forge} />
      {forge.error && (
        <p className="fg-error" role="alert">
          <AlertTriangle size={16} /> {forge.error}
        </p>
      )}
      {!masterpiece || !chosen ? (
        <p className="fg-empty">{t("optimizer_nothing_forged")}</p>
      ) : (
        <>
          {!masterpiece.meetsRequired && <UnmetAdvice forge={forge} best={masterpiece} />}
          {damageOn && <AutoComboSummary forge={forge} />}
          <div className="fg-pick">
            {many && (
              <CandidatePager
                names={names}
                qualities={qualities}
                selected={selected}
                applied={forge.appliedIndex}
                onSelect={select}
              />
            )}
            {chosen.diff && (
              <CandidateChange key={selected} forge={forge} base={candidates[0].real} candidate={chosen} gap={Math.round(shown[selected]) - Math.round(shown[0])} />
            )}
            <div
              key={fingerprint(chosen.result)}
              className={"fg-pick-card" + (from > 0 ? " is-from-right" : from < 0 ? " is-from-left" : "")}
              onTouchStart={(e) => {
                const touch = e.touches[0];
                swipe.current = many && e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
              }}
              onTouchEnd={(e) => {
                const start = swipe.current;
                swipe.current = null;
                const touch = e.changedTouches[0];
                if (!start || !touch) return;
                const dx = touch.clientX - start.x,
                  dy = touch.clientY - start.y;
                if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 2 * Math.abs(dy)) return;
                select((selected + (dx < 0 ? 1 : -1) + candidates.length) % candidates.length, dx < 0 ? 1 : -1);
              }}
            >
              <ResultCard
                forge={forge}
                result={chosen.result}
                rank={selected + 1}
                ribbon={ribbon(selected, chosen.result)}
                allSpells
                landing
                diff={chosen.diff?.slots}
                hero
                crowned={selected === 0}
                subtitle={selected === 0 ? t("fg_change_best") : undefined}
              />
            </div>
            {!damageOn && <Surplus forge={forge} result={chosen.result} />}
            <ForgeAccountInvite onKeep={() => forge.loadBuild(chosen.result)} />
          </div>
        </>
      )}
    </div>
  );
}

/** How long "Undo" stays offered after a recent forge is deleted. */
const RECENT_UNDO_MS = 5000;

/** One recent forge: its pieces, quality and goals; the whole card opens it. */
function RecentForgeItem({
  forge,
  entry,
  featured,
  now,
  className,
  onRemove,
}: {
  forge: ForgeState;
  entry: RecentForge;
  featured: boolean;
  now: number;
  className: string;
  onRemove: (entry: RecentForge, when: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const best = entry.c[0];
  const exact = new Date(entry.at).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" });
  const age = relativeAge(entry.at, now);
  const when = new Intl.RelativeTimeFormat(i18n.language, { numeric: "auto" }).format(age.value, age.unit);
  const damage = entry.cfg.damage as { on?: boolean; spells?: unknown[] } | undefined;
  const damageOn = !!damage?.on;
  const goals = recentGoals(entry).flatMap((k) => {
    const meta = META_MAP.get(k as OptimizerStatKey);
    return meta ? [{ key: k, icon: meta.icon, label: t(meta.tKey) }] : [];
  });
  const goalLimit = featured ? 4 : 3;
  const summary = damageOn
    ? t("fg_damage_summary", { count: (damage?.spells ?? []).length })
    : goals.length
      ? goals.map((g) => g.label).join(", ")
      : t("fg_empty_order");
  const items = ALL_SLOTS.flatMap((slot) => {
    const item = forge.itemsById.get(best.e[slot] ?? -1);
    return item ? [{ slot, item }] : [];
  });
  const strip = featured ? items : items.slice(0, 6);
  const goalsText = best.rt > 0 ? t(best.m ? "forger_goals_met" : "forger_goals_unmet", { met: best.m ? best.rt : best.rm, count: best.rt }) : null;
  return (
    <li className={"fg-recent-item" + (featured ? " is-featured" : "")}>
      <button
        type="button"
        className="fg-recent-open"
        aria-label={t("fg_recent_open_run", { when, summary })}
        title={exact}
        onClick={() => forge.openRecent(entry.id)}
      >
        <span className="fg-recent-top">
          {featured && <span className="fg-recent-kicker">{t("fg_recent_latest")}</span>}
          <time dateTime={new Date(entry.at).toISOString()}>{when}</time>
          {(entry.rp ?? 1) > 1 && (
            <span className="fg-recent-repeat" title={t("fg_recent_repeat", { count: entry.rp })}>
              ×{entry.rp}
            </span>
          )}
          <small>
            {className} · {t("fg_recent_level", { level: entry.lvl })}
          </small>
        </span>
        <span className="fg-recent-strip" aria-hidden="true">
          {strip.map(({ slot, item }) => (
            <ItemArt key={slot} item={item} size={featured ? 28 : 22} />
          ))}
          {items.length > strip.length && <span className="fg-recent-more">+{items.length - strip.length}</span>}
        </span>
        <span className="fg-recent-goals">
          {damageOn ? (
            <span className="fg-recent-chip">{summary}</span>
          ) : goals.length ? (
            <>
              {goals.slice(0, goalLimit).map((g) => (
                <span key={g.key} className="fg-recent-chip" title={g.label}>
                  <img src={statIconUrl(g.icon)} alt="" />
                  <span className={featured ? undefined : "fg-sr"}>{g.label}</span>
                </span>
              ))}
              {goals.length > goalLimit && <span className="fg-recent-chip is-more">+{goals.length - goalLimit}</span>}
            </>
          ) : (
            <span className="fg-recent-chip">{summary}</span>
          )}
        </span>
        <span className="fg-recent-score">
          <small>{t(damageOn ? "fg_damage_average" : "optimizer_quality")}</small>
          <b className={best.q < 0 ? "is-negative" : undefined}>{group(best.q, i18n.language)}</b>
          {goalsText && (
            <span className={"fg-goal-status " + (best.m ? "is-met" : "is-unmet")}>
              {best.m ? <Check size={12} aria-hidden="true" /> : <X size={12} aria-hidden="true" />}
              <span aria-hidden="true">
                {best.m ? best.rt : best.rm}/{best.rt}
              </span>
              <span className="fg-sr">{goalsText}</span>
            </span>
          )}
        </span>
        <span className="fg-recent-foot">
          <small>
            {t("fg_recent_candidates", { count: entry.c.length })}
            {entry.ap != null && ` · ${t("fg_recent_applied", { n: entry.ap + 1 })}`}
          </small>
          {featured && (
            <span className="fg-recent-cta" aria-hidden="true">
              {t("fg_recent_open")} →
            </span>
          )}
        </span>
      </button>
      <button
        type="button"
        className="fg-recent-remove"
        aria-label={t("fg_recent_remove", { date: exact })}
        title={t("fg_recent_remove", { date: exact })}
        onClick={() => onRemove(entry, exact)}
      >
        <Trash2 size={14} aria-hidden="true" />
      </button>
    </li>
  );
}

/** The last forges' candidates, to reopen without forging again. */
// Recent forges start folded every time the order shows, so they never push it down.
function RecentForges({ forge }: { forge: ForgeState }) {
  const { t } = useTranslation();
  const headingId = useId();
  const className = useClassName(forge.selectedClass);
  const [now, setNow] = useState(Date.now);
  const [undo, setUndo] = useState<{ id: string; date: string } | null>(null);
  const [held, setHeld] = useState(false);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const list = forge.recentForges;
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(tick);
  }, []);
  // The offer to undo fades after a few seconds, but never while the player is on it.
  useEffect(() => {
    if (!undo || held) return;
    const timer = setTimeout(() => setUndo(null), RECENT_UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo, held]);
  if (!list.length && !undo) return null;
  const remove = (entry: RecentForge, date: string) => {
    forge.removeRecent(entry.id);
    setHeld(false);
    setUndo({ id: entry.id, date });
  };
  const restore = () => {
    forge.undoRemoveRecent();
    setUndo(null);
    setHeld(false);
  };
  const toggle = () => setOpen((was) => !was);
  const [latest, ...older] = list;
  return (
    <section className={"fg-recent" + (open ? " is-open" : "")} aria-labelledby={headingId}>
      <h4 id={headingId} className="fg-subtitle">
        <button type="button" className="fg-recent-toggle" aria-expanded={open} aria-controls={open ? listId : undefined} onClick={toggle}>
          <History size={14} aria-hidden="true" /> {t("fg_recent_title")}
          {list.length > 0 && <span className="fg-recent-count">{list.length}</span>}
          <ChevronDown size={14} className={open ? "is-open" : ""} aria-hidden="true" />
        </button>
        {open && <small>{t("fg_recent_hint")}</small>}
      </h4>
      {open && latest && (
        <ul className="fg-recent-list" id={listId}>
          <RecentForgeItem forge={forge} entry={latest} featured now={now} className={className} onRemove={remove} />
          {older.map((entry) => (
            <RecentForgeItem key={entry.id} forge={forge} entry={entry} featured={false} now={now} className={className} onRemove={remove} />
          ))}
        </ul>
      )}
      <div
        className="fg-recent-undo"
        role="status"
        hidden={!undo}
        onMouseEnter={() => setHeld(true)}
        onMouseLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
      >
        {undo && (
          <>
            <span>{t("fg_recent_removed", { date: undo.date })}</span>
            <button type="button" className="fg-link" onClick={restore}>
              <Undo2 size={13} aria-hidden="true" /> {t("fg_recent_undo")}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

type OrderShareState = ReturnType<typeof useOrderShare>;

// Importing a shared order (pasted, or from a ?forge= link once the catalog
// is in), and the way back to the order that was here before.
function useOrderShare(forge: ForgeState, incoming: string | null) {
  const [status, setStatus] = useState<{ gear: boolean; undo: () => void } | null>(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef(incoming);
  function load(text: string): boolean {
    const order = decodeOrder(text);
    setFailed(!order);
    if (!order) return false;
    setStatus({ gear: order.build != null, undo: forge.applyOrder(order) });
    return true;
  }
  const ready = (forge.equipment?.length ?? 0) > 0;
  useEffect(() => {
    if (!ready || !pending.current) return;
    const text = pending.current;
    pending.current = null;
    load(text);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    status,
    failed,
    load,
    clearFailed: () => setFailed(false),
    undo: () => {
      status?.undo();
      setStatus(null);
    },
  };
}

function ShareOrderPanel({ forge }: { forge: ForgeState }) {
  const { t, i18n } = useTranslation();
  const [withGear, setWithGear] = useState(false);
  const gear = withGear && forge.selectedClass != null;
  const code = useMemo(
    () => encodeOrder(forge.ownOrder, { required: forge.required, banned: forge.banned }, gear ? buildSnapshotFromState(useBuildStore.getState()) : null),
    [forge.ownOrder, forge.required, forge.banned, gear],
  );
  const link = useMemo(() => {
    const url = new URL(`${import.meta.env.BASE_URL}${langPathPrefix(i18n.language)}`, window.location.origin);
    url.searchParams.set("forge", code);
    return url.toString();
  }, [code, i18n.language]);
  function copy(value: string) {
    const toast = useToastStore.getState().addToast;
    if (!navigator.clipboard) return toast(t("fg_share_copy_failed"), "!");
    navigator.clipboard.writeText(value).then(
      () => toast(t("fg_share_copied")),
      () => toast(t("fg_share_copy_failed"), "!"),
    );
  }
  return (
    <div className="fg-share">
      <label className="fg-check">
        <input type="checkbox" checked={gear} disabled={forge.selectedClass == null} onChange={(e) => setWithGear(e.target.checked)} />
        {t("fg_share_with_gear")}
      </label>
      <p className="fg-share-hint">{t(gear ? "fg_share_hint_gear" : "fg_share_hint")}</p>
      <div className="fg-share-row">
        <input className="fg-share-field" readOnly value={link} aria-label={t("fg_share_link")} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" onClick={() => copy(link)}>
          <Link2 size={15} aria-hidden="true" /> {t("fg_share_copy_link")}
        </button>
        <button type="button" onClick={() => copy(code)}>
          <Copy size={15} aria-hidden="true" /> {t("fg_share_copy_code")}
        </button>
      </div>
    </div>
  );
}

function ImportOrderPanel({ share, onDone }: { share: OrderShareState; onDone: () => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  return (
    <form
      className="fg-share"
      onSubmit={(e) => {
        e.preventDefault();
        if (share.load(text)) onDone();
      }}
    >
      <p className="fg-share-hint">{t("fg_import_hint")}</p>
      <div className="fg-share-row">
        <input
          className="fg-share-field"
          value={text}
          placeholder={t("fg_import_placeholder")}
          aria-label={t("fg_import_placeholder")}
          onChange={(e) => {
            setText(e.target.value);
            share.clearFailed();
          }}
        />
        <button type="submit" disabled={!text.trim()}>
          <Download size={15} aria-hidden="true" /> {t("fg_import_load")}
        </button>
      </div>
    </form>
  );
}

function Order({ forge, share }: { forge: ForgeState; share: OrderShareState }) {
  const { t, i18n } = useTranslation();
  const [sharePanel, setSharePanel] = useState<"share" | "import" | null>(null);
  const toggle = (panel: "share" | "import") => {
    share.clearFailed();
    setSharePanel((p) => (p === panel ? null : panel));
  };
  return (
    <div className="fg-order">
      {forge.error && (
        <p className="fg-error" role="alert">
          <AlertTriangle size={16} /> {forge.error}
        </p>
      )}
      {share.failed && (
        <p className="fg-error" role="alert">
          <AlertTriangle size={16} /> {t("fg_import_invalid")}
        </p>
      )}
      {share.status && (
        <p className="fg-note" role="status">
          {t(share.status.gear ? "fg_import_done_gear" : "fg_import_done")}{" "}
          <button type="button" className="fg-link" onClick={share.undo}>
            <RotateCcw size={13} aria-hidden="true" /> {t("fg_import_undo")}
          </button>
        </p>
      )}
      <div className="fg-context">
        <span>
          {t("fg_base", { level: forge.level })}
          {CHARACTERISTICS.filter((c) => forge.scrolled[c]).length > 0 && ` · ${t("fg_scrolled_in")} `}
          {CHARACTERISTICS.filter((c) => forge.scrolled[c]).map((c) => {
            const meta = META_MAP.get(c);
            return meta ? <img key={c} src={statIconUrl(meta.icon)} alt={t(meta.tKey)} title={t(meta.tKey)} /> : null;
          })}
        </span>
        <span>{t("optimizer_points_auto")}</span>
        <a href={`/${langPathPrefix(i18n.language)}forge-guide`} target="_blank" rel="noopener">
          <BookOpen size={14} /> {t("optimizer_guide_link")}
        </a>
        <button type="button" className="fg-link" aria-expanded={sharePanel === "share"} onClick={() => toggle("share")}>
          <Share2 size={14} aria-hidden="true" /> {t("fg_share_order")}
        </button>
        <button type="button" className="fg-link" aria-expanded={sharePanel === "import"} onClick={() => toggle("import")}>
          <Download size={14} aria-hidden="true" /> {t("fg_import_order")}
        </button>
      </div>
      {sharePanel === "share" && <ShareOrderPanel forge={forge} />}
      {sharePanel === "import" && <ImportOrderPanel share={share} onDone={() => setSharePanel(null)} />}
      <RecentForges forge={forge} />
      <SearchMode forge={forge} />
      <div className="fg-columns">
        <Goals forge={forge} />
        <Rules forge={forge} />
      </div>
      <div className="fg-footer">
        <span>
          {forge.config.damage.on
            ? `${t("fg_damage_summary", { count: forge.damageChosen.length })} · ${t("fg_slots", { count: forge.activeSlots })} · ${t(`optimizer_intensity_${forge.config.intensity}`)}`
            : forge.activeReqs.length
              ? `${t("fg_goals", { count: forge.activeReqs.length })} · ${t("fg_slots", { count: forge.activeSlots })} · ${t(`optimizer_intensity_${forge.config.intensity}`)}`
              : t("fg_empty_order")}
        </span>
        <button onClick={forge.handleClose}>{t("optimizer_cancel")}</button>
        <button
          className={"primary site-primary" + (forge.config.intensity === "eternal" ? " is-eternal" : "")}
          onClick={() => forge.lightForge()}
        >
          <Flame size={16} /> {t("optimizer_light_forge")}
        </button>
      </div>
    </div>
  );
}

/** La Forjadora with its own presentation; every rule and the search come from useForge. */
/** La Forjadora: a full-window dialog over the workshop, in three steps
 * (order, search, results), driven by useForge. */
export function OptimizerModal({ open, onClose, orderCode = null }: { open: boolean; onClose: () => void; orderCode?: string | null }) {
  if (!open) return null;
  return <ForgeDialog onClose={onClose} orderCode={orderCode} />;
}

function ForgeDialog({ onClose, orderCode }: { onClose: () => void; orderCode: string | null }) {
  const { t } = useTranslation();
  const forge = useForge({ open: true, onClose });
  const share = useOrderShare(forge, orderCode);
  const ref = useRef<HTMLDivElement>(null);
  // Production's trap: only the topmost window answers Tab and Escape.
  useFocusTrap(ref, true, forge.handleClose);
  useBodyScrollLock(true);
  let body: ReactNode;
  if (forge.phase === "locked")
    body = (
      <div className="fg-locked">
        <Lock size={20} />
        <h3>{t("optimizer_locked_title")}</h3>
        <p>{t("optimizer_locked_hint")}</p>
        <div className="fg-locked-picker">
          <ClassPicker heading={false} />
        </div>
      </div>
    );
  else if (forge.phase === "forging") body = <Forging forge={forge} />;
  else if (forge.phase === "forged") body = <Forged forge={forge} />;
  else body = <Order forge={forge} share={share} />;
  return createPortal(
    <div className="fg-overlay" onClick={(e) => { if (e.target === e.currentTarget && forge.phase !== "forging") forge.handleClose(); }}>
      <div ref={ref} className="fg-dialog" role="dialog" aria-modal="true" aria-label={t("optimizer_title")} tabIndex={-1}>
        <div className="fg-header">
          <button type="button" onClick={forge.handleClose} aria-label={t("fg_back")}>
            <ArrowLeft size={18} aria-hidden="true" />
            <span>{t("fg_back")}</span>
          </button>
          <div>
            <h2>{t("optimizer_title")}</h2>
          </div>
          <ol className="fg-phases" aria-label={t("fg_steps")}>
            <li aria-current={forge.phase === "order" || forge.phase === "locked" ? "step" : undefined}>{t("fg_step_order")}</li>
            <li aria-current={forge.phase === "forging" ? "step" : undefined}>{t("fg_step_search")}</li>
            <li aria-current={forge.phase === "forged" ? "step" : undefined}>{t("fg_step_results")}</li>
          </ol>
        </div>
        <div className="fg-body">{body}</div>
      </div>
    </div>,
    document.body,
  );
}
