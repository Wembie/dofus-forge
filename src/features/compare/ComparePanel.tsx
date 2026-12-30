import { useEffect, useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import { useBuildStore, type BuildSnapshot } from "@/store/buildStore.ts";
import { itemIndex } from "@/engine/itemIndex.ts";
import type { AppItem } from "@/data/loaders.ts";
import { useCompareStore } from "@/store/compareStore.ts";
import { useDataStore } from "@/store/dataStore.ts";
import { useAuthStore } from "@/store/authStore.ts";
import { COMPARE_STATS } from "@/features/compare/compareStats.ts";
import { pairGear } from "@/features/compare/pairGear.ts";
import { CompareRadar } from "@/features/compare/CompareRadar.tsx";
import {
  buildSnapshotFromState,
  decodeBuild,
  encodeBuild,
  encodeSnapshot,
} from "@/features/share/codec.ts";
import { listBuilds } from "@/features/share/savedBuilds.ts";
import {
  fetchBuildById,
  fetchBuildIdByShortCode,
  fetchMyBuilds,
  type MyBuildRow,
} from "@/features/builds/api.ts";
import { langPathRootSegment } from "@/i18n/langPath.ts";
import { resolveClassName } from "@/features/class-picker/useClassName.ts";
import { statIconUrl } from "@/features/equipment/statDisplay.ts";
import "./compare.css";

/** Section id and the translation key of its title. */
/** Vitality is shown as HP, so it is not compared twice. */
const SHOWN_STATS = COMPARE_STATS.filter((def) => def.key !== "vitality");
const SECTIONS: [string, string][] = [
  ["core", "cmp_section_core"],
  ["chars", "compare_section_chars"],
  ["damage", "stat_group_damage"],
  ["steal", "cmp_section_steal"],
  ["res_fixed", "cmp_section_res_fixed"],
  ["res_pct", "cmp_section_res_pct"],
  ["combat", "stats_combat"],
  ["mods", "compare_section_mods"],
];
const NO_ITEMS: AppItem[] = [];
const separators = new Map<string, string>();
/** Thousands always grouped, with the language's own separator (es: 1.234). */
const group = (n: number, lang: string) => {
  let sep = separators.get(lang);
  if (sep === undefined) {
    sep =
      new Intl.NumberFormat(lang)
        .formatToParts(10000)
        .find((p) => p.type === "group")?.value ?? ".";
    separators.set(lang, sep);
  }
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
};
const signed = (n: number, lang: string) =>
  (n > 0 ? "+" : n < 0 ? "−" : "") + group(Math.abs(n), lang);

/** Your build against a reference: who is ahead on each stat, by how much, and which pieces differ. */
export function ComparePanel() {
  const { t, i18n } = useTranslation(),
    b = useBuildStore(
      useShallow((s) => ({ buildName: s.buildName, selectedClass: s.selectedClass, level: s.level, equipped: s.equipped, stats: s.stats })),
    ),
    ref = useCompareStore(),
    data = useDataStore(useShallow((s) => ({ equipment: s.equipment, sets: s.sets }))),
    session = useAuthStore((s) => s.session),
    lang = i18n.language,
    day = useMemo(
      () => new Intl.DateTimeFormat(lang, { day: "numeric", month: "short" }),
      [lang],
    );
  const [onlyChanges, setOnlyChanges] = useState(true),
    [code, setCode] = useState(""),
    [error, setError] = useState(""),
    [picking, setPicking] = useState(false),
    [copied, setCopied] = useState(false),
    [account, setAccount] = useState<MyBuildRow[] | null>(null),
    [accountFailed, setAccountFailed] = useState(false),
    [attempt, setAttempt] = useState(0);
  const mine = b.stats,
    theirs = ref.statsB,
    // Read from storage when the picker opens, not on every render.
    local = useMemo(() => (picking ? listBuilds() : []), [picking]),
    byId = itemIndex(data.equipment ?? NO_ITEMS);
  useEffect(() => {
    if (!session) return;
    let live = true;
    void fetchMyBuilds(session.user.id).then(({ data: rows, error }) => {
      if (!live) return;
      setAccountFailed(!!error);
      if (!error) setAccount(rows);
    });
    return () => {
      live = false;
    };
  }, [session, attempt]);
  function load(snapshot: BuildSnapshot | null, name: string) {
    if (!snapshot)
      return setError(t("cmp_err_code"));
    ref.loadBuild(snapshot, name, data.equipment || [], data.sets || []);
    setCode("");
    setError("");
    setPicking(false);
  }
  /** A `?b=` link (current or legacy hash form), a short link, a published build link or id, or the bare code. */
  async function paste() {
    const raw = code.trim();
    let encoded: string | null = null,
      short: string | undefined;
    try {
      const url = new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`);
      // The build in the link wins over the id of its original (edit=, fork=).
      encoded =
        url.searchParams.get("b") ||
        new URLSearchParams(url.hash.split("?")[1]).get("b");
      short = url.pathname.match(/\/b\/([0-9a-z]{8})\/?$/i)?.[1];
    } catch {
      /* Not a link: a build id or the build code itself. */
    }
    if (encoded) return load(decodeBuild(encoded), t("cmp_pasted"));
    const id = short
      ? await fetchBuildIdByShortCode(short)
      : raw.match(
          /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
        )?.[0];
    if (!short && !id) return load(decodeBuild(raw), t("cmp_pasted"));
    const found = id ? (await fetchBuildById(id)).data : null;
    if (!found) return setError(t("cmp_err_missing"));
    load(found.snapshot, found.name);
  }
  function share() {
    const base = `${location.origin}${import.meta.env.BASE_URL}${langPathRootSegment(i18n.language)}`,
      a = encodeBuild(useBuildStore.getState()),
      z = ref.snapshotB ? encodeSnapshot(ref.snapshotB) : "";
    void navigator.clipboard
      .writeText(z ? `${base}?b=${a}&c=${z}` : `${base}?b=${a}`)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
  }
  const picker = (
        <div className="cmp-pick">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void paste();
            }}
          >
            <label>
              {t("cmp_code_label")}
              <input
                value={code}
                aria-invalid={!!error}
                aria-describedby={error ? "cmp-paste-error" : undefined}
                placeholder={`https://dofusforge.com/${langPathRootSegment(lang) ? langPathRootSegment(lang) + "/" : ""}?b=…`}
                onChange={(e) => {
                  setCode(e.target.value);
                  setError("");
                }}
              />
            </label>
            <button className="site-primary" disabled={!code.trim()}>
              {t("compare")}
            </button>
            {error && (
              <p id="cmp-paste-error" role="alert">
                {error}
              </p>
            )}
          </form>
          <section aria-label={t("cmp_account_aria")}>
            <h4>{t("cmp_account")}</h4>
            {!session ? (
              <p>{t("cmp_signin")}</p>
            ) : accountFailed ? (
              <>
                <p role="alert">{t("explore_load_error")}</p>
                <button
                  type="button"
                  onClick={() => {
                    setAccountFailed(false);
                    setAccount(null);
                    setAttempt(attempt + 1);
                  }}
                >
                  {t("explore_retry")}
                </button>
              </>
            ) : !account ? (
              <p>{t("cmp_loading")}</p>
            ) : !account.length ? (
              <p>{t("cmp_account_empty")}</p>
            ) : (
              <ul>
                {account.map((row) => (
                  <li key={row.id}>
                    <button onClick={() => load(row.snapshot, row.name)}>
                      <b>{row.name}</b>
                      <small>
                        {t("cmp_name_level", {
                          name: resolveClassName(row.class_slug, lang, null),
                          level: row.level,
                        })}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-label={t("cmp_device_aria")}>
            <h4>{t("cmp_device")}</h4>
            {!local.length ? (
              <p>{t("cmp_device_empty")}</p>
            ) : (
              <ul>
                {local.map((row) => (
                  <li key={row.id}>
                    <button
                      onClick={() => load(decodeBuild(row.encoded), row.name)}
                    >
                      <b>{row.name}</b>
                      <small>{t("cmp_saved_on", { date: day.format(row.savedAt) })}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
  );
  const top = (
    <div className="cmp-top">
      <h2>{t("tool_compare")}</h2>
      <div>
        {theirs && <button onClick={ref.clearB}>{t("compare_clear_b")}</button>}
        <button onClick={ref.toggle}>{t("modal_close")}</button>
      </div>
    </div>
  );
  if (!mine || !theirs)
    return (
      <div className="cmp">
        {top}
        {mine ? (
          <div className="tool-empty">
            <h3>{t("quickfix_cmp_need_ref_title")}</h3>
            <p>
              <strong>{b.buildName || t("cmp_draft")}</strong>{" "}
              <small>
                {t("cmp_name_level", {
                  name: resolveClassName(b.selectedClass || "", lang, null),
                  level: b.level,
                })}
              </small>
            </p>
            <p>{t("quickfix_cmp_need_ref_body")}</p>
          </div>
        ) : (
          <div className="tool-empty">
            <h3>{t("cmp_none_title")}</h3>
            <p>{t("cmp_none_body")}</p>
          </div>
        )}
        {mine && (
          <div className="cmp-actions">
            <button onClick={() => load(buildSnapshotFromState(useBuildStore.getState()), t("cmp_pinned_name"))}>
              {t("cmp_pin_current")}
            </button>
          </div>
        )}
        {mine && picker}
      </div>
    );
  const sections = SECTIONS.map(([id, titleKey]) => ({
    title: t(titleKey),
    rows: SHOWN_STATS.filter((def) => def.section === id)
      .map((def) => {
        const a = Number(mine[def.key]) || 0,
          z = Number(theirs[def.key]) || 0;
        return { def, a, z, diff: a - z };
      })
      .filter((r) =>
        onlyChanges ? r.diff !== 0 : r.def.always || r.a !== 0 || r.z !== 0,
      ),
  })).filter((s) => s.rows.length);
  const every = SHOWN_STATS.map(
      (def) => (Number(mine[def.key]) || 0) - (Number(theirs[def.key]) || 0),
    ),
    ahead = every.filter((d) => d > 0).length,
    behind = every.filter((d) => d < 0).length,
    sameStats = (Object.keys(mine) as (keyof typeof mine)[]).every(
      (key) => typeof mine[key] !== "number" || mine[key] === theirs[key],
    );
  const gear = pairGear(b.equipped, ref.equippedB)
    .map((g) => ({
      slot: g.slot,
      a: byId.get(g.a ?? -1),
      z: byId.get(g.z ?? -1),
    }))
    .filter((g) => g.a || g.z);
  const swapped = gear.filter((g) => g.a?.ankama_id !== g.z?.ankama_id);
  const shownGear = onlyChanges ? swapped : gear;
  return (
    <div className="cmp">
      {top}
      <div className="cmp-head">
        <div>
          <span>{t("cmp_reference")}</span>
          <strong>{ref.nameB || t("cmp_unnamed")}</strong>
          <small>
            {t("cmp_name_level", {
              name: resolveClassName(ref.classB, lang, null),
              level: ref.levelB,
            })}
          </small>
        </div>
        <figure>
          <CompareRadar statsA={mine} statsB={theirs} />
          <figcaption aria-live="polite">
            {!sameStats || swapped.length ? (
              <>
                <Trans
                  i18nKey="cmp_summary"
                  values={{ ahead, behind }}
                  components={{
                    win: <b className="positive" />,
                    lose: <b className="negative" />,
                  }}
                />{" "}
                {t("cmp_pieces", { count: swapped.length })}
              </>
            ) : (
              t("cmp_same")
            )}
          </figcaption>
        </figure>
        <div>
          <span>{t("cmp_yours")}</span>
          <strong>{b.buildName || t("cmp_draft")}</strong>
          <small>
            {t("cmp_name_level", {
              name: resolveClassName(b.selectedClass || "", lang, null),
              level: b.level,
            })}
          </small>
        </div>
      </div>
      <div className="cmp-actions">
        <label>
          <input
            type="checkbox"
            checked={onlyChanges}
            onChange={(e) => setOnlyChanges(e.target.checked)}
          />
          {t("cmp_only_diff")}
        </label>
        <button onClick={share} aria-live="polite">
          {copied ? t("cmp_copied") : t("cmp_copy")}
        </button>
        <button
          onClick={() =>
            load(
              buildSnapshotFromState(useBuildStore.getState()),
              t("cmp_pinned_name"),
            )
          }
        >
          {t("cmp_pin_current")}
        </button>
        <button aria-expanded={picking} onClick={() => setPicking(!picking)}>
          {t("cmp_use_other")}
        </button>
      </div>
      {picking && picker}
      {sections.map((section) => (
        <section key={section.title} aria-label={section.title}>
          <h3>{section.title}</h3>
          <ul className="cmp-rows">
            {section.rows.map(({ def, a, z, diff }) => {
              const floor = Math.min(a, z, 0),
                sum = a + z - 2 * floor,
                share = sum ? ((a - floor) / sum) * 100 : 50;
              return (
                <li key={def.key}>
                  <span className="cmp-name">
                    <img src={statIconUrl(def.icon)} alt="" />
                    {t(def.tKey)}
                  </span>
                  <span className="cmp-z">
                    {group(z, lang)}
                    {def.suffix}
                  </span>
                  <span
                    className="cmp-bar"
                    role="img"
                    aria-label={
                      diff > 0
                        ? t("cmp_ahead")
                        : diff < 0
                          ? t("cmp_behind")
                          : t("cmp_even")
                    }
                  >
                    <i
                      className={diff < 0 ? "is-lead" : ""}
                      style={{ width: 100 - share + "%" }}
                    />
                    <i
                      className={diff > 0 ? "is-ahead" : ""}
                      style={{ width: share + "%" }}
                    />
                  </span>
                  <span className="cmp-a">
                    {group(a, lang)}
                    {def.suffix}
                  </span>
                  <span
                    className={
                      "cmp-diff " +
                      (diff > 0 ? "positive" : diff < 0 ? "negative" : "")
                    }
                  >
                    {diff ? signed(diff, lang) : "="}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {!sections.length && onlyChanges && (
        <p className="cmp-none">{t("cmp_no_change")}</p>
      )}
      {shownGear.length > 0 && (
        <section aria-label={t("compare_equipment")}>
          <h3>{t("compare_equipment")}</h3>
          <ul className="cmp-gear">
            {shownGear.map(({ slot, a, z }) => {
              const same = a?.ankama_id === z?.ankama_id;
              return (
                <li key={slot} className={same ? "is-same" : ""}>
                  <span className="cmp-slot">{t(`slot_${slot}`)}</span>
                  <span className="cmp-piece">
                    {z ? (
                      <>
                        <img src={z.image_url || ""} alt="" />
                        {z.name}
                      </>
                    ) : (
                      <em>{t("cmp_empty")}</em>
                    )}
                  </span>
                  <span className="cmp-piece">
                    {a ? (
                      <>
                        <img src={a.image_url || ""} alt="" />
                        {a.name}
                      </>
                    ) : (
                      <em>{t("cmp_empty")}</em>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
