import { startTransition, useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LockKeyhole, Minus, Plus, Search, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useBuildStore, type SlotId } from "@/store/buildStore.ts";
import type { AppItem } from "@/data/loaders.ts";
import {
  STAT_META,
  runeIconFallback,
  runeIconUrl,
  runeKeyIconUrl,
  statIconUrl,
  transcendenceIconUrl,
} from "@/features/equipment/statDisplay.ts";
import { exoticOf, runeStat, sameExoSlot } from "@/engine/runes.ts";
import {
  FORGEABLE_SLOTS,
  TRANSCENDENCE,
  bestRank,
  lineValue,
  lineWeight,
  rankOptions,
} from "@/features/equipment/transcendence.ts";
import {
  ALL_RUNES,
  DEFAULT_TRANSFORM_RATIO,
  RUNE_SECTIONS,
  TRANSFORM_ELEMENTS,
  TRANSFORM_RATIOS,
  canTransformWeapon,
  EXOTIC_LIMIT,
  RUNE_WEIGHT,
  exoticFirst,
  isMagesmithable,
  quickValuesFor,
  runeImpossible,
  runeRoom,
  runesWeight,
  type RuneBlock,
} from "@/features/equipment/runeRules.ts";
import { normalizeSearch } from "@/ui/normalize.ts";
import { LegendarySection } from "./LegendarySection.tsx";
import { legendaryEligible } from "@/engine/petLegendary.ts";
import { Modal } from "@/ui";
import { playRune } from "@/lib/sound.ts";
import "./runes.css";

const ELEMENT_NAMES = {
  fire: "elem_fire",
  earth: "elem_earth",
  water: "elem_water",
  air: "elem_air",
} as const;
const EMPTY: Record<string, number> = {};

function RuneArt({
  stat,
  runeKey,
  exotic = false,
}: {
  stat: string;
  runeKey?: string;
  exotic?: boolean;
}) {
  const url = runeKey
    ? runeKeyIconUrl(runeKey)
    : (exotic && transcendenceIconUrl(stat)) || runeIconUrl(stat);
  if (url)
    return (
      <img
        className="rune-art"
        src={url}
        onError={runeIconFallback(runeKey ?? stat)}
        alt=""
      />
    );
  const icon = STAT_META[stat]?.icon;
  return icon ? (
    <img className="rune-art is-stat" src={statIconUrl(icon)} alt="" />
  ) : (
    <span className="rune-art" />
  );
}

export function WeaponTransformControls({ slotId: slot, item }: { slotId: SlotId; item: AppItem }) {
  const { t } = useTranslation();
  const b = useBuildStore(useShallow((s) => ({ transform: s.weaponTransforms[slot], setWeaponTransform: s.setWeaponTransform })));
  const transform = b.transform ?? null;
  const transformable = canTransformWeapon(item);
  return (
    <div className="runes-transform" role="group" aria-label={t("runes_transform")}>
      <h3>
        {t("runes_transform")}
        {transform && transformable && (
          <button
            aria-label={t("runes_remove_transform")}
            onClick={() =>
              startTransition(() => b.setWeaponTransform(slot, null))
            }
          >
            {t("weapon_transform_clear")}
          </button>
        )}
      </h3>
      {!transformable ? (
        <p className="runes-note">{t("runes_no_neutral")}</p>
      ) : (
        <>
          <div className="runes-elements">
            {TRANSFORM_ELEMENTS.map((element) => (
              <button
                key={element}
                className={element}
                aria-label={t("runes_transform_to", { element: t(ELEMENT_NAMES[element]) })}
                aria-pressed={transform?.element === element}
                onClick={() =>
                  startTransition(() =>
                    b.setWeaponTransform(slot, {
                      element,
                      ratio: transform?.ratio ?? DEFAULT_TRANSFORM_RATIO,
                    }),
                  )
                }
              >
                <img src={runeIconUrl(`transform_${element}`) ?? ""} alt="" />
                {t(ELEMENT_NAMES[element])}
              </button>
            ))}
          </div>
          {transform && (
            <div className="runes-ratios" role="group" aria-label={t("runes_ratio")}>
              {TRANSFORM_RATIOS.map((ratio) => (
                <button
                  key={ratio}
                  aria-label={t("runes_ratio_label", { ratio })}
                  aria-pressed={transform.ratio === ratio}
                  onClick={() =>
                    startTransition(() =>
                      b.setWeaponTransform(slot, {
                        element: transform.element,
                        ratio,
                      }),
                    )
                  }
                >
                  {ratio} %
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Magesmithing for one equipped piece: pick a rune on the left, set how much
 * and add it; what the piece carries is on the right, together with its
 * transcendence rune, the weapon transform and the smith's signature.
 */
export function RuneModal({
  slotId: slot,
  item,
  onClose,
  extraTab,
}: {
  slotId: SlotId;
  item: AppItem;
  onClose: () => void;
  extraTab?: { label: string; content: ReactNode; locked?: boolean; icon?: string | null };
}) {
  const { t } = useTranslation(),
    b = useBuildStore(
      useShallow((s) => ({
        runes: s.runes[slot],
        allRunes: s.runes,
        equipped: s.equipped,
        forjamagoName: s.forjamagoNames[slot],
        setRune: s.setRune,
        setExotic: s.setExotic,
        clearAllRunes: s.clearAllRunes,
        clearExotic: s.clearExotic,
        clearRune: s.clearRune,
        setForjamagoName: s.setForjamagoName,
      })),
    ),
    runes = b.runes ?? EMPTY,
    signature = b.forjamagoName ?? "";
  const isCompanion = slot === "companion" && legendaryEligible(item.type);
  const forgeable = FORGEABLE_SLOTS.has(slot),
    exotic = exoticOf(runes),
    entries = Object.entries(runes)
      .filter(([, v]) => v > 0)
      .sort(exoticFirst),
    normal = entries.filter(([k]) => k !== exotic?.key),
    weapon = slot === "weapon";
  const [selectedMode, setMode] = useState<"normal" | "exotic" | "extra">(extraTab?.locked ? "extra" : "normal"),
    [selected, setSelected] = useState(ALL_RUNES[0]),
    [amount, setAmount] = useState<number | "">(quickValuesFor(ALL_RUNES[0])[0]),
    [query, setQuery] = useState(""),
    [focus, setFocus] = useState<string | null>(exotic?.stat ?? null);
  const mode = extraTab?.locked ? "extra" : selectedMode;
  const tabId = useId();
  const label = (stat: string) =>
    STAT_META[stat] ? t(STAT_META[stat].tKey) : stat;
  const n = amount === "" ? 0 : amount;
  const fits = runeRoom(item, runes, selected),
    lockedByRunes = normal.length > 0,
    fixed = !isMagesmithable(item);
  const blockText = (block: RuneBlock, weight: number, used: number) =>
    block === "fixed"
      ? t("runes_block_fixed")
      : block === "transcendence"
      ? t("runes_block_transcendence")
      : block === "line"
        ? t("runes_block_line", { weight, limit: EXOTIC_LIMIT })
        : t("runes_block_item", { used, limit: EXOTIC_LIMIT });
  // The game counts one AP, one MP and one Range exo per character.
  const repeated = (stat: string) => {
    const other = sameExoSlot(b.allRunes, slot, stat, (s) => b.equipped[s as SlotId] != null);
    return other ? t("runes_exo_repeated", { stat: label(stat), slot: t(`slot_${other}`) }) : null;
  };
  function pick(stat: string) {
    setSelected(stat);
    setAmount(quickValuesFor(stat)[0]);
  }
  function add() {
    if (n <= 0 || n > fits.room) return;
    const value = (runes[selected] ?? 0) + n;
    startTransition(() => b.setRune(slot, selected, value));
    playRune();
  }
  function transcend(stat: string) {
    setFocus(stat);
    const best = bestRank(item, stat);
    if (best && !lockedByRunes) { startTransition(() => b.setExotic(slot, stat, best.value)); playRune(true); }
  }
  const q = normalizeSearch(query.trim()),
    sections = RUNE_SECTIONS.map((section) => ({
      section,
      stats: q
        ? section.stats.filter(
            (stat) =>
              normalizeSearch(label(stat)).includes(q) ||
              normalizeSearch(stat).includes(q),
          )
        : section.stats,
    })).filter((s) => s.stats.length);
  const options = focus ? rankOptions(item, focus) : [];
  return (
    <Modal
      open
      onClose={onClose}
      title={isCompanion ? t("legendary_title") : t("magesmithy")}
      size="4xl"
      className={extraTab ? "runes-dialog has-extra-tab" : "runes-dialog"}
    >
      <div className="runes">
        <div className="runes-head">
          {item.image_url && <img src={item.image_url} alt="" />}
          <p>
            <b>{item.name}</b>
            <span>
              {t("runes_slot_level", { slot: t(`slot_${slot}`), level: item.level })}
            </span>
            {extraTab?.locked && (
              <span className="runes-head-draco">
                {extraTab.icon ? <img src={extraTab.icon} alt="" /> : <LockKeyhole size={12} aria-hidden="true" />}
                {extraTab.label}
              </span>
            )}
          </p>
          {forgeable && (
            <div className="view-switch-control" role="tablist" aria-label={t("runes_kind")} onKeyDown={event => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="tab"]:not(:disabled)'));
              const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
              const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
              tabs[next]?.focus(); tabs[next]?.click(); event.preventDefault();
            }}>
              <button
                role="tab"
                aria-selected={mode === "normal"}
                id={tabId + "-normal"}
                aria-controls={tabId + "-panel"}
                tabIndex={mode === "normal" ? 0 : -1}
                disabled={extraTab?.locked}
                onClick={() => setMode("normal")}
              >
                {t("rune_tab_normal")} <span className="view-count">{normal.length}</span>
              </button>
              <button
                role="tab"
                aria-selected={mode === "exotic"}
                id={tabId + "-exotic"}
                aria-controls={tabId + "-panel"}
                tabIndex={mode === "exotic" ? 0 : -1}
                disabled={extraTab?.locked}
                onClick={() => setMode("exotic")}
              >
                {t("runes_transcendence")}{" "}
                <span className="view-count">{exotic ? "1/1" : "0/1"}</span>
              </button>
              {extraTab && <button role="tab" id={tabId + "-extra"} aria-controls={tabId + "-panel"} aria-selected={mode === "extra"} tabIndex={mode === "extra" ? 0 : -1} onClick={() => setMode("extra")}>{extraTab.label}</button>}
            </div>
          )}
        </div>
        {isCompanion ? (
          <LegendarySection />
        ) : mode === "extra" && extraTab ? (
          <div className="runes-extra" id={tabId + "-panel"} role="tabpanel" aria-labelledby={tabId + "-extra"}>{extraTab.content}</div>
        ) : (
        <div className="runes-layout" id={tabId + "-panel"} role="tabpanel" aria-labelledby={tabId + (mode === "normal" ? "-normal" : "-exotic")}>
          {mode === "normal" ? (
            <section className="runes-pick" aria-label={t("rune_picker")}>
              <label className="runes-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  placeholder={t("runes_search_placeholder")}
                  aria-label={t("runes_search")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              {!sections.length && (
                <p className="runes-note">{t("runes_no_match", { query })}</p>
              )}
              {sections.map(({ section, stats }) => (
                <div key={section.labelKey} role="group" aria-label={t(section.labelKey)}>
                  <h3>{t(section.labelKey)}</h3>
                  <div className="runes-grid">
                    {stats.map((stat) => (
                      <button
                        key={stat}
                        aria-pressed={stat === selected}
                        className={
                          ((runes[stat] ?? 0) > 0 ? "has-rune " : "") +
                          (runeRoom(item, runes, stat).room > 0 ? "" : "is-blocked")
                        }
                        onClick={() => pick(stat)}
                      >
                        <RuneArt stat={stat} />
                        <span>{label(stat)}</span>
                        {(runes[stat] ?? 0) > 0 && <b>+{runes[stat]}</b>}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          ) : (
            <section className="runes-pick" aria-label={t("runes_pick_transcendence")}>
              <p className="runes-note">{t("runes_transcendence_note")}</p>
              {fixed && <p className="runes-error">{t("runes_block_fixed")}</p>}
              {lockedByRunes && <p className="runes-error">{t("runes_transcendence_blocked")}</p>}
              <div className="runes-grid">
                {TRANSCENDENCE.map(({ stat }) => {
                  const best = bestRank(item, stat);
                  return (
                    <button
                      key={stat}
                      aria-pressed={focus === stat}
                      className={
                        (exotic?.stat === stat ? "has-rune " : "") +
                        (best && !lockedByRunes ? "" : "is-blocked")
                      }
                      onClick={() => transcend(stat)}
                    >
                      <RuneArt stat={stat} exotic />
                      <span>{label(stat)}</span>
                      <b>{best && !lockedByRunes ? `+${best.value}` : "—"}</b>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          <section className="runes-piece" aria-label={t("runes_piece")}>
            {mode === "normal" ? (
              <div className="runes-add">
                <p>
                  <RuneArt stat={selected} />
                  <b>{label(selected)}</b>
                  {(runes[selected] ?? 0) > 0 && (
                    <span>{t("runes_carries", { value: runes[selected] })}</span>
                  )}
                </p>
                <div className="runes-amounts" role="group" aria-label={t("runes_amount")}>
                  {quickValuesFor(selected).map((v) => (
                    <button
                      key={v}
                      aria-pressed={amount === v}
                      disabled={v > fits.room}
                      onClick={() => setAmount(v)}
                    >
                      +{v}
                    </button>
                  ))}
                </div>
                <div className="runes-value">
                  <button
                    aria-label={t("runes_minus_one")}
                    onClick={() => setAmount((v) => Math.max(0, (v === "" ? 0 : v) - 1))}
                  >
                    <Minus size={15} />
                  </button>
                  <input
                    inputMode="numeric"
                    aria-label={t("runes_amount_input")}
                    value={amount}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, "").slice(0, 4);
                      setAmount(raw === "" ? "" : Number(raw));
                    }}
                  />
                  <button
                    aria-label={t("runes_plus_one")}
                    onClick={() => setAmount((v) => (v === "" ? 0 : v) + 1)}
                  >
                    <Plus size={15} />
                  </button>
                  <button className="site-primary" disabled={n <= 0 || n > fits.room} onClick={add}>
                    {t("runes_add", { n })}
                  </button>
                </div>
                {fits.room > 0 ? (
                  <p className="runes-note">
                    {t("runes_room", { n: fits.room, used: fits.itemWeight, limit: EXOTIC_LIMIT })}
                  </p>
                ) : (
                  <p className="runes-error">{blockText(fits.block, fits.lineWeight, fits.itemWeight)}</p>
                )}
                {repeated(selected) && <p className="runes-error" role="status">{repeated(selected)}</p>}
              </div>
            ) : (
              <div className="runes-add">
                {!focus ? (
                  <p className="runes-note">{t("runes_pick_hint")}</p>
                ) : (
                  <>
                    <p>
                      <RuneArt stat={focus} exotic />
                      <b>{label(focus)}</b>
                      <span>{t("runes_line_weight", { weight: lineWeight(item, focus) })}</span>
                    </p>
                    <div className="runes-ranks" role="group" aria-label={t("runes_rank_group")}>
                      {options.map((o) => (
                        <button
                          key={o.rank}
                          disabled={!o.allowed || lockedByRunes}
                          aria-pressed={exotic?.stat === focus && exotic.value === o.value}
                          title={
                            o.allowed
                              ? undefined
                              : t("runes_rank_blocked", {
                                  weight: lineWeight(item, focus),
                                  limit: o.limit,
                                })
                          }
                          onClick={() => {
                            startTransition(() => b.setExotic(slot, focus, o.value));
                            playRune(true);
                          }}
                        >
                          <b>+{o.value}</b>
                          <span>{t("rune_rank", { rank: o.rank })}</span>
                        </button>
                      ))}
                    </div>
                    {!fixed && options.length > 0 && !options.some((o) => o.allowed) && (
                      <p className="runes-error">
                        {t("runes_no_rank", {
                          weight: lineWeight(item, focus),
                          limit: options[0].limit,
                        })}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}
            <div className="runes-carried">
              <h3>
                {t("runes_on_piece")}
                {entries.length > 0 && (
                  <button
                    onClick={() => startTransition(() => b.clearAllRunes(slot))}
                  >
                    {t("runes_clear_all")}
                  </button>
                )}
              </h3>
              {fixed && entries.length > 0 && <p className="runes-error">{t("runes_fixed_carried")}</p>}
              {forgeable && (
                <div className={"runes-exotic" + (exotic ? " is-set" : "")}>
                  {exotic ? (
                    <>
                      <RuneArt stat={exotic.stat} exotic />
                      <span>
                        <b>
                          +{exotic.value} {label(exotic.stat)}
                        </b>
                        <small>
                          {t("runes_transcendence")}
                          {(() => {
                            const rank = rankOptions(item, exotic.stat).find(
                              (o) => o.value === exotic.value,
                            )?.rank;
                            return rank ? " · " + t("runes_rank_lower", { rank }) : "";
                          })()}
                        </small>
                      </span>
                      <button
                        aria-label={t("runes_remove_transcendence")}
                        onClick={() => startTransition(() => b.clearExotic(slot))}
                      >
                        <X size={15} />
                      </button>
                    </>
                  ) : (
                    <small>{t("runes_no_transcendence")}</small>
                  )}
                </div>
              )}
              {normal.length ? (
                <ul>
                  {normal.map(([key, value]) => {
                    const stat = runeStat(key);
                    const impossible = runeImpossible(item, runes, key);
                    return (
                      <li
                        key={key}
                        className={impossible ? "is-impossible" : undefined}
                        title={
                          impossible
                            ? blockText(impossible, Math.round((lineValue(item, stat) + value) * (RUNE_WEIGHT[stat] ?? 1) * 10) / 10, runesWeight(runes))
                            : undefined
                        }
                      >
                        <RuneArt stat={stat} runeKey={key} />
                        <span>
                          {label(stat)}
                          {impossible && <small>{t("runes_impossible")}</small>}
                          {!impossible && stat !== selected && repeated(stat) && <small>{repeated(stat)}</small>}
                        </span>
                        <b>+{value}</b>
                        <button
                          aria-label={t("runes_remove_rune", { stat: label(stat) })}
                          onClick={() => startTransition(() => b.clearRune(slot, key))}
                        >
                          <X size={15} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="runes-note">{t("runes_no_normal")}</p>
              )}
            </div>
            {weapon && mode === "normal" && <WeaponTransformControls slotId={slot} item={item} />}
            <label className="runes-signature">
              {t("runes_signature")}
              <input
                value={signature}
                placeholder={t("forjamago_name_placeholder")}
                onChange={(e) => b.setForjamagoName(slot, e.target.value)}
              />
            </label>
          </section>
        </div>
        )}
      </div>
    </Modal>
  );
}
