# Changelog

All notable changes to Dofus Forge are documented here.  
Game version is read automatically from `public/data/version.json` (currently **3.8.2.5**).

---

## [0.4.71] · 2027-01-01
- Forger damage mode: cast counts per spell. `ForgeDamage.casts` (spell id → casts, only counts above 1 stored; old orders read as one cast each), clamped to the spell level's `maxPerTurn` (10 when unlimited), sent to the engine as each spell's weight. A − n + stepper on each chosen spell, a combo line with total casts, AP and damage, and a note when the combo costs more AP than the build has. Recent forges keep the counts.
- Forger: best rotation for the turn. `comboSim.ts` computes an ordered combo's damage with what casts change for later ones (per-cast stacking spells Pygmachia, Fit of Rage, Fire Lance, Frozen Arrow, Immobilising Arrow; charge tiers; Weapon Skill's 100/200/300 weapon Power; a weapon hit as a castable). Buffs only described in text, trigger counts and Weapon Skill's crit value are not counted and come back as translated notes. `rotation.ts` finds the best rotations within the AP and each spell's casts per turn (knapsack plus bounded buff orders, about 2-3 ms for 12 AP); `RotationPanel` shows the best and two alternatives under the forged result in damage mode, behind a toggle.
- Forge engine: damage entries can be weapon hits and carry per-entry bonuses. `DamageSpell` on the wire takes optional `weapon`, `flat`, `power` (integer) and `bestElement`; a weapon entry is scored per candidate build from that build's weapon (its lines, critical chance and bonus, range and % Weapon Damage; bare hands when it wears none; the sheet's element transform is ignored), so the weapon pool is searched only when such entries exist. `CatalogItem` gains optional `crit_chance`, `crit_bonus` and `max_range`; `dracoCatalog` keeps weapon % runes. TS `damageWire` accepts `DamageEntry` items next to plain spells, which still weigh their casts. Orders without these fields search exactly as before (same bench verdicts).
- Forger damage mode: automatic combo (Beta, opt-in). With it on, the Forger forges with the picked spells, works out the best rotation for the forged build (`rotation.ts` over class spells, Weapon Skill and the build's weapon, with class buffs read from the spell data: `buffText.ts`, `classBuffs.ts`, `src/data/spellGrants.json` built by `scripts/build-spell-grants.ts` and refreshed by `fetch-spells`), and forges again for that rotation as weighted engine entries (`autoCombo.ts` `rotationEntries`: buff Power, flat Damage brought back to base, % damage as Power, critical chance, Weapon Skill Power on later weapon hits). Up to 3 passes (`AUTO_PASSES`); it stops when the rotation holds and keeps the strongest pass. `damage.auto` is stored in the order; `forgeDamage.ts` `entriesWire` and `damageWire` share one wire builder, weapon entries send no lines and carry `bestElement`, power is rounded for the engine. UI: checkbox with a Beta badge and a slow-search warning, "Pass N of 3" while it runs, and the best turn found under the result. Counts one turn, assumes class buffs target the caster; area targets and Weapon Skill's critical bonus are not counted yet.
- Two game rules corrected, both confirmed in game (by the Sakai optimizer's author and a teammate). Primordial sets: with 2+ pieces of a set linked to a Dofus (Guira's Ashes / Crimson Dofus and the other five) and that Dofus worn too, the set's stats and the Dofus's now both count (2 Guira pieces + Crimson Dofus = 160 Power); the Dofus's passive still applies once. Removed `primordialStatsInput` (`src/engine/primordial.ts`, `stats.ts`) and the engine's `SetGrant.native` subtraction in evaluation and results (`rust-optimizer/src/forge.rs`). Dracorunes: Neutral never converts, for damage or resistance; `validDracorune`, `dracoruneOptions` and the planner's Dracorunes tab offer Ivory only between Earth, Fire, Water and Air, and saved builds drop a Neutral Ivory. With this, the Sakai benchmark's 38 optimum gears score exactly its maximum with the Forger's formula (38/38, was 34/38). WASM rebuilt.
- Forger damage mode: exact neighbourhood search (`rust-optimizer/src/forge/exact.rs`). Around the Forge's best build it searches a few groups of slots exhaustively with branch and bound: an upper bound on the combo damage (log-space tangent, crit chance in 4-point bands, Lagrange multipliers for minimums, set bonuses against what their pieces give up, item conditions, rings and Dofus as combinations). 2M nodes up front once a build meets the order, then 100k per generation natively; on the site, the last 40% of each Worker `step`. Found builds are scored by the Forge itself and go into the hall and the first island, so results, `verify` and the UI are unchanged. Orders it does not model (weapon hits, mixed melee/ranged lines, pets, pro exos, transcendence runes, passives, strict caps) search as before. Sakai benchmark: 27/38 reached (was 10/38), 19/20 without Dracorunes; no optimality proof yet, so runs do not stop early. WASM about 110 KB larger. `bench/sakai/run.ts` reports time to best (`bestAtS`); the runner takes `BENCH_NO_EXACT=1`.
- The Forger: choose which Dracorunes (Emerald, Ochre, Crimson, Turquoise, Ivory, Ebony) and which transcendence runes the search may use; all ticked by default. The choice is saved in the order, shared order links and recent forges (`dracoruneKinds`, `transcendenceRunes`; `limitTranscendence` gives forgeable items the allowed rune menu).
- The Forger damage mode: "What the damage counts" block with switches for Dofus and trophy passives, buffs between casts and enemy resistances (fixed and percent per element, applied in TS and in the Rust engine, each roll endpoint floored), plus a "Benchmark rules" button that turns all three off. Saved in the order and share codes; resisted orders skip slope pricing and the exact neighbourhood search.

## [0.4.70] · 2026-12-30
- Wave 1 audit, items 1 and 12 to 16 (docs/audits/ola-1-2026-12).
- Opening a build (`openBuild` in historyStore: `?b=` links, draft resume) starts the history at it. Entries of the previous build used to survive while undo kept the current `linkedBuildId`, so Update could write build A over published build B; the first change to an opened build was not undoable either. Opening what is already on screen keeps the history.
- A second reset in a row (logo, Reset build) keeps the first one's undo backup.
- Draft: the build loaded from the address is recorded as the planner encodes it (`noteOpenedBuild`) instead of being guessed from whether the player touched the page, so a tap while a link loads no longer replaces the draft. `?class=` is not saved until something changes and still offers the draft. A reset only drops the draft of the build being reset.
- LibraryCard: your own build is fetched whole before editing; collection lists carry a light snapshot, and updating from it dropped passives, weapon element, signatures and the companion bonus.
- Profile: the prerendered builds stay on screen while the current first page loads, once per visit. The seed from the last deploy skipped that load (regression of 0.4.69).
- Hydration: build dates (Explore cards through `BuildActivity`, build page published, version and comment dates through `useWhen`) were formatted in the visitor's time zone while the prerender runs in UTC. A build published late at night UTC showed another day, React hit #418 and threw the prerendered page away. They now go through `useDateFormatter`: UTC while hydrating, local time right after.
- Undo, draft and address (items 62, 199, 64): useHistory compares e.key in lower case and ignores undo/redo while .fg-dialog, .publish-dialog or .share-panel is open; trackBuildChange merges consecutive buildName or forjamagoNames edits into one history entry (audit items 62, 199, 64).
- Undo, draft and address (items 61, 198): historyStore.replaceBuild() records the linkedBuildId/forkOf of both sides of an undo step, refreshed on undo and redo, and keeps the link when the loaded build is the one on screen; useForge.applyOrder uses it for the import and its undo. addUndoToast() removes the reset and recommended-build toasts once the history changes; addToast returns its id (items 61, 198).
- Undo, draft and address (items 65): useBuildUrl applies ?b= on mount instead of holding it until the catalog loads; stats and Dracorunes are recomputed by setEquipment when it lands. A Dracorune the catalog rejects then is neither an undo step nor an edit that overwrites the saved draft (item 65).
- Undo, draft and address (items 145, 146): useBuildUrl writes c= from compareStore while a comparison is active and keeps the arriving one until it loads; useCompareUrl skips a comparison already on screen, so a language switch keeps its name; sanitizeSnapshot maps the 16 and 19 slot v1 layouts to the current 17 (items 145, 146).
- Undo, draft and address (items 51, 143): StatsOverview, WorkshopTools and CharacteristicsPanel handle a negative points balance (new keys chars_over_one/_other); the points input resets to the stored value on blur (items 51, 143).
- Undo, draft and address (items 200): StatsQuick renders CombatViewTag when it uses the combat stats (item 200).
- Publishing and collections (items 66, 68, 69, 70, 151): useBuildUrl skips the router sync while a navigation is pending; the PublishModal prefill waits for the user id, ignores stale answers, unlinks a missing build and offers a retry on failure; publishBuild retries without fork_of on 23503; LibraryParts.openInWorkshop uses ?edit= for builds the user owns; deleting a build clears linkedBuildId.
- Publishing and collections (items 72, 147, 149): historyStore.openedBuild() identifies the build in the planner and the name it was opened with (in memory only, so a reload resets it); PublishModal uses it for the name prefill and before writing the name and link after a publish; setBuildTags upserts first and then deletes only the removed tags; tag errors show publish_tags_not_saved in PublishModal and DuplicateBuildDialog.
- Publishing and collections (items 76, 77, 79): BuildDetailPage resets restoreTarget and shareOpen on id change and reloads on a real change of user id when the page is not found or the build is private; loadVersionSnapshot filters by build_id and its cache key includes it; build_history_hint interpolates HISTORY_LIMIT.
- Publishing and collections (items 73, 75, 152, 153): CollectionPage passes onChanged and onDeleted and updates with functional setState plus a set of busy ids; CollectionPicker reads the errors of both requests (fetchCollectionsWithBuild returns { data, error }) and reports changes through onChanged, which clears the list in MyBuildsPage.
- Publishing and collections (items 78): privacyNote covers every non-public build in a public collection, new key collection_unlisted_own_hint, lib_collection_privacy reworded in the 4 locales, and showsInCollection no longer has an exception for the collection owner's unlisted builds when a visitor looks.
- Publishing and collections (items 154): forgetPinnedBuild (profile/streamerLink.ts) clears pinned_build_id in authStore when a visibility change to private or a delete succeeds, matching the clear_unpinnable_build trigger and the foreign key.
- Catalog, sets and comparator (items 50, 53, 54, 55, 138, 139): Item catalog: favorites no longer rebuild the list unless their filter is on; the preview follows equipped and runes; the Dofus advance skips worn slots and clears the selection; Back always returns focus to the inspected card; a Prysmaradite resolves to dofus1 for pin, preview and toasts; the 5 GM/test ids are excluded (isObtainable), also in the Forge item search.
- Catalog, sets and comparator (items 56, 57, 58, 184): normalizeSearch trims, collapses spaces and expands the œ and æ ligatures (forgePicks reuses it); StatFilter rows use click, live outside the component, expose aria-pressed and handle Escape locally.
- Catalog, sets and comparator (items 52, 120, 125): assignSetSlots reserves slots of worn set pieces, slotForPiece for single pieces; fullSetTotals uses wearablePieces (set page, meta description, OG card); SetsCatalog shows the linked Dofus ability for PRIMORDIAL_DOFUS sets.
- Catalog, sets and comparator (items 67, 140, 141, 142): ComparePanel: b= first, /b/<code> through resolve_build_short_code (fetchBuildIdByShortCode), pairGear for rings and Dofus, extra COMPARE_STATS, cmp_same only when all numeric totals match, account load error with retry.
- Catalog, sets and comparator (items 63, 144): useFavorites re-reads storage on toggle and follows the storage event; writeLocal in lib/storage.ts keeps refused writes in memory (favorites, motion, sound, layout, theme).
- Catalog, sets and comparator (items 111, 112, 121, 124): conditionText plus localized condition labels; cap keys, 'Dracorune not possible' and the experience line left out of unknownStats; overcap marker uses s.caps; fmtValue handles 0 to negative and those rows are coloured as a malus; runes_transcendence_note reworded.
- Spells and weapons (items 4, 22, 23): Spell levels carry minLevel and rangeModifiable from the game data; learntLevel() replaces the 50/100/125/150/200 table in sheet, arena and damage mode (locked spells left out of the last two); rangeKind() is decided by the maximum range.
- Spells and weapons (items 5, 25, 42, 43, 45, 116, 117, 118, 119): fetch-spells.ts: damage allowlist, glyphs 401/402, hit counts, stack limits, MP steal 77, markup stripped; spell data regenerated from 3.8.4.9. spellCalc: effectPairs, dropStealTwins and chargeBonuses shared by the sheet and damage mode; critical chance capped at 100; new key spell_indirect.
- Spells and weapons (items 24, 26): Lines marked best or worst resolve through attackElement() with the build's stats; damageWire() sends the order's strongest played element for every candidate. Line `hits` multiplies sheet totals, simulate.ts, gradeDamage() and the engine line's share.
- Spells and weapons (items 41, 44): equippedSpellEffects() and castLevel() shared by SpellsPanel, PvpArena and withItems() in forgeDamage.ts (figures only, the engine averages the plain spells). damageSpell() keeps the first steal of a charge and discharge spell.
- Spells and weapons (items 48, 99, 122, 123): weaponView().effects replaces mpRemoval (effects 179, 238, 233, 261, 278); FIST pseudo weapon; WEAPON_MOVES lets 225, 255 and 258 through the display filter; new keys stat_fire_heal, stat_neutral_heal, spell_pull, spell_advance.
- Spells and weapons (items 49): transformAttackLine() shared by weaponRows, ItemCard and ItemFactsList; it lives in statMap.ts with WEAPON_ATTACK_STAT, so the planner and set pages do not load the spell code at startup. ItemSheet reads the slot's transform and BuildCharacterView the snapshot's wt.
- The Forger (items 36, 108, 134, 135): Forge seeds: seedWithPins moves pinned rings/Dofus to the engine's slot, wearVariants maps restored Dracorune pieces to the prepared catalog's ids, a plain Reforge fills keptRef, the relight veto check skips locked slots, loseWorker and the start watchdog finish with keptRef and still report the engine error, and the results view renders forge.error (b29f34aa, 32d5bda1, 65f80799). No engine change.
- The Forger (items 34, 35, 136): Recent forges store the kept slots' setup (ks); applyForgeResult takes level and kept; fingerprint() includes the Dracorune of restored pieces; lightForge clears runId (0183fd96, 039ef021, 32d5bda1). Runs stored before this have no ks: a changed kept piece comes back without runes.
- The Forger (items 39, 130, 131): Damage spells: pickSpells keeps other classes' ids, emptiedFor stops the auto suggestion after the player empties the list, pickElement only clears the active filter, ownOrder trims shared and stored orders to their class, the saved list holds up to 2000 ids instead of 200, and openRecent does not merge picks before the class's spells load (161a8f6f, 473b14a1).
- The Forger (items 32): applyForgeResult resolves legendaryBonus and petBonus in one store update (86884b7a).
- The Forger (items 126): buildFaults and UnmetAdvice name the failed item condition or strict cap; card qualities at or below -9e8 show a dash (a7ad544e).
- The Forger (items 128, 132, 133): MAX_GOAL and MAX_LEY shared by NumberInput and boundedReq, NumberInput resets to the stored value on commit, optimizer_cap_below_min_hint on the goal row (0558a8c6). The engine still raises the cap.
- Sharing and prerendered pages (items 19): Worker: DOFUS_GAME_VERSION falls back to public/data/version.json when Vite's define is absent (wrangler bundles without it), so the 3.8 gate opens for build cards and preview text. VISUAL_REVISION is now mineral05, which redraws stored build and profile cards.
- Sharing and prerendered pages (items 158, 159, 160): Build share card: three equipment columns past 14 items, one-line title with ellipsis, labels from existing translation keys, title cleaned with cardText (moved to src/worker/cardText.ts). Layout tests in ogImage.test.ts.
- Sharing and prerendered pages (items 90): Profile share card: the chosen frame's file comes from cosmetic_items.asset_path instead of being guessed from its id, which missed the 20 main_*_frame rows. WebP frames are decoded for resvg.
- Sharing and prerendered pages (items 91): Worker: prerendered build pages get title, og/twitter title, image alt text and description from the current row, through buildPageText, shared with pages that have no prerendered file.
- Sharing and prerendered pages (items 181): /events joins STATIC_PAGES (prerendered in every language, in the sitemap) and leaves the Worker's CLIENT_ONLY list. Its ?view= filter applies after hydration.
- Sharing and prerendered pages (items ): Worker: unlisted build pages carry noindex (header and meta, same in BuildDetailPage). Prerendered profiles are served only while their build list is current, their unused .data file answers 404, and collections load live. Set and class pages refresh their build list after loading (usePublicBuilds, plain REST).
- Explore, languages and image export (items 94, 95, 177): Explore/Sets: filter changes build on the last requested params instead of the last rendered URL, so the search debounce cannot undo a filter or a reset still being applied; an external `q` is copied into the box; an empty tag catalog with `?tag=` shows the unknown-tag notice (audit 94, 95, 177).
- Explore, languages and image export (items 29, 102): Image export: portrait from CLASS_DATA instead of a hardcoded .webp; pictures are checked before html-to-image so a failed one is blank and never enters its cache; onImageErrorHandler passed (audit 29, 102).
- Explore, languages and image export (items 97, 98): Locales: official stat names in fr/pt, Dracorruna in es/pt, with a test against public/data; ItemCard and ItemSheet translate the type with item_type_*, Sidekick key added (audit 97, 98).
- Explore, languages and image export (items 100, 178, 179): Language: dofus-forge-lang is written only on an explicit choice, or on a first visit when the URL language is also the browser's; the language notice marks itself as shown; languagePath strips any prefix, /en included; footer links keep the query string (audit 100, 178, 179).
- Explore, languages and image export (items 180): Number formats: every toLocaleString takes i18n.language, ratings and formatCount no longer use toFixed(1); a test rejects toLocaleString() without a language (audit 180).
- Explore, languages and image export (items 176): Class guides: role values shown without '/10' in the page, FAQ and JSON-LD; bars scaled to the highest value in class-guide.json, new official.roleMax in the loader (audit 176).
- Account and community (items 28, 84): authStore: bump_login_streak runs once per page load and again on auth events in an open tab when the UTC date changes or an hour passes, instead of once per device-clock day cached in localStorage. A failed call is retried on the next auth event.
- Account and community (items 80, 157, 82, 83, 155): auth: signOut({ scope: 'local' }); AuthButton closes its window when a session arrives; authLinkError() keeps otp_expired and OAuth errors for a toast with a forgot-password or sign-in action when signed out; Turnstile drops a failed script load and offers a retry; ResetPasswordModal stays open until its confirmation is closed. New keys auth_link_expired, auth_link_failed, auth_captcha_load_failed.
- Account and community (items 81): AccountPage: username, display name and bio each follow only their own saved value, so a partial save no longer resets the other fields. The security form resets when the session user changes.
- Account and community (items 96, 150): UserProfilePage advances its page only on success and retries the failed one; UserProfilePage, ExplorePage and PlayerDirectory drop rows already shown and derive hasMore from the pages loaded.
- Account and community (items 148, 167, 168): fetchViewerState returns null on failure and is retried with backoff; presses made before it answers win, and a failed press (like, bookmark, comment like, rating) reads the state again; useIsFollowing stays null and retries on error; 23505 on likes, bookmarks, comment likes and follows counts as done; following_count in authStore changes after a follow or unfollow.
- Account and community (items 166, 169): fetchUnreadNotificationCount returns null on error; NotificationBell keeps the count, retries every 30 s until one succeeds and resets when the account changes. New notif_build_forked_unnamed, notif_comment_liked_unnamed and notif_comment_replied_unnamed texts through i18next context.
- Accessibility and character (items 59, 182, 186): CommandPalette: Escape handled by useFocusTrap (the lower dialog no longer closes too), options out of the tab order, keyboard selection scrolled into view and list reset to the top when the query changes, combobox/listbox/option roles with aria-activedescendant, selection on mousemove instead of mouseenter.
- Accessibility and character (items 60): useFocusTrap records the opener during render, before autoFocus moves the focus, and restores it on close; tabindex=-1 elements no longer count as ends of the Tab cycle.
- Accessibility and character (items 183): useFocusTrap registers a CloseWatcher per dismissable dialog on coarse-pointer devices (Chromium), re-armed when the dialog stays open; the close request always goes to the top of the dialog stack, once per gesture. No history entries are added. Modal's onClose is optional and ConsentGate omits it, so it registers no watcher. No effect in browsers without CloseWatcher.
- Accessibility and character (items 185): .site-update[role=status], .lang-suggest and .event-teaser moved to z-index 45, under dialogs (50) and over the mobile bar (40); ChunkError keeps z-index 70.
- Accessibility and character (items 101, 187, 188, 189): LazyCharacterStage, the EquipmentGrid windows, SetDetailModal's SetsCatalog and the set window openers in ItemCatalog and SetBonusesPanel use safeLazy; useCharacterStage resets its failure during render, keyed by mode and identity; CharacterRenderer handles webglcontextlost/restored and checks isContextLost, with a 2D fallback after 180 visible frames; a failed pose load reverts to the current pose; the workshop animation label reads the real stage state.
- Accessibility and character (items 190, 192, 193): characterStill does not cache stills with a failed gear or companion load, nor blank images from a lost context; CreatureStage clamps the time since the hit; CharacterStage redraws on width, height and devicePixelRatio changes.
- Game data, CI and backups (items 2, 30): Game data cache: `/data/version.json` detaches the `/data/*` Cache-Control in `public/_headers` (Cloudflare joins the values of every matching rule, so browsers kept max-age=86400). Every game data request now uses `?v=__DATA_REV__`, a hash of the JSON in `public/data` computed at build time (`scripts/lib/data-rev.ts`), instead of the game version read from version.json; `class-gear.json` is versioned too. `loadVersion` is gone, so the catalog starts one request earlier.
- Game data, CI and backups (items 197): `/version.json` also carries the public/data hash and `UpdateBanner` compares it with `__DATA_REV__`; automatic data commits never change VERSION.
- Game data, CI and backups (items 31): `prefetchLocalized` forgets a prefetch that rejects or is not ok, instead of replaying one failure per retry.
- Game data, CI and backups (items 191): `timeoutFetch` keeps guarding the response after its headers: each piece of the body has its own 15 s window, so a stalled body is aborted and a slow one that keeps arriving is not. 204, 205, 304 and empty bodies pass through.
- Game data, CI and backups (items 17, 195, 196): `fetch-data`, `fetch-passives` and `fetch-legendary-pets` refuse incomplete data before writing (`assertAtLeast`). `fetch-class-guide` writes the 4 languages together and checks all 4. `update-data.yml` passes `--force` to `class-patch` and `forge:guides`, and the `class-gear.json` key covers items and sets. CI and docs, not visible to players: `release.yml` waits for the Cloudflare build before the Discord post; `optimizer-rust.yml` checks `rust-optimizer/wasm-source.sha256`; the Forge bench comment warns when shared TypeScript changed; new `scripts/restore-backup.ts` (not yet run against a database) with a manual drill in `database.yml`.
- Admin (items 74, 88, 170, 171, 172, 173, 174, 175, 87): Admin: AdminReportsPage surfaces build and comment report load errors with retry (the migration hint only shows for a missing table); the event editor rebases the draft on the live revision after COSMETIC_EVENT_CONFLICT (rebaseEventDraft), blocks Refresh while open and the section tabs while saving; AdminRanksPage escapes ilike wildcards, requires build limits of 51 or more, finishes half-created ranks on retry, confirms archiving with the holder count, shows holders of archived ranks as inactive and shows a future revoked_at as the end date; event report eligible is at least claimed + pending; the most viewed table shows views.since.
- Item rules (items 7, 202): Equip conditions carry `or` alternatives (37 items per language) and `Set bonus` counts active sets instead of pieces, in the engine, the bench check, the result advice and every item view.
- Item rules (items 6): The importer reads DofusDB `criterions` into `restriction` (19 unequippable, 15 temporary) and `only_set` (8 Khardboard items); the engine, catalog and item views use them, and a kept unequippable piece fails the result's conditions with its own advice.
- Item rules (items 8): `enhanceable: false` on 201 pieces (DofusDB): no transcendence rune, exo, pro exo or Dracorune variant in the engine; the planner refuses additions and flags what saved builds carry.
- Item rules (items 109, 110): One helper empties a slot with its runes, signature and weapon element; snapshots drop the second copy of a set ring; the engine skips runes of empty kept slots; set counts, share card included, use distinct pieces.
- Item rules (items 21): Importer names effect 47 "Air Damage" (536 item lines, 177 set lines); fixes 185 weapon conversions on 92 weapons and Ebony on 374 items with an Air Damage rune.
- Forge engine (items 3): Forge with Dracorunes off: prepareDracoCatalog runs with no kinds on the page (stat_caps, dofus_id, converted copies of kept slots), the engine derives caps from effects, pruning protects capped items and primordial Dofus, and a kept converted copy stays in its slot. bench/forge/prepare.ts does the same.
- Forge engine (items 11, 38, 201): Forge runes: rune_stat_name maps the general Damage rune and verify() rejects unnamed ones; raise() spreads general Damage to the five elemental damage stats; in damage mode prepareDracoCatalog (damageStats) and the engine's forge_runes filter keep the runes the spells read on converted pieces; transcendence limits 61/41/21 in forge.rs and transcendence.ts.
- Forge engine (items 37, 127): Forge ranking: Target.need plus an internal TIER_MET tier in stats mode, removed by shown_score(); purity-0 minimums bind in points, pools and ranking; new forger_quality_explain_below key, optimizer_unpursued_hint removed; signed() formats quality changes in the log and the score chart, and forgeguide_results_1_body mentions the negative case.
- Forge engine (items 40): Forge pools: level_floor() takes min(config.max_level, base.level) instead of the character level.
- Forge engine (items 129): Forge last pass: evaluate_best_pet scores each pet bonus and none with every exo combination, and refine_runes keeps that choice; the search leaves out bonuses that only do harm (tolerance 1e-9); loadBuild passes petBonus null when bonuses were tried and none was taken, and applyForgeResult clears the planner's bonus.
- Caps and passives (items 10): Combat passives are added after the 12/6/6 equipment caps in withPassives() and in the Rust engine (raise_caps, per-item passive vector); equip conditions are evaluated without them, and pruning compares the items' own lines on any stat an equip condition asks for; caps lowered by an item or set are unchanged.
- Caps and passives (items 9): countedRunes() keeps one AP, MP and Range rune per character in buildStats, the preview card and the Forge's kept slots; exosLeft() disables exo kinds a kept piece already carries; RuneModal warns about a repeated exo.
- Caps and passives (items 33): grantedPassiveIds() feeds useCombatStats, useHasPassives, CombatViewBar, PassivesPanel (planner and build page) and passiveStateFor.
- Caps and passives (items 113, 114, 115): Ebony conversion uses integer arithmetic; the never-cast -1 MP grade of item 20363 leaves the passive layout and stale choice values read as off; maxPassiveState() keeps penalty-only stacks at 0.
- Class guides, bench and pages (items 20): Class guide gear: guide.ts maps each rune on a converted piece back to its source stat through normalizeDracoResult (SCHEMA 2); class-gear.json must be regenerated.
- Class guides, bench and pages: Explore, set and class loaders no longer return community builds; usePublicBuilds loads them in the browser over REST. The loaders keep only card and element counts, and a set page with no builds at deploy time makes no request.
- Database (items 71): Explore search: builds.search_vector indexes name and description with ASCII punctuation as spaces (migration 20261230050000) and fetchPublicBuilds splits typed words the same way, joining their parts with <->.
- Database (items 163): builds.first_published_at, set once by track_build_public_since (migration 20261230040000, with backfill and four indexes); Recent, the following feed, profiles, collections, a build's remix list and the build page date use it, with a created_at fallback while the column is missing.
- Database (items 85): profiles.active_week / active_week_days, moved by bump_login_streak and frozen for clients (migration 20261230020000); community_week_payload reads them instead of the login streak.
- Database (items 86, 87): custom_rank_assignments: one open assignment per (user, rank) and superseded_by, so cancelling a scheduled replacement restores what it had closed (migration 20261230030000); admin panel texts and revoked state updated.
- Database (items 18, no player note: there is no self-service deletion, players write to contact@dofusforge.com and the owner deletes the account by hand): sync_builds_count is security definer with a fixed search_path, and build_reports / comment_reports.reviewed_by are ON DELETE SET NULL (migration 20261230010000).
- Forge bench (item 105): when the TypeScript that builds the orders changes, the base side runs from a checkout of the base commit, and builds are compared under one side's rules at a time.
- Migrations to apply by hand, in order: 20261230010000_account_deletion, 20261230020000_week_active_days, 20261230030000_custom_ranks_together, 20261230040000_first_published_at, 20261230050000_build_name_search. The site works before and after them, but notes 18, 71, 85, 86, 87 and 163 only hold once they are applied.
- Build page tooltips name the piece's set and how many of its pieces the build wears (e.g. "Armadutinado Set 3/3"), as the planner does: `BuildCharacterView` takes the game's sets and passes `set` through `ItemHoverTooltip` to `ItemCard`.
- Forger search (rust-optimizer/src/forge.rs): domination pruning runs with Dracorunes on (dracoCatalog.ts no longer sends `prune: false`) and drops a worse copy of an item even inside a set or with a condition, when the copy left also serves every equip condition; it compares only possible rivals, so it adds no seconds to the start. Half of the islands pick the item before its copy and blend two builds. The last pass recasts one or two Dracorunes at a time. A restarted island does without one set of the best build worn with two pieces or more (half the time two), starts mostly from that build less those pieces, and restarts after 12 generations without progress. `public/wasm` and `class-gear.json` regenerated.
- Full bench against 0.4.69 (79 orders, both sides scored by the 0.4.70 rules): 44 better, 25 equal, 10 worse, against 35, 27 and 17 before this search.
- Forge bench gate (CI, not visible to players): a drop is confirmed with 12 seeds per engine instead of 6 and holds only when they rank lower than luck explains (`dropHolds` in bench/forge/compare.ts, rank-sum test at 1%). Any lower median used to fail the run: 0.4.69 against itself failed 10 orders.

## [0.4.69] · 2026-12-28
- Stoke the fire to squeeze the bellows, bend the flame toward the anvil and brighten the coals. A copper reflection fades from the anvil as the tongs lift the billet. With reduced motion, the bellows stay still and the reflection clears immediately.
- The tongs grip, dip and lift the billet in under a second. Its glow recedes from the submerged tip as the surface rises and steam escapes. One last drop from the cooled steel sends a ripple across the water. Reduced motion shows the finished piece immediately.
- After the quench, the best build's item images leap out of the trough in an arc and line up above the anvil (ForgeScene `pieces`, from 680 ms, last of 16 down by ~1.4 s, inside the shortest 1.5 s temper); until the Workers finish, a polish loops from piece to piece (hop, shine, sparks; one 110 ms turn each) and the trough keeps steaming. They then drop into the masterpiece card when the results open (ResultCard `landing`). CSS transforms and opacity only, no delay to the results; static with reduced motion.
- Perf follow-ups from the 0.4.68 stress run: the Settings chunk is fetched when the pointer or focus reaches its button or the menu opens (first open on desktop was ~450 ms, ~80 ms once loaded); a pinned build's dressed character is drawn after the page has loaded and the main thread is idle (BuildEquipmentPreview deferStill), so the ~1.5 MB rig no longer competes with the profile's first paint (desktop LCP 2.6 → 3.7 s in the run); Sets moves to the header menu at 940px and below (site-nav-late), where it overlapped the actions between 861 and ~905 px.
- Portuguese: 48 strings called a build "conjunto", the word the site uses for sets; they now say "build" (feminine, like the rest of pt), and the page name matches the menu ("Meus Builds"). Strings where "conjunto" means a set are unchanged.
- Mobile home: the prerendered HTML carries both layouts before the width is known, and EquipmentGrid used the desktop sizes in both (useIsDesktop server snapshot true), so at 390px the mobile copy overflowed by 187px until hydration. EquipmentGrid now takes layout="mobile"|"desktop" from its container in BuilderPage; measured with no overflow at any point of the load at 390 and 320px. The Dofus row also gets 3px gaps below 360px (it was 3px wider than a 320px screen).
- The Forger: a pin or veto on the anvil during a search no longer freezes the page. The prepared Dracorune catalog (about 20 MB of JSON) is now passed between the Workers and the page as a Blob, shared by reference, instead of a string copied once per Worker on the main thread (6 Workers: 122 MB, ~520 ms at 4x CPU throttle on mobile, now ~8 ms). The animated character behind an open modal window stops drawing until the window closes.
- Lighter startup on every page: the account-consent window loads only for an account that still has documents to accept or a username to choose, the data store no longer imports the planner store (the planner takes the loaded catalog itself), the set slugs moved out of the set-guide stats module, the header and footer import the brand mark directly instead of the UI barrel, `cn()` no longer runs tailwind-merge (no caller overrides a base class), the i18next browser language detector is gone (the URL always names the language; the language in use is still saved for the bare-URL redirect), and About loads the build module only for its build count. Both dependencies were removed. Startup JS (brotli): / 218.0 -> 204.3 kB, /explore 188.6 -> 175.2, /about 176.1 -> 149.8, /classes/iop 185.0 -> 161.9, /sets 178.6 -> 155.2, /sets/gobball-set 182.4 -> 168.8; every JS budget lowered to ~1.5 kB above these.
- Resilience, from a failure-injection run: a window or panel whose chunk cannot load now shows a notice with Reload (safeLazy + ChunkError) instead of the full error screen, and optional extras (Almanax panel included) are left out; the preload recovery reloads at most once every 5 minutes and never offline (it was off for the rest of the tab after one recovery, and offline it landed on the browser's error page); a page whose entry script fails again after its reload says so with a Reload button; language files retry (3 times, 6 s timeout each) instead of showing raw keys; database requests give up after 15 s so pages show their retry state; The Forger explains when the game data is missing and stops after 45 s without word from an engine that never starts; slow windows show a loading pill; the Worker answers 405 to non-GET requests on build and profile pages and never caches 404s of /data and /locales.
- Explore on phones: the community summary is prerendered open and closed after hydration below 1000 px, moving the feed 349 px up (CLS 0.129 on a slow network; production hid it only because a hydration error made React redraw the page). CSS now keeps it closed on phones until hydration decides.
- Performance: the item catalog re-renders only the cards that change (memoized `CatalogCard` with stable handlers, memoized `ItemFactsList`), search filters at lower priority with names normalized once per slot, stat icons are sized and decode async; mobile workshop views stay mounted after their first visit (equipment hidden with the attribute, stats inside `<Activity>`), and the character stage stops drawing off screen (IntersectionObserver) and repaints when it returns.
- Performance: the game catalog load yields to the main thread between its heavy steps (parse, name overlay, localization) via `yieldToMain` (scheduler.yield, else a macrotask), so a phone sees several short tasks instead of one 1.3 s block; Explore loads the catalog when the browser is idle (`useLoadGameData({ idle: true })`, `whenIdle`), after first paint and hydration; About holds the build-count line from the first paint (hidden placeholder), removing its layout shift.
- Worker resilience: Supabase lookups behind build/profile pages time out after 4 s (`SUPABASE_TIMEOUT_MS`) and fall back to the static page; malformed profile URLs (`/u/%E0`) get the 404 page instead of an exception; R2 read errors answer 503 no-store and a last-resort catch answers 500; character and item assets honour `If-None-Match` (R2 `onlyIf`, 304); item icon upstream hits and confirmed misses are cached at the edge (misses 5 min); share-card icon fetches time out after 5 s and their in-memory cache is a 500-entry LRU.
- Performance: build cards skip layout while out of view (`content-visibility: auto`, `contain-intrinsic-size: auto 745px`): the prerendered Explore page was one ~12000px layout pass on a phone (2.8 s at 4x CPU, now ~1.5 s); cards work out their stats from a deferred catalog (`useDeferredValue` in `BuildCard` and the library cards) in a render React can split; shared `BuildGrid`. A per-card Suspense boundary was tried and dropped: the page re-renders right after hydration, which forced dehydrated boundaries to hydrate at once and measured slower.
- Data loading: game data downloads fail after 30 s without receiving anything (`fetchWithTimeout`; a slow one that keeps moving is never cut), so a stall becomes an error the retry button can recover from instead of an endless load; spell files carry the game version (`?v=`) like the item catalog, so an update is not served from a day-old cache; parsed catalogs for other languages and older versions are dropped after a successful load (`pruneDataCache`), freeing several MB of heap per language switch.
- Social pages: build detail defers the catalog parse on prerendered builds (`useLoadGameData({ idle })`), isolates the comment box (`CommentForm`) so typing no longer re-renders the page, shares one memoized id→item map, memoizes formatters, keeps comments when a refresh fails and shows a retry instead of "No comments yet", guards version open/restore after navigation, and loads the newest 100 comments with containment. Profile: one builds fetch per visit, no previous player's data on switch, follow button disabled while its state is unknown or pending. Followers/following lists page by 50 with error + retry. My Builds and collections: deferred search, memoized cards, stale responses ignored, effects keyed on the user id. Drop pop-up polls once a second instead of observing every DOM change.
- Workshop rendering: the build is written to the address bar with `history.replaceState` once per frame and handed to the router 400 ms after the last change, from a `RouterBridge` leaf, so edits no longer re-render the whole planner (`BuilderContent` memoized); the build is encoded once per state (`encodeBuildState`) for history, URL and brand link (lazy href); equipment slots are memoized with stable callbacks and mount their hover card only while hovered, with a slot-icon fallback for broken item images; renaming the build no longer recomputes stats; panels use field selectors (`useShallow`) instead of the whole store; one WeakMap item index per catalog (`itemIndex`); number formatters cached per language; language switch reads the live address bar so a quick switch keeps the build.
- Content pages: metric-matched fallback faces for Alegreya (Georgia) and Source Sans 3 (Arial) so headings and body text no longer reflow when the web fonts arrive (the unused Inter fallback is gone); Alegreya preloaded only on class, set and streak guide routes; reading sections below the first skip layout until near the viewport (`content-visibility`); stat icons and below-the-fold images on class and set pages are lazy with fixed sizes, so React no longer preloads 18-24 small images ahead of the CSS; `ImpactDeltas` moved out of `ItemFacts`, so set pages stop shipping the planner store; the streak guide's local time and the footer's days-online line hold their space from the prerender; the command palette and mobile nav sheet load on first use.
- Profile banner galleries (appearance picker and streak rewards) load 480×160 WebP thumbnails (128 files, 2.3 MB instead of ~48 MB) with the full 1920 px art in srcset for large high-DPI cards; the inspect view, preview and stored URLs keep the full artwork, a missing thumbnail falls back to the full image, and a test requires a thumbnail for every shipped banner.
- Damage and power breakdowns (spell/weapon damage values, stat totals with power or damage split) open by hover, click, tap or Enter/Space, close with Esc (focus returns) or a tap elsewhere; one detail open at a time, one tab stop per spell with arrow keys between its values, cards capped to the viewport at 320 px and in short landscape (audit DF-03).
- At 320 px the sixth Dofus slot ran past the workshop surface frame (row 262 px wide, six 44 px slots need 279 px): below 360 px the row borrows 7 px of the surface padding per side with 2 px gaps, slots stay 44x44 and 360 px and up are unchanged (audit DF-09).
- Sign-in opened to publish a build (Publish while signed out) or to save a Forger result (account invite) shows the build name, class and level above the form with one line on what stays (the build stays open and editable without an account) and what needs an account; other entry points are unchanged (audit DF-15).
- Touch item inspection (catalog under 700 px) shows a compact ImpactSummary right under the item name: one signed, colored chip per changed stat from the same delta rows as the full "In your build" table (shared impactRows helper), or a no-change line; desktop unchanged (audit DF-12).
- On-demand tools show their loading line only after 180 ms (LAZY_FALLBACK_DELAY_MS): LoadingStatus reserves the same box silently before the delay then announces once with role=status; WindowLoading waits too; Compare gets the line instead of an empty panel; the loading dot no longer pulses (audit DF-17).
- Mobile workshop (<=1023 px): Forge, Compare and Publish show only once, in the bottom bar (heading copies and the Compare chip get .in-mobile-nav, display:none); under 860 px the heading becomes a 2x2 grid with 44x44 icon Undo/Redo/Share and a 24 px title, and the quick stats are tighter. Equipment starts 48 px higher (first slot y 389 to 341 at 320/390/844 wide); desktop unchanged (audit DF-04).
- For es/fr/pt, dataStore.load requests the localized index, equipment and sets as soon as the game version is known, in parallel with the English base, instead of after it; the overlay still applies after the base, a localized failure is held as a result (no unhandled rejection) and surfaces as the usual retryable error. Traces show es equipment starting with en, removing 1.3-1.8 s of serial download under 4x CPU (audit DF-11). Only the downloads overlap: the localized files are parsed after the base, one file per task, since two multi-MB JSON parses back to back blocked hydration on Spanish Explore (mobile, 4x CPU, median of 5 interleaved runs: total blocking 5.3 s vs 8.6 s in production); pruneDataCache also drops prefetched downloads of other languages or versions.
- From 1600 px wide the workshop's equipment + stats pair is capped at 1720 px and centered (.workshop-desktop), and the heading, tools strip and notices line up with it (padding/margin max(28px, (100% - 1720px) / 2)); a stat name and its number stay within 188 px instead of up to 553 px at 3840; 1440 px and below unchanged (audit DF-14).
- The Forger keeps the last 5 runs per device (localStorage key dofus-forge:recent-forges:v1, ~4-6 KB per run, written on idle or pagehide, corrupt or full storage ignored): each run stores its order, class, level, game version, passives and up to 5 candidates as ids and numbers (items, points, exo, runes, Dracorunes, pet bonus, score, stats), so reopening one restores its order and shows its candidates without a new search; runs from another game version or with missing items are dropped and only the current class's runs are listed. The order step shows a Recent forges box (latest run plus N more, delete, loaded candidate marked). The results view becomes a radio list of candidates (rank, pieces differing from the masterpiece, goals met, main values, quality) next to the selected candidate, which lists only the swapped pieces, highlights them on its card and shows each goal's difference with the masterpiece; exo/rune/Dracorune changes count as different pieces and ring or Dofus slot swaps do not; a single candidate gets a centered column; stacks under 820 px (audit DF-16).
- The Forger results show up to 10 distinct candidates (FORGE_CANDIDATES, shared with recent forges and the loaded marker; topCandidates skips repeats): compact 57 px rows with quality and its gap to the masterpiece, a sticky self-scrolling list beside the detail on wide containers, and a horizontal scroll-snap strip of small cards above the detail on phones (same radiogroup DOM, CSS only). Rows are memoized so a selection change re-renders two rows; recent forges keep 10 candidates per run (~5.7 KB typical, ~46 KB worst case).
- Forger candidate detail: unchanged pieces are no longer dimmed (the swap list above already names what changed; changed pieces keep the accent outline), and the selected candidate's pieces drop into place on every pick, the masterpiece included (the card remounts per candidate; reduced motion skips it).
- The Forger results and recent forges redesigned. Results open with a summary bar (masterpiece quality, goals met X/Y, search time, builds tried, candidate count; time and builds tried are stored as optional `t`/`n` fields on each recent forge, old runs simply hide them) and keep "Load this build" as the only primary action, with Reforge / From scratch / Adjust order grouped as secondary buttons. Each candidate row gets a hairline quality bar relative to the masterpiece (`qualityShare`, spreads the range when every quality is zero or below). Recent forges: the latest is a card with its item strip, quality, goals met and goal chips with stat icons; older runs are compact rows; the whole row is one button, relative time with the exact date in the tooltip, and deleting offers Undo for 5 s (`undoRemoveRecent`, restores the run in place). New setting "Candidates to show" (1-10, default 5, `dofus-forge-candidates` in localStorage, `clampCandidates`), applied by `topCandidates` and the recent-forge snapshot; with 1 only the masterpiece shows.
- Forger recent forges start folded every time the order shows (no stored state): the heading is a toggle button (aria-expanded, aria-controls only while open) with the run count, and the list is rendered only while open (the `hidden` attribute lost to `.fg-recent-list { display: grid }`). Kept runs drop from 5 to 3 (`RECENT_RUNS`). `withForge` folds a run with the same game version, class, level, order, passives and candidates into the stored one (new time, `rp` repeat count shown as ×N, loaded candidate kept); reading collapses identical copies saved before. Candidates to show is now a segmented choice of 1, 3, 5, 10 or 20 (`CANDIDATE_CHOICES`, `FORGE_CANDIDATES = 20`, stored values snap to the nearest; ~92 KB worst case per stored run). Swapped pieces name their Dracorune and conversion (`dracoruneLabel`, e.g. Emerald Dracorune: Earth → Air; ebony by name) instead of a bare "Dracorune". Result-card rune badges use the transcendence art for exotic runes and fall back to the signature rune on a load error (an empty dark disc before); result pieces load eagerly with async decoding.
- Forger furnace scene centered on its anvil: the SVG and item overlay sit 8% left (`right: 8%` in forgeScene.css), so the billet under the hammer lands on the card's center line instead of ~28 px right of it (the bellows-to-trough span was centered, but the anvil and hammer carry the visual weight).
- Forger results show one candidate at a time: a numbered radiogroup of plates (roving tabIndex, arrows/Home/End; unselected numbers are bare muted numerals, the chosen one is bright with a thin ember rule under it like an open tab, keyboard focus tints the numeral instead of drawing a ring box, #1 carries a flat SVG crown) with an "Option N of M" / "Best build" label replaces the candidate list/strip (CandidateList, CandidateRow, qualityShare and the quality bars removed). Runners-up get one plain line (pieces changed, quality gap) with the swaps list behind a collapsed "See what changes" toggle. The card is the hero: quality as its main number with goals met beside it, a Masterpiece header, subtitle and ember top rule on #1; the per-goal deltas against #1 are gone. The summary keeps only the search effort as one muted line plus the secondary actions. The card slides in 200 ms (transform/opacity) from the side you move toward, skipped under reduced motion; swipe left/right on touch changes candidate.
- Forger temper nudge: once the fire has cooled halfway without a better piece (heat <= 0.5, any intensity, not while the eternal plateau hint shows or while tempering), a status line under the counters suggests tempering now, since the final polish recombines every piece with every other and often raises the quality. It fades in and the Temper now button breathes twice (box-shadow, skipped under reduced motion); a significant gain warms the fire back up and the line goes away. Key fg_temper_nudge.

## [0.4.68] · 2026-12-27
- The Forger's progress chart no longer says "Waiting for the first build" after a pin or veto during a search (useForge lightForge): the relight emptied the score history while the anvil kept the builds that still fit the picks; the history now starts from the best kept build at t=0, and stays empty only when nothing was kept. Tests in OptimizerModal.test.tsx for both cases.
- The Forger ranks results by quality, with a build meeting every minimum always first (useForge compareResults: meetsRequired, then score, then requirementsMet as a tie-break). A goals-first order was tried in this same release and reverted at the owner's request: they prefer quality -20 missing a goal by a little over -200 meeting one more. The top no longer flickers: the run keeps its best 40 builds across Worker reports (keepBest/rankKept, reset on every light, seeded on a relight only with builds that still fit the pins and vetoes), and withPolished, whose floor moved between reports, is gone. Score history, best and plateau follow the same order, so the chart only climbs and its gain badge counts from the first build. Engine untouched.
- My builds cards: Rename (name-only update via new renameBuild, so no history version is archived; trimmed, 60 characters, Save disabled while empty or unchanged; works on collection pages too) and Duplicate (publishBuild with no fork_of, tags copied, from the freshly loaded stored build; keeps the build's own game version and language; name "<name> (copy)" shortened to fit; slot line with the publish dialog's keys, disabled with a link to /streaks#slots when the account is full; BUILD_LIMIT_REACHED handled). The four card numbers (rating, likes, views, comments) get sr-only labels with plurals; the visible numbers are aria-hidden. Tests in LibraryParts.test.tsx (8 new).
- Build page: authors can delete their own comments (new deleteComment: delete by id and user_id with an exact count, not_deleted on 0 rows; RLS "comments write" schema.sql:455 limits it to the author; replies, likes, reports and notifications go with it through on delete cascade, same as deleting a build). Confirmation dialog quotes the comment and warns when replies go too; removed only after the server confirms, comment_count and toast updated, focus moves to the Comments heading; comment action buttons are 44 px on touch. "Compare with my build" in the actions bar opens the planner with the planner's build (or the saved draft) as ?b= and this build as ?c= under the page language (compareLink.ts); the compared build shows under its own name. Tests: BuildDetailComments (9), compareLink (4), deleteComment (5).
- Planner item tooltips stay on screen on phones: the equipment slot tooltip (EquipmentGrid SlotButton, 288 px, absolute) overflowed on every slot at 320 px (right edge at 373, left at -53, Dofus row and sidekick up to 586 and 260 px above the top) and on the Dofus row and sidekick at 390 px. New tooltipPlacement.ts computes a shift that keeps it 8 px inside the viewport, applied with the CSS translate property (the tooltip-in keyframes replaced the old translateX(-50%), which never centred it), plus max-width calc(100vw - 16px); desktop unchanged. ItemHoverTooltip (sets catalog, build view, Forger pieces) is capped at the screen width and its left edge clamped. Tests: tooltipPlacement (6), ItemHoverTooltip (3).
- /sets loads and searches faster on phones (measured on the production build, 390x844, 4x CPU, slow 4G, median of 3): total blocking time 2126 -> 896 ms, longest task 1385 -> 817 ms, hydrated 9.0 -> 6.0 s, typing "dra" in search 2587 -> 393 ms; /sets/<slug> TBT 869 -> 609 ms. The cost was 534 set cards (~14.5k DOM nodes) with ~5 useTranslation subscriptions and ~10 t() calls each, all re-rendered on the hydration flip and on every keystroke. SetCard is memoized with one subscription per card and cached fixed labels (SetGuideUI); SetsPage renders a memoized SetGrid with a Suspense boundary per 24 cards so React hydrates the prerendered slices in the background. SEO unchanged: the prerendered page keeps all 534 set links and the same markup. Tests in SetPages.test.tsx (+3).
- Fresh link previews after an edit and an instant 404. Previews: cards were already keyed by updated_at, but the Worker read the build row through a 60 s edge cache, so a warm request right after an edit rendered the old card and the page (seeing the new updated_at) fell back to the generic text. fetchBuildMeta can now read uncached (cache: no-store); serveOgImage re-reads the row uncached when the request's ?v= is newer than the cached row (404 if it is now private or gone; R2 and cache keys still come from the row, so a forged ?v= costs at most one uncached read and never a render). New buildCardUrl() (/og/<lang>/<id>.png?v=<updated_at ms>-<revision>) is shared by the page rewrite, the prerendered page rewrite and the card cache key; prerendered public build pages now also rewrite og:image and twitter:image to the current card. publishBuild/updateBuild return updated_at and PublishModal warms that exact URL. Cost per page view unchanged. 404: a not-found page is prerendered per language (react-router.config NOT_FOUND_PAGE, noindex, not in the sitemap) and the Worker serves it with status 404 for unknown paths instead of the blank app shell; client-only routes keep the fallback with 200; bad parameters of page routes keep the fallback with 404. Tests: worker index (83), supabase, PublishModal, api, routes.
- Loading and error states, email return and pt_BR. HydrateFallback (non-prerendered pages: build pages, profiles, admin) shows a header-height bar and a LoadingStatus line instead of nothing; the label fills in after hydration in the page language so the English prerendered fallback still matches. Spells, PvP and Share panels show a loading line instead of a blank modal. The error screen adds Retry (reload, also recovers from a missing chunk after a deploy) and a Report link to the community Discord. Email confirmation (signUp emailRedirectTo) and password reset (redirectTo) return to the same page and language through authReturnUrl, like Google and Discord (needs the Supabase redirect allow-list to keep https://dofusforge.com/**). og:locale for Portuguese is pt_BR (root alternate and useSeoMeta). Spanish error text in voseo. Tests: rootFallbacks (3), authStore (+2), useSeoMeta (+1).
- "Start from a recommended build" in the empty planner: once a class is picked and no slot has an item, an offer (same spot and style as "Resume your last build", hidden while that banner shows, dismissable for the visit) lists the elements and levels of public/data/class-gear.json (the Forger-computed builds the class guides already show: 4 elements x 7 levels + PvP). Load applies items, characteristic points, scrolls, exos and transcendence runes in one store update, keeps class, name, gender and links, keeps a higher planner level, and is one undo step with an Undo toast. class-gear.json (25 kB) is fetched only when the offer shows; the offer is a lazy chunk (2.3 kB brotli). Shared helpers in class-guide/gear.ts (gearSnapshot, gearElements, gearLevels, gearBracket), also used by classGuide.server.ts. Tests: RecommendedBuild.test.tsx (7).
- Small fixes from the 0.4.68 full test: links to a section of a reading page (for example /streaks#slots) no longer land under the sticky header (`scroll-margin-top` 80 px); build and profile pages declare their own language to link previews (`og:locale` and per-language `og:locale:alternate`, also rewritten by the Worker); the Forger log says it starts over when a pin or veto leaves none of the builds it had found (`fg_log_repicked_fresh`).
- Pinned build: the owner of a public or unlisted build can pin it to their profile (PinnedBuildControls, lazy), where it shows above the tabs; `/u/<name>/stuff` redirects (302, same-site only) to the pinned build for a `!stuff` chat command. Database: triggers only allow the owner's own public or unlisted build and clear a pin that stops qualifying (migration 20261228010000, pgTAP pinned_build).
- Explore: "People I follow" feed (`?feed=following`) lists the public builds of the creators the signed-in player follows, newest first, through the RPC `following_builds()` (security invoker, authenticated only) with partial index `idx_builds_public_user_created` (migration 20261228020000, pgTAP following_feed).
- Daily Almanax: `/almanax` page (next 30 days by week, item or bonus search, copy item name, 7/14/30-day shopping list, FAQ, prerendered in every language) and a lazy panel under the planner's equipment grid with today's offering and the time until midnight Paris time. Worker route `/api/almanax` proxies DofusDude once per language per Paris day (edge cache until the next midnight, R2 backup served as `stale` if DofusDude fails or takes over 5 s, 503 otherwise).
- Short build links: every build gets an immutable 8-character base62 `short_code` (server-generated, outside the update grant, backfilled without moving `public_since`/`updated_at`); `/b/<code>` 302-redirects to `/<lang>/build/<uuid>` (language from the prefix, then Accept-Language), only for public or unlisted builds, via `resolve_build_short_code()` (migration 20261228030000, pgTAP short_links). The build page's Share opens a dialog with the short link, forum BBCode and Reddit/Discord Markdown, each previewed, with build names stripped of URLs and escaped.
- Settings: new "Offers and panels" group (src/lib/noticeSettings.ts, NOTICES + useNoticeOn via useSyncExternalStore, localStorage key dofus-forge-hidden-notices, all on by default, prerender assumes on). Switches gate RecommendedBuild, ResumeDraft (BuilderPage; with it off the recommended offer may show), AlmanaxSlot, LangSuggestion (also keeps langSuggestionStore closed), and EventTeaser. The Forger's account invitation stays always on (owner's decision). SettingsModal is now lazy-loaded on first open in SiteHeader (kept mounted so closing animates), which also takes it off the / budget. Tests: noticeSettings (4), SettingsModal (2), gates in RecommendedBuild and LangSuggestion.
- Almanax added to the desktop header nav (next to Events) and to the header's all-actions palette; it was only in the mobile sheet, the planner panel and the footer. Below 1280 px the header links tighten (padding 10px), and from 861 to 1180 px Almanax, Events and Admin move to the menu sheet (site-nav-extra, menu button shown) so the links never overlap the actions; measured no overlap at 870-1440 px. A client route for /u/<name>/stuff (for vite dev, where the Worker redirect does not run) was tried and dropped: it cost 0.7 kB of route manifest on every page.
- Profile pinned build is now a featured block (src/features/profile/PinnedBuildFeature.tsx, pinnedBuild.css) instead of a lone 420 px BuildCard: equipment preview with its activity on the left (vertically centered), name/meta/tags, main stats, characteristics and resistance % on the right, "Open build", "Open in my workshop" (fetches the full build, then ?b= with &edit for the owner or &fork for a public build, like the build page) and copy-link / unpin as quieter actions. On phones: name, equipment, stats, actions, activity. A PinnedBuildPlaceholder holds its height while fetchPinnedBuild runs (pinnedPending in UserProfilePage), fixing the 0.21-0.23 CLS the full test reported. Card queries (LIST_COLUMNS) now also select dr:snapshot->dr and cardRow passes it on, so card stats count Dracorunes like the build page (they were off for Dracorune builds: e.g. Agility 721 vs 921, Neutral res 31% vs 0%). streamerLinkUrl moved to streamerLink.ts. Tests: profile pinned feature (visitor/owner, placeholder, unpin), card Dracorunes select.
- Database growth: forge_runs logged one row per Forger run forever (the only table growing with use, not content). Migration 20261228040000_forge_run_days_retention.sql adds forge_run_days (one row per UTC day: runs, finished, all_met) kept by an after insert/update-of-finished trigger on forge_runs, backfilled from the whole existing log; a daily pg_cron job (purge-old-activity, 04:23 UTC) deletes forge_runs older than 180 days (admin insights need 90 + previous 90 days) and notifications that are read or older than 30 days. get_community_stats and admin_site_insights read all-time Forger totals from the counters (new forge.all_time_runs / all_time_finished, shown first in the admin Forge panel). Verified locally: 300 logged runs backfilled to 300/150 finished; the purge left 179 rows and the all-time total at 300. pgTAP: forge_run_days (14) + 1 admin insights assertion; 28 files, 655 tests PASS.

## [0.4.67] · 2026-12-27
- Browser language suggestion (M197): on a first visit whose browser language (first supported entry of navigator.languages, matched by prefix, fr-CA -> fr) differs from the URL language and with no language stored before this page load, a small notice in the suggested language offers to switch (`src/ui/LangSuggestion.tsx`, `src/i18n/langSuggestion.ts`). Decided after mount, never redirects, so crawlers, shared links and prerendered hydration keep their language. Accept reuses the language switcher (same page and query, saved like a manual choice); dismiss is remembered in localStorage. Hidden on admin; EventTeaser waits while it is open. i18next writes the language key on every load, so the saved value is read once in `initI18n()` before that: visitors who came before never see it. The suggested language's file is fetched with the app's own backend and added as a resource bundle instead of i18n.loadLanguages, which marks the language as preloaded before the file arrives: under StrictMode the second effect run resolved with nothing loaded and the notice never showed in a real browser.
- Share from the build page (M197): a Share button in the build detail action bar. On touch devices (pointer: coarse) with a native share sheet (navigator.share) it shares the title (build name · class and level), a short text and the build link; cancelling does nothing, other failures fall back to copying. Without it the link is copied with a toast (error toast if the clipboard refuses). The link is the same one the library card copies (current origin, language prefix, build/<id>), so unlisted builds keep working. The copy logic moved to `src/features/share/buildLink.ts`, shared with LibraryParts; shares and copies log the existing share_link event. Computers always copy, even where the browser has a desktop share menu, and private builds show no Share button (nobody else can open their link).
- Real 404 page (M197): unknown paths under a language (/es/xyz) rendered the planner and unprefixed ones (/xyz) silently redirected home through CatchAllRoute. Each language tree now ends with a `*` route to `src/pages/NotFoundPage.tsx` (Reading layout: title, one sentence, links to the planner, Explore and Community, and a button for the command palette; robots noindex, follow); CatchAllRoute.tsx was removed. The Worker already answered 404 for unknown paths. Fixed on the way: /community answered HTTP 404 to crawlers (neither prerendered nor in the Worker's CLIENT_ONLY list); it is now prerendered (STATIC_PAGES, so it joins the sitemap) and listed in CLIENT_ONLY, and a Worker test reads routes.ts and the prerender list so a future page left out of both fails. Route tests (27) cover known paths still resolving and unknown ones reaching NotFound. The actions sit right under the page head without the extra rule and gap other reading pages use. Admin build analytics: the creators search and sort stay on one row on desktop and tablet (the sort select overflowed at 820 px).
- Release notes on Discord point to the site (M197): release.yml no longer links the GitHub release nor posts the developer history from docs/CHANGELOG.md (English, with file and function names). `scripts/discord-release-payload.ts` (plain Node 24, JSON.stringify, no note text in the shell) builds the embed from the English player notes in src/data/changelog.ts (decision of the owner: Discord posts are always in English); title and a closing "Read all the release notes on the site" link open https://dofusforge.com/?changelog=<version>; over 4096 chars it cuts on a line boundary and keeps the link. GitHub releases are still created, just not linked. The home page reads `?changelog=<version>` once after mount, opens What's New scrolled to that version with it highlighted (aria-current; the list expands past the first 12 if needed) and removes the param with replaceState; an unknown version opens the window normally. Tests: payload script (6) and the modal deep link (2). A rerun of the release workflow (run_attempt > 1) posts to Discord again, so a failed Discord step is not skipped once the tag exists.
- Admin build analytics (M197): the admin dashboard shows a Builds section (`src/features/admin/BuildStats.tsx`) from the new `admin_build_stats(page, query, sort)`, guarded by `require_cosmetic_admin()`: totals by visibility, creators, accounts, average per creator, last 7 and 30 days split by visibility, builds per class, builds per UTC day over 30 days, and a creators table (username, display name, counts per visibility, latest build date, quota from build_quota_for) 50 per page, sorted by total, private or recent, with a sanitized username prefix search on the username index. Counts and metadata only: no build id, name, slug or snapshot reaches the admin, for any build; pgTAP plants a marker in a private and an unlisted build and checks no answer contains it. About 170 ms on 5,000 creators and 100,000 builds. Migration `20261227010000_admin_build_stats.sql`, pgTAP `admin_build_stats.test.sql` (26). "Load more" skips creators already listed (a build created between pages can shift a row), and the per-day label has a singular form with the count number-formatted.
- The Forger result card (ResultCard in src/features/optimizer/OptimizerModal.tsx, styles in forge.css) now leads with a goal status line ("Goals met · 3/3" in green with a check, or "1/3 goals met" in red) instead of the small "Meets every minimum" text. The Quality score is a button disclosure (aria-expanded/aria-controls) that reveals a state-specific explanation (missing, exact fit, surplus, no goals; damage mode reuses fg_damage_average_hint) instead of a hover-only title. When every minimum is met and the score rounds to 0 (the engine scores met builds by weighted surplus only, so 0 means each minimum is hit exactly), a "Right on target" tag shows. Load this build gets a heavier fg-load style (44px, full width under 420px) and the account invite button under the masterpiece is demoted to an outline style so loading outranks it. The head wraps at 420px so 320px screens do not overflow. fg_meets_all / fg_meets_some_* are now unused.
- Workshop continuity: the planner now keeps the current build (the same snapshot as `?b=`, plus its linked/fork id) in localStorage (`dofus-forge-draft-v1`, debounced 600 ms, flushed on pagehide; `src/features/share/buildDraft.ts`). A clean visit to the planner (no `?b=`, `?set=`, `?forge=`, `?class=` or `?c=`) shows a dismissible "Resume your last build" notice with the build name or class and level (`ResumeDraft.tsx`); it never loads by itself and never overrides a shared link. A build opened from a shared link is only saved once it is changed. Emptying the planner clears the draft, Undo of that reset saves it again; drafts older than 30 days are ignored. Dismissing discards the draft. A shared ?b= is compared with a baseline (the first save before the player touches anything) rather than byte for byte, since a link opened from a build page or an older link encodes the same build differently; before, opening a community build could overwrite the draft after 600 ms.
- What's New unread dot: `src/features/changelog/changelogSeen.ts` stores the last seen version (`dofus-forge-changelog-seen`) whenever the What's New window opens (including the `?changelog=` deep link); the workshop status strip shows a dot with sr-only text when the app version is newer. First visits record the current version silently, so only later releases show the dot. Catalog load failures now show a Retry button next to "Error loading data" (`dataStore.retry()`), which reloads in the latest requested language without touching the build; the existing load sequence guard drops stale responses after a language change.
- Sign-in and account errors are always translated: new src/features/auth/authErrors.ts maps Supabase auth errors (error.code first, then status 0/429 and message matching) to stable codes (invalid_credentials, email_not_confirmed, user_already_exists, weak_password, same_password, invalid_email, rate_limited, captcha_failed, signup_disabled, provider_disabled, network_error, not_signed_in, auth_failed). authStore returns those codes instead of error.message / 'Not signed in'; useAuthFlow, ConsentGate, ResetPasswordModal and AccountPage render them through authErrorText, which falls back to a generic translated line so raw server text never reaches the UI.
- Quick fixes from the v0.5.0 audit (DF-05, DF-06, DF-08, DF-10): ItemCatalog results hint now interpolates {{forge}} with optimizer_title and shows a touch variant (quickfix_catalog_items_hint_touch) on coarse pointers; ComparePanel's empty state distinguishes 'no class yet' from 'class picked, reference missing' and shows the current build name and level; wide reference tables on /runes and class guides use the new TableScroll wrapper (role=region, aria-label, tabIndex=0 only while overflowing, :focus-visible outline in reading/table.css); footer Discord/X links get a 44x44 px hit area (shell.css, negative block margin keeps the row height).
- Build link previews carry real numbers: when a build's share card renders (src/worker/ogRender.ts renderBuildCard), buildImageData.ts summarizeBuild derives AP, MP, range, HP, main elements (characteristics within 60% of the top one, four = Omni) and the set with most equipped pieces from the same computeStats call, and serveCard stores it as R2 customMetadata on the card object (key buildCardKey, so it follows updated_at). The build page (unlisted/new via rewriteBuildMeta, prerendered public via withBuildSummary, description tags only) reads it with OG_BUCKET.head and formats it with src/worker/buildPreviewText.ts in the page language (translation.json keys growth_build_seo_*, stat_ap/mp/range, elem_*), max 160 chars. Never computed on the page path (5 MB catalog vs 10 ms CPU); a build without a stored card keeps the generic text. Private builds unchanged. PublishModal warms /og/<lang>/<id>.png after publishing a non-private build so the first shared link already has them.
- PublishModal (src/features/publish/PublishModal.tsx): editing your own published build now offers a choice between "Update this build" (updateBuild, default, unchanged behavior) and "Save as a new build" (publishBuild with the form's name, visibility and tags, fork_of null so it is not a self-remix: no build_forked notification to yourself and no remix count). The per-account build quota still applies and shows the existing limit message with the library link; on success the editor links to the new copy. Styles: .publish-save-mode in publish.css.
- Explore keeps your place (ExplorePage.tsx): "Load more" writes ?page=N (pages on screen, capped at 10 when restoring) with replace + preventScrollReset; returning refetches pages 0..N-1 in one fetchPublicBuilds call (pageSize 24*N) and restores the scroll offset saved per search in sessionStorage (src/features/builds/exploreReturn.ts) once cards render, only on POP navigation or when the build page's Explore link sends { exploreReturn: true }. Any filter change drops ?page=. New level-range filter: ?level_min/?level_max (1-200, swapped bounds reordered, 1 and 200 dropped as no-ops), number inputs in the filters dialog, an active chip, counted on the Filters badge; fetchPublicBuilds takes optional minLevel/maxLevel and applies .gte/.lte on builds.level (no migration). BuildDetailPage's two Explore links use the new ExploreReturnLink (last Explore search from sessionStorage, /explore fallback, hydration-safe via useSyncExternalStore). BuildCard (audit DF-20) now leads with the build name as an h2 link (keeps id card-<id> for load-more focus), then author, class and level; the equipment preview link is tabIndex -1 / aria-hidden so each card has one build link for keyboards and screen readers. Tests: ExplorePlace.test.tsx, exploreReturn.test.tsx, BuildCard and api tests.
 Coming back from a build now really restores the scroll: the scroll listener is a layout effect, so it detaches in the commit that leaves Explore instead of saving the router's reset to the top (y=0) over the reader's position. A return reloads at most 5 pages (120 builds), down from 10, since each card carries about 23 images.
- New /streaks guide page (StreaksGuidePage, all 4 language trees, prerendered and in the sitemap, TechArticle + FAQPage JSON-LD): how a UTC day counts, when a streak breaks (no grace/freeze), the build slot table (50 base + 1 per 5 active streak days, no cap, mirrored from build_quota_for in src/features/profile/streakRules.ts with a test that reads the latest SQL definition), the 4 rank frames (7/30/100/365 record days), the 16 exclusive portraits and scenes by record day, and what is kept when a streak breaks. Linked from the footer, the nav sheet, the account streak panel and its rewards window, the public profile streak metric and the owner build quota.
- Admin dashboard: new Insights section (SiteInsights.tsx, insightsApi.ts, insights.css) backed by the admin-only RPC admin_site_insights(p_days 7|30|90) in migration 20261227020000_admin_site_insights.sql (also appended to schema.sql). It reports, against the previous span of the same length: sign-ups, acting players (build created or edited, like, rating, comment, bookmark, follow, Forger run, event claim), builds and new public builds, remixes, likes, ratings and their average, comments, follows, bookmarks, Forger runs and weekly build views; a day-by-day chart with a metric picker; signed-in visitors today, 7 and 30 days (profiles.last_active_date) and active streak bands; a creator funnel (accounts, with a build, with a visible public build, with a visible public build that got feedback from someone else) for every account and for the range's sign-ups; 8 weekly sign-up cohorts with the share that came back in each later week; the 10 most liked and most viewed public builds, the 10 creators with most feedback on public builds; builds by class, level band, game version and gender, accounts by sign-in provider (auth.identities); Forger outcomes (signed-in share, finished, all requirements met, transcendence, median duration, intensity mix); and moderation (open build and comment reports, new, reviewed, median review time, reasons, hidden builds). Not measurable from the database and said so in the UI: page views, signed-out visitors, language, device, country (Google Analytics only); views only cover the 8 weeks build_view_weeks keeps. New created_at indexes on builds, build_snapshots, build_bookmarks, follows, build_reports, comment_reports and a partial index on profiles.last_active_date. The function runs with jit = off. Timing on a synthetic 20k accounts / 60k builds / 150k interactions / 100k Forge runs dataset: about 0.5 s (30 days), 0.7 s (90 days), 0.4 s (7 days); about 0.05 to 0.2 s on 300 accounts / 450 builds. Privacy: aggregates only; names and ids only of public builds not hidden by moderation, public usernames; pgTAP plants an unlisted/private marker and checks it never appears, nor any email.
- Cosmetic catalog as a static file: every build writes `cosmetics-catalog.json` (react-router.config.ts buildEnd, `src/data/cosmeticCatalogFile.ts`) from `cosmetic_catalog_json()`, and the browser reads it once per visit (`fetchPublishedCatalog`, cosmetics/store.ts) instead of calling the RPC on every sign-in, focus and event refresh. Static files use neither the database nor a Worker request. The file is always written (`items: null` without credentials or on a failed read, which sends the browser to the RPC), so it never becomes a 404 that reaches the Worker. An id the file lacks (registered after the deploy) triggers one live read. Signed-out visitors no longer download supabase-js to draw a custom frame. A name edited in the admin reaches players with the next deploy; apply catalog migrations before deploying.
- Explore keeps the builds on screen when a load fails (ExplorePage.tsx): an inline alert with Try again replaces the full-page error, and says whether the list is only out of date or belongs to the previous search (`explore_stale`, `explore_stale_filters`). Load more is hidden meanwhile, since it would append the new search's page to the old list. The full error stays for when there is nothing to show.
- Only public builds earn points (migration 20261227030000_public_builds_only_score.sql): new builds.public_since (stamped by the track_build_public_since trigger when a build enters the public state, cleared when it leaves it, kept on edits, never client-writable) and build_view_weeks.public_views (fed by record_view only while the build is public; views keeps every view for admin analytics). community_week_payload counts likes, ratings, comments, remixes and views only from public_since on, so activity collected while private/unlisted/hidden, or during an earlier public period, never counts; republishing starts a new public period and resets this week's public views. get_public_profile_summary now also excludes moderation-hidden builds. Slots unchanged (private builds still use one; check_build_limit only on insert). Community rules show a 'only public builds earn points' line; the owner's build breakdown on their profile reminds them how many private/unlisted builds earn nothing. pgTAP: public_builds_only_score.test.sql, public_build_transitions.test.sql. Remixes give the original author points only when the remix itself is public and not hidden (board: remix public_since inside the week and after the original's; profile remix_count likewise); admin analytics still count every remix, and the build_forked notification still fires for unlisted or public remixes (notify_build_fork), not private ones.
- Events and inventory are not read again on every return to the tab: focus, online and visibilitychange go through `refreshIfStale` (cosmetics/store.ts), which skips the two RPCs when the last answer is under 5 minutes old (wall clock, so sleep counts). It still reads at once after a failure, on an account change, when the clock went back or when a known event opened or closed since; page loads, claims and the event timers are unchanged. An event published or edited meanwhile can take up to 5 minutes longer to reach an already open tab.
- The Forger on touch screens (src/features/optimizer/pieceGestures.ts): a 450 ms long press vetoes a worn or anvil piece (iOS never fires contextmenu, so vetoing was impossible there), a tap pins it, and the hint reads "Tap: pin · long press: veto" instead of mentioning right click.
- - Builds now record the language they were written in (Spanish, English, French or Portuguese). The publish dialog preselects the site language (stored language on update, site language for new builds and copies); cards and the build page show an ES/EN/FR/PT badge; Explore gets a build language filter (`?build_lang=`) in the Filters dialog, with a removable chip, counted in the Filters badge. Older builds stay without a language and show under Any. The Filters dialog now loads on demand. The publish dialog also shows your build slots (used/limit and left) and blocks Save as a new build when none are left, with links to earn more slots and to My builds. Migration 20261227040000_build_language.sql.
- Publish dialog footer really sticks now (publish.css): the modal body is the scroller, but `.publish-dialog form` also had `overflow-y: auto`, so the sticky `.publish-actions` bound to the form and sat below the fold (y=1030 under an 855 px dialog at 1440x900); the slot line, Cancel and Publish only showed after scrolling. The form is no longer a scroll container. Explore filters dialog: 20 px gap between the level range and the build language select. Explore tests wait up to 5 s for the lazy filters dialog and Load more under full-suite load.

## [0.4.66] · 2026-12-25
- Community podium in Tinta and Mineral. The desktop steps share a location backdrop with the leader in copper; the backdrop is one of the 88 profile banner locations, picked at random per visit (`src/features/community/landscape.ts`, the `--podium-landscape` variable on `.community-stage`) and kept while switching boards. It renders only after the boards load in the browser, so it never mismatches the prerendered page. Phones show the leader above two compact rows. Keyboard navigation and screen readers follow rank order, and a disclosure lists each creator's activity with labels and counts.
- What's New in every language: the in-app notes (src/data/changelog.ts) were humanized for players in English, with no long dashes or code names, and translated to Spanish (voseo), French and Brazilian Portuguese in public/changelog/{es,fr,pt}.json, keyed by version with the same notes in the same order. The modal fetches the file of the current language lazily (cache-busted by app version) and falls back to English per version when the note count or title differs, marking that section lang="en". changelogI18n.test.ts fails if a version is missing or out of line. docs/CHANGELOG.md stays the detailed developer history.
- French locale: magesmithy labels and two guide texts said Forgesort; the game term is Forgemagie, already used in 40 other strings.
- Mount type labels: French had Seemyool and Rhineetle swapped (Volkorne/Muldo); Portuguese used Dragopavo, Seemyool and Mulagua. They now match the game data: Muldo/Volkorne and Dragoperu/Marmula/Vulkórnio.
- Planner reset is undoable: the logo and the Reset build command no longer wipe an unpublished build for good. resetBuildWithUndo (src/features/workshop/resetBuild.ts) keeps the reset build in historyStore.clearForReset, so one undo (Ctrl+Z or the toast's Undo button, shown 8 s) restores it with its linkedBuildId/forkOf; starting a new build drops the backup. Toasts can now carry an action button (toastStore/Toaster). M195.
- Event dates in local time with a countdown: formatEventDates no longer forces UTC and names the visitor's zone (24 dic 2026, 19:00 GMT-5); EventCountdown shows Closes/Opens in X (Intl.RelativeTimeFormat, days from 48 h, then hours, then minutes) from the server clock captured at fetch, highlighted on the last day, in the events page and the claim popup. Christmas 2026 closed at 00:00 UTC, still 19:00 on the 24th in Colombia. M195.
- Event notice for signed-out visitors (EventTeaser): the header gift and the claim popup need an account, so anonymous visitors never learned of limited events. A card (bottom left, above the planner's mobile bar) shows the active event, its countdown and Create account; it loads 2.5 s after the page through one plain REST call to get_cosmetic_events (fetchPublicCosmeticEvents, no supabase-js download), cached 15 min per tab, skips events closed since, remembers a dismissal per event and hides on /events and admin. M195.
- Streak panel says when the streak day changes in local time (streakDay.ts: next UTC midnight shown with the zone name), and the How it works text no longer asks players to think in UTC days. M195.
- Failed loads are no longer shown as missing or empty: build detail, profile (and its build list), collection and the My builds bookmark/collection tabs tell a failed request apart from not found/empty and offer Try again. fetchBuildById uses maybeSingle() and reads a malformed id (22P02) as not found. A comment that fails to post shows an error and keeps the text; opening or restoring a version that fails shows a toast. M195.
- Community page (/community, M196): weekly Creators board (podium 2 · 1 · 3 with open spots, ranks 4-25 below) and Active streaks board, a Players directory (cards with public builds, likes received, current streak and join month; sorted by builds, streak, newest or name, 24 per page with Load more, list_community_profiles) plus player search by username prefix. Points: a view by someone else 1, a comment 2 (once per player and build), a like 3, a remix 5, a rating 1 (whatever its stars), plus 1 per day active this week (max 7) once other points are earned; only other players' actions on public, non-hidden builds count, everyone takes part (admins included), the week starts Monday 00:00 UTC. Zero-cost design: weekly views add to one row per build and week (build_view_weeks, pruned after 8 weeks) inside record_view; pg_cron runs refresh_community_week every 10 min into a single cached row (community_week_cache); get_community_week is read-only (GET), falls back to a live compute if the cache is stale or the week rolled over; the Worker serves /api/community-week from the edge cache for 5 min (local dev falls back to Supabase directly); search_community_profiles walks the username text_pattern_ops index, 10 rows max; new created_at indexes keep the weekly scans on this week's rows. No supabase-js download on the page. Community sits next to Explore in the header, mobile menu, footer and command palette, and Explore and Community link to each other. Migrations 20261225010000_community_week.sql (applied to the hosted project 2026-12-25) and 20261225020000_community_players.sql (a rating is worth 1, whatever its stars; the players directory).
- Event gift popup: after a claim, the success button (now "Choose on my profile", the same label as the event card) goes to `/account?cosmetic=<portrait slug>#appearance`, which opens the Appearance rewards with the received portrait, instead of `/events?view=owned`. The unused `cosmetic_open_collection` key was removed from the 4 locales. DropModal test covers the navigation.
- Players directory ranks: `list_community_profiles` adds each player's public custom ranks (`get_public_custom_ranks`, indexed by user_id, at most 24 per page) and the card shows the first badge under the name, with +N and the other names in its tooltip when there are more. Hidden, expired and revoked ranks, notes and dates never leave the database. Card figures now sit at the bottom, so cards with and without a rank line up. Migration `20261225040000_community_player_ranks.sql`; pgTAP adds 5 checks to `community_week.test.sql` (35).
- Profile stats: `get_public_profile_summary` also returns `view_count` (views of the public builds) and `remix_count` (one per person and public build, own remixes excluded, the community week rule); the profile shows them only once the server returns them. On their own profile the owner sees a Your builds card (`src/features/profile/OwnerBuildBreakdown.tsx`) from the new `get_my_build_breakdown()`: public, unlisted and private counts plus the build quota, authenticated only and always the caller's own account, so a public profile never reveals hidden builds. The metrics grid now takes any number of columns on desktop and two on phones (an odd last cell spans the row). Migration `20261225030000_profile_stats.sql`, pgTAP `profile_stats.test.sql` (14).
- Public profile builds are listed newest first (`created_at`, served by `idx_builds_user_created`) instead of by likes, in the prerender loader and every later page. A Sort menu (shown with 2+ builds) switches to most liked, top rated or most viewed; only the latest request is applied, so a slow page of the previous order never overwrites the new one, and the order resets when moving to another profile.
- Event analytics for admins: each event in /admin/cosmetics has an Analytics view (`src/features/cosmetics/EventReport.tsx`) from the new `admin_cosmetic_event_report(slug, list, page, query)`, admin only (`require_cosmetic_admin`). It shows eligible accounts (everyone created before the event closed, or the selected recipients), claimed, never claimed and the claim rate, what claimers chose per group, claims per UTC day, and two lists, Claimed (newest first, with choices) and Never claimed (by username, with join date), 50 per page with Load more and a username prefix search. Only the latest request is applied. New index `idx_cosmetic_claims_event(event_slug, claimed_at desc)`. Migration `20261225050000_cosmetic_event_report.sql`, pgTAP `cosmetic_event_report.test.sql` (20).
- Top rated weighs the number of ratings: Explore, profiles and set pages sorted by `avg_rating` with ties broken by id, so one 5-star vote tied every 5.0 build in an arbitrary order and beat builds rated 4.9 by dozens of players. The new generated column `builds.rating_score` is a Bayesian average, `(avg_rating × rating_count + 5 × 3) / (rating_count + 5)` (as if every rated build started with 5 ratings of 3 stars), 0 when unrated so those sort last; equal scores fall back to more ratings, then id. One 5 scores 3.33, six votes averaging 4.83 score 4.0, forty of 4.9 score 4.69. The displayed stars still show the real average. Indexes `idx_builds_public_rating_score` and `idx_builds_class_rating_score` replace the three average-only ones (index-only scans, no sort). Migration `20261225060000_build_rating_score.sql`, pgTAP `build_rating_score.test.sql` (10).

## [0.4.65] · 2026-12-23
- Heals added to the Forger now start at a minimum of 50 instead of 75.
- The Forger's final result tries changing two pieces at once: after the last tempering, the three best builds of each engine thread pair their most promising single changes (two pieces of another set, say), which a piece-by-piece polish never reaches when neither change pays off alone. The new build is added next to the one it came from, so the final rune placement keeps the better of the two. On 79 bench orders × 3 seeds, 7 results came out higher (up to +2.1%, on 5 orders) and none lower, for about 20 ms more at the end (60 ms at worst). The search itself is unchanged

## [0.4.64] · 2026-12-22
- The Forger searches a little faster with the same results: its memory of builds it already scored no longer empties all at once when full (it drops only the older half), and the generations' children, which rarely repeat, get a small memory of their own instead of pushing out the polishing's builds. On 79 bench orders the builds and scores came out identical and every order scored fewer builds from scratch (0.5 to 8.3% fewer, 5.5% on average), for about 1 MB more per engine thread

## [0.4.63] · 2026-12-22
- Rebuilt the fourteenth-face male Cra pointing arm and female Enutrof/Ouginak hand gestures after user review. The approved female Huppermage correction is preserved, along with original artwork, exact prompts and all rejected attempts
- Each class guide says what changed for the class in the current patch: every spell whose AP cost, range, casts per turn, critical chance, damage or heals changed since the previous patch, before and after, and the spells added or removed, with a question in its FAQ. In 3.8 no spell changed its numbers since 3.7.14.18; Bellaphone is new. It updates with every game data refresh
- Each class guide now has its gear by level, computed by the Forger: for every element the class has damage spells in, a build at levels 20, 50, 80, 110, 140, 170 and 200 and a PvP one at 200, with its items, the sets they complete and its AP, MP, characteristic and HP. Below 200 they go without exos, transcendence runes or Dracorunes, and each one loads in the planner with its runes and characteristic points. They are forged again when the game data changes
- Each class guide is now a full guide built from the game's own data: how Ankama presents the class (its roles out of 10 and its complexity), which element its damage spells favour at levels 20 to 200 with their best damage per AP, every spell next to its variant with the level each one unlocks, and answers to the usual questions (best element, element while levelling, role, difficulty, variants, set at level 100). It is regenerated with every game patch, and notes signed by a player of the class can be added to it
- Thirty-eight profile portraits add the fourteenth in-game face for 19 classes, male and female: 552 portraits in total. Bellaphone keeps its ten available faces, and New highlights the fourteenth-face collection. Earlier portraits, banners and saved choices are preserved
- Every first image and exact prompt is retained with individual native, enlarged-hand and circular observations for user choice; specific anatomy/fidelity issues remain documented and are edited only on request
- The Forger's final result places runes better: once the search ends, each item of the builds it hands out tries every rune and pro exo it may take, the others kept and points re-decided, and keeps a change only when the build scores more without meeting fewer minimums (on an order no build can fully meet, a higher score that drops a minimum is not better). On 79 bench orders × 3 seeds, 60 of 237 results came out higher (up to +6.7%, most +0.1 to 1%) and none lower, for about 10 ms more at the end. The search itself is unchanged
- When you add a stat to the Forger it now starts with a usual minimum you can change: 4500 HP, 1250 in each characteristic, 300 Wisdom, 6 Range and 6 Summons, 75% Critical, 150 elemental and Critical damage, 40 fixed and 30% resistances, 100 Critical and Pushback resistance, 2000 Initiative, 200 Prospecting, 100 Lock and Dodge, 85 AP/MP Parry and Reduction, 75 Heals, 300 Pushback damage and 5000 Pods. Power and general Damage still start at 0, with a warning: a minimum there usually makes the result worse, and they are better used with Max
- 5 more hats/capes/shields now draw on the animated character (Billreola, Portal de los viajeros, Hoplon mellado, Alas de Elil, Pelta de Elil); 22 others introduced since the last pass stay undrawn rather than show the wrong shape

## [0.4.62] · 2026-12-21
- Sign in with Discord, next to Google on the sign-in form. An account that signed up with it is asked to choose a username the same way a Google account is, and the account page now also shows "Signed in with Discord" when it applies

## [0.4.61] · 2026-12-20
- Corrected missing fingers on the thirteenth-face male Pandawa, female Ouginak, male Forgelance and female Feca portraits, and rebuilt the male Cra compass grip with a natural opposed thumb. Original artwork, rejected attempts and exact edit prompts remain archived
- Thirty-eight profile portraits add the thirteenth in-game face for 19 classes, male and female: 514 portraits in total. Bellaphone keeps its ten available faces, and New highlights the thirteenth-face collection. Earlier portraits, banners and saved choices are preserved
- Every first portrait, exact prompt and individual enlarged/circular review observation is retained for user selection; further edits are made only on request
- The Forger has a Turbo switch, below the intensity: on a computer with a core to spare it adds one more thread that keeps polishing the best builds while the search goes on, for about 90 MB more memory. On 15 hard orders, 80% of searches met every minimum after 3 seconds instead of 66%, and the slowest ones found their first such build in 3.3 s instead of 6.1 s. The search itself is the same with or without it, and the polisher only adds builds that meet as many minimums, so nothing gets worse. It is off by default and unavailable on phones, tablets and computers without a free core

## [0.4.60] · 2026-12-20
- The item sheet shows a Dracorunas section when a piece has one applied: each stat the conversion actually changed, with its old value crossed out next to the new one, right below Forjamagia. A forged stat the conversion left untouched (a flat spell damage % bonus, for example) no longer also repeats itself in Effects as if it were the item's own
- The same Dracorunas section now also shows on the item's hover card: on an equipped slot, on a published build and on the Forger's result pieces

## [0.4.59] · 2026-12-20
- The Forger searches up to about 10% faster and its engine starts about 10% sooner (up to 22% with pro exos), with exactly the same builds: the results shown during the search are only recomputed when a new build enters them, the engine no longer copies every set for each result, and browsers that support it (Chrome, Firefox, Safari 16.4 and later) run a SIMD build of the engine

## [0.4.58] · 2026-12-20
- Pin or veto a piece on the anvil while the Forger is still searching: the search rearranges the build around it right away, starting from the builds it had already found, instead of waiting for the next forge. Several clicks in a row cost one restart, and with Dracorunes the prepared catalog is reused, also when you veto a piece and forge again
- The damage guide is now also a damage calculator guide: a new section shows how to calculate the damage of your spells in the planner, and its button opens the planner directly on Spells and weapon (it opens as soon as you pick a class if you have none yet). The guide's title mentions the formula and the calculator, with the current Dofus patch
- When two pieces give your order the same result, the Forger now keeps the one without maluses on stats you did not ask for: for example the Vulbis Dofus over the Voyager trophy (−30 dodge and lock) or a Prysmaradite with a malus, for the same MP. Your order never scores lower for it

## [0.4.57] · 2026-12-19
- The forge now has a small burning brazier and faint rising heat waves. Tempering stops the hammer, releases a short one-off puff of steam and cools the piece from orange to steel grey while the brazier stays lit. The transition finishes within the quick run and respects reduced motion
- The forge feels more alive: impact sparks now mix small chips and short trails, with extra sparks when a better build is found. Three faint embers rise from the hot piece, which briefly brightens and reflects warm light on the anvil at each strike. All effects respect tempering and reduced motion
- The existing Forger animation now lifts the hammer slowly, accelerates the downward strike and adds a short rebound, with exact contact against the piece. Sparks share its timeline and start at the impact point, so changing heat or finding a better build no longer throws them out of sync. The anvil stays rigid; hammer strikes stop while tempering and all effects respect reduced motion
- Refined the twelfth-face female Steamer, Osamodas, Pandawa, Sacrier and Xelor hand details on request. The revised Osamodas uses a compact feather grip; first originals, rejected variants and exact edit prompts remain archived
- Thirty-eight new profile portraits add the twelfth in-game face for 19 classes, male and female, bringing the gallery to 476. Bellaphone keeps its ten available faces; New highlights the twelfth-face collection. Earlier portraits, banners and saved choices are preserved
- Portrait originals, exact prompts and individual enlarged/circular review observations are retained for your selection. The first twelfth-face female Eniripsa remains selected as requested; further edits are made only when requested
- The Forger has a new score chart beneath the furnace: a solid step line, gain since the first build, goal milestones, and pointer or keyboard exploration. The chart follows elapsed time through plateaus, handles negative scores and adapts to mobile and both themes, using the existing typography without decorative cards, gradients or effects
- The pieces of each Forger result now work like your worn pieces in the order: click one to pin it for the next search, right click to veto it, and click again to undo. A vetoed piece is greyed out with the veto mark
- The Forger is sturdier and starts sooner on phones: every engine thread starts loading while the Dracorunes are prepared instead of after, the time limit counts only the search (no longer the preparation), the page redraws the search four times a second instead of on every report, and a thread that stops (a phone closing it for memory, a failed engine) no longer stops or freezes the whole forge: the others go on and what it found is kept

## [0.4.56] · 2026-12-18
- The Forger starts much sooner: its engine now reserves the memory it needs in one go instead of growing it bit by bit while it reads the item catalog, which could copy that memory over and over. With Dracorunes and pro exos the engine took 9.5 s to build on a PC and now takes 0.5 s; other orders start about a third sooner. The builds found are exactly the same

## [0.4.55] · 2026-12-18
- New Rune weights page in all four languages: the weight of every rune, the 101 limit per line and per item, what still fits after an AP, MP, Range or Summons exo, the three ranks of every transcendence rune, and what each of the six Dracorunes converts (with their official names and icons), with common questions. Linked from the footer, the menu and the home
- Class guides now answer which element to play with real data: the class's damage spells by element and the community builds by element. In Spanish and Portuguese they also give the class's French and English name (Yopuka is the Iop)
- Class guide, set and sets list titles name the current game patch (Dofus 3.8) and follow it automatically. The home title adds "builder" in English and "simulateur de stuff" in French, the names players search for
- The damage, Forger and how-to-use guides show who wrote them, when they last changed and which game data they describe, with a breadcrumb back to the home; search engines get the same details as article data
- Set pages without community builds no longer show an empty builds section (the Try in the planner button stays at the top), and item icons reserve their size while loading
- The text about Dofus Forge at the end of the planner is now folded into a single line that opens on click, and was rewritten: how to make a build, exos, Dracorunes, The Forger, the damage simulator and seven common questions

## [0.4.54] · 2026-12-17
- Adjusted the eleventh male Sacrier V-sign orientation: the back of the hand faces outward and the palm faces his chest, keeping the wrist aligned with the forearm. Previous palm-facing versions and their exact prompts remain archived
- Refined the eleventh-face Enutrof key pinch and both male Steamer hands. The female Forgelance thumb is now hidden behind the cup to match its perspective; all replaced artwork and exact edit prompts are preserved
- Corrected the eleventh-face hands for male Eliotrope, male Ouginak and female Forgelance, the rear hairstyles for female Eliotrope and Steamer, and the male Iop eyes; the unrequested floating Eliotrope prop is removed. Original artwork and exact edit prompts are archived
- Pages no longer fail to start for some visitors and search engine crawlers: a hidden link that Cloudflare adds for unverified bots clashed with the page's own first link and made the site rebuild itself from scratch
- Clearer search results in all four languages: the home, class guides, set pages, the sets list and the guides have new titles and descriptions that fit in Google's snippet, and set pages summarise their three main bonuses
- Class guide headings now read "Feca build Strength" (and the equivalent in each language) instead of running the class and element together
- The planner page keeps a single class picker and equipment grid once it loads, so each section heading appears once; the logo links to the clean home address until you pick a class
- The footer links to the same page in Español, English, Français and Português, so every language version can be reached with a plain link
- Structured data now follows the page language: the home describes the app with its localized description and share image, and every page names itself, its language and the site it belongs to
- Visitors without an account no longer download the sign-in library or check for cosmetic drops on every page: the planner and set pages load lighter. Drop popups and the gift button are for signed-in players; Events still lists every campaign, and claiming asks you to sign in
- Thirty-eight new profile portraits add the eleventh face for 19 classes, male and female, bringing the gallery to 438. Bellaphone keeps its ten available faces; New highlights this batch
- Twenty new location banners bring the landscape gallery to 88, with game-client references, individual compositions, zoom previews and labels in all four languages. Existing portraits, banners and saved choices stay unchanged
- The home now explains what Dofus Forge is under the planner, with its features, links to all 20 class guides, the sets and the guides, and the frequently asked questions (previously only on About). In French it is introduced as a "stuffeur"

## [0.4.53] · 2026-12-17
- The Forger starts much sooner with Dracorunes on: preparing every forged piece is about 4 times faster, runs once instead of once per thread and shows its progress. Forging the same order again skips it

## [0.4.52] · 2026-12-14
- Set and class link previews refresh again after a game data update: the nightly card job stopped on the new class crest folder since 0.4.51
- Choose your main is a permanent event in Events: pick one complete class portrait, banner and frame set, once per account, with no initial popup. All 20 classes have reference-based artwork and bespoke frames, including the lance vessel, cosmic core and draconic spirit for Forgelance, Huppermage and Bellaphone
- The reviewed twenty-class portraits and matching frames now replace the main event artwork. Rogue and Masqueraider banners match their supplied references; previous artwork and exact prompts are archived, and existing class choices stay unchanged
- Preview every portrait, banner and equipped frame before confirming your choice. Admins can configure permanent campaigns, complete reward sets and options on hold; existing seasonal claims and rewards are preserved
- Iop's divine portrait now has the canonical full red face and its two upper eyes, with no second human face underneath. Earlier Iop and Cra variants, exact prompts and individual review observations are preserved
- Forty new profile portraits add the tenth face and hairstyle for all 20 classes, male and female, bringing the gallery to 400. Preview this batch under New; earlier portraits remain available. Bellaphone now has all ten faces for both genders
- The tenth female Steamer portrait has a corrected right hand: both crossed gloves show four long fingers over the opposite arm, with the thumbs behind. Its original artwork and edit prompt are preserved
- Admin rank history now shows each member's exclusive portrait too: members wearing an emblematic reward appeared with just their initial
- Corrected the ninth-face hands for male Sadida, female Ouginak, male Masqueraider and male Feca: missing fingers are restored and the scroll grip no longer looks like six digits. Their faces, poses and framing are preserved
- Forty more profile portraits add the ninth face and hairstyle for all 20 classes, male and female. Eighth and ninth faces share this release and appear under New; previous portraits remain available
- Forty new profile portraits add the eighth face and hairstyle for every class, male and female, with the usual outfit and a distinct Forge ink-and-watercolor composition. Preview them under New; previous portraits stay available
- The Security tab in Your Account now shows "Signed in with Google" next to your sign-in email when that's how you joined, so it's clear which method unlocks your account

## [0.4.51] · 2026-12-13
- The sixth female Bellaphone portrait has a corrected back: a rounded clothing fold looked like an extra chest. The original face, hairstyle and over-the-shoulder pose are preserved
- New Year 2027 brings exclusive Bakara and Percedal portraits, two new scenic banners and a Midnight frame with 2027 engraved on it. Claim one portrait and one banner independently on December 31 and January 1 (UTC), and keep your rewards permanently
- Fourteen new Bellaphone profile portraits: male and female versions of faces 1 through 7, with the usual outfit and the Forge ink-and-watercolor style. Find all of them under New in the profile style gallery
- Bellaphone now has its own animated 3D character model in La Forjadora and the build view, matching every other class, instead of the flat fallback
- Two new poses previewable per class: the battle-entrance transition and the combat stance (en garde), selectable independently alongside idle, walk and run
- Character asset pipeline (looks, gear, animations) can now be resynced with one command after a game patch, and a scheduled task checks for new Dofus client versions automatically
- Fixed a bug where a single class failing to load its 3D model (as Bellaphone briefly did) would silently drop every other class to its flat portrait too, until the page was reloaded
- Each class now shows its own faint crest behind its character in La Forjadora and the build view (crossed arrows for Cra, a dragon for Belíade, and so on)

## [0.4.50] · 2026-12-13
- Sign in or create your account with Google: "Continue with Google" sits at the top of the sign-in window. The first time, you choose the username other players will see; it is never taken from your email. If you already have an account with that email, Google signs you into it and your name stays the same
- The Privacy Policy now says what Google sends when you sign in with Google (your email, name and profile picture; the name and picture are not shown on your profile). Signed-in accounts are asked to accept the updated policy once
- The profile style gallery scrolls as a whole on computers too: on a laptop-sized window the search and filters filled the space and only a thin strip of portraits could scroll

## [0.4.49] · 2026-12-12
- Sharing a public profile link (/u/name) now shows a preview card in Discord, WhatsApp and other apps, like a shared build does: the profile's banner, its portrait in its frame, name, rank, bio, public builds, likes received, followers and best streak. The link's title and description use the profile's name and bio
- La Forjadora picks exos better: the build it hands out tries every allowed combination of AP, MP, Range and Summons exos and keeps the best one, so an exo goes to the minimum that counts most (or the one it completes) instead of always to AP first. It also adds an exo when a piece you wear needs it, such as a weapon that asks for one more MP
- La Forjadora: a pro exo that would pass the 101 limit at its full value now takes the biggest value that fits (+3% where +5% would not) instead of being dropped
- The forge guide explains how La Forjadora works inside (Rust compiled to WebAssembly, how it searches and scores a build, the final polish and the bench it is held to) and how to compare it fairly (same order, same rules, the final stats rather than each tool's score) with 14 other community optimizers, linked with their logos
- The site's text no longer uses long dashes: sentences read as plain sentences in all four languages, and page titles end in "| Dofus Forge"
- Security updates for the site's routing and build tools
- The "Explore builds" button on a profile that doesn't exist is readable again: its text had the same color as the button

## [0.4.48] · 2026-12-11
- On phones, the item search and the sets catalogue scroll as a whole: with the filters open, the search and filters move out of the way so the results get the screen, instead of a thin strip at the bottom
- Build cards in Explore and on profiles show every tag the author picked (up to five), not just the first three
- The sign-in button no longer goes missing when the saved session check never answers: after a few seconds the header shows "Sign in", or your account while its profile finishes loading

## [0.4.47] · 2026-12-11
- On phones, the profile style gallery (portraits, banners and frames) scrolls as a whole: the search and filters move out of the way so the pictures get the screen, and the tabs stay on top. Opening a portrait starts at its top, and going back returns you to where you were
- Creating an account, resetting or changing your password lists what the password needs (length, a lowercase and an uppercase letter, a number and a symbol) and ticks each one off as you type, in your language. Before, a missing symbol only showed up after submitting, as the server's error in English
- Changing or resetting your password tells you under the second field whether both passwords match as you type, instead of only after you submit
- The profile style gallery opens faster, most of all on phones: it shows the first pictures right away and adds the rest as you scroll, or with "Show more"

## [0.4.46] · 2026-12-10
- A build's page, its card in Explore and My builds, the compare view and its share image now apply the build's own Dracorunes. Before, they showed the stats without them (or with the ones open in the planner), so characteristics, elemental damage and resistances could differ from the planner

## [0.4.45] · 2026-12-10
- La Forjadora no longer freezes the page when you light the forge with Dracorunes on: the optimizer's workers now prepare every forgeable piece themselves, and that preparation is also up to ten times faster, with the same results
- La Forjadora can add a Summons exo (+1 Summons on a piece that has none) where it completes a Summons minimum. It is off by default; turn it on next to the AP, MP and Range exos
- La Forjadora: the smith's scale shows its ten heaviest stats and a "Show all" toggle for the rest of a long order
- La Forjadora: right click a piece under "From your gear" to veto it, and again to lift the veto; left click still pins it
- Opening a build from Explore (or any new page) starts at the top of the page, and going back returns to where you were

## [0.4.44] · 2026-12-08
- La Forjadora applies the result's Dracorunes when you load a build, so the planner and its share link include the conversions in the displayed stats. Dracorunes on kept items are preserved.
- The Forge skips Dracorune conversions for items marked incompatible in Dofus 3.8. The planner also clears those conversions when opening older builds and keeps the items and their regular forgemagic.
- La Forjadora: after a forge, visitors without an account see a small "Keep this build" note under the masterpiece. "Create account" loads the result into the planner and opens the access window on sign-up, so the build can be saved to My builds and shared. "Not now" hides it until the browser closes; the Forge itself never asks for an account
- Guides: The Forger's guide has a new Dracorunes (Dofus 3.8) section: what the four elemental runes, Ivory and Ebony change, and how to use them in the planner and in the Forge's search. How to use mentions the new Dracorunes tab, and the Forge option no longer says it turns itself off before the 3.8 launch
- Bellaphone: the spells panel now says what is not simulated yet for the new class (auras, lineages, unlocks, turns and the ultimates' reactive damage) and that healing and shields keep their base values; its spells still show their damage with your stats

## [0.4.43] · 2026-12-08
- Some new Dofus 3.8 items (the Guira Hammer, for one) had a broken icon: DofusDude only has their small 64 px image. The site now falls back to that one when the large icon is missing

## [0.4.42] · 2026-12-08
- Dofus 3.8: the six Dracorunes now show their icons and descriptions in the planner's Dracorunes tab, on the piece's slot and in item cards. They are resources in the game data, not equipment, so they were never downloaded; they now come in with every data update
- La Forjadora: a piece the search converted with a Dracorune now shows on the result card, with its icon, its hover card and the rune on it. Before, it was missing from the card ("Load this build" already applied it correctly)
- Dofus 3.8 passives: the Crimson and Turquoise Dofus stack up to 10 times again (+1% final damage each), as their text says. The new game data had capped them at 1. The new Source Dofus can be switched on in the passives panel (+30% resistances below 50% HP)

## [0.4.41] · 2026-12-05
- La Forjadora: hovering a piece of a forged build now shows its full item card, the same one the planner uses — effects, weapon attack, conditions and the magesmithy the result puts on it (AP/MP/Range exo, transcendence rune or pro exo), or your own runes on a kept slot, plus the chosen legendary bonus on the companion. Before, the icon only showed the item's name
- Game data is up to date again (Dofus 3.7.14.18). The hourly refresh had been failing at the class-allowlist sync since that step was added: the script passed the database URL to `psql` in a way it doesn't read as a connection string, so it tried a local socket instead. It now hands the connection details to `psql` one by one. Pushing the refreshed data to `main` also needed the admin bypass on the review ruleset widened from pull requests only to always
- Production deploys now retry on their own when Cloudflare's asset upload rejects some batches, which is what kept the 3.7.14.18 data from going live: `pnpm run deploy:worker` re-runs `wrangler deploy` up to three times, and each retry uploads only the files still missing

## [0.4.40] · 2026-12-04

- The hourly game-data refresh pipeline's commit step had been silently broken since 2026-10-29, when two branch rulesets were added to `main` with no bypass covering the automated bot identity — every hourly run since then either skipped its push (nothing new to commit) or failed outright. It now pushes with a repo-admin PAT instead of the default bot token, which the rulesets' existing admin-role exemption covers
- `scripts/sync-game-classes.ts` now logs the real underlying error (and any captured `psql` stderr) on failure instead of one generic message, so the next occurrence shows the actual cause instead of being swallowed
- Fixed a false positive in the new unmapped-effects safety net (`scripts/check-unmapped-effects.ts`, shipped in 0.4.39): a weapon's own attack-range effects ("Water steal", "Neutral heals") were flagged as unrecognized stats even though the engine already excludes them correctly from passive stat totals. No stats computation changed — only the audit script's own blind spot
- Community events support scheduled gifts, permanent cosmetic ownership and independent reward choices. Existing streak rewards and profile choices are preserved.
- Christmas 2026: on December 24 UTC, choose one Kerub or Evangelyne portrait and independently one banner, plus a shared holly frame. Kerub has a distinct laughing portrait and snowy outdoor shop scene. Thanks to Mejor Amiguita ~ Isa (isasslita) for the reward-choice idea.
- Choose portraits, banners and frames in a dedicated Appearance tab with independent save and discard. Filter cosmetics by streak or event origin, preview unlocked designs and keep identity edits separate. Event names and artwork metadata come from the translations saved in administration.
- Administration now creates, duplicates, schedules, pauses and archives cosmetic events. Configure reward groups and audiences, preview the claim experience, register published artwork and grant cosmetics directly with a private audit history.
- Find current, upcoming and claimed campaigns in Events. Active unclaimed drops can open from any page; inspect full reward illustrations without changing your choices, then review the selected gifts before claiming.

## [0.4.39] · 2026-12-03
- Ground work for Dofus 3.8's live launch (expected 2026-12-08): the AP/MP/Range/Summons caps, primordial-set mechanics and Dracorunas engine logic now live in the main codebase, gated behind a single version check (`src/data/versionGate.ts`) that stays closed until the game catalog itself reaches 3.8. Fully inert today — verified byte-identical to the previous engine behavior; nothing changes for players until Ankama's own data update flips the gate automatically
- New safety net in the hourly data-refresh pipeline: `scripts/check-unmapped-effects.ts` flags any item/set effect stat the engine doesn't recognize yet, so a future game update shows up as a visible warning instead of being silently miscalculated
- Rust optimizer (La Forjadora): the catalog wire types (`CatalogItem`, `CatalogSet`) now carry the Dofus 3.8 fields (`identity_id`, `forge_runes`, `forge_pro_runes`, `forge_locked`, `stat_caps`, `dofus_id`) alongside the existing ones, all optional and unused by the engine for now
- Rust optimizer (La Forjadora): the Dofus 3.8 hard caps (AP/MP/Range/Summons) and primordial-set mechanics are now fused directly into the single production crate's search and final-result paths (`evaluate_worn`, `to_result`), mirroring the already-validated `src/engine/statCaps.ts`/`primordial.ts` logic. Still fully inert — nothing sends the `stat_caps`/`dofus_id` wire fields until the version gate opens, so every existing test (82 Rust tests, including 5 new ones covering item/set-tier caps and primordial non-stacking with real set/Dofus ids) and the wasm release build are byte-identical to before. Dracorunas-specific equality (`identity_id`) and forging overrides remain beta-only, deferred to a later step
- Rust optimizer (La Forjadora): Dracorunas forging fused into the same crate — a forged item is matched by `identity_id` instead of `ankama_id` everywhere equality mattered (banned items, required-item and ring-slot dedup, set membership, primordial-set ownership checks), so the search automatically treats two forged copies of the same base item as one. A forged item can carry its own fixed rune/pro-exo menu (`forge_runes`, `forge_pro_runes`) or be locked out of forgemagic entirely (`forge_locked`), and a "required" item now reopens to the search when a stronger forged sibling of it exists (`required_identity`), so the optimizer can pick the best forged variant instead of the literal one named. Also fixes a latent correctness gap from the caps fusion above: domination pruning is now skipped whenever any item carries per-item stat caps, since it reasoned only about raw stat totals. Still fully inert — nothing sends `identity_id`/`forge_runes`/`forge_pro_runes`/`forge_locked` until the gate opens — verified with 7 new Rust tests (88 total) plus the full wasm release build
- The magesmithy modal gets a new Dracorunas tab on every forgeable slot (hat, cape, amulet, rings, belt, boots, weapon, shield): pick one of the 6 forging conversions, preview the piece's stats before/after, and apply or remove it. Weapon pieces that can also take the existing elemental transform keep that control available from the same tab. Still fully inert and invisible today — the tab, its store state (`useDracorunes`) and the gated `recompute()`/rune-editing guards in `buildStore.ts` only activate once `versionGate.ts` opens at Dofus 3.8; until then every build behaves exactly as before
- La Forjadora's automatic search can now pick forging conversions on its own: before sending the catalog to the Rust optimizer, every eligible item is expanded with its possible forged variants, and whatever the search returns is mapped back to the real item plus which conversion produced it. Locked slots with a manually-applied conversion (the Dracorunas tab above) stay forced to it; free slots are free to pick whichever variant scores best. Still fully inert — this expansion only runs once the version gate opens, so every forge run behaves exactly as before until then
- Dracorunas UI polish and a real persistence fix: a converted piece now shows a small "applied" badge (with the actual Dracorune's icon) in its equipment-grid tile, its hover card, its click-to-open sheet, the magesmithy modal header and the read-only published-build view — matching the existing forgemagie indicator pattern. Fixed a casing mismatch in real item data (`"Air damage"` vs `"Air Damage"`) that silently dropped elemental-damage lines from Ebony and element conversions on some items. La Forjadora's automatic Dracorune search now has its own on/off checkbox in the optimizer panel. Most importantly: an applied Dracorune now survives saving a build, sharing its link, and undo/redo — previously it was silently dropped on all three, while every other customization (runes, forgemagie name, weapon transform) already persisted correctly through the same paths. Still fully inert until the version gate opens

## [0.4.38] · 2026-12-03
- Builds now show their Dofus creation version under the title and on community and library cards, using the 0.4.0 visual system in all four languages. The detail distinguishes a later save, and publishing shows the game data version that will be used
- New publications retain their original game version through edits and restores with a server-protected field; remixes receive their own origin. Existing builds without a recorded origin are initialized to Dofus 3.7.12.12, the current game catalog version, as requested. The one-time baseline preserves recorded origins, last-save versions, equipment, dates, counters and history. Requires the build_game_origin and backfill_build_game_origin migrations; reads remain compatible until they are applied

## [0.4.37] — 2026-12-03
- A charged spell's notes (Flecha de Expiación and the like) are now collapsed behind a small arrow and broken into one line per charge tier ("Carga 1: …", "Carga 2: …") instead of a single collapsed "up to X" range

## [0.4.36] — 2026-12-02
- Fixed Explore: the build list only ever showed the snapshot baked in at the last deploy, so new builds created since then never appeared until the next release. It now refreshes against live data as soon as the page loads, silently, with no loading flash
- The Forger's damage mode spell list: the Neutral element's icon now shows (it was missing a PNG mapping), each spell's AP cost and critical chance now carry their own icons, and clicking an element under "Marcar" filters the list down to that element's spells with the rest tucked under a "show more" toggle. A spell's extra notes (delayed hits, poison, charged tiers…) are now collapsed behind a small arrow instead of always shown inline

## [0.4.35] — 2026-12-01
- The Forger: new damage mode. Pick the spells you hit with (a Spells tab lists all of your class's, hardest hitting first with your build, and ticks the ones your build plays) and the Forger finds the piece that deals the most with them once every minimum is met. Characteristic points, transcendence runes and the pro exos you allow are chosen for the damage
- Damage mode counts the sure hit of each cast: delayed hits (Persecuting Arrow out of sight), poison, splash on other cells and state-only branches are shown apart, random hits (Topkaj) count their average and charge spells count uncharged. Normal, critical, or both by your real critical chance; each result shows every spell's hits next to your current build
- Spells sheet: delayed hits (Persecuting Arrow, Sword of Judgement, Xelor's Sandglass…) show under their own label and are no longer added to the spell total
- Damage mode travels with shared orders; the stats search runs exactly as before
- The Forger: pet legendary bonuses are now searched like everything else. All 11 bonuses with a stat are listed under Pets/Petsmounts passives; the Forger can put a pet or petsmount in the mount slot itself (none needs to be worn), tries every bonus ticked there on each such build and keeps the best, Kanig and Boowolf % final damage included in damage mode. A build without a pet or petsmount takes no bonus, and with nothing ticked none is tried. This replaces the one-full-forge-per-bonus sweep
- The Forger: characteristic points no goal or spell can use any more (say 1 point left while Agility costs 4) now go to Vitality instead of staying unspent

## [0.4.34] — 2026-11-30
- Updated the website share preview in all four languages with the selected Cra build, real Dofus equipment, The Forger, magesmithy and streak rewards. New image URLs refresh previews when social crawlers revisit the page
- The Forger: pro smithmagic caps for melee/ranged resistance and spell, weapon, melee and ranged damage now offer 1–5%, with 2% selected by default. Custom caps are saved and shared with the order

## [0.4.33] — 2026-11-29
- Equipment changes are easier to follow: icons settle into place when equipped, fade between replacements and fade out when removed. A copper outline and soft tint briefly mark the changed slot while its size and labels stay steady
- Equipment transitions follow the Tinta and Mineral themes on desktop and mobile, respect reduced-motion preferences and handle rapid changes without replaying outdated effects

## [0.4.32] — 2026-11-28
- Fixed the build workshop randomly losing the ability to scroll (most noticeable on the equipment panel) until the page was reloaded. Two separate dialogs (the item picker modal and "La Forjadora") each saved and restored the page's scroll-lock independently; with two dialogs open at once, closing them in certain orders left scrolling permanently disabled. Both now share one scroll-lock counter

## [0.4.31] — 2026-11-27
- Removed empty-banner gradients from the account card and gallery preview, and restored the gallery search field to its normal height when the two side filters are stacked. The existing profile card, copy, buttons and gallery are preserved

## [0.4.30] — 2026-11-27
- Fixed exclusive profile banners not rendering on public profile pages because the banner component rejected registered exclusive artwork URLs

## [0.4.29] — 2026-11-27
- Administrators can select every exclusive portrait and scene immediately, with eligibility enforced by the server and no invented streak record
- Every five active streak days adds one saved-build slot to the base or finite rank allowance; unlimited ranks remain unlimited, and expired streaks never delete existing builds or stop edits
- Account shows the current saved-build allowance, active-streak bonus and days until the next slot; the daily check refreshes the displayed streak immediately, and publishing no longer claims every account is limited to 50 builds
- The server checks actual build rows under a profile lock so bulk requests cannot bypass capacity
- Fixed exclusive portraits sometimes showing as an initial instead of the chosen artwork in the header, account page and public profile, plus on build cards, comments, notifications and follower lists

## [0.4.28] — 2026-11-27
- Expanded the exclusive collection to 16 portrait-and-scene pairs, adding Joris, Atcham, Bakara, Jahash, Otomai, Dathura, Djaul and Jiva with verified animated designs where available
- All four tipsy Bakara alternatives are preserved and unlock at days 90/120/180/240, with normal Bakara at day 45; Otomai also unlocks at day 90, and both next rewards are shown together
- Browse three chronological reward chapters or the five-piece Bakara collection, with keyboard tabs, mobile layouts and all four languages; existing rewards and frame milestones stay unchanged
- Daily login streak: visiting on a new calendar day (UTC) with a session open updates your active streak and permanent best record automatically
- Streaks have a dedicated Account section for the active streak, permanent record and next reward, while public profiles show their record beside builds, likes and comments; the original flame icon is preserved
- Preview every milestone portrait, matching scene and frame in a dedicated rewards window, then open eligible artwork in the existing gallery; choosing, applying and saving remain explicit steps
- Avatar frames use matte metal, engraved SVG details and a forge stamp, with responsive layouts, keyboard navigation and all four languages matching the 0.4.0 design
- The same 7/30/100/365-day milestones unlock an exclusive profile portrait and matching scene (Kerubim Crepin, Julith, Goultard, young Ogrest); the server checks eligibility itself, not just the picker
- A public profile now shows every admin-assigned rank it has, not just one
- Missing a day resets the active streak to zero on purpose, with no streak freeze or recovery, but every frame and exclusive already earned stays unlocked forever
- Closed a server-side gap where your permanent streak record and exclusive-reward eligibility could have been set directly instead of earned; reloading the app no longer repeats the daily check once it has already run that day

## [0.4.27] — 2026-11-27
- Exclusive emblematic-character artwork prepared: Goultard, Kerub Crepin, Julith and small Ogrest, each with a distinct profile portrait and a related panoramic scene in Forge's established ink-and-watercolor style
- The collection records exact prompts, verified client or official Ankama cross-media references, native PNG and web-export hashes, production progress and individual review observations. Every image keeps its first generation for user review; corrections require a specific user request
- Artwork stays separate from the standard 266-avatar and 68-banner gallery. Unlock milestones, server entitlement checks and account integration remain with the rewards implementation; existing artwork, profile selections and catalogs are unchanged

## [0.4.26] — 2026-11-27
- 38 new profile portraits: the seventh in-game face and hairstyle for all 19 classes, male and female, with usual outfits and individual ink-and-watercolor poses. Choose from 266 avatars; 266 of 600 faces are complete, with alternate outfits reserved for later
- Eight new DOFUS 3.7 landscapes: Bworker's Cave, Kimbo's Canopy, Tynril Lab, Temple of the Great Ougaa, Royal Mastogob's Greenhouse, The Obsidemon's Hypogeum, Bethel's Tower and Turtelonia's Sanctuary. Choose from 68 banners, with names in all four languages
- Previous 228 portraits and 60 banners stay unchanged. Seventh-face male Eniripsa hands were corrected on request and the preferred first female Xelor image was restored. New choices keep exact-path validation and need the additive catalog migration before deployment

## [0.4.25] — 2026-11-26
- Profile customization: browse avatars and banners together in one gallery, with a live profile preview, class and face filters, compact all/male/female gender buttons, landscape categories, accent-insensitive search and a latest-additions filter
- Try combinations before committing: inspect full illustrations without selecting them, apply both choices together, or cancel the preview. Your changes publish only when you save the profile. Mobile has a two-column gallery and an expandable preview; keyboard focus and browsing position return after inspecting artwork

- 38 new profile portraits: the sixth in-game face and hairstyle for all 19 classes, male and female, with usual outfits and distinct ink-and-watercolor poses. Choose from 228 avatars; progress tracks 228 of 600 faces complete, with alternate outfits reserved for later
- Eight new DOFUS 3.7 landscapes: Crocuzko, Lord Crow's Library, Lair of the Giant Kralove, Dopple Village, Breeder Village, Dantinea's Palace, Solar's Tower and Cemetery of the Tortured. Choose from 60 banners, with localized names, exact prompts, current-client references and individual crop reviews
- Sixth-face anatomy refinements include the female Pandawa leaf grip and male Ouginak harness grip. Previous 190 portraits and 52 landscapes remain unchanged; new choices retain exact-path database validation and require the additive catalog migration before deployment

## [0.4.24] — 2026-11-26
- 38 new profile portraits: the fifth in-game face and hairstyle for all 19 classes, male and female, with their usual outfit and distinct ink-and-watercolor poses. Choose from 190 avatars; the checklist records 190 of 600 faces complete, with alternate outfits reserved for later
- Eight more DOFUS 3.7 profile landscapes: Harebourg's Castle, Nolifis Island, Sakai Island, Petrified Forest, Kanig Village, Merkator's Aquadome, Dramak's Theatre and Lost Dimension. Choose from 52 banners; exact prompts, current-client references and individual crop reviews are saved
- Portrait refinements: restored the preferred first female Xelor image and corrected the male Pandawa hand, male Ecaflip cup grip and both male Sram hands. The previous 152 portraits and 44 banners keep their files; the new choices use the same exact-path catalog checks

## [0.4.23] — 2026-11-25
- The Forger: smarter characteristic points with an Initiative goal. It used to cover a missing Initiative with the element that was cheapest at that moment (Strength at 1 point while Agility already cost 2), even when the Agility points still to come would cover it anyway, leaving points stranded where they only fed Initiative. Those points now move to where they count, for example to Agility, keeping the Initiative goal met. Lock, Dodge, Prospecting, Pods and AP/MP Reduction and Parry already stopped taking points at their cap

## [0.4.22] — 2026-11-24
- Fix: the companion legendary bonus picker only shows up for a Pet or Petsmount companion now — a Dragoturkey, Seemyool or Rhineetle mount can't go legendary at all and no longer offers it. Any of the 32 bonuses is still open to any eligible companion (a croquette's own name is flavor text, not a restriction to that one species)

## [0.4.21] — 2026-11-24
- The Forger: share an order with friends. "Share order" copies a link (or a short code for chat) that opens The Forger with the same goals, rules, required and banned items and passives; tick "Include my character" and it also carries your level, gear, runes and locked pieces, so they forge exactly what you did. "Import order" takes a pasted link or code, replaces the current order and can be undone. Every shared order goes through the same checks as a saved one

## [0.4.20] — 2026-11-24
- The Forger now lists all 14 Dofus with configurable combat passives, including Crimson, Turquoise, Dofzzbz, Cloudy, Sparkling Silver and both Vulbis cases. Full passive previews include final damage and vulnerability instead of hiding combat-only effects. Loading a result preserves those settings and clears disabled or excluded effects; the search still compares the order stat goals, as explained in all four languages
- The Forger: each Dofus, Prysmaradite, legendary item and pet passive can now be adjusted right inside the forge: open its gear in the passive list and set its stacks, its case (for example the Ochre Dofus counting +20 Dodge instead of +1 AP) or its turn, or switch it off. The adjustment sits on top of "At their best" or "As in the planner", shows as adjusted, can be cleared, and goes to the planner with a loaded build
- The Forger: redesigned passive adjustments with expandable category cards, readable stat labels and aligned icons, explicit Adjust buttons, a dedicated combat-effect editor, custom-setting indicators and individual or bulk resets. Excluded items explain why their controls are disabled; the layout supports mobile, keyboard focus and both themes in all four languages
- Companion legendary bonus: clicking an equipped pet or mount now opens a picker for its 32 possible "Croquette infusée" bonuses (four families, in Spanish/English/French/Portuguese) — the player crafts and feeds the exact one they want, it's not random. Shows right on the companion's own tooltip and item sheet, same spot the game shows it. The numeric ones (AP, MP, Range, Lock, Dodge, melee/ranged/final damage) count in the planner's stats, The Forger and the Gear/In combat switch; the rest (shields, heals, ally buffs) show as text only. A new pet keeps its own bonus — picking a different one clears it, same as its runes. Family icons and the croquette's own art come from the game; names, families and effect values are fetched from the game's own data and verified, and auto-update with the hourly game-data refresh same as item passives. Saved in builds and share links
- Pages that never show a companion (class guides, sets, about) no longer download the companion legendary bonus data

## [0.4.19] — 2026-11-24
- Development tooling: an isolated local beta workshop with separate game data, local test builds, spell and passive snapshots, a catalog change report and an experimental Dracorune laboratory. Includes four languages, undo/redo, JSON import/export and validation; remaining game mechanics are tracked for testing before release
- Local beta testing: The Forger can now search Dracorune conversions, preserve converted items, show the chosen runes and load results with the same totals. Conversion respects prior smithmagic, pinned and banned item identities, set-ring uniqueness and allowed rune families; Ebony stays optional while its edge cases await verification
- Local beta: equipment and active set tiers now enforce AP, MP, Range and Summons caps in build totals, passive previews and Forger scoring; official calculations remain unchanged
- Fixed the "New collection" dialog: the name field's focus ring no longer looks broken, a confusing duplicate of the title was removed, and the dialog box no longer has fields and buttons touching its edges
- Local beta: Bellaphone now has Bellaura scenarios, six lineage ultimates and optional self bonuses. Damage branches respect size, target position, states and poison timing instead of adding exclusive attacks; scenarios survive undo, reload and export
- Separated beta experiments from production sources: the stable Forger, native optimizer, build store and spell panel are restored to their pre-beta implementation. Dracorunes, beta caps and Bellaphone previews now use dedicated local sources and a separate native crate
- 38 new profile portraits: the fourth in-game face and hairstyle for all 19 classes, male and female, with the usual outfit and distinct ink-and-watercolor poses. Choose from 152 avatars; the verified checklist now records 152 of 600 faces complete, with alternate outfits reserved for later
- Eight more Dofus 3.7 profile landscapes: Evil Forest, Cania Lake, Gisgoul, Bwork Village, Zoth Village, Mount Scauldron, Snowbound Village and Castaway Island. The banner catalog now has 44 choices, with exact prompts and current-client references saved and all earlier profile choices retained
- Corrected hands and finger readability in 11 profile portraits, restored the third male Ecaflip hand fur from the game model, and fixed the first male Cra bowstring connection. All 13 edits were reviewed enlarged and in circular profile crops, with exact prompts and review history retained; existing avatar choices and saved profiles are preserved
- Fixed the extra arm-shaped outline behind the first female Sram shoulder and removed its duplicate sleeve cuff, preserving the chosen knife-toss hand gesture, face and outfit. Native PNG, profile image, previews and exact edit history are updated
- Added a Spanish-language video walkthrough of the site to the "How to use" page, covering everything since version 0.4.4
- Hardened two internal spots (the rune engine and the local beta Forger) that CodeQL flagged as writing to an object property named from user/build data, closing a theoretical prototype-pollution path; no change in behavior

## [0.4.18] — 2026-11-23
- 38 new profile portraits: the third in-game face and hairstyle for every class, male and female, with the default outfit and individual poses in the approved ink-and-watercolor style. The avatar gallery now offers 114 portraits; earlier choices and saved pictures are retained
- Eight more profile banners from the Dofus 3.7 client: Amakna Castle, Trool Fair, the Dreggons Sanctuary, Nimaltopia, Akwadala, Feudala, Terrdala and Aerdala. Choose from 36 landscapes; exact prompts, game models, source maps and progress are preserved for future additions

## [0.4.17] — 2026-11-23
- 16 new profile banners based on the installed Dofus 3.7 client: Moon, Wabbits, Otomai, Vulkania, Tainela, Koalaks, Treechnid Forest, Minotoror, Osavora, the Cursed Pyramid and Sarakech Port, Albuera, Ereboria, Kwismas, Fleaster and Dragon Pig. Choose from 28 landscapes in the same ink-and-watercolor style
- Exact prompts, client patch, source maps and image hashes are preserved for future artwork. Existing profile covers and all previous choices are retained

## [0.4.16] — 2026-11-23
- 38 new class portraits: the second in-game face and hairstyle for every class, male and female, with the original outfit, distinct poses and the same ink-and-watercolor finish. Choose between faces 1 and 2 in the avatar gallery
- Portrait production is tracked by class, gender and exact game model: 76 of 600 faces completed. All remaining faces and 38 alternate outfits are mapped, with outfits scheduled after the face collection

## [0.4.15] — 2026-11-23
- Faster first load: the site fonts are now about a third of their previous size (552 KB to 185 KB) and stay cached between visits, along with the logo, share images and interface text

## [0.4.14] — 2026-11-23
- Pages that do not exist (mistyped links, deleted builds and profiles) now answer as not found, so search engines stop treating them as copies of the home page

## [0.4.13] — 2026-11-23
- Build ratings now accept half stars from 0.5 to 5: choose the left or right half of a star, or use the keyboard. Your score is shown precisely and existing votes, averages and vote counts are preserved
- A saved rating refreshes the build average from the server. If saving fails, your previous vote is restored and you can retry

## [0.4.12] — 2026-11-23
- Faster, steadier pages: ads and analytics now load after the page is ready, so the page no longer rebuilds itself and jumps a second after opening on desktop

## [0.4.11] — 2026-11-23
- Profile banners: choose from 12 original Dofus landscapes and divine dimensions in Account, search by place, inspect the full illustration and preview it with your avatar before choosing. Save, discard or remove your banner with the rest of your profile changes
- Public profiles now display the saved banner above the avatar. Click the landscape to see it enlarged; pictures stay unobstructed, with a zoom cursor on hover

## [0.4.10] — 2026-11-22
- New artwork: 12 panoramic ink-and-watercolor banners of Dofus 3.7 locations and divine dimensions, including Enutrosor, Srambad, Ecaflipus and Xelorium, with optimized images and exact prompts saved for future additions
- Public profiles: click a profile picture to view the complete illustration at a larger size; close with Escape, the close button or the backdrop. Pictures and avatar-picker thumbnails use a zoom cursor on hover, with no icons covering the artwork

## [0.4.9] — 2026-11-22
- Fixed: database checks skip the unused test-mail server, avoiding a port conflict before SQL tests start
- Fixed: profile pictures accept only the Forge portrait catalog or the default initial. A database constraint rejects external URLs even through modified requests; applying the migration resets older custom images to initials
- New: 38 original ink-and-watercolor profile portraits, with a distinct male and female pose for every class. Choose a portrait or return to your initial from Account, preview the circular avatar and save it with your profile. The exact prompts and a reusable art template are preserved for future classes
- Account: larger portrait cards, class search and a magnifying glass that opens the full illustration beside its circular profile crop. Inspecting a portrait leaves your selection unchanged; choose "Use this portrait" when ready. Returning to the gallery preserves your search, scroll position and keyboard focus
- Fixed: Escape closes the set window while it is loading as well as after it opens, keeping the item catalogue open until Escape is pressed again

## [0.4.8] — 2026-11-22
- New: a page explaining exactly how damage is calculated in Dofus 3, step by step. The real formula with worked numeric examples (how much a characteristic point is actually worth, how % Spell Damage and resistance apply, critical hits, push damage), linked from the footer and the navigation menu

## [0.4.7] — 2026-11-22
- The Forger: turning on AP or MP now fills in its usual minimum right away (12 AP, 6 MP, capped there); a new order still starts with every goal closed
- The Forger: an AP, MP or Range exo no longer lands on an item that already has that line (a ring with +1 Range taking another +1 Range): two Range weigh 102, past the game's 101 limit, so that forge was impossible. The exo now goes on an item without the line, and a pro exo never pushes a line past 101 either
- The Forger: new "Exos with regular runes (pro)" option for the real pros: it adds a % resistance or % damage exo (weight 30, the most regular runes reach in practice: up to 5% resistance or 2% damage; you choose which lines it may use and can cap each one lower, e.g. 3% resistance) to the items where it pays off most among those with an AP, MP, Range or Summons line (the heavy line forgemasters knock down for the well and raise again, so the item keeps it), on as many items per build as you allow (2 by default). Never on an item with a transcendence rune or an AP/MP/range exo, always within the game's 101 weight limit, and off by default
- The Forger: the Magesmithy section now comes in two blocks, Runes (transcendence runes and pro exos) and AP / MP / Range exos, with every option explained in plain sight. A pro exo loads into the item's normal forgemagie in the planner, since it is made with regular runes, not as a transcendence rune
- Magesmithy window: impossible forges are now greyed out, like an unavailable transcendence rank. A line never goes past 101 weight (a second +1 Range on a ring that already has it would weigh 102), an item carries at most 101 of exo and over weight, and a transcendence rune and regular exos or overs never share an item. The window says how much more fits and why a rune cannot go, and runes already on a piece that the game would not allow are marked in red
- The Forger is faster again with the same results: with transcendence runes it checks 20 to 30% more builds per second on orders with many goals, since the value of each rune is now remembered while they are placed
- The Forger stops sooner when it is done: it now tempers after some seconds without a real gain (15 s Quick, 30 s Standard, 60 s Master, half as long again while a minimum is missing) instead of a fixed minimum time, and an order that cannot meet every minimum no longer runs to the time limit. Measured on 8 orders: the same quality in 29 of 30 runs, in a fraction of the time
- The Forger: new Advanced settings under the intensity: threads, time limit and how many seconds without a gain end the forge. Changing them switches to a Custom intensity
- Still to come for The Forger, measured separately: smarter rune placement, exact characteristic points on the final builds and moves aimed at unmet goals. Remembering builds whatever the order of the Dofus was tried and dropped: it saved only 2 to 3%

## [0.4.6] — 2026-11-21
- Fixed the equipment catalogue (mounts, pets, companions and every other slot with a type filter): once you picked a category like Mulagua, searching by name used to show every category again instead of just that one
- The Forger: new "Artifacts and Dofus" filter: untick Trophies, Prysmaradites or Dofus and it leaves them out of the Dofus slots, no need to ban them one by one. All ticked by default; pinned and kept items still count
- The Forger: new "Use legendary items" box under Items: untick it if you don't own them and no result uses one. On by default; a pinned or kept legendary still counts
- The Forger is faster with exactly the same results: about a third more builds checked per second without runes and 13% more with runes, and polishing is 25% faster (7.5% with runes), so in the same time it explores more. The 12,000-build test suite proves no result changed
- Spanish: Prysmaradites were spelled "Prismadita" as an item type
- The Forger: elemental damage and steal goals now read Neutral, Earth, Fire, Water, Air, the same order as resistances, in the picker and in the results
- Still to come for The Forger: cheaper runes (only if results stay identical); then, measured separately: smarter rune placement, exact characteristic points on the final builds and moves aimed at unmet goals. Remembering builds whatever the order of the Dofus was tried and dropped: it saved only 2 to 3%

## [0.4.5] — 2026-11-21
- Hats, capes and shields: 42 more pieces drawn (803 in total), among them the colourable sets like the Gar, Tic-tac and Labrita capes and the Piezo, Diapa and Locado hats
- Fixed the Count Kontatrás hat and the Mori Arty cape, which showed the wrong look
- Colourable pieces take your character's own colours, exactly like in the game; invisible ones stay invisible
- Mounts: the 54 newest Seemyools (amber, coral, azure, aquamarine and their pairs) and the Armoured Dragoturkey, helmet included, now show up when ridden
- The character's look data now refreshes with every release, so a corrected hat or mount shows right away instead of an old copy kept by the browser
- Build cards in Explore and My builds draw the character exactly like the planner (the Armoured Dragoturkey had its plain harness there)
- The Forger: a full test suite now pins down exactly what it finds today (12,000 builds across 8 different orders and 5 complete forges, checked against the stats engine), so every upcoming speed-up has to prove it changes no result
- The What's New window: a release headline no longer pushes its notes into the narrow date column
- The Forger: the "Full guide" link opened a page that no longer exists; it now opens the Forger guide in your language
- Coming next for The Forger: faster searching with identical results (no memory reserved per build, remembering builds whatever the order of the Dofus, incremental polishing, cheaper runes), each in its own update; after that, measured separately: smarter rune placement, exact characteristic points on the final builds and moves aimed at unmet goals

## [0.4.4] — 2026-11-20
- Fix: the PvP arena (Simulate combat) showed no spells at all until you'd already opened the Spells tool — it never asked for the class's spell data itself, only Spells did. The arena now requests it on its own, same as Spells

## [0.4.3] — 2026-11-20
- Removed the last piece of 0.4.2's tinted decoration: the colored top-border stripe that single-element sets got on their card and hero header (multi-element sets never had it, which is why it looked inconsistent) — every set card now has the same plain border regardless of element, matching class guide pages too

## [0.4.2] — 2026-11-20
- Set cards and set pages now label a set by its dominant characteristic (Strength, Intelligence, Chance, Agility) instead of the element name (Earth, Fire, Water, Air) it was standing in for — same icon, clearer word
- Removed the tinted pill behind that label and the radial glow behind a set page's header: just the plain icon and text, no background fill. Same fix on the active element filter button and on the matching badges in class guides (same tinted pill, same bug)
- The class guide's own element/build badges (class guide page) now say the characteristic too, not the element name
- The workshop header's class tag and both set/class share-card images (what shows up when a link is pasted elsewhere) say the characteristic too
- Hat, cape and shield now show on the character preview in Explore and My Builds, not only on the animated character in the workshop

## [0.4.1] — 2026-11-20
- Your animated character now wears its hat, cape and shield: 761 pieces drawn exactly as in the game, also when riding a mount
- Hair, ears and braids hide under a hat the way the game does it, class by class (Iop hair, Ecaflip ears, Sram and Sacrier hoods…)

## [0.4.0] — 2026-11-19 · REFORGED · The 0.4.0 mega design update
- A brand-new Dofus Forge. Every screen redesigned from scratch: flat, calm and built on the game's own art. Same features, same names you know, a lot more to love
- Dark theme by default, with light still one click away in Settings. No glows, no gradients, no noise: just your build
- Workshop: choose your class from clean tiles, then change class, gender and level right under your animated character
- Equipment slots show your runes at a glance. Click a piece to open its sheet: effects, runes, conditions, and change it, forge it, pin it or remove it
- Keyboard power: C change item, R magesmithy, P pin, Del remove, double click to swap; F The Forger, H spells, S combat, 1–6 your Dofus, / to search
- Stats: characteristics now include Power, a live "points left" counter and a "+" on each one to allocate on the spot; hover any value for its full breakdown
- Items: one clean hover card everywhere, the catalog shows what a pick will replace, and equip toasts show the actual item
- Sets: equip a missing piece straight from Active Sets (it asks before replacing), see only the bonus in force, open any set in its own window
- Prysmaradites follow the game: first Dofus slot only, The Forger included
- The Forger, redesigned: clearer order, live forging, readable results, a proper locked screen, and it closes when you click outside
- Spells and weapon open in their own window, with grades, element filters and damage worked out from your gear
- Simulate a fight against an animated Poutch Ingball, straight from the game: click an attack, watch it take the hit and the damage pop up. One cast never adds up alternative damage lines
- Explore: shareable filters in the URL and new build cards with HP, AP, MP, range, crit and summons, magesmithy included
- Build pages, publishing, your library and collections, profiles, every set page, class guides and help pages: all redesigned
- Sign in, sign up, password reset and your account page: redesigned, with the same accounts and data
- Builds without a name now get a smart one: class, main characteristic, AP/MP/range and level, like "Cra Chance-Agility 11/6/6"
- New sounds: an anvil strike when The Forger finishes, a sparkle on a new set bonus, a tap on every rune
- Flat rank badges on profiles, new link previews when you share, new install screenshots, and dark account emails with the logo
- Analytics with consent mode and an updated privacy policy in all four languages
- Under the hood: 967 old translation keys and about 1,000 lines of retired code removed, 483 tests passing

## [0.3.153] — 2026-11-13
- **Removed (stats)**: the "What's Missing?" panel (gap checklist, community-percentile comparison, and "Next upgrade" suggestions) is gone from the Stats panel — user feedback was that the findings didn't add anything you couldn't already see on screen. May come back in a different shape later

## [0.3.152] — 2026-11-13
- **Fix (stats)**: "Next upgrade" (M163) could recommend trading away AP or MP for a bigger score elsewhere, and could show a stat that got *worse* as the reason for a suggestion (reported live: a weapon suggestion headlined "-1 AP", an amulet swap headlined "-140 Agility"). Now a swap that costs AP or MP is never suggested at all, and the stat shown is always the one that actually improved. Also fixed: scanning each Dofus slot independently could suggest the exact same Dofus for 2-3 different slots at once (impossible to actually equip) — slots now claim their suggested item as they're found, so later slots suggest the next-best distinct one instead

## [0.3.151] — 2026-11-13
- **Feat (stats, M163)**: new "Next upgrade" section inside the "What's Missing?" panel — for each equipped slot (empty or not), it scans the catalog for the level-appropriate item that would raise the build the most if swapped in, everything else about the build held fixed, and names the concrete stat it would change (e.g. "Swap your Belt for Epeni's Belt: +25 Crit Damage"). Scores against the build's real played element (inferred from actual stats, not the class's flavor element) using the same forgemagic weights the set guide pages already rank sets with. Pure client-side computation, click-gated like the community benchmark button — no WASM, no network

## [0.3.150] — 2026-11-13
- **Fix (spells)**: the spell damage total (Σ) could add numbers that are never dealt at the same time. A per-turn poison tick no longer joins the instant-hit sum (e.g. Tyrannical Arrow no longer shows 48-54 for a 28-32 hit plus a separate 20-22/turn poison). Mutually-exclusive outcomes of the same kind — a charge/discharge tier (Devouring Arrow), a dice/card draw (Ecaflip's Topkaj) — no longer get summed as if all of them land at once. The "Spell Discharge" split no longer mislabels an ordinary dual steal/heal spell (Crobak Call) that has no charge mechanic at all. Same fixes applied to the PvP arena's one-hit damage estimate
- **Feat (spells)**: spells whose effects only apply under a specific condition now say so and show each condition as its own labeled group, instead of silently summing them into one wrong number. Beyond the existing "only on a shielded target," this now also covers a target-HP threshold (e.g. Sram's Lethal Attack: "the damage is greater on targets with less than 50% of their HP") and a named combat state (e.g. Masqueraider's Tactic A/B/C/D), resolved generically from the game's own data — any future spell using the same mechanic picks up a real, correctly-labeled group automatically, no per-spell code needed
- **Docs**: added `docs/SPELL_EFFECTS_AUDIT.md`, the audit this release's fixes came from

## [0.3.149] — 2026-11-12
- **Feat (stats)**: new "What's Missing?" gap-analysis row at the top of the Stats panel, collapsed by default so it never pushes the AP/MP/HP badges down. Click to expand the full list, in priority order: empty core equipment slots (Hat, Cape, Amulet, Rings, Belt, Boots, Weapon), empty Dofus slots, AP/MP below the typical breakpoint for your level, any negative resistance (you'd take bonus damage from that element), 0% Crit Chance, and HP that looks low for your level. Says so right away when the build has no obvious gaps
- **Feat (stats)**: added a "Compare with the Community" button inside that same panel — only fires its request on click, never just from expanding the panel. Pulls a sample of public builds of your class within ±10 levels (from Explore) and shows what percentile your HP, AP, MP and Crit Chance land in against real players' builds, not a fixed rule. Says so honestly when there aren't enough similar public builds yet to compare

## [0.3.148] — 2026-11-11
- **Improved (compare)**: the build comparator (⚖ Compare) replaces its plain number table with a radar chart snapshot (HP, AP, MP, Range, Crit Chance, Initiative, each axis normalized against the other build so a lopsided stat is still visible) and a two-sided "tug of war" bar for every other stat — Build A grows left in gold, Build B grows right in blue, from a shared centerline. The equipment diff, share link and build-loading flow are unchanged

## [0.3.147] — 2026-11-09
- **Feat (brand, M161)**: new visual identity, *The Core*: a flat, exact-geometry Dofus split into three forged plates by seams that meet at a molten ◆ core, with one spark leaving the crown. Three flat golds, no gradients, legible at 16 px, with one-colour, black, white and light-theme versions. Wordmark set from the Cinzel 700 outlines with both small-cap o's redrawn as a Dofus. Kit in `docs/brand/dofus-forge/` (`marks.py` geometry + `build.py --apply`): favicons, PWA/maskable, apple-touch, Discord bot, OG cards per language, X/Discord profile art, announcement frame, docs banner, 404 emblem, plus `colors.md` and `typography.md`. The header and the planner now draw the mark inline (`BrandMark`) in the theme's golds, so it follows the light theme and no longer costs an image request. R8 (Molten Dofus) moved to `docs/brand/rounds/r8-forge-egg/`.

## [0.3.146] — 2026-11-09
- **Feat (legal, M157)**: sign-up asks for explicit acceptance of the Terms of Service and the Privacy Policy, **one required checkbox each** (the Terms are a contract; the Privacy Policy checkbox is the prior, express and informed authorization Colombian Law 1581 requires, and GDPR does not allow bundling it into the Terms). Each label links to its document in a new tab, and the button stays disabled until both are ticked. The accepted version and timestamp of each document are stored in the account's auth metadata (`terms_version`, `terms_accepted_at`, `privacy_version`, `privacy_accepted_at`) as the record of consent
- **Feat (legal)**: signed-in accounts that have not accepted the current version of a document (every account created before this release, and everyone after a document's version in `src/features/auth/legal.ts` changes) get a blocking dialog with only the pending checkbox(es): accept and continue, or sign out. It is not shown on the Terms and Privacy pages themselves (any language), so the documents it links to can be read. Signed-out browsing is never blocked
- **Docs (legal)**: Terms of Service (8 → 15 sections) and Privacy Policy (7 → 12 sections) rewritten in all 4 languages after a legal review. The old texts promised things the site did not do (deleting and exporting data from the Account page; that the view hash was erased after an hour; personalized-ad consent without a consent message), did not name the data controller or the governing law, granted no license to host user content, said the code belonged to its author although it is MIT-licensed, and excluded all liability without the consumer-law carve-out. Now they cover: controller (Juan Acosta, Colombia) and contact; data categories; purposes with their legal basis (GDPR, Law 1581, LGPD); processors (Supabase, Cloudflare, Google AdSense and Google Fonts); international transfers; cookies; the disclosures Google requires for AdSense; retention per data type; rights and how to exercise them, with Colombian response times and supervisory authorities; minors; a content license; acceptable use; moderation with a statement of reasons and appeal; Ankama non-affiliation; MIT code licensing; copyright complaints; liability with consumer-law carve-outs; Colombian governing law with the user's mandatory consumer protections preserved. Sections have anchors (`#s6`) and lists render as bullets
- **Database**: new migration `20261109000000_privacy_retention_purge.sql`: an hourly `pg_cron` job deletes view-dedup hashes older than an hour (before, rows of builds nobody opened again were never pruned) and clears the signed-out optimizer visitor hash (md5 of the day and the IP, cheap to reverse) after a day. Apply it once in the Supabase SQL editor

## [0.3.145] — 2026-11-09
- **Fix**: the spell-damage breakdown tooltip (hover over a damage number) could render partly off-screen on short/mobile viewports. It positioned itself against a guessed 240px height instead of its real one, so on a small screen it sometimes opened above or below the visible area. It now measures its actual rendered height and clamps its position within the viewport on both axes (reported by FabryGreen)
- **Fix**: the class/common spell list (narrow screens) split normal spells and variants into two side-by-side columns that squeezed each card. On mobile it's now a single column with spells kept in their natural spell→variant→spell→variant order (easier to compare a spell to its own variant than the old split), and every variant carries a small "Variant" tag so it stays clear which card is which

## [0.3.144] — 2026-11-08
- **Fix**: every share image (`/og/*`: builds, set pages, class guides) answered 500 since 0.3.143. The satori version bumped there for its SVG-escaping advisory loads HarfBuzz in a way Cloudflare Workers cannot run (`TypeError: Cannot read properties of undefined (reading 'href')` from `harfbuzzjs`), while Node — where the tests run — loads it fine. Back to satori 0.30 (the version 0.3.140 had tested in the Worker). The advisory stays open: our SVG is only ever rasterized to PNG by resvg inside the Worker and never served. The Performance smoke check now requests a class and a set share image from the local Worker (`wrangler dev`, same runtime as production) and fails unless both come back as PNG
- **CI**: PR previews are no longer built on every push by Cloudflare; each PR gets a preview job that waits for the owner's approval (`.github/workflows/preview.yml`) and comments a table of deployments by commit. Workers Logs (Observability) are on, within the Free plan's daily quota
- **Perf / infra (M156)**: share images no longer burn the Worker's CPU on every request. A render takes 0.3–1.4 s of CPU (measured: a class card ~1.4 s, a set card ~0.6 s in Node; build cards 100–200 ms in production logs) against the Workers Free plan's 10 ms per request, and the per-location edge cache made every Cloudflare location render each card again: the source of the "CPU limit exceeded" alerts. Now:
  - Rendered cards are kept in a new **private** R2 bucket (`dofus-forge-og`: no public domain, so a build's card is only reachable through the Worker's visibility check). The Worker serves a card from its edge cache, else from the bucket, else renders it once and stores it: each build version is rendered once in total. A bucket error falls back to rendering, as before
  - Every set and class card (4 languages: 19 classes and 521 sets, 2,160 cards) is kept rendered in the bucket by `scripts/og-pregenerate.ts` (`pnpm og:pregenerate`), with the Worker's own rendering code (`src/worker/ogRender.ts`, moved out of `index.ts`); the PNG is byte-identical to the Worker's. **Incremental**: each card's input (texts, numbers, image paths) is hashed with a fingerprint of everything that draws it (templates, fonts, logo, icons, satori/resvg versions), and only cards whose hash changed are rendered and overwritten in place. A game patch that changes ten sets re-renders ten cards (measured: an unchanged run renders 0 cards in under a second; one changed Spanish label re-rendered only the Spanish set cards); a template change re-renders all of them, with no version number to bump. `.github/workflows/og-images.yml` runs it right after each game data update (dispatched by `update-data.yml`), when card code or translations change, and every 6 h as a safety net, in 4 parallel shards with a manifest each
  - Set and class cards have one key per page, overwritten in place, so storage stays at one card per page (~300 MB) and they never expire; build cards are keyed by the build's `updated_at` and expire after 60 days (lifecycle rule on their prefix only)
  - 7 new Worker tests: served from the bucket without rendering, stored after a render, a new build version gets a new card, a bucket failure still renders, a build that is no longer public is never served from the bucket, set/class cards keyed by data version, nothing stored for a set that does not exist
- **Perf**: `/.well-known/traffic-advice` is a static file (Chrome's private prefetch proxy asked for it ~30 times a day, and each request ran the Worker and got the app document); it now allows prefetching the site from Google results. `/.well-known/security.txt` points to the private vulnerability report and the security policy

## [0.3.143] — 2026-11-06
- **Fix (security)**: bumped `satori` (renders the `/og/*` share-card images) past a moderate advisory for improper SVG escaping (GHSA-wx4j-mvgx-mqwp)
- **Perf**: `public/data/*` (item/set/index JSON) now sends a real `Cache-Control` header instead of falling back to the default — fewer revalidations on repeat visits
- **Changed**: per-build version history now keeps the last 3 saves instead of 20 — most builds never looked past their most recent couple of versions, and the full snapshots were adding up against the database's storage limit; older archived versions are pruned automatically on save, same as before, just a shorter window

## [0.3.142] — 2026-11-06
- **SEO**: the home page title and description in every language now name the tool the way players search for it — planner, builder, build/stuff creator or simulator, optimizer and stat calculator (EN “Dofus 3 Build Planner, Builder & Stuff Optimizer”, ES “Planner, Builder y Creador de Builds Dofus 3”, FR “Créateur de Stuff & Build Planner Dofus 3”, PT “Planner, Builder e Criador de Builds Dofus 3”). Before, only “Build Planner” / “Planificador” / “Planificateur” / “Planejador” appeared, so searches like “dofus planner” in Spanish or “dofus stuff” in French did not match the title. Written as readable sentences, not keyword lists (stuffing is penalised). Structured data (WebApplication description and keywords) and the keywords meta carry the same variants (M155)

## [0.3.141] — 2026-11-01
- **Feat (brand)**: new definitive identity, **Molten Dofus** (M152) — a hammered-iron Dofus split by four seams of molten metal, each glowing in its element colour (earth, fire, water, air) and white-hot where it meets the anvil at its heart; a gold rim, ◆ finial and stand, and rising ◆ embers. The tab, header, logo and share card show the egg alone; the iOS, Android and Discord icons put it on a jewel tile that takes the planner's slot treatment. At 16–48 px a simpler cut (thick gold rim, white-hot anvil) keeps it readable in the tab bar. Wordmark in Cinzel small caps, like every title on the site. Seven concepts with full kits are in `docs/brand/dofus-forge/` (C5 applied); the earlier rounds stay in `docs/brand/rounds/`
- **Feat**: header and planner show the new icon next to the name in live text (flat `--gold`, Cinzel capitals, the same as before and as every heading, and it follows the light theme; as an image it had become the largest element painted on the home page and held its LCP back); favicon (SVG, ICO 16/32/48, PNG 48/192/512), apple-touch icon, PWA icons (separate maskable icon), Discord bot icon, social preview (1200×630) and the redirect page's emblem (`404.html`) use the new mark; theme colour matches the page background (`#0a0d13`)
- **Feat**: one set of equipment slot icons (hat, cape, amulet, ring, weapon, shield, belt, boots, mount, sidekick) drawn in the brand's faceted style — two-tone flat silhouettes in `currentColor` with a lit side, ◆ where it fits — in `src/ui/slotIcons.ts` + `SlotIcon`. They replace the planner's hand-drawn SVGs and the emojis the build page, build preview, Compare, item catalog, set window and equip toasts used; the Dofus slots keep the game's Dofus icon. Review board in `docs/brand/slot-icons/` (`board.mjs` renders the shipped shapes)
- **Brand kit**: `docs/brand/dofus-forge/build.py` builds every concept (mark, app icon, favicons 16–1024, ICO, apple-touch, Discord, maskable, lockup, wordmark, OG) and `--apply <id>` copies one onto the site. Paths live in `src/data/brand.ts`, so the logo can be swapped without touching components
- **SEO**: one share card per language (`/brand/og-preview-{en,es,fr,pt}.jpg`) — every page without its own image (home, sets, classes, guides…) uses the card in its language. The card says what the site is (headline and one-line promise), proves it with real numbers read from the game data (4,095 items · 521 sets · 19 classes · 4 languages, game version) and carries the emblem; the build card stays on each build's own preview. The Organization logo in structured data is the 512 px icon
- **Feat (SEO)**: every set page and class guide gets its own share card, rendered on demand by the Worker (`/og/<lang>/set/<slug>.png`, `/og/<lang>/class/<id>.png`) and cached per game-data version: a set card shows the set's name, level, pieces, elements, item icons and full-set stats; a class card shows the class portrait, its build-by-element title and the guide's sections — in the page's language
- **Feat**: build previews (`/og/…/<id>.png`) and the exported build image carry the new logo next to the wordmark
- **SEO**: share images declare their type, size (1200×630) and alt text (`og:image:type/width/height/alt`, `twitter:image:alt`), so platforms can lay out a preview on the first share
- **PWA**: the installed app gets shortcuts (planner, The Forger, sets, Explore), install-dialog screenshots, categories and a fuller description
- **Brand**: X avatar/banner and Discord server icon/banner in `docs/brand/dofus-forge/concepts/c5-molten-forged/social/`, plus a post-deploy checklist in `docs/brand/dofus-forge/README.md`
- **Feat**: the site footer gets a copyright line — `© 2026 Dofus Forge` (the range grows on its own each new year), the founding date (August 4, 2026, the first commit, formatted in the page's language) and how many days the site has been online. The day count and the current year are computed after hydration, so the prerendered HTML and the client never disagree

## [0.3.140] — 2026-10-31
- **Perf**: the planner (home page) painted a "Loading data…" placeholder first and showed its real content only ~2.3 s after navigation started. React 19 writes any Suspense boundary larger than 12.8 kB as its fallback and swaps the real markup in later from a hidden copy, on a throttled timer; the planner is over that size. Prerendered pages are written whole, so every boundary now goes in place (`progressiveChunkSize` in `entry.server.tsx`). Measured in Chrome with real throttling (slow 4G, 4× CPU): first paint was the placeholder at 1.74 s and the content at 2.30 s, now the content paints first, at 0.96 s. The k6 smoke test (CI) fails if a public page ships a deferred boundary again (M150)
- **Fix (SEO)**: every page except the home page had two canonical URLs, two descriptions and two hreflang sets once it loaded — the second set pointing at the home page. React 19 does not hydrate `<title>`/`<meta>`/`<link>` in place: it reuses an existing tag only when its attributes match and otherwise adds a new one, and the browser rendered the language defaults instead of the page's own tags. It now renders the tags the prerendered `<head>` already has (`readSeoTags`). Lighthouse SEO 92 → 100 on every route checked
- **Fix (accessibility)**: footer links are 24 px tall (WCAG 2.2 target size; they were 16 px with 4 px between rows), and element chips on class and set pages reach 4.5:1 contrast (fire and water were 4.39 and 4.47). Lighthouse accessibility 92–96 → 100 on every route checked
- **Perf (CLS)**: Explore's tag filters and catalog chip are in the prerendered HTML instead of appearing after load and pushing the builds down (layout shift on a throttled phone 0.110 → 0.001); a `?tag=` link selects its tag right after hydration. Body text falls back to Arial resized to Inter's metrics, so lines no longer rewrap when the web font arrives
- **Perf (LCP)**: page entrances (about, guides, sets, class guides, profiles, planner columns) slide in without starting invisible: the text was in the HTML but held at opacity 0 until the animation ran. Largest paint on a throttled phone: how-to-use 1.88 s → 0.92 s (now equal to the first paint). Reduced-motion users still get no animation
- **Perf (caching)**: files under `/assets/` (content-hashed by Vite) are cached for a year as immutable; they were revalidated on every visit (`max-age=0`), ~40 requests per repeat page load. HTML, game data and icons keep revalidating
- **Best practices**: the Content-Security-Policy (report-only) allows Cloudflare Web Analytics and AdSense's ad-quality frame, which logged a console error on every page
- **Tests**: end-to-end tests wait for hydration (`html[data-hydrated]`) before clicking: a click on a prerendered button before React attached was lost and made the optimizer test flaky under load
- **Perf**: the About page no longer downloads the whole item catalog (~1.1 MB compressed in Spanish: English and Spanish equipment, sets and index) just to show class names; they come from the ~3 kB table bundled with the app
- **Security / deps**: Vite 6.4.3 → 6.4.5 and Vitest 3 → 4.1 (dev server and test-runner advisories, including tinypool's critical ones); same-major overrides for `postcss-selector-parser`, `source-map-js`, `zod` and `fflate`. `pnpm audit`: 16 → 2 findings. Left: satori's SVG-escaping advisory — the fixed versions (≥0.33.5) load HarfBuzz in a way Cloudflare Workers cannot run (preview images returned 500), and our SVG is only ever rasterized to PNG, never served — and a minimatch DoS in ESLint's own dependency chain (lint only)
- **CI**: a page-weight budget (JS/CSS each key page loads up front, brotli) in PR Checks, and Lighthouse 13.6 budgets in the Performance smoke (LCP ≤ 2.5 s, CLS ≤ 0.1, accessibility/SEO ≥ 95, and the audits fixed here), best of two runs per page. Documented in `docs/PERFORMANCE_TESTING.md`

## [0.3.139] — 2026-10-31
- **Feat (SEO)**: a page for every Dofus 3 set (M149) — `/sets/<slug>` for the 521 sets that have items, in all 4 languages, prerendered and in the sitemap. Each page has the set's level, pieces and elements, an intro written from its data, the full-set stats (every item at max roll plus the full bonus), the bonus for every number of pieces, every item with its stats, conditions, spell modifiers and description, the community builds that wear it, the six closest sets in level for the same elements, and a "Try it in the planner" button. Titles and descriptions are per set and per language ("Set de jalató (Nv. 20) — Bonus, items y stats | Dofus 3"), with `BreadcrumbList` and `ItemList` structured data. Slugs come from the English name, so a set keeps one path in every language; same-named sets get their id appended
- **Feat**: `/sets` index with every set grouped by level bracket (200, 151–199, 101–150, 51–100, 1–50), searchable by name (accents ignored) and filterable by element and level. The whole list is in the HTML, which is how crawlers reach each set page; brackets below the fold skip layout until scrolled to (`content-visibility`). Linked from the header, footer, planner menu and command palette; the planner's set window links to the set's page (new tab); item types are translated on set pages (new `item_type_` keys for armor)
- **Feat (SEO)**: class guides become build guides. Each one now has **builds by element** — for Strength, Intelligence, Chance and Agility, the three strongest sets at every level bracket, ranked by their full-set stats for that element (AP, MP, Range, Power, damage and the element's characteristic, weighted like forgemagic runes, and scaled by the element's share of the set's elemental stats so element-focused sets lead instead of the same omni sets topping all four lists), the class's main element first — the **class sets** (sets whose items modify that class's spells, found from the spell ids in their effects, so every guide has content of its own), the class's **community builds** tagged with the elements their gear plays, an in-page menu and breadcrumbs. New titles target what people search ("Guía de build Ocra Dofus 3 — Mejores sets por elemento y hechizos")
- **Feat**: `?set=<id>` in the planner equips that whole set once the catalog has loaded (the set pages' button), then drops the parameter so a reload never re-equips it
- **SEO**: a set or class URL that does not exist now answers 404 instead of a 200 page (all of them are prerendered, so a miss is a real miss); set pages carry `lastmod` from the game data date in the sitemap
- **Perf**: set and class pages render from their own build-time data (~3 kB for a set) and never load the ~5 MB item catalog; set cards use shared CSS classes instead of inline styles. Build output: 7,164 files, 36% of the Workers Free limit of 20,000
- **Engine**: `itemStatEffects()` (an item's effects minus a weapon's attack lines) is shared by the stats engine and the set totals, so both count gear the same way. 19 new tests (slugs on the real data, set totals, tiers, elements and their ranking, class detection, both pages and their wiring, the Worker 404)

## [0.3.138] — 2026-10-30
- **Fix (SEO / AdSense)**: search engines and the AdSense crawler were getting empty pages. The prerender step that bakes each page's real content into its HTML (0.3.119) needs a headless browser, Cloudflare's build container has none, and the step skipped silently, so production served only `<div id="root"></div>` (4 words of body text per page) — the "low-value content" AdSense rejected. Fixed by M148: React itself renders every page to HTML at build time, with no browser involved
- **Feat**: spell guide pages for all 19 classes (`/classes/:id`, previously only the Cra pilot) in all 4 languages — every spell with AP cost, range and damage at max level, prerendered, in the sitemap and linked from the About page's class list
- **Deps**: React Router 6.30 → 7.18.4 (`react-router-dom` replaced by `react-router`, the v7 package), first step of M148 — moving the site to React Router's framework mode so every page is rendered to real HTML at build time or on the Worker, without a headless browser. Library mode for now, no behavior change; the router is split into its own cached chunk (also keeps the entry under Vite's 500 kB warning)
- **Deps**: React 18.3 → 19.3.1 (M148). In framework mode React hydrates the whole document, and React 18 fails hydration whenever something else adds nodes to `<head>`/`<body>` first — the AdSense script and many browser extensions do — then re-renders the page from scratch. React 19 treats `html`/`head`/`body` as singletons and leaves foreign nodes alone. Type fixes for React 19 (refs may be null, `useRef` takes an initial value, `JSX` imported from React); React and React DOM get their own cached chunk
- **Feat (SEO / performance)**: the site now runs on React Router's framework mode (M148). Every indexable page — home, explore, about, how-to-use, the Forger guide, shortcuts, privacy, terms, my-builds/account (noindex) and the 19 class guides, under `/`, `/en`, `/es`, `/fr` and `/pt`: 145 pages — is rendered to real HTML by React at build time, in Node, with no browser involved, each with its own title, description, canonical, hreflang, Open Graph and robots tags. The browser then hydrates that HTML instead of throwing it away and re-rendering. Class guides get their spells from a build-time loader (only the playable spells at max grade, not the full ~33 kB files). Pages without their own HTML (builds, profiles, collections, admin) are served `__spa-fallback.html` by the Worker. Measured locally against the previous version (Chromium snapshots), on a throttled mobile profile (slow 4G, 4× CPU): first contentful paint 3.1–3.4 s → 0.7–1.1 s, largest contentful paint 3.6–4.7 s → 0.8–1.9 s, interactive 3.7–4.6 s → 3.1–4.5 s, and the class guide's layout shift 0.27 → 0.001; costs +23 kB of JavaScript (brotli) for the router's framework runtime
- **Fix**: settings read from browser storage (theme, sound, cursor, particles, character mode, sidebar side) no longer throw where storage is unavailable; the sidebar side, particles, cursor and `?forge=1` are applied right after the page hydrates, since the prerendered HTML cannot know them
- **Dev**: `pnpm dev`/`pnpm build` run React Router (`react-router dev`/`build`); `pnpm preview` and the end-to-end tests serve the build through the production Worker (`wrangler dev`, now a pinned dev dependency) instead of `vite preview`, which cannot map `/es/about` to its prerendered file; the old `/dofus-forge/` base path (GitHub Pages) is gone
- **Feat (SEO)**: community builds, their authors' profiles and Explore are prerendered with real data from Supabase at build time (M148 stage 3): each public build page has its name, class, level, author, description, tags, comments, stats, set bonuses and equipment in the HTML, so it shows in ~1 s instead of waiting for the ~5 MB item catalog (largest paint on a slow phone 22 s → 1 s); the loader ships only the build's equipped items and their sets, localized exactly as the browser does it (shared `localizeEquipment`/`localizeSets`/`localizeSpells`). Explore lists the community builds and stats in its HTML (107 → 460 words); profiles list their public builds and collections. All of it is static, chosen for the Workers Free plan (10 ms CPU per request): nothing renders per visit. Builds published after a deploy still work as before (loaded in the browser) until the next deploy
- **Privacy**: a build or profile that turned private or was deleted after a deploy is never served from its prerendered file — `/build/*` and `/u/*` run the Worker first (`run_worker_first`), which checks visibility live (same 60 s edge cache as the preview images) and otherwise serves the app document; a failed lookup counts as not public. The `.data` files are gated the same way. 8 new Worker tests
- **SEO**: `sitemap.xml` is generated by the build from the same page list it prerenders (static pages, public builds with `lastmod`, profiles; hreflang alternates), instead of a hand-maintained file; build previews' image URL carries `?v=<updated_at>` in the prerendered page too; the fallback document for a not-yet-prerendered build gets its `<html lang>` set
- **Security**: build ids, usernames and dates read from Supabase at build time are validated before they become file paths or sitemap entries (UUIDs only, usernames under the app's own `[a-z0-9_-]{3,30}` rule, dates re-serialized), and every sitemap value is XML-escaped (CodeQL: network data written to file)
- **Fix**: class names are localized from the first render (the ~3 kB name table ships with the app instead of waiting for game data), dates on prerendered pages use UTC until hydration and the visitor's time zone right after (no hydration mismatch), and Explore/My Builds cards keep their equipment row's height while icons load (layout shift 0.11 → 0.03)

## [0.3.137] — 2026-10-29
- **Feat**: La Forjadora can now count the combat passives of Dofus, Prysmaradites and legendary items (M114). New **Combat passives** block in the order: a "Count item passives" checkbox (off by default, so existing orders forge exactly as before) and two modes — **At their best** (full stacks, first case or turn 1; shared stacks such as Jahash Jurgen's resistances spread evenly over the elements) or **As in the planner** (the planner's Combat passives settings; passives you never set count nothing). Forged pieces say "with passives" in their header, items whose passive counted carry a ⚔ badge, and loading a piece forged at their best sets those same passives in the planner so the "In combat" view shows the numbers the Forge promised. Final damage and target vulnerability are damage multipliers, not order stats, so they never change which piece wins
- **Engine**: passives cost nothing per evaluated build. The page resolves every passive item's total bonus once per forge (`forgePassives.ts`, from the same game-generated data and layouts as the planner panel) and sends it as plain effects (`passiveEffects`); `Forge::new` adds each one to its item's stat vector after the transcendence runes are sized (a passive is not an item line, so it never changes the rune rank) and the exact recomputation (`to_result` → `compute_stats`) reports it with the item's own effects, so `verify()` keeps agreeing. Generic damage feeds every element and % resistances keep their 50% cap, as in the planner. 3 new Rust tests (a passive deciding the build with the report including it, unchanged rune rank, damage/resistance rules) + 13 UI tests (best-case state valid and spread, effects equal the planner totals, planner/off modes, wire, saved mode, merge into the planner on load, result badges). The guide's FAQ now explains the option
- **Feat**: passives in La Forjadora now come in sections — **Dofus passives**, **Prysmaradite passives** and **Legendary item passives**. Each section has a checkbox (switch it all off or on, with an "x/y counted" count and a mixed state when only some count) and a ⚙ that opens its items: icon, name, the bonus each one adds under the chosen mode ("not set" in planner mode when the planner never set it) and its own checkbox. So passives that make no sense for how you play — say +AP per enemy finished off — can be left out while every other passive still counts. Left-out items are remembered with the order (`passiveExcluded`, sanitized on load: only known passive items) and are skipped before the forge starts (`forgePassiveEffects(state, excluded)`), so the engine is unchanged and the search costs the same; a loaded piece only carries the passives that actually counted into the planner. Only items whose passive can move an order stat are listed (final-damage-only ones such as Turquoise are not). Pets and petsmounts carry no combat passive in the game data yet, so they will get their section when they do. 8 new UI tests; the guide FAQ explains the sections

## [0.3.136] — 2026-10-28
- **Feat**: new `/shortcuts` page (linked from the footer, header menu, planner menu and command palette, in all 4 languages) listing every control — dragging rings/Dofus to swap them, right-click to pin an item for La Forjadora, Ctrl+Z/Y undo-redo, Ctrl+K command palette, and the mobile-friendly equivalents (tap to open a slot's catalog, the Pin button inside La Forjadora instead of right-click; drag-and-drop swap is called out as desktop-only for now)

## [0.3.135] — 2026-10-27
- **Security**: link-preview images are rendered once per build version (an arbitrary query string no longer forces a new render), non-GET requests are refused, and an image stops being served as soon as its build turns private, is hidden by a moderator or is deleted
- **Security**: the item-icon fallback only serves real PNG/JPEG/WebP images from the third-party API, never HTML or SVG
- **Security**: every page and Worker response now sends HSTS, Permissions-Policy and a Content-Security-Policy in report-only mode, alongside the existing headers
- **Security (database, run migration 20261027000000_security_audit_fixes.sql)**: new comments, builds and reports can no longer set likes, dates or review fields; revoking a rank assignment that was closed ahead of time now works and errors when nothing matched; anonymous build views and Forge runs are deduplicated per visitor IP; avatar uploads are limited to PNG/JPEG/WebP up to 2 MB on the server
- **Security**: the hourly game-data update validates the game version before using it in download URLs, extracts only plain files from downloaded archives, and keeps the write token out of the steps that process third-party data; wrangler is pinned
- **Docs**: new docs/security/ with the access-control matrix, Cloudflare hardening checklist, budget alerts runbook, testing authorization template and incident response; Dependabot and an opt-in daily Workers usage watch
- **Accessibility**: dialogs move focus in, trap Tab, close on Escape and return focus; every form field has a label and errors are announced; icon-only buttons are named in all 4 languages; skip link, labelled navs and <html lang> following the language; reduced-motion respected by the animated character; contrast fixes in the dark and light themes; an automated axe check of the public pages and builder dialogs now runs with the end-to-end tests
- **Deps**: react-router-dom 6.30.6 (open-redirect advisory fix)

## [0.3.134] — 2026-10-25
- **Polish**: special spell effects on item cards and tooltips now keep the selected language and appear in compact, readable rows with matching stat icons

## [0.3.133] — 2026-10-30
- **Fix**: item-specific spell effects were hidden from equipment cards, tooltips and spell calculations. Their localized game descriptions are now visible throughout the planner and set details, while equipped effects update matching spells' supported AP, range, critical, damage and cast-per-turn values. Regression tests cover the Prince of Thieves Set and spell-effect references across all 19 class catalogs. Thanks to josegf for reporting this issue

## [0.3.132] — 2026-10-25
- **Feat**: right-clicking an equipped item in the planner toggles its La Forjadora pin without opening the browser context menu
- **Tests**: confirmed in the planner and optimizer engine that six pinned or locked Dofus still allow the other equipment slots to be forged

## [0.3.131] — 2026-10-24
- **Fix**: the rune/forgemagic window now opens at the top of the screen instead of being vertically centered inside the equipment section, and its rune list scrolls within the window

## [0.3.130] — 2026-10-24
- **Polish**: the item catalog's effect filter now uses La Forjadora's own groups and order instead of its own buckets: **Main effects** (Core: AP, MP, Range, Summons, % Critical and the cap raisers; Characteristics: Vitality … Agility and **Power**, which used to sit under Damage), **Damage** (Flat / Percent / Elemental steal), **Resistances** (Flat / Percent) and **Combat** (initiative, heals, lock, dodge, AP/MP reduction and parry, MP steal, prospecting, pods). Within each section stats follow the Forge's order rather than alphabetical. The layout is built from `STAT_GROUPS` in `statList.ts` (`src/ui/statFilterLayout.ts`), so moving a stat in the Forge moves it in the filter too; stats are matched by translation key, so the catalog's spelling variants land in the same row. Tests: every known item stat has a place (nothing falls into Other), the order matches the Forge, Power is a main effect, and the dropdown renders the groups in that order. Unused `stat_group_damage_pct` / `stat_group_resistance_pct` / `stat_group_secondary` keys removed from the 4 locales

## [0.3.129] — 2026-10-24
- **Feat**: new special page, **The Forger guide** (`/forge-guide`, in all 4 languages), that explains the optimizer end to end: a 5-step first forge; the order (minimum, purity ⚖ with its 5 presets, soft/strict caps, Power and automatic points) with a worked example; the four intensities with their times; pinned and banned items (where each one goes, rings/Dofus/Prysmaradite rules, why pinning makes it faster, three ways to pin) with an example; kept slots vs pins; forgemagic, scrolls and max level; the forging screen (heat, bellows, temper now, put out); reading the results (masterpiece, quality, surplus, reforge vs from scratch, pin/ban from a result, loading) and an FAQ. Linked from the footer of every page, from How to Use and from the order screen ("Full guide", opens in a new tab so the order isn't lost); its "Open The Forger" buttons land on the planner with the forge already open (`?forge=1`, removed from the URL right away). Own SEO title/description, prerendered body, sitemap entries and hreflang in every language; guarded by tests (every text exists in the 4 locales, one heading and anchor per section, links/sitemap/prerender wired) and the e2e public routes
- **Fix**: three of the new Items strings (hint and the planner pin) called the tool "La Forjadora" in English, French and Portuguese, where it is The Forger / La Forgeuse / A Forjadora

## [0.3.128] — 2026-10-24
- **Feat**: La Forjadora can now be told which items every build must wear (📌 pinned) and which it must never pick (⛔ banned), several of each. A new **Items** section in the order screen has a search box (item or set name, accent-insensitive, every word must match; whole-word matches first, then by level; ↑/↓ + Enter pins), a one-tap row with the planner's current gear, and the two lists: each pinned item says which slot it will take (rings and Dofus share their slots; a Prysmaradite takes the first Dofus slot) or why it can't (no free slot left, a second Prysmaradite, missing from this game version), plus a warning when it is above the character's level. Pins also live in the planner (a 📌 on each equipped slot, gold while pinned) and on forged results (📌 on hover pins an item for the next forge, ⛔ bans it; pinned items show a gold badge and can't be banned). An item is either pinned or banned, never both; picks persist per browser, and bans saved by earlier versions are moved over
- **Engine**: pinned items are not a filter on the results but a constraint of the search itself: `place_required` (Rust) fixes each one in a free slot it fits before the search starts, so the genetic search, the set alloys and the tempering only explore the other slots — a smaller search space, not a bigger one. Unlike a locked slot (which keeps the planner's runes), a pinned item still gets the Forge's transcendence/exo runes. Pieces of a set already worn in fixed slots now count toward that set's ranking, so the set of a pinned piece is tried first even when only one free piece completes it. The page mirrors the same placement (`planRequired`) to show where each item goes and refuses to light the forge while a pinned item can't fit. 6 new Rust tests (always worn even when weaker, above the level limit, still runed, rings/Dofus/Prysmaradite placement with the rest searched, never in a locked slot, set ranking) + 16 new UI tests (placement, store, persistence and migration, search ranking, panel, result card) + the e2e forge run now pins an item and checks the result wears it

## [0.3.127] — 2026-10-24
- **Fix**: La Forjadora's anvil scene had a stray diagonal line cutting across the frame (a "motion-blur swoosh" whose arc didn't actually match the hammer's swing geometry, so it read as a floating stroke instead of a blur) — removed. Also tightened the hammer-landing timing: the impact flash, anvil compression and spark burst are now keyed to the same 58%-of-cycle mark the hammer actually lands on, so the hit, the flash and the sparks read as one beat instead of three uncoordinated effects
- **Feat**: item picker now has a "Legendary" filter for slots that have one, showing only the game's ~26 named level-200 legendary items. Legendary status isn't in DofusDude's data at all (verified — no `rarity` field on equipment), so it's sourced from DofusDB.fr's `isLegendary` flag, matched by the shared Ankama item id and folded in at data-fetch time

## [0.3.126] — 2026-10-24
- **Polish**: La Forjadora's anvil scene reworked to feel more premium — the anvil now has a top-edge highlight and flashes/compresses on impact, the hammer got a two-tone steel head with a drop shadow and a motion-blur swoosh on the downswing, sparks now cool from white-hot to gold to ember red as they fly instead of staying one flat color, and steam/smoke wisps rise from the piece (heavier during the cooling/tempering stage). The flash, anvil compression and swoosh are pure CSS loops timed to the same 1.1s cycle as the hammer swing, so they land on the beat every time with no JS synchronization needed. Purely visual — no change to forging logic, timing, or results

## [0.3.125] — 2026-10-24
- **Fix**: a tab restored from the browser's own cache (session restore after a reboot, a frozen background tab) kept the previous deploy's HTML, whose hashed `/assets/index-*.js` the deploy had removed: the entry script 404'd and the page stayed black, and the existing `vite:preloadError` recovery lives inside that same missing bundle. A small inline script at the top of `index.html` (so also in every prerendered page) now reloads once when an `/assets/` script or stylesheet fails during the initial load. It stops listening after `load` (later chunk failures stay with `main.tsx`, and may just be offline) and reloads at most once per 30s, so it can never loop. Verified in Chromium: with the entry chunk answering 404 the page reloads and renders; a second failure within 30s doesn't reload again

## [0.3.124] — 2026-10-22
- **Fix**: the shared-build preview image (`/og/<lang>/<id>.png`) answered 500 (`TypeError: ... is not iterable` from satori). The Worker inlined item icons by requesting `/img/item/<key>` from the static ASSETS binding, which has no such file and answers with the SPA's `index.html`; that HTML was base64-inlined as an image and broke the render. `toDataUri` now reads item icons straight from the R2 bucket (`items/<key>`), and refuses to inline any response whose content type isn't `image/*`, so a missing icon leaves a blank slot instead of failing the whole image

## [0.3.123] — 2026-10-22
- **Perf**: live notifications moved from Supabase Postgres Changes to a private Realtime Broadcast channel (`notifications:<uid>`, fed by a trigger on `notifications`, joinable only by its owner via RLS on `realtime.messages`). Postgres Changes made Realtime call `realtime.list_changes()` in a loop around the clock — ~125k calls/day, ~68% of all database time on the free instance — while Broadcast from Database is fed by streaming logical replication and costs nothing while idle. The bell now joins its channel only while the tab is visible (60s grace for quick tab switches), polls only while the channel is not joined, and refetches the unread count on every (re)join so notifications that arrived while disconnected are never missed. Requires the manual SQL in `docs/DATABASE.md` (0.3.123)
- **Perf**: auth-js re-emits `SIGNED_IN` for the same user on every tab refocus and `TOKEN_REFRESHED` hourly; each one refetched the profile and replaced the stored `session` object, which re-ran every page effect keyed on it (build detail: 4 queries, My Builds: every build with its snapshot, collection, compare, publish modal). The auth store now ignores same-user re-emits (only `USER_UPDATED` swaps the session), retries the profile only if it had failed, and drops the redundant `getSession()` call that fetched the profile a second time on every page load (`INITIAL_SESSION` already covers it)
- **Perf**: build card lists (Explore, profiles, remixes, bookmarks, collections) select `snapshot->e` instead of the whole snapshot jsonb — cards only draw the equipment icons — and rebuild a minimal snapshot client-side; one-build fetches keep the full snapshot. The version history (up to 20 full snapshots on every detail view, for every visitor) now selects `snapshot->l` only; a version's snapshot is fetched when it is opened or restored, prefetched on hover/focus and cached (archived versions never change)
- **Perf**: avatars are downscaled in the browser to a 256px short side (1024px long side cap) and re-encoded as webp before upload — they render at 14–72px but the original, up to 2 MB, was what every card and comment downloaded. Falls back to the original file when the browser can't decode/encode it or the result isn't smaller. `cacheControl` raised from 1 hour to 1 year (every upload already gets a new `?t=` URL), and the other-format `avatar.*` files are removed after each upload
- **Perf**: `builds.updated_at` only moves when the build's content changes (name, description, slug, game version, class, gender, level, visibility, snapshot). Before, every view, like, rating and comment bumped it through the counter triggers, and since the Worker uses it as the OG image `?v=`, each view re-rendered the preview image and busted Discord/WhatsApp caches
- **Perf**: indexes — Explore sorts by `<metric> desc, id`: the "all classes" view had no usable index (all four began with `class_slug`) and the class ones lacked the `id` tie-breaker; new `(metric desc, id)` and `(class_slug, metric desc, id)` partial indexes replace them. Also `build_snapshots(build_id, created_at desc)`, `build_ratings(build_id)`, `build_comments(user_id)`, `collections(user_id, updated_at desc)`, My Builds `(user_id, created_at desc)` and every FK column scanned by `ON DELETE CASCADE / SET NULL` (likes, bookmarks, comment likes, tags, reports, notifications, pinned build). Dropped `idx_slug_redirects` and `idx_follows_follower` (duplicates of their primary keys)
- **Perf**: every `public` RLS policy now evaluates `auth.uid()`, `is_moderator()` and `requested_build_id()` once per query (`(select …)` initPlan) instead of once per row — rewritten from `pg_policies` as they currently stand, so later policy changes are preserved. Explore/profile pagination requests `count: 'exact'` only on the first page instead of recounting on every "Load more". Requires the manual SQL in `docs/DATABASE.md` (0.3.123, rendimiento)
- **Perf**: `updateBuild` made 5–6 requests per save (read the old snapshot, update, read the newest archived one, insert, list stale ones, delete) and downloaded two snapshots; an `archive_build_version` AFTER UPDATE OF snapshot trigger now archives the replaced version and prunes past 20 in the same statement, so a save is 1 request (jsonb equality also makes the old key-order comparison unnecessary)
- **Perf**: build detail loads the viewer's like, bookmark, rating and liked comments through one `get_build_viewer_state` RPC instead of 4 queries; the public profile loads builds count, likes received, public comment count, membership tier and custom rank through one `get_public_profile_summary` RPC instead of 4. Both fall back to the separate queries if the RPC isn't deployed. `fetchCollection` no longer embeds the collection's builds twice (the count comes from the card list)
- **Perf/Fix**: anonymous views were never deduplicated (the client always sent `p_ip_hash = null`), so every refresh counted and `build_view_events` grew forever. `record_view` now identifies anonymous visitors by a per-build, per-day md5 of IP + user agent from the request headers (neither is stored) and prunes each build's events older than the 1-hour window it reads; the client also skips the RPC for a build already viewed this hour in the session. View counts now reflect real visitors
- **Perf**: `get_community_stats` (8 full aggregates on every Explore visit) is cached in a one-row `community_stats_cache` table for 5 minutes, and the client reuses its copy for the same 5 minutes
- **Perf**: the Worker's `/build/:id` meta rewrite selects only name, class, level, visibility and `updated_at` (the OG image keeps the full row), and both Supabase reads are cached at the edge for 60s. Requires the manual SQL in `docs/DATABASE.md` (0.3.123, trabajo del cliente al servidor) **before** deploying
- **Perf**: `UpdateBanner` fetched `version.json` on every `visibilitychange` (several requests within seconds when switching tabs) and kept its 10-minute interval running in hidden tabs and after an update was already found. Checks are now at least 60s apart, skipped while the tab is hidden, and stop once a newer version is detected; returning to the tab still checks right away when the last check is older than a minute
- **Perf**: item icons (`/img/item/*`) and character assets (`/char/*`) were R2 objects served through the Worker, so every icon was a Worker invocation plus an R2 read (an Explore page draws up to ~380 for a new visitor, against the free daily request limit). Both now live in one bucket, `dofus-forge-assets` (`items/`, `chars/`; binding `ASSETS_BUCKET`, replacing the two separate buckets), and with `VITE_ASSETS_URL` set to its public domain they load from Cloudflare's cache without running the Worker. Item URLs are rewritten once when the equipment loads; an icon missing from the bucket retries once through the Worker route (which falls back to the upstream CDN). Unset, the Worker routes keep working from the same bucket. `upload-items` / `upload-characters` write to the new prefixes and store `Cache-Control` on each object, and `scripts/r2-cors.json` holds the CORS policy the bucket needs (character assets and the PNG export fetch them)
- **Chore**: nightly database backup (`.github/workflows/db-backup.yml`): `pg_dump` of `public`, `auth` and `storage` with a client matching the server's major version, verified with `pg_restore --list`, uploaded to the private R2 bucket `dofus-forge-backups` (30-day lifecycle). Skips with a notice until `SUPABASE_DB_URL` is set. Setup and restore steps in `docs/DATABASE.md` → Backups
- **Docs**: the privacy policy (all 4 languages) now explains the view deduplication: an irreversible hash of IP + browser, never storing the IP, deleted after an hour, plus the session storage flag that skips a repeat view. Last-updated date bumped to 2026-10-22

## [0.3.122] — 2026-10-22
- **Perf**: clicking an item to equip it, applying a rune, toggling a weapon's elemental transform, or allocating a characteristic point could block the UI for 400–1000ms before the next frame painted (the top offenders in Cloudflare's Web Vitals INP report — mostly the item picker's equip click and the rune "Add" button). Each of those actions mutates the build store, which recomputes every derived stat and re-renders every panel (stats, spells, passives, equipment) synchronously in the same click. Those mutations now run inside a React transition, so the immediate visual feedback (closing the picker, the button's own state) paints first and the heavier recompute/re-render cascade no longer blocks it

## [0.3.121] — 2026-10-21
- **Fix**: the date on a build card could get silently clipped (e.g. "30 sept 2026" showing as "30 sept 20") when a longer localized month name combined with wide stat counts overflowed the card's footer row. The row now wraps instead of cutting content off

## [0.3.120] — 2026-10-21
- **Fix**: the elemental transform (Forgemagie) couldn't be applied to weapons whose neutral attack is a steal line instead of a plain damage line — e.g. Pandamonium Wand (Neutral Steal) and 37 other weapons showed "cannot transform" even though they genuinely deal neutral damage. The transform now recognizes both forms and correctly keeps the result as a steal line (e.g. Fire Steal, not Fire Damage) when transforming a steal-based weapon

## [0.3.119] — 2026-10-21
- **Fix**: crawlable pages (home, About, How to Use, Explore, Privacy, Terms, the Cra class guide — all 4 languages) now ship with their real rendered content baked into the static HTML, not just an empty `<div id="root">` shell. Any crawler that doesn't execute JavaScript was seeing 20 characters of visible text sitewide regardless of how much real content each page actually had — the root cause behind an AdSense "low value content" rejection. A build step now renders each page in a real headless browser and captures the live DOM into its static file; real visitors with JS still get the exact same interactive app, untouched

## [0.3.118] — 2026-10-20
- **New: combat passives** — the passives of Dofus, Prysmaradites and legendary items now count. A new "Combat passives" panel in the planner lists the equipped ones: stacks (e.g. Turquoise 0–10 × 1% final damage), exclusive cases (Abyssal: +1 MP or +1 AP) and Prysmaradite turns, with the in-game text one click away and the combined bonus on top
- Active passives feed spell and weapon damage, the hover breakdown and the PvP arena as a separate combat state; the stats sheet keeps showing gear stats. Passives with no stat effect (shields, heals, states) are listed as text
- New **% final damage** stat, applied last in the damage formula
- Passive settings travel with the build: share links, saved and published builds, and a read-only panel on the build page
- Passive values and stack caps are read from the game's own data (each item's passive spell) and refresh automatically with every game update; checked against it, a few readings of the item text were corrected (Rykke Errel caps at −10%, Buhorado and Thanatena stack, Thousand-League Boots also have a −1 MP case)
- **Stats sheet: "With passives" switch** (shown when an equipped item has a passive): combat stats — gear plus active passives — with what each passive adds next to every stat (e.g. 13 AP +1); AP and MP may go past the cap in combat, % resistances keep the 50% cap. The choice is remembered
- Damage the targets suffer (Thanatena, Scissors of Destiny) is now its own multiplier after final damage, as in game
- The "With passives" switch is shared by the stats sheet and the characteristics panel: characteristics and Power from passives (e.g. Dofusteuse +400 Strength, Nightmare +100 Power) show there too
- The gear / combat view is a "Show stats: Gear | In combat" selector above the characteristics and stats (with the number of active passives and a shortcut to adjust them); the panels show an "In combat" tag while it is on

## [0.3.117] — 2026-10-20
- **Fix (damage)**: the generic Damage stat from gear was counted twice in spell and weapon damage (base 10 with +10 Damage showed 30 instead of 20)

## [0.3.116] — 2026-10-20
- **New**: the build page shows the animated character of the build (class, gender and companion) when 3D is on, with the portrait as fallback

## [0.3.115] — 2026-10-20
- **Unlisted builds are really link-only**: the API can no longer list them; a build is readable when opened by its link (or from your own bookmarks and collections). Share previews and comments of unlisted builds keep working
- **Collections**: someone else's unlisted build you add from its link now shows in your collection (marked "only you see it"), never to visitors; the save-to-collection button also appears on unlisted builds
- **Moderation**: moderators can restore a hidden build (it stays private until its owner publishes it again) or comment from the reports queue; admins can feature / unfeature a public build, shown with a badge
- **Notifications**: a remix created private and published later now notifies the original author; notifications about a build you cannot list still open it
- Needs the `20261021000000_unlisted_links_moderation.sql` migration

## [0.3.114] — 2026-10-20
- **Fix (damage)**: spell and weapon damage now follow the game formula. % Spell / % Weapon Damage and % Ranged / % Melee Damage are separate multipliers applied after fixed damage (they used to be added to the characteristic, so +1% Spell Damage added about 0.5 damage instead of about 1% of the hit), and Critical Damage is multiplied by them too. Applies to the spell panel, the weapon card and the PvP arena
- **Fix (PvP arena)**: % resistance truncates like the game instead of rounding
- **New**: hover any spell or weapon damage value to see how it is computed — base roll, × characteristic and Power (and Weapon Mastery), + fixed damage, + Critical Damage, × % Ranged / Melee, × % Spell / Weapon, and the total
- **Fix**: updating a published build failed with "infinite recursion detected in policy for relation builds" (since 0.3.112); needs the `20261020120000_builds_update_recursion.sql` migration
- **Fix**: rating a build failed with "permission denied" (since 0.3.113); needs the `20261020130000_ratings_upsert.sql` migration
- **Fix**: the version history saved a copy of the build on every failed update attempt; it now saves the previous version only after the update succeeds, skips a version identical to the newest one kept, and the migration removes the duplicates already saved

## [0.3.113] — 2026-10-20
- **Fix**: the header **Redo** button never worked (undoing was recorded as a new change and wiped the redo stack), and undo/redo unlinked the build from its published version, so the next Publish created a duplicate
- **Fix**: a broken or hand-crafted share link (or stored build) could blank the page; snapshots are now validated and repaired with safe defaults everywhere they are read
- **Fix**: the same set ring can no longer be worn twice or count twice toward its set bonus, only one Prysmaradite fits at a time, and re-selecting the item already in a slot keeps its runes, transcendence rune, craftsman name and weapon transform
- **Fix**: spell-modifier lines (": + cast per turn / per target") and weapon heal lines no longer leak into the stats as unknown values; runes left on an empty slot no longer add stats; a build name cut at 60 characters can no longer split an emoji and break link sharing
- **Fix**: the share preview image showed the male portrait for female builds
- **Fix**: editing a build you opened from someone else's profile no longer tries to overwrite their build — it is saved as your own remix; an update that changed no rows now reports an error instead of claiming success
- **Fix**: a password-recovery link could land on the normal app instead of the new-password form, and a slow profile load could overwrite a newer session after signing out
- **Fix**: the profile page showed **Follow** for someone you already follow after a page refresh
- **Fix**: community lists no longer repeat or skip builds between pages when several have the same score
- **New**: notifications arrive in real time instead of on the next 60 s check
- **Fix**: follower / following / build counts on profiles were stuck at 0 (the profile guard also blocked the counter triggers); counters are recomputed
- **Fix**: database hardening — build owners can no longer edit likes, ratings, views or featured flags of their own builds through the API, likes / bookmarks / follows cannot be moved with an update, hidden comments and comments on private builds are no longer publicly readable, and views are counted only on visible builds
- **Fix (La Forjadora)**: never offers gear above the character level; an exo no longer takes the only item a transcendence rune fits on; a missed minimum with ley 0 is shown as unmet; a cap of 0 means no cap and a strict cap alone counts as an active requirement
- **Fix (La Forjadora)**: loading a result is one step (one undo entry) and clears the craftsman name and weapon transform of slots whose item changed; the max level field can be typed freely and clamps on blur; stopping the forge while the engine was still loading no longer hangs
- **Fix**: weapons with best-element damage (e.g. Crocobur) now count it in the PvP arena, and weapons with an AP-cost or heal line no longer show NaN damage
- **Fix**: **Equip all** on a set with two rings puts them in both ring slots instead of the same one; the catalog marks a set ring or Prysmaradite that is already worn elsewhere
- **Fix**: catalog stat filter no longer matches a weapon because of its attack lines; the "—" max level means no cap (it showed nothing), and min/max cannot cross; Escape closes only the top window; changing a filter while scrolling no longer grows the new list
- **Fix**: switching language while the data or spells were still loading could show the old language or drop a class
- **Security**: share links and stored builds only keep real slot names in their per-slot data (runes, craftsman names, weapon transforms), so a crafted link cannot inject special keys such as `__proto__`

## [0.3.112] — 2026-10-19
- **Fix**: a public collection counted its owner's private builds, so visitors saw e.g. "3 builds" but only 2 cards (private builds were already hidden from them). Counts now only include the builds the viewer can see, and on your own public collection your private builds carry an "Only you see it" mark
- **UI**: the header *Update* button no longer has the gold tint; it looks like the other header buttons (still with its refresh icon)
- **Fix (security)**: signed-in users could call the notification function directly and send anyone fake notifications posing as anyone; it can now only be used by the database itself. Needs the 0.3.112 migration
- **Fix (moderation)**: a build hidden by a moderator could be made public again by its owner and disappeared from the moderators' own view; hidden builds now stay private and moderators can still open them. Hiding a comment now also lowers the build's comment count. Needs the 0.3.112 migration
- **Fix (privacy)**: Remix and Save to collection are only offered on public builds, and someone else's unlisted build no longer shows through a remix link or a public collection
- **Fix**: updating a published build before its tags finished loading (or offline) erased its tags; the button now waits, and tags are only rewritten when you changed them
- **Fix**: moving from one build page to another (e.g. via a remix link) briefly showed the previous build's comments, remixes and version history, with working Restore buttons; switching tabs or filters quickly in Explore and the moderation queue could leave older results on screen
- **Fix**: an Explore link with ?tag= stayed loading forever if the tag list failed to load, and collections with one build said "1 builds"

## [0.3.111] — 2026-10-19
- **UI**: when the build in the planner is already published (opened from My Builds or its page, or just published), the header button reads **Update** (gold, refresh icon) instead of *Publish*, in the mobile menu and command palette too

## [0.3.110] — 2026-10-19
- **Feature**: **collections**: folders to group builds, your own or other people's. Save any build to one or more collections from its page (folder icon), create them on the fly, and manage them from the new *Collections* tab in My Builds. Each collection has its own page (rename, add a description, make it public or private, remove builds), and public collections show on your profile. Needs the one-time community migration in `docs/DATABASE.md`
- **Feature**: **real reports and moderation**. Builds (flag icon on their page) and comments ("Report") are now reported from a form with a reason and optional details, saved for the moderation team instead of opening an email. Moderators and admins get a **Reports & moderation** page (`/admin/reports`, also linked from the admin hub) with the queue by status: make a build private, delete it, hide a comment, mark as reviewed or dismiss. Comment reports and the moderation actions need the one-time community migration in `docs/DATABASE.md`
- **Feature**: **notifications**. A bell next to your account shows how many are unread and lists the latest: likes, comments and ratings on your builds, remixes of them, likes on your comments and new followers. Clicking one opens the build or profile; you can mark them all as read. It checks for new ones every minute while the tab is open. Needs the one-time community migration in `docs/DATABASE.md`

## [0.3.109] — 2026-10-19
- **Fix**: the animated character's hair, skin and clothes now have the same colors as in the game; they came out duller and darker (a Feca's red-brown hair looked plain brown)
- **Fix**: Snailmate, Snickermite, Bulbutting and Karmeleon colors recalibrated to match their icons
- **Feature**: **Remix** public builds. On someone else's build the main button is now *Remix*: it opens the build in the planner as your own copy, and when you publish it, it is saved as a remix of the original ("Remix of *Build* by *author*" with a link back). The original shows how many remixes it has and lists the latest public ones
- **Feature**: **tags** for builds. When publishing or updating a build you can pick up to 5 tags (playstyle: PvP, PvM, Kolossium, bosses…; element; general: budget, endgame, meta…). Build cards show the first 3, the build page shows all of them, and Explore has a tag filter (clicking a tag on a build opens Explore filtered by it)
- **Feature**: **like comments** on a build's page: a heart under each comment with its like count; click again to remove your like (signed-in users)
- **Feature**: **version history** for published builds. Every time you update a build, the previous version is kept (the last 20). The build page lists them with date and level: anyone can open a version in the planner, and the owner can restore one (the version being replaced is kept too, so a restore can be undone)

## [0.3.108] — 2026-10-19
- **Feature**: search box in the rune picker (Magesmithy) to find a stat by name instead of scrolling through all 51 — hides empty sections and shows a no-results message when nothing matches

## [0.3.107] — 2026-10-19
- **Feature**: 53 more pets now walk beside the animated character (120 of 122), including Bow Wow, Bow Meow, Wabbit, Quaquack, Nomoon and the newer ones, each matched to its real model and colors
- **Feature**: the Tortikoli petsmount can be ridden, so every mount and petsmount now carries the character
- **Fix**: pets whose model only has an idle pose (e.g. Bow Meow) no longer disappear when the character walks or runs

## [0.3.106] — 2026-10-19
- **Fix**: when an open tab requests a JavaScript chunk removed by a newer deploy, it now reloads once instead of getting stuck on a blank screen; missing `/assets/` files return 404 rather than the SPA HTML fallback

## [0.3.105] — 2026-10-19
- **Fix**: internal home links, language redirects and shared builder URLs now use the canonical no-trailing-slash paths (`/es` and `/es?b=...`), avoiding Cloudflare redirect round-trips; the legacy GitHub Pages redirect also strips trailing slashes from deep links

## [0.3.104] — 2026-10-19
- **Fix**: if the sign-in / cloud library failed to load once (offline, or a new deploy while the tab was open), every later request kept failing until a full page reload, the account button could spin forever, and Explore, profiles, publishing, likes, comments and follows could be left loading for good. Now the library is retried on the next request, the account button falls back to signed out, and every request reports a normal error instead
- **Perf**: the Sets catalog opens and filters much faster: it shows sets 24 at a time and loads more as you scroll (it used to mount all ~930 at once), looks items up in an index instead of scanning the whole catalog for every set piece, and cards no longer re-render on every keystroke
- **Perf**: fewer needless re-renders and lookups: build cards in Explore / My Builds build their item index once instead of on every render, the rune window and Compare panel no longer re-render on unrelated build changes, The Forger saves your order at most every 400 ms instead of on every keystroke, and build card avatars / class icons load lazily
- **Accessibility**: closing any dialog returns keyboard focus to the button that opened it, and the active header menu item is announced as the current page (not only shown in gold)
- **Build**: production no longer publishes the full source maps of the app (`SOURCEMAP=1 pnpm build` still produces them for debugging), `ANALYZE=1 pnpm build` writes a bundle size report to `dist/stats.html`, and the class portraits load as WebP (60% lighter)

## [0.3.103] — 2026-10-19
- **Perf**: pages now canonicalize to no-trailing-slash URLs (`/explore` instead of `/explore/`) across SEO tags, the sitemap, and Cloudflare's static asset serving (`html_handling: "drop-trailing-slash"`) — the previous convention forced a 307 redirect round-trip on any visit arriving via a bare URL (the common case, since nobody types or shares a trailing slash), measured live at 86ms P75 in Cloudflare's Web Vitals

## [0.3.102] — 2026-10-19
- **Fix**: Srams, Xelors and Eliotropes riding a mount kept their face hidden under an oversized hood or hat; the class's own hood now stays as it is
- **Fix**: the Snailmate pet shows its real colors instead of a gray shell

## [0.3.101] — 2026-10-19
- **Performance**: added a reusable Grafana k6 baseline for smoke and browser checks, covering real public page journeys and configurable workload budgets
- **CI**: new PR performance workflow builds the app, serves a preview, runs the k6 smoke suite, and fails on configured latency/error thresholds
- **Documentation**: added the repository performance-testing guide and documented the architecture, risk areas, and capacity-discovery procedure

## [0.3.100] — 2026-10-18
- **Customization**: expanded the custom-rank catalog to 140 icons and 76 badge finishes, all available in the admin editor and rendered on public profile badges
- **Admin**: protected the custom-rank route with session/admin checks and localized denial feedback
- **Database**: added ordered migrations for the expanded icon and badge-finish catalogs; updated the canonical schema and database guide

## [0.3.99] — 2026-10-18
- **Customization**: custom ranks now support any hex color, 54 icons, 24 badge finishes, and an unlimited saved-build quota
- **UI**: redesigned the rank editor with spacious sections, a responsive layout, live profile preview, clearer choices, and always-visible save actions
- **Database**: consolidated the pending customization changes into `supabase/migrations/20261018130000_custom_rank_customization.sql`

## [0.3.98] — 2026-10-18
- **UX**: equipped Dofus are marked in the catalog with a check and their slot number; selecting one again no longer moves it from its current slot
- **Admin**: added a centralized admin workspace, moved the header entry to **Admin**, and organized Custom Ranks as a section within it

## [0.3.97] — 2026-10-18
- **Feature**: Dofus Forge can now be installed as a standalone app on supported desktop and mobile browsers
- **UI**: app icons are now crisp, square, and fully opaque on desktop, Android, and iPhone, with no white or transparent corners
- **Compatibility**: the web app manifest uses relative paths, so installation works on both the custom domain and GitHub Pages
- The installed app still needs an internet connection; no offline cache is enabled

## [0.3.96] — 2026-10-18
- **Feature**: private custom-rank studio for admins — create and archive ranks, preview approved badge icons/colors/styles, assign them by username with optional dates and private notes, and retain revocation history
- **Feature**: active public custom ranks now appear beside membership badges on profiles; custom ranks stay separate from account roles and membership plans
- **Feature**: admins can configure a saved-build quota for each custom rank; the database enforces it and keeps the higher limit from the rank or membership
- **UI**: public profiles now show a person’s bio beneath their name when they have one
- **Security**: rank management uses admin-only row policies and server-checked assignment RPCs; the public profile lookup exposes badge fields only
- **Database**: apply `supabase/migrations/20261018_custom_ranks.sql` once before using the rank studio

## [0.3.95] — 2026-10-18
- **UI**: the footer now carries a Colombian signature with the flag, a 100% Colombian label, coffee and mountain icons, and a multicolored macaw; hovering the flag reveals a Colombian pride message

## [0.3.94] — 2026-10-18
- **Fix**: item icons are now mirrored into Dofus Forge's own storage instead of hotlinking DofusDude's live CDN — a future outage there (like the one that broke every equipped-item image on the site) no longer takes the catalog down with it
- **Change**: any item not yet mirrored still falls back to the live CDN automatically, and an hourly job keeps the mirror in sync with new items as the game updates
- **Feature**: public profiles now show a tier badge (Aprendiz/Artesano/Forjador/Maestro) for the upcoming supporter membership — first database groundwork only, no checkout exists yet so nobody has a paid tier today

## [0.3.93] — 2026-10-18
- **Change**: the animated 3D character is enabled by default; a saved 2D or 3D preference is still respected
- **Change**: the release workflow prepares a copy-ready English X post with the site link and hashtags; posts are published manually
- **Change**: the footer now links to the Dofus Forge X account

## [0.3.92] — 2026-10-16
- **Feature**: mounts in the animated character. Equip a dragoturkey, seemyool or rhineetle (253 of them, with their own colors) or a petsmount (23 of 25) and your character rides it, walking, running and turning with it
- **Change**: pets now walk at the spot the game reserves for them next to the character, and the framing adapts to fit a pet or a mount
- **Fix**: pets and mounts are drawn at their real size next to each class (they came out tiny, so the character looked like it was walking the mount rather than riding it)

## [0.3.91] — 2026-10-16
- **Feature**: the animated character now shows your equipped pet beside it. The pet walks, runs and turns along with the character (67 pets for now; the rest and petsmounts are coming)
- **Fix**: small effects that belong to the character's own animations (drawn from its skeleton rather than its body) now show up

## [0.3.90] — 2026-10-16
- **Fix**: The Forger's order form was missing stats the forge already knew how to reach: Trap Damage, Trap Power, Reflected Damage, Pushback Resistance, % Melee Resistance, % Ranged Resistance and MP Steal can now be ordered, and Pushback Damage no longer hides under "Combat"
- **UI**: the order form is regrouped. Essentials now include Summons and Critical; all damage lives in one **Damage** group (flat: general, by element, critical, pushback, traps and reflect / percent / elemental steal) and all resistances in one **Resistances** group (flat: by element, critical and pushback / percent: by element, melee and ranged)
- Checked by tests: every stat sits in exactly one section, the forge scores each one (Rust test per new stat from a real item effect) and every label exists in the four languages

## [0.3.89] — 2026-10-16
- **Feature**: animated character. Settings → **Character** switches the builder's center portrait between the 2D portrait and an animated character of your class and gender, with its default colors
- **Feature**: rotate the character through its 8 facings and switch between standing, walking and running from the buttons under it
- **Feature**: on mobile the animated character shows above the equipment slots
- If the animated character can't load (no WebGL or assets unavailable), the builder falls back to the 2D portrait

## [0.3.88] — 2026-10-15
- **Change**: the second magesmithy tab is now **Transcendence** and only offers transcendence runes (one per item, on top of its normal runes). AP / MP / Range are back in the normal **Runes** grid with Summons and every other stat
- **Change**: pieces from The Forger load their exos as normal AP / MP / Range runes again; their transcendence runes go to the Transcendence tab

## [0.3.87] — 2026-10-15
- **Feature**: the magesmithy window now has two tabs, **Runes** (normal runes, as before) and **Exotic**. An item takes one exotic effect: an exo +1 AP / MP / Range or one transcendence rune. Both tabs combine freely: normal runes plus the item's exotic
- **Feature**: transcendence runes follow the official rank rule: picking a characteristic applies the highest rank the item takes (based on the forgemagie weight of the item's own line), ranks that don't fit are shown disabled with the reason, and picking another exotic replaces the current one
- **UI**: the exotic shows first and in gold in the active runes, item tooltips, and the slot's rune badges; exotics count toward the stats and the magesmithy summary like any rune
- **UI**: transcendence runes use their own official art (silver Tra runes) in the Exotic tab, active runes, tooltips and slot badges; a rune whose art isn't in yet falls back to the normal rune icon
- **Change**: AP / MP / Range moved from the normal rune grid to the Exotic tab (they only exist as exos). AP / MP / Range runes in builds saved before still count and are treated as the item's exo
- **Change**: pieces from The Forger now load their exos and transcendence runes as the item's exotic

## [0.3.86] — 2026-10-15
- **Fix**: La Forjadora usage counter only counted forges that reached "Pieces forged"; forges put out halfway or still running were never counted. Every lit forge is now logged as a use when it starts and marked finished on the same row when it ends, and Explore shows both numbers: uses of The Forger and pieces forged. Needs the updated one-time migration in `docs/DATABASE.md` (idempotent; rows logged by the previous version count as finished forges)
- **Change**: The Forger now starts with "Assume fully scrolled" on and up to 3 exos (AP / MP / Range, still on the rings only, so at most 2 apply). Saved settings from earlier versions pick up these defaults once; after that, your own choice is kept

## [0.3.85] — 2026-10-15
- **Fix**: the new DMG tooltip's wrapper broke the column's right-alignment (Tooltip's own wrapper doesn't stretch to fill the grid cell the way a plain value did) — the DMG numbers no longer lined up under their header. Fixed by keeping the actual grid cell a plain full-width element and letting the tooltip sit inside it
- **Fix**: AP/MP/Range badges could silently disappear or show no warning when a weapon/item penalty pushed them negative (Range's badge was only ever shown when > 0). Now shown whenever non-zero, in red when negative, in the character sheet, the export card and the shared build image alike

## [0.3.84] — 2026-10-15
- **Feature**: hovering the DMG number in the Elements section now shows a tooltip breaking it down into the element's own value and how much comes from the flat "Damage" stat (which adds equally to every element)

## [0.3.83] — 2026-10-15
- **Feature**: every finished La Forjadora run is logged (no IP, no order details: intensity, runes on/off, number of minimums, whether all were met, duration; user only if signed in) and Explore shows how many pieces have been forged. Needs the one-time SQL migration in `docs/DATABASE.md` ("Migración manual — registro de La Forjadora")

## [0.3.82] — 2026-10-14
- **Fix**: on computers with many cores the default forge split its 96 islands across 8 threads (12 each), which let one basin take a thread over and missed the best piece about 1 time in 8. Every thread now keeps 24 islands (more threads = more independent islands), and Standard / Quick always use at least 4 threads when the CPU has them. Measured on a real 11-minimum order: 8 threads × 24 islands found the best piece 8/8 with transcendence runes (about 6 s) and 8/8 without (about 2 s); two real browser runs both returned the best quality
- **Fix**: The Forger reached the best piece only some of the time on orders that need a specific mix of partial sets, and with transcendence runes it was ~7× slower per thread than it needed to be. On a real 11-minimum order with runes (best quality 1,671), a browser-like run now finds it 15 of 16 times within 40 s (up from 5–7 of 8), and two real browser runs both returned 1,671 in ~48 s
- **Performance**: piece evaluation is 2.8–3.4× faster (characteristic points jump straight to the next boundary instead of 5-point steps, rune choices no longer copy the stat vector and compute each rune's gain once per round, and already-scored builds are cached)
- **Improvement**: the forge now polishes hundreds of set families ("alloys") to their own best one by one during the run, tries each top set worn whole on the best piece (in every ring/Dofus position), and sends islands that only rediscover the current best off to explore elsewhere
- **Fix**: Standard tempered itself after 30 s, sometimes before reaching the best set family; minimum forging times are now 15 s / 45 s / 2 min (Quick / Standard / Master)
- 12 realistic validation orders: all minimums met, same or better quality, 2–3× faster

## [0.3.81] — 2026-10-14
- **Fix**: with transcendence runes, The Forger kept running to its 3-minute limit even after finding the best piece: the hammer kept finding +1/+2 rune swaps and every one of them reset the "no improvement" counter. Only a gain of at least 0.2% of the quality now keeps the forge hot (small gains still show). The same 11-minimum order with runes now tempers itself in ~34 s instead of 180 s. Minimum forging times are shorter too (Quick 10 s, Standard 30 s, Master 1½ min)
- **Feature**: order surplus. Each piece shows how far it goes past every minimum (+10 Strength, +53 HP…), and the forged screen lists that surplus with what it is worth in purity, so you know how much room is left to raise minimums or ask for more stats
- **Feature**: in the Eternal forge, a notice says when the piece looks finished (no notable gain for a while), so you can temper it or stoke the fire
- **UI**: the header no longer wraps on narrower desktop screens: the "New" badge floats over The Forger's corner, buttons never break their label, and Explore / My Builds show only their icon below 1440 px

## [0.3.80] — 2026-10-14
- **Fix**: The Forger often settled into a decent build and never reached the best one on demanding orders (e.g. 11 minimums without transcendence runes, where the best piece mixes four partial sets). Two causes: every island got pulled into the first good "basin" found (new bests were shared instantly between Workers and tempered pieces were written back into the population), and stalled islands restarted too late. Now Workers only trade pieces through the slow ring migration, tempered pieces stay in the ranking, and stalled islands restart after 50 generations. On a real user order, the known best build is now found 8/8 times with 8 threads (most in 2–6 s) and 7/8 with 4 threads in 60 s, up from 3/8
- **Fix**: the forge no longer tempers itself too early: Quick, Standard and Master now have a minimum forging time (15 s / 60 s / 2½ min) on top of the minimums-met and no-improvement checks
- **Improvement**: sets are ranked by what they add over the best loose items of the same slots (a 3-piece set that beats loose items per slot no longer ranks below 8-piece sets); set drops favour the top of that ranking; the forge starts with every combination of 2–4 top sets ("alloys") and restarts stalled islands from them; candidates another item beats on every scored stat are pruned; a targeted repair puts an item strong in a missing stat into the piece when a minimum is only a few points short
- **Feature**: a Prysmaradite always goes in the first Dofus slot
- **i18n**: the tool's name is now consistent in every language (La Forjadora / The Forger / La Forgeuse / A Forjadora) and the per-point value uses each language's metallurgy word (Ley / Purity / Aloi / Lei)
- **UI**: The Forger's header button carries a "New" badge, and Explore / My Builds moved to the left, next to the version
- Validated: the user's best build reproduces exactly (same items, points and exos); 12 realistic orders still meet every minimum, now with identical results across seeds; 31 Rust unit tests

## [0.3.79] — 2026-10-14
- **Feature**: exact purity values are back. Each stat in the order has a minimum (≥), a purity ⚖ (the exact value of each point: missing points cost it, surplus earns it) and a soft or strict cap (≤). The ◆ shortcuts now just fill the purity with ¼×–4× the stat's usual value, and a warning shows when a minimum has purity 0 (it would not be chased). Saved orders from every earlier format migrate
- **Feature**: the Smith's scale shows what one point of each stat is worth next to the others ("1 AP ≈ 500 HP"), so purity values read as exchange rates
- **Feature**: Eternal forge: it never goes out on its own and keeps searching until you temper it. New bellows button ("Stoke the fire") melts fresh metal into the stalled islands without losing the best piece
- **Feature**: Reforge relights the forge from the current pieces, so the result never gets worse; "From scratch" starts clean
- **Improvement**: much more consistent results. The forge no longer cools while minimums are missing, polishes pieces during the whole run (a short tempering pass every 30 generations that feeds back into the population), and the final tempering kicks 2–3 slots or a whole set and re-polishes, escaping traps a single-slot polish cannot. On the 11-requirement case the spread between runs went from 26% to 1.4%
- **UI**: animated forge scene (anvil, striking hammer, ember that follows the heat, sparks on every strike and a shower on each better piece), flickering heat bar, smith's log with live events (better piece, minimum met, rune set in, fire stoked), hammer-strike counter, quality flash, masterpiece ribbon with a shine sweep and staggered reveal of the other pieces. Transcendence rune names are now translated
- Validated on the real catalog: 6 seeds of the 11-requirement order all meet 11/11 (5 of 6 reach the same best quality); chained reforging never got worse; every result re-checked against the full stat engine

## [0.3.78] — 2026-10-14
- **Feature**: The Forger now adds official transcendence runes (Tra / Pa / Ra, values from the game data) to the items it picks, one rune per forgeable item. The rank depends on how heavy the item's existing line on that stat already is. Runes are chosen per piece where they help most, alongside the exo AP/MP/Range runes, and loading a piece applies them to the sheet
- **Feature**: characteristic points now also cover the equip conditions of the chosen items (e.g. "Agility > 300"), so gated items are no longer dropped just because no stat in the order asked for that characteristic
- **Feature**: new forging flow. Place an order (minimum ≥, importance ◆ 1–5 and an optional soft or strict cap ≤ per stat), pick a forge intensity (Quick / Standard / Master), then light the forge. A heat bar cools while no better piece appears and the forge tempers the result on its own; a live checklist shows each minimum. You can temper early or put the forge out. Results come as forged pieces: a masterpiece plus distinct alternatives
- **Improvement**: wider and deeper search: 96 islands of 512 pieces split across the Workers, ring migration between Workers, and a final tempering pass (slot-by-slot local search) over the best pieces
- **Fix**: alternatives that only differed in filler items (same quality, nothing gained) are no longer listed as separate pieces
- Validated on the real catalog: 6 realistic orders × 2 seeds, every result re-checked against the full stat engine. All 12 runs meet every minimum, including the 11-requirement case (previous version: 10 of 11)

## [0.3.77] — 2026-10-14
- **Architecture**: The Forger runs on a new island-model engine that keeps its state between steps instead of one blocking call. Each Worker evolves 8 islands of 256 builds (18% elitism, size-9 tournaments, set-injection or single-slot mutation, duplicate replacement, island reset after 95 stagnant generations, ring migration every 41). Several Workers ("threads", 1–8) run in parallel and share their best build. The old memetic engine and its seeding phases were removed
- **Feature**: conditions are now Goal / Weight / Max per stat. While any goal is missing the score is negative (missing amount × weight); once all are met The Forger maximizes the weighted surplus, up to each stat's max. A max can be soft (stops counting) or absolute (rejects the build). Power counts toward Strength/Intelligence/Chance/Agility goals. Activating a stat fills suggested values
- **Feature**: The Forger distributes characteristic points for every build (greedy by marginal gain, including derived stats like HP, initiative, dodge/lock, parry/reduction, pods, prospecting) and adds exo AP/MP/Range runes (+1, one per item, rings only by default, 0–3 max) only where they close a goal. Loading a build applies its points and exo runes
- **Feature**: real Start / Pause / Resume / Restart with a live generation counter, best score with delta, a score-history sparkline and the top 10 distinct builds as selectable alternatives. Configurable thread count and generation limit (100–10000, default 2500). Changing settings restarts the search
- **Feature**: ban items straight from a result card (they are excluded from the next search); the ban list is editable under "Advanced"
- **Fix**: "Use this result now" could not actually interrupt the old engine: its search was one synchronous WASM call, so the Worker never processed the stop message until the search had finished. Pausing now takes effect between steps (~120 ms)
- **Fix**: item conditions on multi-word stats (e.g. "% Critical") were always read as 0 because the snake_case key was looked up in a camelCase table
- Benchmarked on the real catalog: the 11-requirement case reaches 10 of 11 in under a second of single-thread search (previous engine: 8 of 11 in 70–90 s); a 7-requirement earth build meets all 7 in 0.6 s

## [0.3.76] — 2026-10-14
- **Fix**: flat "Damage" (generic, not tied to an element) never got credit for amplifying whichever elemental damage stat was prioritized — the same relationship Power already had (fixed in M100), just never extended to the other universal damage stat. Found via a user report
- **Architecture**: removed the TypeScript fallback engine from the live optimizer path. The Worker now runs exclusively on the Rust/WASM engine; if it fails to load or run, a clear error is shown instead of silently falling back to a slower, less capable, separately-maintained engine that could drift out of sync (which happened more than once this session). The TS engine was later deleted outright once the Rust engine's search strategy diverged enough to make it a misleading "reference"
- **Architecture**: replaced the bounded-exhaustive set search (fixed-size pair/triple/quadruple enumeration + a fixed hill-climbing seed list) with a genetic/memetic search engine — an evolving population of builds (crossover, mutation, set-aware operators to assemble or combine multi-piece set bonuses) refined every generation by the same exhaustive-neighbor hill-climbing the old engine used, plus a guaranteed full polish pass at the end. Directly fixes a real, reported problem: very different priority weights kept recommending the same handful of items, because every candidate pool was built from the same heuristic ranking and then hard-truncated to its top 250 — an item outside that heuristic's top slice was NEVER considered, however well it scored for a specific request. Confirmed on the real catalog: weighting Vitality vs Strength vs Agility now produces builds that differ on 16-17 of 17 slots and strongly maximize whichever stat was weighted (previously much more similar)
- **Fix**: the search's own scoring function averaged how close each hard requirement was to being met, which treated "11 requirements each 90% there" as roughly equal to "10 fully met, 1 completely unmet" — no specific reward for actually CROSSING a threshold versus padding margin on ones already met. Added a bonus for each requirement fully satisfied, making "number of requirements met" the dominant signal. On the same demanding real 11-requirement case (reproduced from a comparable tool, see `docs/OPTIMIZER_ARCHITECTURE_PLAN.md`) this took the new engine from 5-7 of 11 (an earlier, honestly-reported regression against the previous engine's 8 of 11) up to matching it at 8 of 11 — and improved every other benchmark tested along the way
- **Fix**: the "Exo AP/MP/Range" checkboxes only ever raised the required minimum (to 12/6/6) without crediting the assumed bonus itself, quietly demanding more from items' own natural effects than the feature's own description promised ("include items with +1 AP exo-maged"). Now applies a flat +1 to whichever ring is equipped (forgemagie's Exo PA/PM/PO bonus can only go on a ring in-game), only when a ring is actually equipped
- **Feature**: the optimizer now reports live progress during the search — how many requirements are currently met, and a live-updating preview of the actual best build found so far (same card used for final results) — instead of a bare spinner for a search that can take minutes. A new "Use this result now" button stops the search at the next opportunity and jumps straight to the normal results screen with whatever was found, rather than an all-or-nothing wait for the full time budget
- Footer now includes a short disclaimer: Dofus Forge is not affiliated with Ankama Games (all 4 locales)
- Benchmarked against a real-world 11-requirement case: the engine's search strategy changed this release (see architecture notes above) — see `docs/OPTIMIZER_ARCHITECTURE_PLAN.md` for the full comparison and what's still open

## [0.3.75] — 2026-10-13
- **Fix**: loading a recommended build from the Forge didn't apply its "assume fully scrolled" state or clear stale forged runes on slots it changed — the loaded build's actual sheet silently stopped matching the numbers the Forge had just promised. Both are now applied on load
- **Fix**: targeting "HP >= X" alone (without also weighting Vitality directly) never spent a single characteristic point on Vitality, since the allocator only invests in characteristics that have their own weight — found while investigating a demanding multi-requirement combo that stayed unreachable even with a much deeper search; it wasn't a search-depth problem, Vitality was never being invested in at all. Vitality now rides along with a maxHp-only weight, the same relationship Power already has with elemental damage
- **Fix**: targeting two different hard-minimum characteristics at once (e.g. Strength >= X AND Vitality >= Y) could leave BOTH unmet, since the point allocator only maximized total weighted score and had no notion of "cross this specific threshold first" — it could pour the entire point budget into whichever characteristic had the better cost ratio, even past what it needed, starving the other. The allocator now reserves the minimum points needed for each characteristic's own hard minimum first (cheapest to satisfy first), before spending whatever's left the same way as before. Confirmed with a direct before/after test: the exact same request went from "one characteristic at 0" to "both satisfied"
- **Feature**: the Rust engine's search is meaningfully deeper by default (more hill-climbing seeds, larger candidate pools, more sweeps, deeper top-K for the triples/quads phases, a much larger time ceiling) — demonstrably finds fully-satisfying combinations for tight multi-requirement requests that the previous defaults could not reach at all. A stall-detector stops the search early once further seeds stop improving, so simple requests still resolve quickly; very demanding ones can now take up to a few minutes, by design — correctness over speed, per explicit priority
- **Feature**: the optimizer's loading screen now shows a forge-themed animated icon, rotating status messages, an elapsed-seconds counter, and (past 20 seconds) a note explaining that demanding requests take longer by design — replaces a bare spinner that gave zero sign of life during a long WASM run

## [0.3.74] — 2026-10-13
- **Fix**: the Rust/WASM engine could return an equip-condition-violating build as its "best" result — found on the real catalog, a request kept getting a build that equipped two "Miracle Man" Trophies (incompatible with any active set bonus) alongside a real multi-piece set, which the game disallows. Hill-climbing alone couldn't always escape this; added a dedicated repair phase that tries both legal alternatives (drop the Trophy, or drop the set) and keeps the better one. Mirrored in the TypeScript fallback engine
- **Feature**: the Rust engine now also searches exhaustive combinations of 4 different sets at once (not just up to 3), using the same bounded top-K technique as the existing triples phase
- **Fix**: the optimizer result card only ever showed up to 6 stats, silently dropping any hard requirement past the 6th if more than 6 were set as mandatory. Now every required stat is always shown
- **Feature**: the result card now shows a small badge on any equipped item that still carries forged runes (forgemagie) from a locked/kept slot
- Confirmed via a real-catalog benchmark that priority weights are correctly respected — weighting different stats produces genuinely different equipment (15-16 of 17 slots differ) and correctly maximizes the weighted stat

## [0.3.73] — 2026-10-13
- **Feature**: new `/privacy` and `/terms` pages (all 4 locales, statically pre-rendered + sitemap entries), covering data collection, cookies, Google AdSense advertising, GDPR/CCPA rights, user content, and acceptable use
- `public/ads.txt` added (was missing while the AdSense script was already live)
- Footer now links Privacy Policy, Terms of Service, and a contact email
- Build comments now have a "Report" link (mailto with the comment pre-identified) — basic abuse-reporting path for public user-generated content
- AdSense compliance self-audit: addresses the policy-center rejection by adding the legal pages, ads.txt, and a reporting path that were missing; consent for personalized ads in EEA/UK is handled via AdSense's own Privacy & Messaging feature (account-side, no code change)

## [0.3.72] — 2026-10-12
- **Feature**: Explore now shows a community stats bar — registered forgers, public builds, total builds created, total views, builds created this week, and total likes given — via a new single-round-trip `get_community_stats()` RPC (needs to be run once in the Supabase SQL Editor, see `supabase/schema.sql`)
- Also shows catalog size (total items & sets catalogued) — read directly from already-loaded game data, no extra query

## [0.3.71] — 2026-10-10
- **Feature**: the Rust/WASM optimizer engine (`rust-optimizer/`) is now live — the Forge tries it first and only falls back to the original TypeScript engine if WASM fails to load or run for any reason (older browser, blocked asset, a bug). Works identically in every locale (the engine always operates on English item data regardless of UI language, same as the TS engine always did). The Rust engine additionally searches exhaustive triples of sets (not just pairs), confirmed on the real catalog to find legal builds the TS-only engine cannot reach
- No build-pipeline changes: the compiled `.wasm` ships as a plain static asset (`public/wasm/`), the same way the existing JSON game data already does — nothing new required in CI or the Cloudflare deploy

## [0.3.70] — 2026-10-10
- **Feature**: the optimizer now also decides characteristic point allocation (Vitality/Wisdom/Strength/Intelligence/Chance/Agility), not just equipment — previously it only ever searched gear and left points exactly as they sat on the sheet, so a fresh build with zero points allocated got evaluated (and recommended) with zero points spent anywhere. Uses a greedy weight-per-cost algorithm against each characteristic's real point-cost curve, which is the provably optimal solution for this kind of allocation problem. If no characteristic has a priority set, the existing allocation is left untouched rather than wiped. Loading a recommended build now also applies its point allocation, not just its equipment
- Confirmed via real-catalog diffing that the 5 returned results are genuinely different builds (4–12 equipment slots differing between most pairs) — not a search getting stuck, even for very demanding multi-constraint requests where several slots converge on the same best-in-slot pick

## [0.3.69] — 2026-10-10
- **Fix (major)**: a Game Master test item (ankama_id 9031, +300 to every characteristic) was leaking straight through the optimizer's "non-obtainable" filter for every non-English player. The filter matched by name text ("(GM)"/"(Gms Only)"), but the per-locale name overlay (engine data stays English, only the display name is translated) strips that marker entirely in Spanish/French/Portuguese — e.g. the same item shows as plain "Anillote del Maestro Jambo" in Spanish with no marker at all. Switched the filter to match by ankama_id (stable across every locale) instead of translated text — the authoritative check now, with the name regex kept only as a secondary net. Two more items had the same leak (id 34569 in ES/FR/PT, id 7913 in PT) and are now caught too
- **Fix**: forged rune ("forgemagie") bonuses on kept/locked gear were never included in the optimizer's calculations at all — a build with runes applied to an unchanged item was silently undercounted by however much those runes added. Now included for locked slots (a slot still being searched gets a new item with no rune applied yet, so nothing speculative is invented there)
- **Fix**: Power (Potencia) was only ever valued if the user put an explicit priority on "Power" itself — since Power amplifies every element of damage it's paired with, an item trading a little requested elemental damage for a large Power bonus could lose to a worse item just because nothing was "watching" Power. It now rides along with whichever elemental damage stat has the highest priority, unless Power has its own explicit priority to respect instead
- **Change**: removed the "I have a Dofus subscription" checkbox — this is a theorycrafting tool, not a live "can I equip this right now" check, so subscription-gated items are no longer excluded at all
- **Feature**: the optimizer config screen now shows a small summary of the build it's calculating from (level, allocated characteristic points, which ones are scrolled) — these were already applied automatically, this just makes it visible instead of invisible

## [0.3.68] — 2026-10-10
- **Fix**: the optimizer could look "stuck" on the same picks no matter what target was requested — hard constraints (user minimums and the Exo AP/MP/Range floors) only ever gave an all-or-nothing ranking bonus, so if no candidate happened to satisfy every single one at once, there was zero signal pushing the search closer (Exo AP/MP/Range in particular carry no scoring weight on their own). Replaced with a continuous 0–1 satisfaction measure (average fulfillment across all hard constraints) so the search now has a real gradient to climb toward feasibility instead of only ever falling off an all-or-nothing cliff. Confirmed against the real catalog: a combined "7000 HP + 1000 Strength + full Exo" request used to return the exact same build regardless of the numbers asked for; it now hits Strength/AP/MP/Range exactly and only falls short on HP, which is a genuine multi-constraint trade-off, not a stuck search
- **Fix**: item equip conditions beyond simple characteristic checks were silently ignored — "Be level {0} or higher" (a character-level gate, distinct from item level) is now checked against the build's level; "Be subscribed" (requires an active Dofus subscription, which this app can't verify) now excludes those items by default, with an opt-in checkbox for players who do have one; "Set bonus" (the condition real Trophy items carry — incompatible with having a 2+ piece set bonus active anywhere else) is now checked against the build's actual set-piece counts
- **Feature**: "Assume fully scrolled" checkbox — lets the optimizer calculate as if every characteristic were scrolled without first setting that up on the sheet itself
- **Fix**: clearing a stat's minimum back to empty now also resets its priority weight — previously the stat card stayed "active" with a leftover weight and no visible reason why

## [0.3.67] — 2026-10-10
- **Fix**: the optimizer never validated items' own equip conditions (e.g. "Strength > 100") against the build — it could recommend an item the character doesn't actually qualify to wear. A build whose equipped items fail their own conditions is now treated as a hard-constraint failure, same as an unmet user-requested stat minimum, so it never outranks a legal build
- **Feature**: the Forge now requires a class before showing the stat configuration screen — opening it with no class selected shows a gold "locked" gate with the character picker embedded directly, auto-advancing the moment a class is chosen
- **Change**: the "Exo AP/MP/Range" checkboxes moved out of the generic top bar into their own clearly-labeled "Forgemagic" section, with a hint pointing to the Combat stat group for Summons and other combat stats that don't have a single universal hard cap like AP/MP/Range do

## [0.3.66] — 2026-10-10
- **Fix**: the optimizer could silently cap results well below what's achievable (e.g. a high Strength target reported unreachable when it wasn't) — the coordinate-ascent polish phase, the only phase that goes beyond "single best item per slot", was skipped entirely whenever the earlier set-search phase ran long enough to hit the time budget. That phase now always gets to run, with the set-search phase getting only a portion of the total time budget so there's always time left for it

## [0.3.65] — 2026-10-09
- **Rewrite**: the build optimizer ("la forjadora") was rebuilt from scratch — the old beam search scored items one at a time, so it could never "see" the value of a set bonus (which only appears once specific pieces are equipped together) until it had already discarded the pieces that would've made it possible. The new engine: (1) tries every single set, AND every pair of sets, explicitly — not sampled, all of them — filling every other slot with the best item for it and scoring the whole thing with the real stat engine; (2) then polishes the best candidates with coordinate-ascent hill-climbing (re-trying every item in every slot against the real computed stats) to catch the other thing a simple fill can't see: hard stat caps, where a second "+1 AP" item can be worthless once AP is already maxed elsewhere, depending on the rest of the build
- **Fix**: a handful of Game Master/QA-only items with absurd stats (one ring grants +300 to every characteristic) were reachable by the optimizer because the old obtainable-item filter only matched the French "(MJ)" marker, never the English "(GM)"/"(Gms Only)" ones actually present in the data it uses
- **Fix**: the "Exo AP/MP/Range" checkboxes were captured by the UI and sent to the optimizer but never actually used by it — toggling them did nothing. Now they apply the real 12 AP / 6 MP / 6 Range floor as a hard requirement
- **Feature**: stats can now be prioritized (0–5, independent of any hard minimum) instead of every configured stat silently becoming an all-or-nothing requirement — previously there was no way to say "maximize this" without also forcing a minimum floor on it
- **Feature**: results go from 3 to 5, picked to differ from each other by several equipment slots so they're genuinely different builds, not near-duplicates
- Added an automated test suite for the optimizer (`src/engine/__tests__/optimizer.test.ts`, 19 tests) — including a deterministic regression test proving it assembles a weaker-individually set over stronger standalone items when that set's bonus makes it the better pick, plus invariant checks (no duplicate rings/dofus, locked slots respected, level cap respected, banned items never appear) run against the real item catalog

## [0.3.64] — 2026-10-09
- **Change**: the account menu dropdown no longer repeats your username/display name at the top — just "Edit Profile" and "Sign Out"
- **Feature**: on the Account page, your username now links to your public profile, a "member since" date shows under it, the builds count links to My Builds, and the followers/following counts open a popup listing those accounts
- **Fix**: `profiles.builds_count` had drifted out of sync with actual build rows for accounts created before the count-sync trigger existed — needs a one-time manual SQL fix (see below), not something the app code could correct on its own

## [0.3.63] — 2026-10-09
- **Feature**: forgot-password flow — a "Forgot your password?" link on sign-in sends a reset email (Supabase `resetPasswordForEmail`, Turnstile-protected), and following that link opens a dedicated "set a new password" modal automatically
- **Feature**: change password while signed in, from the new Account page's Security section
- **Feature**: password fields across the app (sign in/up, forgot/reset, change password) now have a show/hide eye toggle
- **Change**: "Edit Profile" is no longer a small popup — it's now its own page (`/account`), with a bigger premium layout (hero card with avatar/stats, sectioned profile + security panels) instead of a cramped modal
- **Security**: hardened the Account page's avatar preview — `avatar_url` is now sanitized (restricted to http/https) at the point it enters component state, not only at the `<img src>` render site, closing a CodeQL `js/xss-through-dom` finding by construction instead of relying on a render-time check the analyzer couldn't verify

## [0.3.62] — 2026-10-09
- **Fix**: the Level input (class picker, both the compact header and the initial "no class selected" screen) couldn't be cleared to type a new number — deleting the digit set the store to 0, which the store immediately clamps back to 1, so the input re-rendered as "1" before the next keystroke landed, making e.g. "45" impossible to type over "1". Buffers the typed value locally while focused and only commits (re-clamped to 1–200) on blur/Enter, same fix as the earlier rune-value inputs
- **Fix**: in the Sets catalog, clicking a set card to auto-equip it, or clicking "Equip All" inside a set's detail view (opened via the 👁 icon), left the Sets catalog modal open behind the result instead of returning to the planner — `SetDetailModal` already supported cascading its close up to a parent (used by the item catalog), but `SetsCatalog.tsx` never wired it up

## [0.3.61] — 2026-10-08
- **Fix**: after a build was edited, its shared image could keep showing the old stats for up to a day — Discord, WhatsApp, etc. cache link previews by the exact image URL, and ours never changed between edits. The image URL now carries `?v=<updated_at>`, so it changes automatically whenever the build changes, busting both our own edge cache and any link-preview cache

## [0.3.60] — 2026-10-08
- **Fix**: the build-share image showed wildly wrong stats (e.g. 8 AP instead of 12, 995 Vitality instead of 4,395) for any build viewed through a non-English locale (`/es/build/...`, `/fr/...`, `/pt/...`). The Worker fed `computeStats()` the localized equipment/sets JSON directly, but the stat engine's `STAT_MAP` only recognizes English effect names (`Vitality`, `Strength`, ...) — localized names like `vitalidad`/`fuerza` matched nothing, so every item's bonus silently vanished and only base characteristic points showed. The client has always avoided this (`store/dataStore.ts` loads English data for the engine and only overlays translated names for display); the Worker now does the same — stats always computed from English data, requested locale only relabels item names

## [0.3.59] — 2026-10-08
- **Fix**: the dynamic build-share image (`/og/<lang>/<id>.png`, shown when a build link is pasted in Discord/WhatsApp) ignored Magesmithy rune bonuses entirely — AP/MP/HP/Range and characteristics only reflected base equipment, not any forgemagie added on top. The Worker's compact build snapshot type was missing the `r` (rune) field the main app already encodes; now decoded and fed into the same stat engine the planner uses
- **Fix**: the Discord release-notes workflow (added in 0.3.58) crashed on its first real run — the changelog body contains backticks and other markdown, and splicing it straight into the `run:` shell script via a template expression let bash treat those backticks as command substitution, breaking the whole script. The changelog text is now written to a file and read with `jq --rawfile`, never passed through shell interpolation
- **Fix**: six characteristic icons (Vitality, Wisdom, Strength, Intelligence, Chance, Agility) in that same image showed stale/wrong icons — a leftover batch of incorrectly-converted PNGs in `public/data/stats/` that don't match the real `.webp` icons the app actually uses. Removed those stale files and regenerated correct ones (converted straight from the real `.webp` source) in `public/data/stats-og/`, which the Worker now always reads from for every stat icon
- **Fix**: the equipment list in that image was hard-capped at 11 rows in a single column, silently cutting off builds with more items (dofus 5/6, pets, mounts, etc. would vanish past that line). Rebuilt as a 2-column layout with no cap — all equipped slots now show

## [0.3.58] — 2026-10-08
- **Fix**: GitHub Releases now post a real Discord embed (version + full changelog body) via a repo webhook, instead of Discord's own `/github` webhook integration which only showed a bare one-line "new release published" message
- **Fix**: `og-preview.png` (the social-share image for the root site, shown when the home link is pasted in Discord/WhatsApp/etc.) still showed the old `wembie.github.io/dofus-forge` URL and stale item/set counts (4,356 items · 247 sets) baked into the image; now shows `dofusforge.com` and the real current counts (4,095 items · 940 sets)
- **Perf**: converted that image from an uncompressed 489KB PNG to an optimized JPEG (`og-preview.jpg`, ~64KB, same visual quality) — updated `og:image`/`twitter:image`/schema.org meta tags in `index.html` accordingly
- **Security**: removed a debug fallback in the Worker's OG-image route that leaked a private build's name (and the Supabase response body) in a plaintext 500 response when a build was private — now returns a plain 404
- **Security**: the same route's error handler no longer returns the raw stack trace to the client on failure — it's logged server-side and a generic 500 is returned
- **Security**: added `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy` headers to every Worker response
- **Change**: updated the Discord invite link in the site footer

## [0.3.57] — 2026-10-08
- **Change**: added a Discord link to the site footer, on its own line below the credits row

## [0.3.56] — 2026-10-08
- **Fix**: pasting a published build's short link (`/build/<id>`) into the Compare panel's "Build B" field silently failed — only the long `?b=` encoded link worked. Both formats (and a bare build id) now work
- **Feature**: the Compare panel can now load "Build B" directly from your real saved builds (Explore/My Builds), not just an old local-only list that's been empty for most people since builds moved to the cloud

## [0.3.55] — 2026-10-08
- **Feature**: added Cloudflare Turnstile captcha to sign-up and sign-in, protecting those endpoints from bots — the challenge must pass before the form can submit, and the token is single-use (a fresh one is required after a failed attempt)

## [0.3.54] — 2026-10-07
- **Change**: the build detail page now shows its creation date next to the owner/like/view row, matching the build card
- **Change**: comments now show a date + time next to the username — a date alone couldn't tell two same-day comments apart

## [0.3.53] — 2026-10-07
- **Change**: build cards in Explore and My Builds now show the creation date

## [0.3.52] — 2026-10-07
- **Fix**: "Equip All" from a set link inside the item catalog closed the set modal but left the catalog open behind it, instead of returning to the main planner
- **Fix**: the set bonus detail showed every reached tier as "Active" at once (e.g. both 2pc and 3pc on a fully-equipped 3-item set) — Dofus 3 set bonuses aren't cumulative across tiers (only the highest one applies, same as the actual stat calculation), so only the highest reached tier is marked Active now

## [0.3.51] — 2026-10-07
- **Change**: "Equip All" in the set detail modal now closes the modal and returns to the planner — it used to leave you to close it by hand after it already did what you came there for
- **Change**: moved the "Equip All" button down next to the Items section, instead of at the very top of the modal
- Design review by Living-Legend

## [0.3.50] — 2026-10-07
- **Design**: removed the gold top-border accent that every panel card had by default across the whole app (set cards, spell cards, etc.) — a leftover templated look, flagged in design review. All 4 sides are now the same neutral color unless explicitly requested
- **Fix**: the Normal/Crítico damage columns in the spell panel were stretched across the full row width, leaving a large empty gap between the two numbers instead of sitting together like a real table
- Design review by Mila

## [0.3.49] — 2026-10-07
- **Fix**: the rune value input in the Forgemagie panel forced a minimum of 1 the instant it was cleared, making it impossible to delete the number and type a new one from scratch — the field now allows clearing to empty/0, and "Add" is disabled while it's empty or 0
- **Change**: "% Critical" moved from the Damage section to the Primary section in the rune panel

## [0.3.48] — 2026-10-07
- **Fix**: loading a build into the planner ("Cargar" from My Builds, or from a build's own page) could show the "Untitled build…" placeholder instead of its real name — the snapshot's own embedded name can be stale for builds saved before the name was synced back into the store on publish. Now uses the build's real name (the DB column) directly
- **Fix**: loading a build into the planner and then refreshing the page before publishing again silently created a duplicate build instead of updating the original — the planner had no way left to recover which build it was editing after a refresh. Now routed through the same URL mechanism a shared build link already restores from, so it survives a refresh from the first navigation

## [0.3.47] — 2026-10-07
- **Feature**: shared build links (`/build/:id`) now unfurl with a real, build-specific preview image on Discord/WhatsApp/X/Facebook — build name, class portrait, level, equipped items with their icons, AP/MP/HP/Range, and characteristics, rendered at the edge (Cloudflare Worker, satori + resvg) and cached. Title/description also now reflect the actual build instead of generic copy, injected server-side via `HTMLRewriter` so crawlers see correct metadata without running JS
- **Fix**: shared build page `<title>` now includes the build's own name (when set) instead of only "`<Class>` build (level `N`)"
- **Fix**: after publishing or updating a build, the name typed into the Publish modal never made it back into the planner's own build-name field — it was only sent to Supabase, so the header still showed the placeholder ("Untitled build…") right after a successful publish, even though the build was saved correctly under the real name

## [0.3.46] — 2026-10-06
- **Fix**: some items' special ability text showed raw unresolved markup instead of a clean description — e.g. boots showing `{{spell,31858,1::Clarividencia de Meriana}}` literally instead of just "Clarividencia de Meriana". Ankama's API embeds a clickable in-game link reference in that text (`{{category,id,grade::display name}}`), which our plain-text rendering has no way to resolve — now stripped down to just the display name at the data-normalization step. Affected 74 items in the catalog

## [0.3.45] — 2026-10-06
- **Fix**: equipment/sets are finally back on Dofus **3.7.1.0** with real stats — `api.dofusdu.de` fixed the effects outage on their end (reported to them directly; fixed same day). Re-ran the normal `pnpm fetch-data` against the REST API, no code changes needed — confirmed byte-for-byte consistent with items whose stats were already known (Twiggy Sword, Age-Old Amulet). 4073/4095 items now carry real effects, 527/940 sets have bonuses

## [0.3.44] — 2026-10-06
- **Fix**: the equipment/sets endpoints on `api.dofusdu.de` (our third-party game data provider) stopped returning any `effects` at all for any item as of the Dofus 3.7 rollout, on both the bulk list and single-item detail endpoints — every item in the catalog (4095/4095) came back with zero stats. Verified directly against the live API, with no query parameter restoring it — an outage on their side, not something fixable by calling it differently. Rolled equipment/sets/consumables/index back to the last known-good **3.6.12.16** data while the provider's outage lasts
- Spell data and class/stat images stay on **3.7.1.0** — that source (GitHub game-data releases, not this REST API) is unaffected
- A same-day attempt to source equipment/sets from that raw GitHub data too (bypassing the provider entirely) didn't hold up well enough once in daily use, so that approach was reverted — staying on the REST API and waiting for `api.dofusdu.de` to fix the outage instead. Re-run `pnpm fetch-data` once it does; nothing else needs to change on our end

## [0.3.43] — 2026-10-06
- **Chore**: refreshed game data to Dofus **3.7.1.0** — real content changes this time: equipment catalog 4356→4095 items, sets 931→940 (not just a version-string bump like the previous 3.6.12.16 refresh). *(Superseded for equipment by 0.3.44 — see above.)*
- **Fix**: spell effect extraction (`scripts/fetch-spells.ts`) silently broke for this version — the game's raw data renamed the per-effect type field from `effectId` to `actionId` (same numeric ids, confirmed against the effect registry's own unrenamed `id` field), so every ID-based check (trap/glyph damage, push, AP/MP steal, erosion, stacking spell buffs) was comparing against `undefined` and failing. Trap/glyph placement damage resolution dropped from ~172 to exactly 0 under the old field name — a real regression for every trap/glyph spell (Sram, Sadida, Feca, etc.), not just a cosmetic change. Fixed by reading `actionId` instead; verified in the actual rendered Spells panel that trap damage (e.g. Sram's "Miry Trap" 33–37, "Malevolent Trap" charge tiers) displays correctly again
- **Fix**: `scripts/fetch-images.ts` used a shell `mv` command to rename extracted files, which only works under a Unix-like shell — failed outright on a plain Windows `cmd.exe`/PowerShell invocation of the ETL script. Switched to `fs.renameSync`, which works identically regardless of which shell runs the script

## [0.3.42] — 2026-10-05
- **Fix**: the previous fix didn't go far enough — the account menu and your own public profile page (`/u/:username`) still showed the optional display name as the PRIMARY name (e.g. "Juan"), with the username only as a small subtitle. Per the same rule now applied everywhere else, the username is always the primary identity shown; the display name (if set) is now just a small secondary caption underneath it, never the headline
- **Chore**: refreshed game data to Dofus **3.6.12.16** (equipment, sets, mounts, spells, stat/class images) — item/set/mount catalog unchanged (4356/931/308), this was a game patch with no new equipment
- **Fix**: `scripts/fetch-images.ts` used a shell `mv` command to rename extracted files, which only works under a Unix-like shell — failed outright on a plain Windows `cmd.exe`/PowerShell invocation of the ETL script. Switched to `fs.renameSync`, which works identically regardless of which shell runs the script

## [0.3.41] — 2026-10-05
- **Fix**: the account menu (top-right corner) could show ONLY your optional display name, with no username visible anywhere — if you set a real name/alias, your actual public @username was effectively hidden from the one place you look at your own account most. The dropdown now shows your username underneath your name (same pattern as your public profile page), and the button's tooltip includes it too

## [0.3.40] — 2026-10-05
- **Fix**: build and comment attribution ("by X") showed the optional display name instead of the username — if you set a real name/alias in your profile, it replaced your public username everywhere your builds and comments appeared, contradicting the username field's own hint that it's "the name others will see". `BuildCard`, `BuildDetailPage` (build owner + comments) now always show the username, never the display name
- **Polish**: renamed the profile field from "Display name" to "Name (optional)" with a new hint clarifying it only shows on your own profile next to your @username, never as attribution elsewhere. Your own profile page and account menu are unchanged on purpose — showing your chosen name next to your @handle there is the intended feature, not the bug

## [0.3.39] — 2026-10-03
- **Feat**: new Settings option — "Characteristics side" — lets you move the planner's class/characteristics/stats sidebar to the left instead of the right (desktop only; mobile already stacks everything via tabs). Requested by a user whose friend has muscle memory for the sidebar on the left from other build planners. Persisted in `localStorage`, applies instantly without reload, same event-driven settings pattern as the existing theme/sound/cursor/particles toggles

## [0.3.38] — 2026-10-03
- **Perf**: fixed the item-picker modal freezing on low-end PCs, reported by a user whose friend's machine lagged badly whenever reopening the picker with a full set already equipped — turned out to be unrelated to set-completion and purely about how many items got mounted at once (the weapon slot alone has 769 matching items, all rendered as real, hover-handler-laden DOM nodes synchronously on every open)
  - Item grid now renders in pages of 20, growing via infinite scroll (`IntersectionObserver` on a sentinel, no new dependency) as you scroll, with a small loading spinner — opening any slot now mounts at most 20 cards instead of up to 769
  - Each card is now its own memoized component, so toggling a favorite or hovering one card no longer re-renders every other card in the grid
  - `content-visibility: auto` on each card so the browser skips layout/paint for ones scrolled out of view
  - Per-slot derived data (available sets/stats/types for the picker's filters) is now cached per equipment dataset instead of re-scanning the ~4300-item catalog on every single modal open
- **Perf**: fixed a broad Zustand subscription (`useBuildStore(s => s)` / `useBuildStore()` with no selector) in `BuilderPage`, `ShareBar`, `PublishModal`, and `ComparePanel` that re-rendered far more of the page than necessary on every build change (equip, scroll toggle, level, stat point…). The brand-link's "open current build in new tab" href needed the full build (only it does, so it's now isolated into its own small component); the rest only ever used the full state inside a click handler, so they now read it on demand via `useBuildStore.getState()` instead of subscribing to it

## [0.3.37] — 2026-10-03
- **Feat**: M64 — public site-wide build counter on `/about`, showing the total number of builds ever created (public + private combined), via a new `get_total_builds_count()` Postgres function. Built as `security definer` because `builds`' own row-level security only lets a regular query see public builds plus the caller's own — this function returns nothing but a single count, never row content, so bypassing RLS here can't leak anything private
- **Feat**: M64 — hard limit of 50 builds per account, enforced server-side with a `before insert` trigger on `builds` (checks the already trigger-synced `profiles.builds_count`, so no extra table scan). Enforced in the database, not just the UI, since a client-only check can be bypassed by calling the API directly. The Publish modal now shows a clear "limit reached, delete an old one" message when this hits
- **Feat**: M64 — publishing a build now defaults to **public** visibility instead of private, so new builds are discoverable in Explore by default
- Noted for later (not implemented): if the 50-build cap becomes a real problem for someone, a paid tier that raises it is worth evaluating then — tracked in `docs/ROADMAP.md`

## [0.3.36] — 2026-10-03
- **Feat**: proactive "update available" banner. A user reported getting stuck on `404.html`'s "Redirecting…" screen after a deploy with no way out besides manually typing a URL — likely a stale cached `index.html` referencing JS chunk filenames Vite had already deleted on the next build (every chunk is content-hashed, old ones aren't kept around). New `dist/version.json` (generated fresh on every build, from the same `VERSION` file `__APP_VERSION__` is baked from) is fetched with `cache: 'no-store'` on load, every 10 minutes, and whenever the tab becomes visible again — the case that actually matters, a build-detail tab left open across a deploy. On a mismatch, shows a dismissible banner with a reload button instead of letting the user hit the stale-cache failure the hard way
- **Fix**: `404.html`'s redirect now has a visible escape hatch — if the automatic JS redirect hasn't navigated away within 2.5s (same failure as above, or any other reason it stalls), a manual "Go to Dofus Forge" link appears instead of leaving the user staring at "Redirecting…" indefinitely

## [0.3.35] — 2026-10-03
- **Fix**: `translation.json` had no cache-busting — its URL (`/locales/{lang}/translation.json`) never changes between deploys, so the browser's normal HTTP cache could keep serving a pre-deploy copy for its whole `max-age` window after a new version shipped. Any key added or renamed in that window would render as the raw key string (e.g. a tooltip literally showing `build_detail_power_breakdown` instead of its text) until the cache naturally expired — this is almost certainly what made the previous version's new Power-breakdown tooltip look broken right after deploy. Fetch now appends `?v=${__APP_VERSION__}` (the same global already used elsewhere), so every version bump forces a fresh fetch instead of waiting out the cache
- Verified the Power-breakdown vs. scroll-badge tooltip split works as intended (nested `title` attributes, innermost wins): hovering the scroll icon specifically shows "Pergaminado (+1 por punto)", hovering anywhere else on the same row shows the Power breakdown — this was already correct in 0.3.34, the stale-cache bug just made it unreadable

## [0.3.34] — 2026-10-03
- **Fix**: `BuildDetailPage`'s characteristics grid showed the raw `Strength`/`Intelligence`/`Chance`/`Agility` values without the `Power` stat's bonus added in — these 4 double as their matching element's damage stat in Dofus 3, so `Power` boosts them directly. The planner's own `CharacteristicsPanel` already applies this (shown inline as "980 +290 =1,270"); `BuildDetailPage` was reading the unboosted base straight off the computed `StatBlock` and never added `Power` on top, under-reporting these 4 stats for any build with a `Power` source equipped
- **Polish**: unlike the planner (which shows the full "base +power =total" breakdown inline since you're actively tuning it), the read-only build page just shows the final total — the breakdown is a hover tooltip instead, since nobody's editing it. Verified end-to-end with Playwright using a real low-level item with a real `Power` effect (not a fabricated one): Agility showed the correctly-summed total, with "50 + 7 (Power)" in the tooltip; Vitality/Wisdom (unaffected by Power) got no tooltip

## [0.3.33] — 2026-10-03
- **Feat**: `BuildDetailPage`'s read-only characteristics grid now shows a small scroll icon next to any stat the build's author scrolled (pergamino) — this was only ever visible in the editable planner's own `ScrollToggles`, with no equivalent when viewing someone else's published build. `scrolled` is now computed in its own `useMemo` (just unpacking the snapshot's bitmask, no equipment/sets data needed) instead of being a throwaway local inside the `computedStats` memo, so it's available for display without changing what `recompute()` was already fed. Verified with Playwright with a known bitmask (vitality+wisdom scrolled, others not) — exactly those two rows show the icon

## [0.3.32] — 2026-10-03
- **Feat**: M52 — bookmarks. Save/unsave button on `BuildDetailPage` (next to Like, same optimistic update/rollback pattern), using the existing `build_bookmarks` table — its RLS is owner-only (`using (auth.uid() = user_id)`, unlike `build_likes`/`follows` which are publicly readable), so bookmarks are private by design, no change needed there
- **Feat**: new "Bookmarked" tab on `MyBuildsPage` (alongside the existing "My Builds" tab) listing everything the user has bookmarked — reuses `BuildCard` (the read-only Explore/profile card), not `MyBuildCard`, since these are other people's builds with no edit/delete/visibility controls to offer. Fetched lazily, only once the tab is actually opened
- **Chore**: `fetchMyBookmarkedBuilds` joins `build_bookmarks` to `builds` via `builds!inner(...)` using the same `LIST_COLUMNS` as every other build list query, ordered by when it was bookmarked (most recent first)

## [0.3.31] — 2026-10-02
- **Feat**: M51 — follow users. Follow/unfollow button on `/u/:username`, using the `follows` table and `profiles.followers_count`/`following_count` (already trigger-synced — no schema change needed, just the UI). Optimistic update with rollback on error, same pattern as the existing like button; disabled with a tooltip when logged out, hidden entirely on your own profile
- **Fix**: M50's search used `plainto_tsquery`, which only matches whole words — typing "Emp" would never find "Empujes" since it's not a complete word, which is a poor "as you type" search experience. Switched to a per-word prefix query (`word:*`, AND-joined) built manually and passed to `.textSearch()` with no `type` — still hits the exact same GIN index, no new migration needed. Considered plain `ilike '%x%'` for true substring matching instead, but there's no trigram index on `builds.name` yet, so it would force a full sequential scan on every keystroke; left as a documented follow-up if real substring matching (not just prefix) is wanted later

## [0.3.30] — 2026-10-02
- **Feat**: M50 — full-text search in Explore. Uses `builds.search_vector`, a `tsvector` column already generated and indexed server-side (`idx_builds_search`, a GIN index) — no schema change needed, zero extra write cost. Query via `.textSearch('search_vector', q, { type: 'plain', config: 'simple' })`, matching the exact config the column itself was generated with (no language stemming, since names/descriptions are free text in any of the app's 4 languages). Input is debounced 350ms — verified with Playwright that 4 rapid keystrokes fire exactly one network request, not four. Results stay ordered by whatever sort the user picked (rating/likes/recent/views); true relevance ranking (`ts_rank`) would need a dedicated RPC, out of scope for this pass
- First of the M50-M59 batch tracked in `docs/ROADMAP.md` for using the remaining unused Supabase tables — implementing one at a time

## [0.3.29] — 2026-10-02
- **Fix**: `BuildCard`'s whole-card gold border-glow fired on hovering the owner name too (both were inside the same `<div>` with the hover handler), making the username link look like part of the same click target as the build. Moved the hover handlers to the "go to build" `Link` specifically (via `buildHover` state instead of direct DOM mutation, since now two different zones need independent hover feedback) and gave the owner link its own distinct treatment — a small background chip + underline on hover — so the two destinations read as visually different kinds of links, not one blended surface
- **Fix**: the comment author's name on `BuildDetailPage` had an inline `style={{ color: 'var(--ink) }}` that permanently beat its own `hover:text-gold` Tailwind class — inline styles win over any stylesheet rule regardless of pseudo-state, so hovering it never visibly changed anything despite being a working link underneath. Replaced the inline color with the `text-ink` utility class so the `hover:` variant can actually take over; added `hover:underline` to both this link and the build-header owner link for clearer, consistent affordance that these are clickable

## [0.3.28] — 2026-10-02
- **Feat**: `BuildCard` (used by Explore, My Builds, and the new profile page) now also links its owner name to `/u/:username` — the previous version flagged this as a follow-up since the whole card was already a `<Link>` to the build, and nesting a second `<a>` inside it produces invalid, unreliably-clickable HTML. Restructured: the card's outer element is now a `<div>` carrying the hover/border styling, with two independent `Link`s inside it — one for the owner row, one wrapping everything else (portrait, name, equipment preview, stats) to the build detail. Verified with Playwright: zero nested anchors, both links navigate independently

## [0.3.27] — 2026-10-02
- **Feat**: new public profile page at `/u/:username` — routed by username, never the internal uuid, even though `profiles` is already publicly readable (`for select using (true)`). Shows username, avatar, join date, and three stats: public builds count, total likes received, and comments posted — all computed from what the user published themselves. Deliberately excludes anything about their activity on OTHER people's content (likes/ratings given), since that's browsing behavior, not something they created; this was an explicit scope decision, not an oversight
- **Feat**: the build owner's name and each comment author's name on `BuildDetailPage` are now links to their `/u/:username` profile (previously plain text) — the only entry points into the new page besides typing the URL directly
- **Perf**: profile stats are a separate lightweight query (`fetchUserPublicStats` — just `id, like_count` for aggregation) instead of pulling full build rows (snapshot JSON included) just to count them. The profile's build list itself reuses `fetchPublicBuilds` (now also accepting a `userId` filter) with the same pagination/page size Explore already uses, instead of fetching up to 60 builds with full snapshots in one shot — a user with many public builds doesn't load snapshots for builds that aren't even visible yet
- **Chore**: comment counts are scoped to comments left on `visibility = 'public'` builds only (`build_comments.builds!inner(visibility)` filter) — comments on private/unlisted builds aren't inferable from a public profile even as a bare number
- Not added to `sitemap.xml`/postbuild static generation — same reasoning as `build/:id`: unbounded, DB-backed, no way to enumerate every username from a static sitemap. Discoverable via the new links on `BuildDetailPage` instead

## [0.3.26] — 2026-10-02
- **Fix**: `LanguageSwitcher` (used by the Settings panel on every page) always navigated to the bare language root, regardless of the page you were actually on — switching language from `/classes/cra` or `/about` bounced you back to the planner. Same failure mode as `RootRoute`'s redirect bug fixed in 0.3.21, just in a different component: hardcoded `/` or `/${code}/` instead of preserving `location.pathname`'s sub-path. Now strips the current language prefix (if any) and re-prefixes with the new one, keeping you on the same page. Verified with Playwright: `/es/classes/cra/` → FR now lands on `/fr/classes/cra/`, not `/fr/`
- **Polish**: `ClassGuidePage`'s spell cards were cramped and unclear — bare icon+number badges with no labels, a 2-column grid kicking in at `sm` (too narrow, squeezing descriptions into awkward wraps). Reworked: grid now goes 2-column at `lg` instead of `sm`, more padding, and every stat is labeled in words (AP/Range/Damage + element name) instead of bare icons — a cold visitor from Google has no reason to already know this app's icon language. Added a grade badge ("Lvl 3 (max)") next to each spell name and a one-line note clarifying the numbers are base values at max spell level, not live stat-adjusted damage

## [0.3.25] — 2026-10-02
- **Fix**: `AboutPage`'s class list always showed the English/display name from `classData.ts` regardless of the active language (e.g. "Sacrier" on the French page instead of "Sacrieur") — it read `CLASS_DATA[].name` directly instead of going through the existing per-language resolver (`resolveClassName`, already used by `ClassPicker`/`BuildCard`/etc. since an earlier version). Root cause: `AboutPage` never called `useLoadGameData()`, so `classNames` (the per-language name table) was never loaded, and the resolver's fallback (the English name) was all it ever had. Now loads the data and resolves names correctly — verified es/fr now show Sacrógrito/Sacrieur, Hipermago/Huppermage, etc. instead of the same English list on every language
- **Feat**: new `/classes/:id` page — a standalone, read-only spell guide per class, distinct from the planner's `SpellsPanel` (which needs a full build — equipped items, allocated characteristics — to compute live damage numbers). Shows each spell's base data instead: name, description, AP cost, range and raw min–max effect numbers at max grade, no build required. Pilot: only Cra/Ocra/Crâ for now (`src/pages/ClassGuidePage.tsx`, linked from `AboutPage`'s class list via `CLASS_GUIDE_PILOT`) — real indexable content per class is a strong long-tail SEO play ("[class] dofus spells"), but 19 classes × 4 languages is the biggest page-count jump yet, so validating the format on one class first before generating the other 18
- **Fix**: an invalid `/classes/:id` showed the build-detail page's "this build doesn't exist" copy (reused by mistake) — now has its own "this class doesn't exist" message
- **Chore**: `scripts/postbuild-lang-pages.mjs` and `sitemap.xml` extended for `/classes/cra` (all 4 languages + the `/en` mirror)

## [0.3.24] — 2026-10-02
- **Fix**: the previous version only trimmed the homepage's marketing block (removed the features grid and "how it works" list) but left the intro paragraph, class list and FAQ behind — the actual ask was for NONE of it to live on the planner anymore, all of it on `/about`/`/how-to-use` instead. `SeoContent.tsx` deleted entirely; the remaining class list (with its real `?class=` deep links) and FAQ (with its `FAQPage` JSON-LD) moved into `AboutPage.tsx`, joining the features grid that was already moved there last version. The planner's homepage now has zero marketing copy below it — just the tool and the footer

## [0.3.23] — 2026-10-02
- **Fix**: `ShareBar` rendered its own "My Builds" link right next to `BuilderPage`'s own header nav/mobile-menu/command-palette "My Builds" entries — same destination, shown twice side by side on wide viewports. Removed the `ShareBar` copy entirely (it's only ever mounted inside `BuilderPage`, so nothing lost); `ShareBar` now only has Export and Share
- **Feat**: proper favicon for search engines — added PNG fallbacks (`favicon-48.png`, `favicon-192.png`, `apple-touch-icon.png`, rendered from the existing `favicon.svg` via a Playwright screenshot since no image-conversion tool is available) alongside the SVG. Per Google's favicon guidelines (square, multiple of 48px, referenced via `<link rel="icon">`), the SVG-only setup was a plausible reason Google was showing a generic fallback icon/site name ("GitHub Pages documentation") for this freshly-indexed site instead of Dofus Forge's own branding
- **Feat**: added a `WebSite` + `Organization`(`logo`) JSON-LD block to `index.html`, separate from the existing `WebApplication` entry — gives Google an explicit site name and logo to resolve instead of falling back to a generic label while the site is still thinly crawled
- **Polish**: `SeoContent.tsx` (the block below the planner on the homepage) duplicated content that now has its own, more complete pages — the "What you can do" features grid and the 4-step "How it works" list. Removed both from the homepage (kept: the one-line pitch, the class list with its `?class=` deep links, and the FAQ — none of those are duplicated elsewhere) and added About/How to Use links to its CTA row. The features grid itself wasn't just deleted — moved into `AboutPage.tsx` (its "what you can do" section), since it was better-written there than inventing something new for About

## [0.3.22] — 2026-10-02
- **Feat**: two new pages, `/about` and `/how-to-use`, in all 4 languages — real content (not a stub): About covers why the tool exists, where the data comes from, free/no-account model and who makes it; How to Use is an 8-step walkthrough of every real feature (class/level, equipping, stats/set bonuses, forgemagie runes, the optimizer, compare, share/publish, My Builds), each step naming the actual UI control. Both get their own `usePageSeo` title/description and are in `sitemap.xml`
- **Feat**: new `SiteFooter.tsx`, shared by the planner, Explore, My Builds, build detail, About and How to Use — a consistent internal-link nav (Home/About/How to Use/Explore/My Builds) on every page instead of only the planner having a footer. Replaces `BuilderPage`'s inline footer
- **Feat**: `SiteHeader`'s mobile menu and command palette (`Ctrl/Cmd+K`) gained About/How to Use entries; `BuilderPage`'s own header menu/palette too
- **Fix**: `SiteHeader`'s brand mark was an `<h1>`, duplicating the real page `<h1>` on every page it's mounted on (Explore, My Builds, build detail already had this; About/How to Use would have too) — demoted to a `<span>`, each page keeps exactly one `<h1>`
- **Fix**: `RootRoute`'s language-preference redirect hardcoded a trailing `/`, silently dropping the actual sub-path (`/explore`, `/how-to-use`, etc.) and bouncing a returning non-English visitor to the bare language root instead of the page they actually requested — only became obvious once there were sub-routes worth deep-linking to directly. Now preserves `location.pathname`
- **Chore**: removed the "not affiliated with Ankama" / Ankama-attribution disclaimer entirely (previous `disclaimer` i18n key and footer line, plus that framing from the new About copy) — explicit request, previously used as standard fan-project trademark-safety boilerplate
- **Chore**: `scripts/postbuild-lang-pages.mjs` refactored into one `generateRoute(slug, meta)` helper instead of duplicated per-route loops, and extended to also generate `/about` and `/how-to-use` static files (all 4 languages + the `/en` mirror) so they get a real 200 on GitHub Pages like every other route since 0.3.21

## [0.3.21] — 2026-10-02
- **Fix**: every route under a language prefix (`/explore`, `/my-builds`, `/build/:id`) inherited the homepage's title/description/canonical — `LangRoute` set them once for the whole layout and no page ever overrode them. Replaced with `usePageSeo(lang, path, opts)` (`src/seo/useSeoMeta.ts`), called by each page with its own path so canonical/hreflang/og/twitter meta are now correct per route instead of all pointing at `/`. `BuildDetailPage` gets a build-specific title/description (class + level); `MyBuildsPage` (private, auth-gated) now sends `noindex, follow` since there's nothing public to rank there
- **Fix**: `/explore` and `/my-builds` had no physical file on GitHub Pages — only the language roots (`/es/`, `/fr/`, `/pt/`) got a pre-generated `index.html` after the `0.3.x` fix for that; sub-routes still 404'd on direct load/crawl (same failure mode, never extended). `scripts/postbuild-lang-pages.mjs` now also generates `dist/<lang>/explore/index.html` and `dist/<lang>/my-builds/index.html` for all 4 languages, each with correct baked-in title/description/canonical/hreflang (and `noindex` for `my-builds`) — Google can't index a 404-status page regardless of its body, so this was silently blocking `/explore` (public, meant to be found) from ever ranking
- **Feat**: added a crawlable "what is this / features / classes / how it works / FAQ" content section (`src/components/SeoContent.tsx`) below the planner on the homepage, with a `FAQPage` JSON-LD block — the planner itself is a canvas-driven tool with almost no indexable text, so this is the only real keyword-matching copy Google has to rank the site against queries like "dofus build planner" or "dofus sets". Content in all 4 languages. The classes section links to the planner with `?class=<id>`, a new real deep-link (`BuilderPage.tsx` reads it on mount and preselects that class via `setClass`, skipped once a build is already underway) — not just decorative text
- **Fix**: `index.html`'s static `og:locale` was `es_ES` as primary with `en_US` as the only alternate — backwards, since the root `/` (and `x-default` hreflang) serves English. Now `en_US` primary with `es_ES`/`fr_FR`/`pt_PT` as alternates, matching the JSON-LD `inLanguage` order
- **Chore**: `sitemap.xml` now lists `/explore` in all 4 languages (public, meant to be indexed). `/my-builds` deliberately excluded (private) and `/build/:id` deliberately excluded (DB-backed, unbounded ids — no way to enumerate them from a static sitemap without a build-time Supabase export); those stay discoverable via internal links from Explore instead
- **Chore**: expanded `index.html`'s JSON-LD (`keywords`, `featureList`) and the `<meta name="keywords">` tag with terms across all 4 languages (panoplies/forgemagie/équipement for FR, conjuntos/forjamagia/equipamento for PT, etc.) — low-impact on its own (Google has ignored the keywords meta tag for ranking since ~2009), kept for completeness; the real per-language signal is each locale's own title/description/content above
- **Feat**: `/en` is now also a reachable route (`App.tsx`), matching `/es` `/fr` `/pt` — kept `/` as the canonical English URL (no change to `LanguageSwitcher`/internal nav, still point at `/`). Every page under `/en/*` self-declares its canonical as the no-prefix URL (`usePageSeo`'s `PATH['en']` was already `''`), so this adds addressability without creating duplicate-content competition with `/`. `scripts/postbuild-lang-pages.mjs` generates real static files for `/en/`, `/en/explore/` and `/en/my-builds/` too, same as the other 3 languages

## [0.3.20] — 2026-10-02
- **Fix**: `MyBuildsPage`'s cards behaved differently from Explore's — clicking a card loaded it straight into the planner, skipping the detail/rating/comments view that Explore's cards go to. Unified: clicking a My Builds card now opens the detail page too, and loading it into the planner moved to an explicit "Editar" button in the card's footer

## [0.3.19] — 2026-10-01
- **Feat**: single "Ajustes" (Settings) panel, opened from a gear icon in both headers — consolidates language, theme, sound, magic cursor and particles into one place instead of separate loose icon buttons. Language reuses the existing `LanguageSwitcher`; theme/sound reuse `toggleTheme()`/`toggleSound()`
- **Feat**: magic cursor and particle field now each have a real on/off toggle (`src/lib/motionSettings.ts`, localStorage-persisted) — previously they only ever respected `prefers-reduced-motion`/`pointer: coarse` with no explicit user control
- **Chore**: removed the standalone `ThemeToggle`/`SoundToggle` button components — dead code now that everything lives in the Settings panel; their underlying `toggleTheme()`/`toggleSound()` functions are unchanged and still used by the command palette
- **Fix**: sound, magic cursor and particles defaulted to ON for first-time visitors — now OFF by default (theme was already dark by default, unchanged). A new visitor gets a quiet, static experience and opts in via the Settings panel, instead of sound/motion firing without ever having been asked

## [0.3.18] — 2026-10-01
- **Feat**: equipment slots now visually distinguish set items from regular items — a gold/water-tinted border+glow instead of the same flat gold treatment for everything. Note: this replaces "item rarity" from the original redesign spec — Dofus 3's data (confirmed via `scripts/fetch-data.ts`'s documented API schema, and the raw `equipment.json`/`index.json` payloads) has no rarity field at all, so a 7-tier rarity system would have been fabricated. Set membership (`item.set_id`) is the closest real signal available
- **Feat**: "Dofus Sanctum" — the 6 Dofus slots now pulse with a slow ambient gold glow when equipped (`--dofus-aura`/`dofus-pulse` keyframe), visually distinct from regular equipment slots, no new image assets required
- **Fix**: `stat-tick` keyframe existed in `index.css` since an earlier design pass but was never wired to anything — `StatValue.tsx` now flashes it whenever its value actually changes (equip/unequip/characteristic change), so stat changes have visible feedback instead of silently updating text
- **Feat**: `ItemCatalog` is now a true bottom-sheet on mobile (slides up from the bottom edge, rounded top corners, drag-handle affordance) instead of a floating panel with reduced insets — desktop keeps the floating-panel behavior
- **Feat**: command palette (`Ctrl/Cmd+K`) — a searchable list of the same actions already reachable through the header/menu buttons (navigate, publish, optimizer, sets, compare, undo/redo, reset build, theme), filterable by typing, navigable with arrow keys, run with Enter. Mounted in both `SiteHeader` (nav + theme) and `BuilderPage` (full action set). `ThemeToggle.tsx` exports a standalone `toggleTheme()` so the palette's "theme" command stays in sync with the header's own toggle button instead of going stale
- **Feat**: magic cursor — a small gold glow trails the real mouse cursor and expands over interactive elements. The system cursor is never hidden/replaced (accessibility: nothing is lost for assistive-tech or non-mouse users), and it's skipped entirely on touch devices and under `prefers-reduced-motion`. Position updates write straight to the DOM via a ref, never through React state, so mouse movement can't trigger re-renders
- **Feat**: ambient particle field — a hand-rolled canvas (no library, per this project's existing bundle-size-first stance) of slow-drifting gold motes behind all page content. Density scales with viewport area, capped at 42 particles; pauses entirely when the tab isn't visible; skipped under `prefers-reduced-motion`
- **Feat**: sound — equipping/unequipping gear and selecting a class now play a short synthesized tone (Web Audio oscillators, no audio asset files, ~0 KB added to the bundle). New mute/unmute toggle in both headers and a matching command-palette entry; off state persists in localStorage
- **Fix**: unrelated pre-existing React dev-warning in `EquipmentGrid.tsx` ("mix shorthand and non-shorthand properties") from setting both `background` and `backgroundImage` inline on the same element — merged into a single `background` shorthand with the solid color as the last layer. Found while testing the above, not part of the original redesign scope

This closes out the "big scope" items from the premium-redesign request (particles/cursor/sound/command-palette) that the original audit (`docs/REDESIGN_AUDIT.md`) recommended skipping for bundle-size/perf reasons — built anyway per explicit request, each kept as cheap and skippable as the pattern allows (no new dependencies, hard caps, reduced-motion/touch opt-outs, mute toggle).

## [0.3.17] — 2026-10-01
- **Fix**: every counter-sync trigger function (`sync_like_count`, `sync_rating_stats`, `sync_bookmark_count`, `sync_comment_count`, `sync_comment_like_count`, `sync_follow_counts`) ran as the calling user, not `security definer` — unlike `handle_new_user()`/`record_view()`, which already had it. Since these `UPDATE builds`/`profiles`/`build_comments` rows belonging to someone OTHER than the actor (liking/commenting/rating on someone else's build), the owner-only RLS `UPDATE` policies on those tables silently matched 0 rows whenever the actor wasn't the row's owner — no error, the counter just never moved. Confirmed live: a real comment from another user showed up fine, but `comment_count` stayed at 0. Added `security definer` to all 6 (left `sync_builds_count` alone — it only ever updates the actor's own profile, never broken). Needs these 6 functions re-run (`create or replace function ...`) once in the Supabase SQL editor to fix existing counts going forward (doesn't backfill already-wrong historical counts — those need a one-off recompute if it matters)
- **Fix**: below `sm`/`lg` breakpoints, the header's extra actions (`SiteHeader`'s Explore/My Builds nav at `sm`, `BuilderPage`'s Publish/Explore/My Builds/Optimizer/Sets/Compare/Undo/Redo at `lg`) were `hidden` with no replacement — on mobile and tablet there was no way to reach any of them besides the URL bar. New `components/HeaderMenuButton.tsx`, a small dropdown behind a hamburger icon, used in both headers for exactly the items that vanish at each breakpoint. `BuilderPage` also gained a desktop "My Builds" button next to Explore — it had none before, even at full width
- **Fix**: `SiteHeader`'s Explore/My Builds nav links looked identical regardless of which page you were actually on — added an active-route gold highlight (`useLocation().pathname`) to both the desktop links and the new mobile menu's items
- **Fix**: `MyBuildsPage`'s visibility button silently cycled private→unlisted→public with no way to see the other two options before clicking — replaced with a small dropdown showing all 3 explicitly, click one to switch directly
- **Fix**: `MyBuildsPage`'s delete button had the exact same faint color/weight as the safe view-detail/copy-link buttons next to it — now tinted `--negative` so a destructive, irreversible action doesn't blend in. Added explicit `aria-label`s to all 3 icon-only action buttons (previously only `title`, invisible on touch)
- **Polish**: `BuildCard.tsx` and `MyBuildsPage`'s cards were a bare flat `<div>` (flat background + 1px border) bypassing the app's own "forge" treatment used everywhere else (bevel shadow, gold-top border, glow on hover) — now use the same recipe as `Frame`, plus the build name promoted to bold gold text instead of the same weight as the class/level line beneath it
- **Fix**: on the build detail page, the average rating (header) and "your rating" stars (bottom of sidebar, separated by the whole equipment column) were split across the page — merged into one row directly under the average, so seeing a score and rating it are in the same place
- **Fix**: posting a comment gave no feedback beyond a briefly-disabled button — submit button now reads "Posting..." while in flight

## [0.3.16] — 2026-10-01
- **Fix**: `my_builds` i18n key was just "Builds" in all 4 locales (a leftover from the old cramped `ShareBar` button) — now "My Builds"/"Mis Builds"/"Mes Builds"/"Meus Builds", shown in `SiteHeader.tsx`'s nav
- **Feat**: `MyBuildsPage.tsx`'s cards gained a comment-icon button (`handleViewDetail`) that navigates straight to that build's detail page — previously the only way to reach a build's ratings/comments/likes from My Builds was to go through Explore and find it again manually, since clicking the card itself loads the snapshot into the planner (kept as-is, still the fastest path to editing)
- **Feat**: `MyBuildRow` (`features/builds/api.ts`) and `fetchMyBuilds()`'s select now also include `comment_count`, shown on the same cards next to rating/likes/views — lets you see at a glance whether a build has new comments worth checking before clicking through. `BuildRow`/`LIST_COLUMNS` already had `comment_count` from the original Explore work but `BuildCard.tsx` never displayed it — added there too, for the same reason

## [0.3.15] — 2026-09-30
- **Fix**: `ExplorePage.tsx`, `MyBuildsPage.tsx` and `BuildDetailPage.tsx` each built their own minimal header (just a "back to planner" link) — no logo, no way to switch language/theme, no account menu, no way to jump between Explore/My Builds without going back through the builder first. New `components/SiteHeader.tsx` — same brand/nav/language/theme/auth controls as `BuilderPage`'s header, without the build-editing tools — now shared by all three

## [0.3.14] — 2026-09-30
- **Feat**: replaced `BuildItemsList` (a flat row-per-item list, one iteration ago) with `BuildCharacterView.tsx` — the same character-centered arrangement as the live `EquipmentGrid` (portrait + name + level in the middle, `LEFT_SLOTS`/`RIGHT_SLOTS` columns, extras row, dofus row below), now exported from `EquipmentGrid.tsx` so both stay in sync. Hovering a slot shows `ItemHoverTooltip` same as before (runes/forjamago included)
- **Feat**: active sets now show on the build detail page. `SetBonusesPanel.tsx` split into a pure `computeActiveSets()` + `ActiveSetsGrid` (no store reads) reused by both the live panel (interactive, opens `SetDetailModal`) and the read-only detail page (`onOpenSet` omitted — a viewer clicking "view set" must never be able to equip/unequip into the *viewer's own* unrelated live build, which is what would've happened reusing the interactive panel as-is)

## [0.3.13] — 2026-09-30
- **Feat**: `BuildDetailPage.tsx`'s equipment grid replaced with `BuildItemsList.tsx` — full rows styled like `SetDetailModal`'s item list (image, name, level, up to 6 stat chips) instead of a bare icon grid. Hovering a row shows the same `ItemHoverTooltip` used everywhere else, now extended with optional `runes`/`forjamagoName` props so it also renders the magesmithy section (and "Modificado por: <craftsman>") when the snapshot has runes on that slot — previously only `EquipmentGrid`'s own duplicated inline tooltip could show that
- **Feat**: added the missing 6 base characteristics (Vitality/Wisdom/Strength/Intelligence/Chance/Agility) to the build detail page's stats panel — `StatsFromBlock` (reused from the live planner) only ever showed derived stats, never these, since the live planner shows them separately in `CharacteristicsPanel`'s allocation UI. Verified the whole page end-to-end with Playwright against a mocked build (real item ids, a rune, a craftsman name) since this sandbox has no network egress to the real Supabase project

## [0.3.12] — 2026-09-30
- **Polish**: `BuildEquipmentPreview.tsx` was a flat, cramped grid — bare squares with thin borders, 26px icons packed tight. Reworked to match `EquipmentGrid`'s actual slot styling: gradient background, gold glow border, inset shadow, subtle diagonal highlight overlay on equipped slots. Bumped card preview size 26px → 34px, gap 1.5 → 2
- **Feat**: `BuildDetailPage.tsx`'s compact 4-badge/6-characteristic summary replaced with the real `StatsPanel` — `StatsFromBlock` (the pure, store-free inner half of `StatsPanel.tsx`: badges, elemental DMG/RES/RES% table, crit, combat grid, magesmithy totals, % damage modifiers) exported and reused as-is, so a viewed build shows literally the same stat sheet the owner sees while editing it. `MagesmithySummary` (previously read `useBuildStore(s => s.runes)` directly) now takes `runes` as a prop instead — the one piece of `StatsFromBlock` that wasn't actually pure yet, fixed as part of making this reuse possible. Page layout widened to a 2-column grid (`lg:grid-cols-[1fr_360px]`, equipment left / stats right) matching the real planner's layout instead of a single narrow column

## [0.3.11] — 2026-09-30
- **Fix**: `PublishModal.tsx` always did an `insert` — publishing a build you'd already published (e.g. just to change its visibility) silently created a second row instead of updating the first. `buildStore.ts` gains `linkedBuildId` (cleared on `reset()`/`applySnapshot()`, set when loading a build you own — from `MyBuildsPage`'s cards, or your own build's `BuildDetailPage`, never when loading someone else's). `PublishModal` now calls the new `updateBuild()` (`features/builds/api.ts`) instead of `publishBuild()` whenever a build is linked, prefilling the modal from the real current row instead of defaulting back to "private"

## [0.3.10] — 2026-09-30
- **Fix**: rating a build (`build_ratings` insert/upsert) failed with a 500 (`21000 more than one row returned by a subquery used as an expression`). Root cause: `sync_rating_stats()`'s trigger `UPDATE builds SET avg_rating=...` runs as the calling (non-admin) user, so builds' `"builds update"` RLS policy applied — and its `WITH CHECK`'s `is_featured = (select is_featured from builds where id = builds.id)` had no alias, so `builds.id` inside the subquery self-correlated to `id = id` (always true) and matched every row in `builds` instead of the one being updated. Fixed by aliasing the subquery's `builds` reference (`select b.is_featured from builds b where b.id = builds.id`) in both `schema.sql` and `docs/DATABASE.md`. Not related to rating your own build — that was always allowed; needs the corrected policy re-run once in the Supabase SQL editor (`drop policy` + re-`create policy`, since `create or replace` doesn't apply to policies)
- **Feat**: new `BuildEquipmentPreview.tsx` — read-only equipment grid (same slot order as `EquipmentGrid`, no click/drag handlers) rendering real item icons from a `BuildSnapshot`. Used in `BuildCard.tsx` (compact, `hideEmpty`, Explore) and `BuildDetailPage.tsx` (full grid). `LIST_COLUMNS` in `features/builds/api.ts` now includes `snapshot` so list queries can render it too, not just the detail fetch
- **Feat**: `BuildDetailPage.tsx` computes real stats from the build's snapshot — `buildStore.ts`'s internal `recompute()` exported and reused (no duplicated stat-calculation logic) to turn `{allocated, scrolled, equipped, runes}` + loaded equipment/sets data into a `StatBlock`, shown as HP/AP/MP/Range badges + the 6 characteristics. New `data/useLoadGameData.ts` hook (extracted from `BuilderPage`'s inline effect) loads item/set data for `ExplorePage`, `BuildDetailPage` and `MyBuildsPage`, none of which go through the builder first
- **Feat**: "My Builds" promoted from `ShareBar`'s small dropdown to its own page (`pages/MyBuildsPage.tsx`, route `/{lang}/my-builds`) — stat row (total/public/likes received), bigger cards with equipment icons, a visibility badge that cycles private→unlisted→public on click (`updateBuildVisibility()`, new in `features/builds/api.ts`), copy-link and delete (with a confirm prompt — a destructive DB action, unlike the old instant-delete local list). `ShareBar`'s button is now a plain link to this page

## [0.3.9] — 2026-09-30
- **Feat**: `ShareBar.tsx`'s "My Builds" panel dropped its local (localStorage) save/list entirely — it now shows only the signed-in user's own DB rows (`fetchMyBuilds()`, any visibility, RLS-gated to the owner), consistent with everything else now living server-side. No sign-in → a sign-in prompt instead of an empty local list. `savedBuilds.ts` trimmed to just `listBuilds()` (kept read-only — `ComparePanel.tsx`'s "Build B" picker still reads pre-existing local saves); `saveBuild()`/`deleteBuild()`/`renameBuild()` deleted, they had zero callers left

## [0.3.8] — 2026-09-30
- **Feat**: `ShareBar.tsx`'s "My Builds" panel now has a second list — your published cloud builds (`fetchMyBuilds()`, `features/builds/api.ts`), regardless of visibility (RLS already lets the owner see their own private/unlisted/public rows). Each row shows a visibility badge, clicking loads its snapshot into the planner the same way local saved builds do, trash icon calls `deleteBuild()` (RLS-gated to the owner)

## [0.3.7] — 2026-09-30
- **Fix**: publishing a build then opening it (Explore card or the detail link) failed with `PGRST201`: `builds` embeds `profiles` through more than one relationship — the owner FK (`builds_user_id_fkey`), `fk_pinned_build`, and transitively through `build_likes`/`build_ratings`/`build_bookmarks` as many-to-many junctions — so PostgREST rejected the bare `profiles(...)` embed in `features/builds/api.ts`'s `LIST_COLUMNS` as ambiguous. Same risk existed in `fetchComments()` (`comment_likes` joins `build_comments` to `profiles` as a second path). Both now name the exact FK: `profiles!builds_user_id_fkey(...)` and `profiles!build_comments_user_id_fkey(...)`

## [0.3.6] — 2026-09-30
- **Feat (M47 — Publish)**: new `src/features/publish/PublishModal.tsx` + `src/features/builds/api.ts`'s `publishBuild()` — inserts into `builds` with the current build's `BuildSnapshot` stored directly as the `snapshot` jsonb column (refactored `codec.ts`'s `encodeBuild()` to expose `buildSnapshotFromState()` so both the URL-encoder and the cloud-publish path share the same snapshot-building logic instead of duplicating it). Requires sign-in; name + visibility (private/unlisted/public) picked in the modal; slug generated server-side via the existing `generate_slug()` RPC. New "Publicar" header button (next to "Explorar"), disabled until a class is picked, same as the other build-dependent actions
- **Feat (M48 — Explore)**: new route `/{lang}/explore` (`src/pages/ExplorePage.tsx`) lists public builds (`visibility = 'public'`) with a class filter and 4 sort modes (rating/likes/recent/views) mapped directly to the `idx_builds_explore_*` partial indexes already in `schema.sql`. `BuildCard.tsx` shows the class portrait, name, level, owner (avatar/username), and like/rating/view counts. Paginated via `range()` + a "Load more" button (24 per page)
- **Feat (M49 — Build detail)**: new route `/{lang}/build/:id` (`src/pages/BuildDetailPage.tsx`) — owner info, a live-editable 1-5 star rating (`build_ratings`, upserted on its composite PK), a like toggle (`build_likes`), a flat comment thread (`build_comments`, `content` 1-2000 chars), and a "Load into planner" button that calls the existing `buildStore.applySnapshot()` and navigates back to the builder — reuses 100% of the existing equipment/stats UI instead of building a second read-only renderer. View count increments via the `record_view()` RPC already in `schema.sql` (anonymous view dedup is best-effort only — no IP hashing on the client, out of scope for this pass)
- **Chore**: `App.tsx`'s routing restructured from one catch-all route per language (`es/*` → always `BuilderPage`) into nested routes per language (`index` → `BuilderPage`, `explore`, `build/:id`, plus a `*` fallback to `BuilderPage` for old deep links) — React Router v6 ranks static/dynamic segments over the wildcard automatically, so this didn't need any route-ordering care. `RootRoute` (the `/` → `/{lang}/` returning-visitor redirect) now renders `<Outlet/>` instead of `<BuilderPage/>` directly so English gets the same nested sub-routes

## [0.3.5] — 2026-09-30
- **Fix**: some accounts got `403 permission denied for table profiles` (code `42501`) on `AuthButton`'s profile fetch, still showing the raw email in the header — RLS's "profiles public read" policy (`using (true)`) was fine, but that's a row-level filter that only applies AFTER Postgres confirms the role can touch the table at all. That base GRANT was missing — Supabase normally configures it automatically for every table on a new project, and it looks like this project never got it. Added an explicit `## 6b. Grants` section to `docs/DATABASE.md` (mirrored in `schema.sql`): broad `select/insert/update/delete` to `authenticated`, `select` to `anon`, on purpose — RLS stays the real access-control layer, this only unblocks the attempt. Needs to be run once in the Supabase SQL editor to fix existing accounts

## [0.3.4] — 2026-09-30
- **Feat**: `ProfileModal.tsx` replaces `EditUsernameModal.tsx` — one place to edit username, display_name and bio (already existed as columns on `profiles`, no UI before), plus a read-only builds/followers/following count row. Opened from the account menu ("My Profile" instead of "Change Username")
- **Fix**: `authStore.ts`'s `fetchProfile()` swallowed its error and silently fell back to `profile: null`, which made `AuthButton` show the raw email with zero indication anything was wrong. Now logs the actual Postgres/PostgREST error via `console.error` so a real failure (missing row, RLS, etc.) is debuggable instead of looking identical to "just hasn't loaded yet"
- **Chore (avatar upload, disabled)**: went through a free-text avatar URL field first, then closed the resulting CodeQL alerts ("DOM text reinterpreted as HTML" on `<img src={avatarUrl}>`) by replacing it with a real file upload to a new `avatars` Supabase Storage bucket (`docs/DATABASE.md` § 4b, mirrored in `schema.sql` — public read, RLS restricts insert/update/delete to each user's own `{user_id}/avatar.{ext}`). `authStore.ts` has `uploadAvatar()` (png/jpg/webp only, no svg, 2MB cap) and `ProfileModal.tsx`'s avatar circle is upload-ready, but gated behind `AVATAR_UPLOAD_ENABLED = false` until the bucket + policies are actually created in the Supabase project — flip that one constant once they are
- **Fix**: `ProfileModal.tsx`'s username/display_name/bio/avatar fields seeded their local state once, from `useState(profile?.x ?? '')` — but `AuthButton` mounts this modal unconditionally (`open` only toggles visibility), so that first render almost always happens before the async profile fetch resolves. Result: fields stayed blank forever even once the profile loaded, no matter how many times you reopened it. Added a `useEffect` keyed on `[open, profile]` that resyncs every field whenever the modal opens or the profile data changes

## [0.3.3] — 2026-09-30
- **Feat**: sign-up now asks for a username directly (required, `[a-z0-9_-]{3,30}`) instead of auto-generating one from the email prefix. `authStore.signUp()` pre-checks availability against `profiles` before calling `supabase.auth.signUp()` and passes it via `options.data.username`; `handle_new_user()` trigger (`schema.sql`) now reads `raw_user_meta_data->>'username'` when present and falls back to the old email-derived logic only when it's missing (existing accounts unaffected). Needs the updated `handle_new_user()` function re-run in the Supabase SQL editor (`create or replace function`, safe on an existing DB)

## [0.3.2] — 2026-09-30
- **Fix**: `RootRoute` in `App.tsx` redirects a returning visitor with a saved language preference from `/` to `/{lang}/`, but only carried `location.search` — dropping `location.hash` entirely. Supabase's confirmation link lands on `/` with `#access_token=...` in the hash; if you had a saved non-English preference, that redirect fired before the auth client ever saw the token, landing you on the real page but never actually signed in
- **Feat**: change your own username from the account menu (top-right, next to sign out) — `EditUsernameModal.tsx` + `authStore.ts`'s `updateUsername()`. `AuthButton` already showed `display_name`/`username` instead of the raw email everywhere (the `profiles` row is auto-created on signup with a sanitized username via the `handle_new_user` trigger); this just lets you pick your own instead of the auto-generated one
- **Polish**: `supabase/email-templates/confirm-signup.html` is now in English (universal default) instead of Spanish — Supabase's dashboard only supports one template per email type, not a variant per locale. Considered stacking all 4 app languages in one email first, but it looked cluttered; English alone reads cleaner

## [0.3.1] — 2026-09-30
- **Fix**: account confirmation emails redirected to `http://localhost:3000` (Supabase's default "Site URL" on a fresh project) instead of the real deployed site, throwing `otp_expired`/`access_denied` when clicked. `authStore.ts`'s `signUp()` now passes `options.emailRedirectTo` explicitly (`window.location.origin + BASE_URL`) instead of relying on the dashboard's Site URL setting
- **Polish**: redesigned `AuthModal` — branded header (icon + gold accent, replacing the modal's plain text title), mail/lock icons inside the email/password fields, a proper success screen after signing up (icon + message), and a hint to check the spam/junk folder if the confirmation email doesn't show up

## [0.3.0] — 2026-09-30
- **Feat**: cloud accounts, powered by Supabase — first step towards saved/shareable builds in the cloud. Full roadmap (profiles, likes, comments, follows, Explore...) in `docs/DATABASE.md`
- **Feat (M47)**: sign up / sign in / sign out with email+password. `src/store/authStore.ts` (session + profile state, `onAuthStateChange` subscription), `src/features/auth/AuthModal.tsx` + `AuthButton.tsx` (new account button in the header, top-right next to the language switcher). `@supabase/supabase-js` is lazy-loaded (`src/lib/supabase.ts`'s `getSupabase()`, dynamic `import()`) so it never bloats the eager main bundle for visitors who don't touch auth
- **Chore**: full Postgres schema designed and validated line-by-line against the real app data model (`buildStore.ts`, `engine/types.ts`) — 19 tables, RLS policies, triggers. Found and fixed 6 real mismatches between the original design and the actual code (wrong `class_id`→`class_slug` type, missing `gender` column, wrong slot names, missing `weapon_transform_ratio`, wrong full-text search language config, and 4 tables that had RLS enabled with zero policies). `docs/DATABASE.md` has the full writeup; `supabase/schema.sql` is the whole thing ready to paste into the Supabase SQL Editor in one shot
- CI: `deploy.yml` now passes `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` from GitHub Actions repo secrets into the build step

## [0.2.138] — 2026-09-17
- **Fix (data)**: "Cire Momore's Curse" (id 507) showed three unlabeled bonuses per tier — "+19 Max.", "+23 Max.", "+26 Max." — with no icon and, worse, the wrong number. Queried `api.dofusdu.de` directly and confirmed the bug lives entirely upstream: dofusdude's own API returns `type:{name:"Max.",id:166}` for this Ankama effect (never given a real name), and — unlike every other effect — its `int_minimum`/`int_maximum` fields are reversed: `int_minimum` holds the **Ankama characteristic id being capped** (not a value), `int_maximum` holds the real number. Cross-referenced `dofus3-main`'s `characteristics.json` to resolve the ids: `1`=AP, `19`=Range, `23`=MP, `26`=Summons — this specific set's three lines were `19/23/26` (Range/MP/Summons), each with the real value in `int_maximum` (4 at 2pc, down to 2 at 6pc)
- `scripts/lib/normalize.ts`: added `normalizeRawEffect()` — detects effect type id 166 and rebuilds the effect as `{stat: "Range Max." | "MP Max." | "AP Max." | "Summons Max.", min: <real value>, max: 0}`, used by both `normalizeItem` and `normalizeSet`. Added matching `STAT_META` entries (`statDisplay.ts`) with the AP/Range/MP/Summons icons and new `stat_*_cap` i18n keys (all 4 locales) so it now shows "Range Max." / "MP Max." / "Summons Max." with an icon, instead of a bare "Max."
- Deliberately **not** wired into `STAT_MAP` (the engine's additive stat aggregation) — the real game mechanic looks like an absolute cap/limit on Range/MP/Summons, not a flat bonus, and our engine only supports additive effects; adding it as `+N` could silently produce wrong Range/MP/Summons totals. It displays correctly everywhere (set/item tooltips) but isn't summed into the character sheet, which is the safe choice until the exact mechanic is confirmed. Scanned the full item+set catalog: this effect type appears in exactly one place, this set (15 effect instances = 3 stats × 5 tiers)
- Re-ran `pnpm fetch-data --force` against game version 3.6.11.15 to regenerate `equipment.json`/`sets.json`/`consumables.json`/`mounts.json` for all 5 languages

## [0.2.137] — 2026-09-15
- **Fix (data/ETL)**: trap-placing spells (Sram's "Trampas", Cra's "Bruma" glyph) showed only a "Coloca una trampa"/"Places a trap" badge with zero damage numbers, even though every one of them clearly deals damage in-game. Their `spell_levels.json` entry legitimately has no elemental-damage effects at all — the trap's real damage lives on a completely separate, hidden trigger spell (e.g. Miry Trap's placement spell has no damage; a hidden spell called "Piège" does, cast when the trap activates). Reverse-engineered the link by downloading and cross-referencing the raw `dofus3-main` `spells.json`/`spell_levels.json`: **effectId 400**'s `diceNum`/`diceSide` on the placement spell are the hidden trigger spell's id and grade — the same "reference another spell by id" pattern already used for `spell_buff` (effectId 293)
- `scripts/fetch-spells.ts`: added a `TRAP_PLACEMENT_ID` (400) detection in `buildLevels()` that stashes `{spellId, grade}` on the level (`_trapRef`, an internal field like `_rawBuffs`), then a second pass — once every spell's levels exist in `levelsBySpell` — resolves it and merges the trigger spell's already-fully-built `effects`/`critEffects` (damage, steal, poison, push, even its own charge/`spell_buff` mechanic) into the visible placement spell, remapping any self-referencing `spell_buff.spellId` from the hidden trigger spell to the placement spell so `SpellCard`'s charge-set detection still recognizes it. The original "Coloca una trampa" flavor badge is kept alongside the new damage row
- Re-ran `pnpm fetch-spells --force`: **172 trap/glyph placement levels** across every class resolved to real damage. Re-verified with the charge-monotonicity script (78 charge-having spell levels now, up from 75 — 3 traps have their own charge mechanic) and the fixed-value-effect script (482 unchanged) — zero regressions

## [0.2.136] — 2026-09-15
- **Fix (big one)**: `calcEffects()` (`spellDamage.ts`) computed `calcMax` by calling `calcDamage(e.max, ...)` directly. Fixed-value (non-range) damage/steal/poison effects store `max: 0` in the data as the "no range, use min" convention — `WeaponCard`'s `computeRow` already normalizes this (`e.max > 0 ? e.max : e.min`), but `calcEffects` never did, and `calcDamage()` returns 0 for any base ≤ 0. Result: every fixed-value spell effect showed a broken range like "104–0" instead of a single "104" — confirmed across **82 spells** in the dataset (every class), e.g. Reprisal, Reflex, Misfortune, Bravado, Perception, Luck, Nerve, Fate of Ecaflip. Added the same `e.max > 0 ? e.max : e.min` fallback used by weapons. Since `calcEffects` is the single shared function for base damage, crit damage, and charge-level damage, this one fix covers all three call sites at once
- Verification: extended the earlier charge-audit script to scan every `damage`/`steal`/`poison` effect (and `critEffects`) in the full dataset for `max === 0 && min > 0` — found 482 individual effects across those 82 spells, confirmed all now collapse to a single correct value instead of "value–0"

## [0.2.135] — 2026-09-15
- Fix: `chargeSets`' `calcSet()` in `SpellsPanel.tsx` computed the charge-level crit row via `calcEffects(chargedCFx, stats, spellPct)` — missing the 4th argument (`stats.critDamage`, the flat crit bonus) that the base/uncharged crit row (`critDisplayEffects`) already passes. Every charge level's crit therefore showed LESS damage than the uncharged crit, even though the underlying per-hit base damage (and the normal row) correctly increased with charge — reported on "Ojo por Ojo" (charge 1 crit 540–586 vs base crit 605–652)
- Verification: wrote a standalone script replicating `calcDamage`/`calcEffects`/`chargeSets` exactly and ran it against every spell level with a self-charge buff in the real dataset (75 across all classes+common), checking crit ≥ normal and monotonic non-decreasing damage across charge levels. After the fix, zero regressions (the only "crit < normal" cases left are DoT/poison spells with no `critEffects` at all — expected, poison ticks don't crit in the real game either)

## [0.2.134] — 2026-09-11
- Polish: `PvpArena`'s attack picker dumped every damage-dealing spell (class normal + variant + common) into one flat, horizontally-scrolling row with no labels. Grouped it into `PickerGroup`/`AttackIcon` sections matching the main spell list's own categories (`spell_col_normal`, `spell_col_variant`, `common_spells`, plus a weapon group using `weapon_attack`), each wrapping via `flex-wrap` instead of `overflow-x-auto` so nothing hides off-screen on narrow widths. Added `pvp_arena_resist_label`/`pvp_arena_attack_label` section headers above the resistance grid and the target+picker block for clearer visual separation

## [0.2.133] — 2026-09-11
- Fix: `BuilderPage.tsx`'s header controls (undo/redo, The Forger, Sets catalog, Compare, version badge, dividers) switched from hidden to visible at Tailwind's `sm` breakpoint (640px), but the main content only switches from the single-tab mobile layout to the 2-column desktop grid at `lg` (1024px). Between 640–1023px wide the header looked fully desktop (all buttons with labels) while Characteristics/Stats were hidden behind the mobile bottom tabs — reported as "characteristics panel missing". Changed all of those header elements from `sm:` to `lg:` so both switch at the same width
- Feat: `PvpArena` (the PvP simulator section in Spells) is now collapsed by default — its header is a toggle; resistance inputs and the attack picker only render once expanded

## [0.2.132] — 2026-09-11
- Redesign: M40's PvP simulator moved from scattered inline 🎯 lines on every spell/weapon damage row into its own dedicated arena (`src/features/pvp/PvpArena.tsx`), per feedback that it should be "a separate section where you pick the spell you want to hit with, see its image, and clicking it fires at a punching-ball dummy":
  - Reverted the inline dummy sub-rows in `SpellCard`/`WeaponCard` (`SpellsPanel.tsx`) — back to their pre-M40 rendering
  - Extracted the pure spell/weapon math shared by both the normal cards and the arena into `src/features/spells/spellCalc.ts` (`spellGrade`, `ELEM_COLOR`, `WEAPON_ATTACK_STAT`, `IS_STEAL`, `fmtRange`, `rangePct`, `dedupEffects`) to avoid a circular import between `SpellsPanel.tsx` and the new arena
  - New `src/features/pvp/simulate.ts`: `simulateSpellHit`/`simulateWeaponHit` collapse a spell level or weapon (transform-aware) into one resisted damage range, reusing `calcEffects`/`calcDamage`/`applyResist`
  - `PvpArena`: resistance inputs (unchanged math) + a horizontal picker of every damage-dealing spell at the current grade plus the equipped weapon, each shown with its real icon; clicking one rolls a random value in its resisted range (respecting crit chance) and pops a floating number over a target glyph with a hit-shake animation (new `dummy-hit` keyframe)
  - Simplified `usePvpStore` — dropped the now-unused `enabled` flag, deleted the standalone `DummyPanel.tsx`
  - Charge-set spells (stacking buffs like Punitive/Frozen Arrow) still aren't covered — same scope note as 0.2.131

## [0.2.131] — 2026-09-10
- Feat: **M40 — PvP dummy simulator**. New `DummyPanel` (`src/features/pvp/`) at the top of the Spells section — a collapsible panel where you type a target's fixed + % resistance per element (`usePvpStore`, not part of the shared build URL, scratch-only). `applyResist(damage, resist)` in `pvpMath.ts` applies the real Dofus PvP formula: `(damage - fixed) × (1 - percent/100)`, clamped to 0. When enabled:
  - `SpellCard`: every damage/steal effect row (normal + crit) gets an extra 🎯 sub-row with the resisted value, using that effect's own element; the Σ group total gets the same treatment summed across the group's effects
  - `WeaponCard`: every elemental damage row and steal row gets a 🎯 sub-row, and the Total row gets a 🎯 line summed across all rows
  - Charge-set rows (stacking buffs like Punitive/Frozen Arrow) are not covered yet — scoped out of this first pass

## [0.2.130] — 2026-09-09
- Feat: search boxes were case-insensitive but not accent-insensitive — searching "ambar" for the "Ámbar" set/items found nothing. Added `normalizeSearch()` (`src/ui/normalize.ts`, `s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()`) and used it in every name/stat search: `ItemCatalog` (item name search, set-search dropdown), `SetsCatalog` (set name search), `StatFilter` and `StatPicker` (stat name search). Works for any language's accented characters (é, ñ, ç, ã, etc.), not just Spanish

## [0.2.129] — 2026-09-09
- Fix: 0.2.126 only fixed the Dofus SLOT ICON (`DofusIcon()` in `EquipmentGrid.tsx`, the equip-slot button on the character silhouette). Every other place that renders a slot glyph still used `SlotConfig.icon`, which is the 🥚 emoji for dofus1-6 — `ItemCatalog.tsx`'s fallback thumbnail (shown when an item has no `image_url`), `SetDetailModal.tsx`'s item-list fallback thumbnail and the not-equipped slot badge, all three "equipped!" toast icons (`ItemCatalog`, `SetsCatalog`, `SetDetailModal`), and `ComparePanel.tsx`'s per-row slot column. Added `slotImageIcon(id)` to `slotConfig.ts` (returns `statIconUrl('dofus')` for dofus1-6, `null` otherwise) and used it everywhere the egg could still show, falling back to the emoji for every other slot as before. Toasts previously only supported an emoji glyph (`Toaster.tsx` rendered `toast.icon` as plain text) — now renders an `<img>` when the icon string is a path

## [0.2.128] — 2026-09-08
- Fix: `WeaponCard` in `SpellsPanel.tsx` fed weapon effect_id 238 ("removes N–N MP on hit", e.g. Espada diablina) through the elemental damage-mastery pipeline (`computeRow` → `calcDamage`). That effect's `stat` is `'MP'`, which has no entry in `WEAPON_ATTACK_STAT`, so `elem` resolved to `undefined` — `mastery()`/`flatBonus()` returned `undefined`, poisoning the math to `NaN` for the crit column and corrupting the weapon total (`NaN–NaN`), while the row label rendered the raw untranslated key `elem_mp` (built from `t(\`elem_${stat.toLowerCase()}\`)`). Effect is now split into its own `mpEffects` row — shown as a plain value with the existing `mp_reduction` icon and `stat_mp_removal` label (both already used for the same stat elsewhere), excluded from the damage-mastery calc and from the weapon total
- Feat: "Attracts by N cell" spell buffs (all 4 languages: "Atrae", "Attracts", "Attire", "Atrai") now show the `pull` icon (`pull.png`) instead of falling back to the plain ▲ triangle — added `pull` to `statDisplay.ts`'s `PNG_ICONS` set since the file is a `.png`

## [0.2.127] — 2026-09-08
- Fix: `buffIcon()` in `SpellsPanel.tsx` (maps a spell's raw buff text to an icon) had several regex gaps around accented words, verified empirically against every buff string in all 4 locales' spell data (6,096 total): "% Crítico" (es/pt, `/crit/i` didn't match the accented "crít"), Portuguese "Inteligência" (accent on a different vowel than assumed) and "Sorte" (Chance stat, word never included), and "vida" (es/pt life-transfer buffs, e.g. "Transfiere 30% de su vida") all fell through to the generic ▲/▼ triangle instead of their real icon
- Fix: "best-element steal"/"best-element damage" spell buffs (all 4 languages) had no icon-matching rule at all — now map to the `power` icon, same as this stat everywhere else in the app
- Remaining icon-less buff texts (movement/positioning, glyph/trap/rune placement, teleport, kill target, switch positions, effect duration reduction, etc.) are intentional — these already have no icon anywhere else in the app (see `isIgnored()` in `statDisplay.ts`), matching the real game's own tooltip behavior

## [0.2.126] — 2026-09-08
- Fix: `DofusIcon()` in `EquipmentGrid.tsx` was a hand-drawn SVG ellipse — literally an egg shape standing in for the Dofus item icon. Replaced with the real `dofus.png` image (added `dofus` to `statDisplay.ts`'s `PNG_ICONS` set since it's a `.png`, not `.webp`)
- Fix: the Erosion spell effect (`SpellsPanel.tsx`) used `statIconUrl('damage_reflect')` as a placeholder icon — now uses the correct `erosion.webp`

## [0.2.125] — 2026-09-08
- Fix: opening a shared compare link (`?c=...`) already loaded Build B and set `compareStore.active = true` via `useCompareUrl`, but the scroll-into-view for the compare panel only ran inside the manual "Compare" button's `onClick` — landing on the link left the user at the top of the page with no visible indication the comparison loaded. Moved the scroll into a `useEffect` in `BuilderPage.tsx` that watches `compareActive` directly, so it fires the same way regardless of whether compare mode was triggered by a click or by a URL

## [0.2.124] — 2026-09-08
- Fix: `ComparePanel.tsx`'s `handleLoadUrl` parsed pasted URLs by manually splitting on `#`, a leftover from the HashRouter era — with the current path-based format (`…/es/?b=...`, no `#`) it fell through to treating the ENTIRE URL as the encoded build string, always failing with "URL inválida o build corrupto". Rewrote using the native `URL` API: reads `?b=` directly off `url.searchParams` for current links, falls back to parsing inside `url.hash` for old shared links
- Fix: `handleShare` (compare mode's "share comparison" button) still built the old `#/?b=...&c=...` hash link — now builds the correct per-language path, matching the fix already applied to `ShareBar`/`brandHref` in 0.2.109/0.2.111

## [0.2.123] — 2026-09-07
- Fix: `stats.ts` aggregated the generic "Damage" stat (all elements, e.g. Aguja de Psikopomzopato's +4-6 Damage) into its own `block.damage` field but never applied it to the 5 elemental damage totals — `ElementSection` in the stats panel showed Air/Earth/Fire/Water/Neutral Damage without this bonus, even though the type comment already said "generic (all elements)". Now added into each of `neutralDamage`/`earthDamage`/`fireDamage`/`waterDamage`/`airDamage` right after all item/set/rune effects are aggregated

## [0.2.122] — 2026-09-07
- Fix: elemental weapon transform (EquipmentGrid.tsx + SpellsPanel.tsx) rounded the transformed damage range UP (`Math.ceil`) instead of down. Verified against a real in-game tooltip: Aguja de Psikopomzopato's base 45-53 Neutral damage at 85% air transform should show 38-45 (`floor(45*0.85)=38`, `floor(53*0.85)=45`), but showed 39-46 with ceil. Both transform sites now use `Math.floor`

## [0.2.121] — 2026-09-07
- Feat: new "Forjamagia" section in `StatsPanel.tsx`, rendered right below Combat — aggregates every rune stat across all equipped items into one combined total per stat (e.g. Vitality runes on a ring + a hat show as one summed row), styled to match the existing Damage % section (colored left-border rows, icon + label + value). Hidden when no runes are applied

## [0.2.120] — 2026-09-07
- Fix: clicking the "Dofus Forge" brand/logo called `reset()` + `clearHistory()` but never touched the URL — `useBuildUrl`'s subscriber skips updating the URL once `selectedClass` is `null` (nothing to encode), so the stale `?b=<encoded>` query stayed stuck in the address bar even though the build was visibly reset. Now explicitly navigates to the clean, basename-relative language path (`useLocation().pathname`, not `window.location.pathname`, which would double up the `/dofus-forge` basename) after resetting

## [0.2.119] — 2026-09-07
- Fix: class names were always shown in English (hardcoded in `classData.ts`) regardless of the active locale — a Huppermage always read "Huppermage" even in Spanish, where the real in-game name is "Hipermago". Class names genuinely differ per language in Dofus (Sacrier/Sacrieur, Rogue/Roublard/Tymador/Ladino, Iop/Yopuka, Ecaflip/Zurcarák, Cra/Ocra, ...) — not something safe to hand-translate.
  - `scripts/fetch-spells.ts` now extracts `breed.shortNameId` per language from Ankama's own text tables (the same mechanism already used for spell names) and writes `public/data/class-names.json` (`classSlug -> { lang -> name }`)
  - New `src/features/class-picker/useClassName.ts` (hook + plain `resolveClassName` for loops) resolves the localized name, falling back to the English `classData.ts` name if the data file is missing
  - Updated all display sites: `ClassPicker.tsx` (selected card + full picker grid), `EquipmentGrid.tsx`'s central character name, `ComparePanel.tsx` (both build A and B), and `ShareBar.tsx`'s exported build image label

## [0.2.118] — 2026-09-07
- Feat: build naming — new `buildName` field in `buildStore`, editable inline input under the class name/element in `ClassPicker`'s selected-class card (max 60 chars). Carried through the shared build URL (`BuildSnapshot.n`, optional for backward compatibility with old links) and through `applySnapshot`/`reset`
- Fix: `ClassPicker.tsx` displayed `classInfo.element` raw (e.g. literal "multi" for Huppermage) instead of translating it — now uses `t(\`elem_${element}\`)`, matching the pattern already used in `SpellsPanel.tsx`. Added missing `elem_multi` key (the `Element` type uses `'multi'`, distinct from the existing `elem_mixed` key used elsewhere) to all 4 locales

## [0.2.117] — 2026-09-06
- Chore: `StatFilter.tsx` — added Range, Summons, and % Critical to `PRIMARY_ORDER` (Main Effects section); removed % Critical from the Damage % set to avoid duplication

## [0.2.116] — 2026-09-06
- Fix: `ItemCatalog`'s stat filter only checked whether an item HAD an effect matching the selected stat, not its sign — filtering by "Range" matched a hat with -1 Range. Now uses the same effective-value formula as the stat engine (`stats.ts`'s `applyEffect`) and only matches values > 0
- Fix: `StatFilter.tsx`'s dropdown categorization mixed flat damages, % damage mods, fixed resistances, and % resistances all into one generic "secondary" bucket alongside unrelated stats (Initiative, Lock, Dodge, etc). Split into 4 explicit categories — Damage, Damage %, Resistance, Resistance % — each its own labeled section, in that order, so searching/scanning the dropdown no longer mixes unrelated concepts

## [0.2.115] — 2026-09-06
- Feat: Sets Catalog card interaction redesigned — clicking a card now directly equips the full set (one atomic `equipMultiple()` call) instead of opening the detail modal; a new eye icon button opens `SetDetailModal` for browsing/equipping individual items, viewing all tier bonuses, etc. A hint line explains both actions
- Feat: hovering an item thumbnail in the Sets Catalog now shows the same full item tooltip (effects, weapon attack, conditions, lore) as `SetDetailModal`'s item list — thumbnails enlarged from 36px to 56px for easier targeting
- Refactor: extracted the item hover tooltip (previously private to `SetDetailModal.tsx`) into `src/features/equipment/ItemHoverTooltip.tsx`, shared by both `SetDetailModal` and `SetsCatalog`

## [0.2.114] — 2026-09-06
- Feat: new Sets Catalog (`SetsCatalog.tsx`) — a full browsable catalog of every set in the game, opened from a new "Sets" button in the desktop header (next to the Optimizer button). Search by name, filter by level range and piece count (dynamically derived from the actual data), sort by level/name/piece-count. Each card shows: item thumbnails (up to 6 + overflow count), the top-tier bonus stat icons as a preview, level range, and a live "X/Y equipped" progress badge that highlights complete sets in gold. Clicking a card opens the existing `SetDetailModal` for full detail + equip-all. Lazy-loaded, not part of the eager bundle

## [0.2.113] — 2026-09-06
- Fix: `rune_picker` i18n key was never added to any of the 4 locale files — RuneModal's rune-grid divider showed the literal string "rune_picker" instead of a translated label. Added to es/en/fr/pt

## [0.2.112] — 2026-09-06
- Fix: "Equip All" (SetDetailModal) on a set with 2+ items sharing a slot type (e.g. a set with 2 rings) — each item was equipped via a separate `equipItem()` call, so `useHistory`'s subscriber pushed one history snapshot per item instead of one for the whole action. A single Undo only reverted the last item, leaving e.g. one ring still equipped instead of reverting the entire "Equip All". Added `equipMultiple()` to buildStore — one atomic state update for the whole batch, `handleEquipAll` now simulates slot assignment locally (so item 2's target slot correctly accounts for item 1 already claiming a slot) and calls it once

## [0.2.111] — 2026-09-03
- Perf: main JS bundle 676KB → 376KB gzip 202KB → 115KB (-44%), driven by PageSpeed Insights findings (mobile Performance was 61):
  - Removed `motion`/framer-motion entirely (~170KB) — `Tabs.tsx`'s sliding indicator (previously `layoutId` shared-layout animation) now uses `ResizeObserver` + CSS `transition: left/width`; `Modal.tsx` and `Toaster.tsx`'s enter/exit animations now use a hand-rolled mount-transition pattern (opacity/transform + CSS `transition`, double-rAF for enter, delayed unmount for exit)
  - Removed `i18next-http-backend` + its `cross-fetch` polyfill dependency (~37KB) — replaced with a ~15-line custom i18next backend (`src/i18n/fetchBackend.ts`) using native `fetch`
  - Split `DOFUS_GAME_VERSION` out of `changelog.ts` into `src/data/gameVersion.ts` — `BuilderPage`'s eager import no longer drags in the full ~28KB `CHANGELOG` array just to read one constant
  - Lazy-loaded `ItemCatalog`, `RuneModal`, `SetDetailModal`, `SpellsPanel`, `ComparePanel` (all conditionally-mounted) and dynamic-`import()`'d `ExportCard`+html-to-image (only needed on export click)
- Perf: fixed render-blocking Google Fonts — moved from a CSS `@import` (which chains HTML → CSS → Google Fonts CSS → font files serially) to a non-blocking `<link rel=preload>` + `media=print` swap in `index.html`; est. 380ms (desktop) to 1650ms (mobile) saved
- Fix: `--ink-faint` color token failed WCAG AA contrast (3.14:1 dark, 2.28:1 light — needs 4.5:1) — adjusted to `#7a849c` (dark) / `#67646b` (light), both now pass on every background they're used against
- Fix: characteristic point allocator `<input>` had no accessible name — added `aria-label`
- Fix: `ShareBar`'s `shareUrl()` still built the legacy `#/?b=` HashRouter link (same bug class as `brandHref` fixed in 0.2.109) — now builds the correct per-language path

## [0.2.110] — 2026-09-02
- Fix: clicking EN in the language switcher looped back to the previous language instead of switching. `RootRoute` reads `localStorage.dofus-forge-lang` to bounce returning visitors to their preferred language, but i18next's own detector re-caches whatever language is currently active into that exact key — so navigating to `/` always saw the language you were just leaving, not English. `LanguageSwitcher` now marks its navigation with `state: { explicit: true }`, which `RootRoute` checks to skip the stored-preference redirect for a deliberate language choice

## [0.2.109] — 2026-09-02
- Feat: real multi-language URLs — `/`, `/es/`, `/fr/`, `/pt/` are now genuine static files (generated at build time by `scripts/postbuild-lang-pages.mjs`), each with its own `<title>`, meta description, canonical URL, and hreflang set — indexable and rankable per language, unlike the previous single-URL JS-language-switch which Google could only ever see as one language
- Feat: switched `HashRouter` → `BrowserRouter` with `es/*` `fr/*` `pt/*` routes wrapped in `LangRoute`, which sets `i18n.language` from the URL path (source of truth) and injects per-language SEO meta client-side too (`useSeoMeta.ts`)
- Feat: `LanguageSwitcher` now navigates to the language's path instead of only swapping i18next state in place
- Fix: `useBuildUrl`'s history sync hard-coded `navigate('/?b=...')`, silently bouncing users on `/es/` etc. back to the English root on every build mutation — now preserves `location.pathname`
- Fix: `brandHref` (logo link) in `BuilderPage` built a stale `#/?b=` hash URL; now builds the correct path for the active language
- Chore: added `public/404.html` (GitHub Pages SPA fallback for any path outside the 4 known language roots) and a legacy-hash-link compatibility script in `index.html` so old shared URLs (`#/?b=...`) keep working
- Chore: `public/sitemap.xml` lists all 4 URLs with `xhtml:link` hreflang annotations

## [0.2.108] — 2026-09-02
- Chore: added Google Search Console HTML verification file (public/google77a75c10cc4e1e3c.html)

## [0.2.107] — 2026-09-02
- Add: public/og-preview.png — social share image referenced by og:image / twitter:image, 1200x630, custom forged anvil-and-hammer emblem design matching brand tokens

## [0.2.106] — 2026-09-02
- SEO: complete meta tag suite in index.html — description, keywords, canonical URL, Open Graph (og:title/description/image/locale), Twitter Card, JSON-LD WebApplication schema
- SEO: added public/robots.txt (Allow: * + Sitemap pointer) and public/sitemap.xml

## [0.2.105] — 2026-09-02
- Polish: removed "unofficial" label from footer disclaimer, export card watermark, and all 4 locale strings; replaced with neutral Ankama attribution
- Docs: full README rewrite — feature list, tech table, clean presentation; removed GitHub Pages mentions

## [0.2.104] — 2026-09-02
- Fix: weapon attack effects now correctly classified — added id=233 (Steals MP per hit), id=238 (MP steal on attack, stat='MP' negative), and id=261 (Fire heals weapon attack) to WEAPON_ATTACK_IDS; these were previously appearing under EFFECTS instead of WEAPON ATTACK
- Fix: item tooltip in EquipmentGrid and SetDetailModal now has max-height (min(82vh, 640px)) with overflow-y scroll — tall items like high-level weapons no longer clip effects at viewport bottom (e.g. Wisdom and Fire Damage were not visible)

## [0.2.103] — 2026-09-02
- Redesign: RuneModal add-controls (rune picker → selected rune + quick values + qty input + Add button) are now in a fixed panel above the scrollable area — always visible without scrolling; rune grid, active runes, weapon transform, and forjamago signature remain in the scroll
- Add: "Clear all runes" button in the active runes header row — removes all magesmithy runes for the slot at once

## [0.2.102] — 2026-09-02
- Fix: Range badge now shows overcap indicator (▲N) when range exceeds the cap of 6 — same behavior as AP (cap 12) and MP (cap 6); added rangeRaw to StatBlock and computed pre-cap raw value in stats engine
## [0.2.101] — 2026-09-02
- Fix: Range badge in StatsPanel now shows '+' prefix (e.g. '+1' instead of '1') — Range is a pure item bonus, not a base stat like AP/MP

## [0.2.100] — 2026-09-02
- Feat: item tooltip now shows a CONDITIONS section — requirements like "Strength > 249" listed with stat icon and color; extracted from DofusDude API conditions tree and saved per-item in normalized data; visible in both slot hover tooltip and SetDetailModal item hover tooltip
- Fix: stat values in item tooltip now show "+" prefix for positive values (e.g. "+1 Range", "+1 MP", "+351–400 Vitality") — replaced raw number display with fmtValue() in both StatLine components

## [0.2.99] — 2026-09-01
- Feat: ItemCatalog "Ver Set" now opens the full SetDetailModal — replaced the old basic local set modal (basic list, no progress bar, no equip-all, no hover tooltips) with the proper SetDetailModal component used everywhere else; removed ~180 lines of duplicate code

## [0.2.98] — 2026-09-01
- UX: set name in slot tooltip is now a clickable link — clicking the blue "X's Set" text in the item tooltip opens the SetDetailModal for that set; removed the separate Eye button since the set name covers that action; tooltip stays pointer-events-none except for that specific button

## [0.2.97] — 2026-09-01
- Feat: hover tooltip in SetDetailModal — hovering any item row now shows the full item tooltip (name, level, ability, weapon attacks, all stats, lore) via a fixed-position portal that escapes the modal's overflow-y:auto clip; auto-positions right or left based on available screen space

## [0.2.96] — 2026-09-01
- UX: CharacteristicsPanel split into two groups — Vitality/Wisdom (top, no power), then a Power divider badge, then Strength/Intelligence/Chance/Agility showing base | +power | =effective when power > 0; divider renders as an inline chip with gold glow when power is active

## [0.2.95] — 2026-09-01
- Feat: drag & drop between compatible slots — drag an equipped item to any slot of the same type (ring1↔ring2, dofus1–dofus6) to swap or move it; runes, forjamago name and weapon transform travel with the item; drag-over target highlights with a gold glow; cursor changes to grab during drag

## [0.2.94] — 2026-08-31
- Fix: rune badge (mini rune icons on slot) now renders inside the slot top-right corner — was placed to the right of the slot using a fixed pixel offset that broke in grid layouts where cells are wider than the slot button, causing the badge to be clipped or misaligned

## [0.2.93] — 2026-08-31
- Fix: equipping or unequipping an item now clears all runes, forjamago name and weapon transform for that slot — rune data from a previous item no longer carries over to the new one

## [0.2.92] — 2026-08-31
- UX: RuneModal resistance section split into two labeled rows — "Resistance" (flat: 5 elemental + Crit + Push) and "% Resistance" (% elemental + % Melee + % Ranged); clean visual separation of flat vs percentage runes

## [0.2.91] — 2026-08-31
- Fix: Summons moved to Primary section in RuneModal (was in Secondary)
- UX: RuneModal wider (640px max) with auto-fill column grid — desktop shows ~8 runes per row, mobile keeps 5 columns

## [0.2.90] — 2026-08-31
- Feat: RuneModal — 15 missing runes added (AP/MP Parry, % Spell/Weapon/Melee/Ranged Damage, % Melee/Ranged Resistance, Pushback Damage/Resistance, Trap Damage, Power (traps), Summons, Pod, reflected damage)
- Feat: RuneModal — rune picker reorganized into 4 labeled sections: Primary / Damage / Resistance / Secondary; 5-column grid per section replaces flat 7-column grid
- Fix: % damage runes (Spell/Weapon/Melee/Ranged) now use [1,2,3,4,5] quick-value presets like % resistance runes; % Critical also corrected to [1,2,3,4,5]

## [0.2.89] — 2026-08-31
- Feat: full mobile responsiveness — flat equipment grid (no character center on mobile), compact 5-column slot layout, icon-only ShareBar, hidden undo/redo/optimizer/compare on small screens
- Fix: unequip × always visible on touch devices (hover-only before); rune button visible when active on mobile
- Fix: viewport minimum-scale=1 prevents browser zoom-out on overflow; body overflow-x hidden; iOS auto-zoom on inputs prevented

## [0.2.88] — 2026-08-31
- Feat: "All" button in ScrollToggles activates/deactivates all 6 characteristic scrolls at once — gold when all active, neutral when any is inactive
- Fix: allocation input no longer commits on every keystroke — typing in the +/- field now only applies on blur or Enter, preventing mid-type jumps

## [0.2.87] — 2026-08-28
- Fix: weapon AP cost (effect_id=179) no longer applied as character stat — weapons like Mekstagob Spade had -1 AP in their attack cost which was incorrectly reducing the player's AP total; eid=179 added to WEAPON_ATTACK_IDS
- Fix: AP/MP badge no longer shows MAX at exactly the cap — only shows ▲N when truly above the cap

## [0.2.86] — 2026-08-28
- CharacteristicsPanel: allocation grid (+/- buttons) always visible — removed hover-to-reveal behavior; grid is now permanently shown below the compact stat rows

## [0.2.85] — 2026-08-28
- RuneModal: smart quick-value presets per rune type — % Resistance runes show [1,2,3,4,5]; AP/MP/Range show [1]; all others keep [1,5,10,25,50,100]; selecting a rune type auto-sets addValue to the first preset

## [0.2.84] — 2026-08-28
- Fix: RES% and AP/MP overcap badges now show real excess — previously stats were capped before reaching display (always showed 50%/12/6 max), never triggering ▲N; now raw pre-cap values are saved in StatBlock and used for overcap calculation

## [0.2.83] — 2026-08-28
- StatsPanel: RES% overcap badge (▲N) now appears only on hover — table stays clean; hover over any gold RES% value above 50% to see the wasted excess

## [0.2.82] — 2026-08-28
- StatsPanel: RES% cell now shows `MAX` badge when resistance % hits exactly the 50% cap (previously only showed gold color, no badge; ▲N still shows when above cap)

## [0.2.81] — 2026-08-28
- StatsPanel: AP and MP badges show overcap indicator — gold `▲N` pill when value exceeds in-game cap (AP≥12 → MAX or ▲N, MP≥6 → MAX or ▲N)

## [0.2.80] — 2026-08-27
- StatsPanel: RES% column now shows overcap — if % resistance exceeds the 50% cap, the value appears in gold with a `▲N` badge indicating how many points don't apply in-game

## [0.2.79] — 2026-08-27
- StatsPanel: elemental table gains a ✦ % column (magesmithy RES%) — shows in blue (#38a7cf) just the contribution from % resistance runes, separate from the item-based base RES%; `—` when there are no runes of that type
- RuneModal: adds support for elemental % Resistance runes (Neutral, Earth, Fire, Water, Air)

## [0.2.78] — 2026-08-18
- Optimizer repair: expanded pool — for each constrained stat, top-60 items ranked by THAT stat are added to the repair candidate pool (not just beam's score-sorted top-50); this ensures the best items for satisfying constraints are always accessible during repair
- Optimizer repair: now tries ALL violated constraints each pass, not just the worst one — makes progress even when the most-violated stat has no single-slot improvement
- Increased repair passes (10→25) and builds-to-repair (12→20) for more thorough recovery

## [0.2.77] — 2026-08-18
- Optimizer config persists across sessions — last search settings (stat minimums, exo, max level, locked slots) are saved to localStorage and restored on reopen; groups with active stats auto-expand; "Limpiar" resets everything

## [0.2.76] — 2026-08-18
- Optimizer: exclude GM/test items — items with "(MJ)" in name are filtered out before optimization

## [0.2.75] — 2026-08-18
- Optimizer: stat cards show description tooltip on hover (all 53 stats, 4 locales) — explains what each stat does, clarifies confusing ones like PV vs Vitalidad, bestElemDmg, Potencia, etc.

## [0.2.74] — 2026-08-18
- Fix: stat inputs now accept continuous typing — Modal focus trap was re-firing on every render due to unstable onClose ref; split useEffect so initial focus only fires on open, not on re-renders
- Fix: "Exo Rango" renamed to "Exo Alcance" in Spanish locale to match actual Dofus terminology

## [0.2.73] — 2026-08-18
- Optimizer modal enlarged to 4xl (896px) — stat grid fully visible, no cut-off cards
- Validation: error shown if all slots are locked (nothing to optimize)
- Added '3xl' and '4xl' size options to Modal component

## [0.2.72] — 2026-08-18
- Optimizer: greedy repair phase — when no beam result meets constraints, top builds are iteratively repaired by swapping the slot that gains the most toward the most-violated constraint, up to 10 passes per build
- Repair uses adjusted constraints (minVal minus character base stats) so it correctly knows how much items must contribute
- This guarantees constraint satisfaction whenever a valid solution exists in the item pool

## [0.2.71] — 2026-08-18
- Optimizer UI redesign: all stats always visible, organized in 9 collapsible groups (Core, Characteristics, Elemental Damage, Critical, % Damage, Elemental Steal, Fixed/% Resistances, Combat)
- Slots config moved to collapsible panel; max level + exo inline in top bar
- "Clear all" button resets all minimums
- Algorithm: stats pre-initialized at weight=0 treated as unconfigured (BASE_WEIGHT); active stats (minVal > 0) auto-weighted at 5
- BuildResultCard now shows only active stats (minVal > 0) in result summary

## [0.2.70] — 2026-08-18
- Optimizer: dual beam search — primary beam optimizes score, constraint beam (6× boost on minVal stats) finds builds that meet hard requirements; both merged before final eval
- Pre-filter now merges normal top-50 + constraint-biased top-30 per slot to prevent pruning items critical for satisfying constraints
- Result card now shows constraint-satisfying builds first, then best-score builds

## [0.2.69] — 2026-08-18
- Fix: optimizer min input now uses type="text" + inputMode="numeric" — fixes browser quirks with controlled number inputs that prevented continuous typing

## [0.2.68] — 2026-08-18
- Optimizer redesign: merged Maximize+Required into single stat rows (weight slider + min value per stat)
- Algorithm fix: ring1/ring2 now filter ring items; dofus1–6 now filter dofus items; companion/sidekick properly filtered
- Algorithm improvement: all stats get BASE_WEIGHT=0.3 so high-level diverse items score higher; level bonus (×0.1) prevents level-10 items beating level-200 ones
- Increased TOP_K 25→50 and BEAM_WIDTH 50→120 for better coverage
- UX fix: min input uses local string state — no longer loses focus/value when typing
- New "⚡ Equip best build" button auto-equips top result from results page
- i18n: all 4 locales updated with new optimizer keys

## [0.2.67] — 2026-08-18
- Fix: rune badge repositioned outside slot to the right — was at `left: px-3` (overlapping slot); now `left: px+2` (clearly outside, visible beside the slot)

## [0.2.66] — 2026-08-18
- M42 — The Forger (Build Optimizer): header button opens the modal
- Configure soft weights (sliders 1–10) to maximize any build stat
- Configure hard requirements (≥ minimum) — builds that don't meet them are dropped from the top 3
- Exo AP/MP/Range checkboxes (groundwork for future forged-item integration)
- Configurable max level and per-slot selection of which slots to optimize
- Beam search algorithm (width=50) with a greedy top-25-per-slot pre-filter
- Web Worker: computation doesn't block the UI — real-time % progress bar
- Top-3 results: item images, key stats, "Load this build" button
- i18n: ES / EN / FR / PT with a localized name (The Forger / The Forger / La Forgeuse / A Forjadora)

## [0.2.65] — 2026-08-18
- WeaponCard: transformation potion icon (Wildfire/Earthquake/Tsunami/Hurricane) now appears in the bottom-right corner of the weapon image when a transform is active

## [0.2.64] — 2026-08-18
- Fix: elemental transformation badge no longer appears on weapons with no Neutral damage (stale store state)
- Fix: pushback effects (effect_id 225) excluded from WeaponCard's damage rows — was causing NaN in the calculation and "TOTAL NaN-NaN"

## [0.2.63] — 2026-08-17
- Feat: weapon magesmithy — transforms Neutral damage into an element (Fire/Earth/Water/Air) at 85%, 68%, or 50%
- RuneModal: "Elemental Transformation" section with potion icons (Wildfire/Earthquake/Tsunami/Hurricane) and ratio buttons
- WeaponCard: applies the transformation in the damage table — Neutral damage is replaced by the chosen element using the correct formula
- WeaponCard: element+% badge in the header when a transformation is active
- URL share: `wt` field preserves the transformation when sharing/saving a build

## [0.2.62] — 2026-08-17
- UI: hardcoded effects (AP steal, MP steal, AP gain, MP gain, pushback, erosion, heal mod, spell buff) now appear as colored chips with a stat icon
- UI: correct icon per effect — ap_reduction for AP steal, mp_reduction for MP steal, ap for AP gain, mp for MP gain, push_damage for pushback, damage_reflect for erosion, heals for healing
- UI: heal row (steal ♥) replaces the ♥ symbol with the heals.webp icon in SpellCard, WeaponCard and Σ rows

## [0.2.61] — 2026-08-17
- Fix: spell buffs and description now appear in the selected language (the lang overlay only copied the name)
- Fix: ETL filters out buffs with unresolved placeholders (#3, #4) — "Disparos Lejanos" no longer generates 70+ status entries
- Fix: ETL filters out buffs with 5+ digit status IDs embedded in the text
- Fix: ETL deduplicates identical buffs by text at each level (e.g. Flecha Explosiva's "-2 Range" no longer appears twice)
- UI: buffs shown as colored chips — red for debuffs (−), blue/air for buffs (+), gold for neutral; stat icons where applicable

## [0.2.60] — 2026-08-17
- Feat: ETL extracts generic buffs/debuffs (range, crit, heals, etc.) using effects.json + per-language templates; shown as text in SpellCard below the damage rows
- Feat: ETL extracts the spell's description (spell.descriptionId) and shows it at the bottom of SpellCard in small italic text
- Feat: renderEffectLabel — a template engine ({{~1~2}}, pluralization, #1/#2, NT suffix) that converts effectId+values into a readable per-language string

## [0.2.59] — 2026-08-17
- Fix: Flecha de Expiación (and similar) — Charge 2 now shows double the Charge 1 bonus: when every spell_buff shares the same min, it now scales by the stack ratio (min × stack/baseStack) instead of using the flat value
- Fix: "mixed" spells (Bumerán Pérfido and similar) — no longer show a Σ total, since each hit applies a random element (not additive); only the per-element rows are shown

## [0.2.58] — 2026-08-17
- Fix: pushback (collision) damage — coefficient corrected to floor(level/6) per cell (was ×3/20=0.15, correct is ÷6≈0.1667) — at level 200: 33/cell × 3 cells = 99, matching the game exactly

## [0.2.57] — 2026-08-17
- Fix: pushback (collision) damage now uses a deterministic formula — floor(level×3/20 + pushbackDamage/4) per cell, no dice rolls — matches what the game actually shows (~30/cell at level 200)
- Fix: Σ↷ crit no longer double-counts critDamage — it was already included in critTotalMin via calcEffects
- Fix: bestElemDamage included in flatBonus — the "best-element damage" stat wasn't being applied to the formula

## [0.2.56] — 2026-08-16
- Fix: critical damage (critDamage stat) now added as a flat bonus in spell critical effects
- Fix: Σ↷ crit now includes critDamage in pushback collision damage

## [0.2.55] — 2026-08-16
- SpellCard: pushback now shows "(on collision: min–max)" per cell, with the full formula including the per-level base
- Σ↷: separate row that sums elemental + total collision damage (all cells blocked scenario)
- Normal Σ no longer includes pushback — pushback damage only occurs on collision, not on a free push

## [0.2.54] — 2026-08-16
- Fix: corrected pushback damage — formula is 25% per cell (was /3 ≈ 33%)

## [0.2.53] — 2026-08-16
- Fix: Discharge spells no longer show a Σ total — damage per charge level is alternative, not additive (charge 3 = just 916, not 498+707+916)

## [0.2.52] — 2026-08-16
- Fix: Σ for Discharge spells no longer sums the steal (charge) phase + the discharge together
- Σ now only shows the discharge damage total — the steal phase doesn't accumulate in a single cast
- Heal Σ (♥) also removed from the Σ block for Discharge spells (each steal heals separately)

## [0.2.51] — 2026-08-16
- Poison (DoT): effects with `triggers=TE` and `effectTriggerDuration>0` now detected as `kind:poison` in the ETL
- SpellCard: "Poison (Xt)" label shown before the first DoT effect when the same spell also has normal damage
- Flecha Tiránica / similar: normal damage + Poison (2t) separator + DoT damage — no longer confused with direct damage
- Damage formula applied to poison the same as regular damage (amplified by character mastery)
- ETL regenerated: 19 classes with `kind:poison` + `turns` on every DoT effect

## [0.2.50] — 2026-08-16
- SpellCard: deduplicates identical effects (element+type+min+max) — removes duplicates from multi-hit AoE and repeated charges (64 spells affected across all classes)
- Tyrannical Arrow / similar: 3 fire effects [28-32, 20-22, 28-32] now shown as 2 rows (the duplicate is collapsed)
- Discharge: separator between the steal phase (charge) and the damage phase (discharge) on spells like Devouring Arrow

## [0.2.49] — 2026-08-16
- Charge spells: damage now calculated per charge level in SpellCard
- Explicit charges (e.g. Flecha Castigadora ×1/×2): "Charge 1", "Charge 2" rows with normal and crit values
- Stacking charges (e.g. Flecha Helada stack=0): shows up to min(turns,3) rows with bonus × N
- Charge bonus is added to the base RAW value before the formula — amplified by character mastery

## [0.2.48] — 2026-08-16
- Compare: full redesign — hero cards with portrait + badges (AP/MP/HP/Range/Crit) for both builds
- Equipment diff: aligned per-slot rows (item A ← slot icon → item B), matching items dimmed, differing ones highlighted
- Stats table: grouped sections (Core/Characteristics/Damage/Steal/Res/Combat/Mods), each row A | stat | B | Δ with green/red coloring
- Share button: encodes both builds into the URL as #/?b=A&c=B, copies to clipboard
- Auto-loads Build B from the URL's c= parameter via the new useCompareUrl hook
- Empty state for Build B: URL input + list of saved builds
- Modal overlay to switch Build B once one is already loaded

## [0.2.47] — 2026-08-16
- Catalog: weapons now show a "Weapon Attack" section separate from "Effects" — same as the equipped-slot tooltip
- Same effect_id-based classification logic (WEAPON_ATTACK_IDS) applied to catalog cards

## [0.2.46] — 2026-08-16
- Brand "Dofus Forge": right-click / middle-click opens a new tab with the current build encoded in the URL
- Left-click still resets the build as before

## [0.2.45] — 2026-08-16
- Compare: clicking ⚖ now auto-scrolls to the compare panel
- Compare: field to paste a shared build's URL — loads Build B without needing locally saved builds

## [0.2.44] — 2026-08-16
- Fix: companion/mount slot now shows items in all languages (ES/FR/PT/DE)
- Root cause: ETL stored localized type names (e.g. "Dragopavo" in ES), but slotConfig apiTypes filter checks English names
- Fix: ETL fetches EN type names first, then applies them as canonical type+slot for all languages
- Sidekick slot also fixed by the same change

## [0.2.43] — 2026-08-16
- Compare builds mode: "⚖ Compare" header button activates the full comparison panel
- Panel shows Build A vs Build B equipment (side by side) with item icons and names
- A vs B stats table with a colored Δ column (green = B better, red = A better)
- Build B loads from saved builds via a dropdown — persists until manually cleared
- Build B's stats automatically recalculate on language change (same engine as Build A)

## [0.2.42] — 2026-08-16
- Spell effects validated and fixed: AP/MP steal vs gain correctly distinguished (effectIds 84/111/127/128/169)
- New spell effect kinds rendered: +AP gain, +MP gain, % Erosion, Heals ×%, stacking spell buffs (⭐ SpellName: +N base)
- ETL regenerated: all 19 classes + common spells with correct effectId mappings across EN/ES/FR/PT

## [0.2.41] — 2026-08-15
- Equipped slot tooltip now shows special ability (gold box) and lore description on hover
- i18n fix: ability and description text now uses selected language (was always English before)
- Filtered noise effects: "-special spell-" and "Attitude" (effect_id 163/98) hidden from tooltip

## [0.2.40] — 2026-08-15
- Layout full-width: removed max-w-7xl constraint — no more empty side margins on wide screens (1920px+)
- Right sidebar widened from 300px to 360px for more room in stats and characteristics panels

## [0.2.39] — 2026-08-15
- Fix: "Weapon Attack" now only shows the weapon's real damage — passive stats (e.g. +Air Damage) go to "Effects"
- Root cause: the same stat name ("Air damage") had two IDs in the API — id=189 = attack, id=47 = passive bonus
- Fix: effect_id saved in the JSON, classification done by ID (works in every language)
- Stats panel: weapon stat calculation fixed — passive damage bonuses are no longer excluded

## [0.2.38] — 2026-08-15
- Magesmithy disabled for Dofus (1–6) and Mount slots — the ✦ button no longer appears on those slots

## [0.2.37] — 2026-08-15
- Equip toast: a "Slot: Item" notification appears bottom-right for 2.8s, click to dismiss
- No duplicate Dofus: equipping a Dofus already placed in another slot moves it instead of duplicating it
- Numbered slot labels: "Dofus 1"–"Dofus 6", "Ring 1"/"Ring 2" in every language

## [0.2.36] — 2026-08-15
- Fix: weapons in non-English languages (Arco, Espada, etc.) now get the correct slot:weapon — attack effects now show under "Weapon Attack" instead of "Effects"
- ETL's normalizeItem now uses the API's is_weapon flag instead of mapping the type name (which varies per language)
- EquipmentGrid tooltip now also checks ap_cost != null as an extra weapon check

## [0.2.35] — 2026-08-15
- SetDetailModal: items split into "You Have" / "Still Need" with colored headers
- Missing items show a slot badge (e.g. "🎩 Hat") so you know what to free up
- Set bonuses: colors and sizes now match the active-sets panel

## [0.2.34] — 2026-08-15
- Active sets: 3 columns for 3+ sets (2 columns for exactly 2)
- Stats panel: "Elementos" and "Combate" section titles made larger (9px → 11px)

## [0.2.33] — 2026-08-15
- Spell cards enlarged: bigger icon (52px), larger name, stat icons and AP/range/crit/max text, damage values and column headers scaled up
- Active sets panel enlarged: bigger dots, text, tier badge, Eye icon, 2-column grid

## [0.2.32] — 2026-08-15
- Stats panel combat section: single column so full stat names are visible (no truncation)

## [0.2.31] — 2026-08-15
- Stats panel: larger element icons and combat stat rows

## [0.2.30] — 2026-08-15
- HP badge: removed truncate class that was showing "4,..." — number now fully visible

## [0.2.29] — 2026-08-14
- Desktop layout: 3 columns → 2 columns (equipment + spells left, sidebar right with class + characteristics + stats)
- HP badge: removed overflow-hidden clip, font sizes scale down to prevent number overflow

## [0.2.27] — 2026-08-14
- i18n complete: every user-visible string translated in EN / ES / FR / PT
- Fixed: Undo/Redo labels, modal close aria-labels, sort labels, SpellsPanel abbreviations, LanguageSwitcher

## [0.2.26] — 2026-08-14
- i18n: Modal, ClassPicker, CharacteristicsPanel, SetDetailModal, ItemCatalog, EquipmentGrid
- Magesmith signature persists in share URL

## [0.2.25] — 2026-08-13
- Tooltip: weapon attack effects separated from item stats

## [0.2.24] — 2026-08-13
- Catalog: multi-select stat filter across all equipment
- Dofus slots auto-advance to next slot after equipping (dofus1 → dofus6)

## [0.2.23] — 2026-08-12
- Reusable StatFilter component with categorized stat groups
- Stat filter includes all non-ignored stats

## [0.2.22] — 2026-08-11
- Active sets panel with per-tier bonuses
- Weapon tooltip with damage table (normal / critical)

## [0.2.20] — 2026-08-10
- Export build as PNG image
- Share build via URL

## [0.2.15] — 2026-08-05
- Magesmithy: add runes to equipped items
- Spells panel with damage calculation from character stats

## [0.2.0] — 2026-07-20
- Item catalog with search, filters and sorting
- Stats panel with full character calculation
- Multi-language support: ES / EN / FR / PT

## [0.1.97] — 2026-08-11
- Fix: prospecting/summons base, air damage, HP display

## [0.1.96] — 2026-08-10
- M16 — full visual rebuild: JetBrains Mono font, dominant badges, bigger slots

## [0.1.95] — 2026-08-10
- Single hover panel for all 6 characteristic allocators, removed steal column

## [0.1.94] — 2026-08-10
- Fix: instant popover close + unified scroll toggles

## [0.1.93] — 2026-08-10
- Hover popover for allocation controls + HP badge font fix

## [0.1.92] — 2026-08-10
- Fix: remove 100% cap on effective crit display — crit can exceed 100% in Dofus 3

## [0.1.91] — 2026-08-10
- Fix: remove critChance cap — crit% has no official limit in Dofus 3

## [0.1.90] — 2026-08-10
- Fix: apply official Dofus 3 stat caps in computeStats

## [0.1.89] — 2026-08-10
- Fix: row overflow — two-row layout for stat rows

## [0.1.88] — 2026-08-10
- M17 — steal/heal rows, shield condition group, fixed Σ total

## [0.1.87] — 2026-08-10
- Fix: correct push damage formula — floor(pushbackDamage/3) × cells

## [0.1.86] — 2026-08-10
- Fix: match crit effects by index, not by element

## [0.1.85] — 2026-08-10
- Fix: apply weapon crit_bonus as base damage amplified by the mastery formula

## [0.1.84] — 2026-08-10
- Weapon Mastery — checkbox toggle with separate normal/crit values

## [0.1.83] — 2026-08-10
- Fix: use meleeDamagePercent for weapons/spells with maxRange <= 1

## [0.1.82] — 2026-08-10
- Fix: include weapon crit_bonus in critical damage calculation

## [0.1.81] — 2026-08-10
- Redesigned WeaponCard — table layout, steal/heal split, Weapon Mastery

## [0.1.80] — 2026-08-09
- Fix: show equipment bonus delta per characteristic

## [0.1.79] — 2026-08-09
- Fix: widen right stats panel from 240px to 300px

## [0.1.78] — 2026-08-09
- Fix: fix all broken Tailwind opacity-modifier classes in catalog/modal

## [0.1.77] — 2026-08-09
- Fix: replace all broken Tailwind opacity-modifier classes in visible UI

## [0.1.76] — 2026-08-09
- Spells visual polish — element left-border, gold accent section labels

## [0.1.75] — 2026-08-09
- Compact selected-class header with progressive disclosure

## [0.1.74] — 2026-08-09
- Eliminate duplicate stat display across left/right panels

## [0.1.73] — 2026-08-09
- Phase 3 — visual overhaul: TopBadge, SectionHeader, Crucible, parchment

## [0.1.72] — 2026-08-09
- Phase 3 — Grimoire & Forge visual identity: The Crucible and materiality

## [0.1.71] — 2026-08-09
- Phase 2 — migrate ItemCatalog and RuneModal to CSS var tokens

## [0.1.70] — 2026-08-09
- Design system Phase 1 — core UI primitives (Grimoire & Forge)

## [0.1.69] — 2026-08-09
- Design system Phase 0 — token consolidation (Grimoire & Forge)

## [0.1.68] — 2026-08-09
- Fix: weapon crit damage uses stats.critDamage, not crit_bonus

## [0.1.67] — 2026-08-09
- Fix: load spell names in the selected language

## [0.1.66] — 2026-08-09
- Fix: show push damage value in spell card

## [0.1.65] — 2026-08-09
- Fix: +1 AP bonus at level 100 (Dofus 2 mechanic)

## [0.1.64] — 2026-08-09
- Fix: weapon attack damage excluded from passive stat block; per-slot forjamago name; tooltip hover timer

## [0.1.63] — 2026-08-09
- Set view button, equip-all, forjamago signature, i18n name fixes

## [0.1.62] — 2026-08-09
- Fix: Wisdom also derives AP/MP Removal

## [0.1.61] — 2026-08-09
- Fix: add Chance → Prospecting derivation (+1 per 10 Chance)

## [0.1.60] — 2026-08-09
- Fix: remove Power double-count; derive secondary stats from characteristics

## [0.1.59] — 2026-08-09
- Fix: apply % melee/ranged damage bonus in spell and weapon calculations

## [0.1.58] — 2026-08-09
- Fix: correct damage formula — multiplicative, not additive

## [0.1.57] — 2026-08-09
- Redesigned element rows — CSS grid chips with per-column icons

## [0.1.56] — 2026-08-09
- Three-icon element rows: mastery, damage and resistance per column

## [0.1.55] — 2026-08-09
- Fix: show melee/ranged resistance % in CharacteristicsPanel modifiers

## [0.1.54] — 2026-08-09
- Fix: use statIconUrl() in CharacteristicsPanel, StatsPanel and ExportCard

## [0.1.53] — 2026-08-09
- Fix: add Water steal mapping and i18n keys, audit all stat names

## [0.1.52] — 2026-08-09
- Fix: add % Spell/Weapon Resistance entries with placeholder icons

## [0.1.51] — 2026-08-09
- Fix: use dedicated element damage icons for damage/steal stats

## [0.1.50] — 2026-08-09
- Fix: wire new webp stat icons, fix broken icon mappings

## [0.1.49] — 2026-08-09
- M30 — critical damage display in SpellCard and WeaponCard

## [0.1.48] — 2026-08-09
- M29 — rune images throughout the Forjamagia UI

## [0.1.47] — 2026-08-09
- M27+M28 — weapon attack card + common spells panel

## [0.1.46] — 2026-08-09
- Push/AP/MP effects + Support badge for utility spells

## [0.1.45] — 2026-08-09
- Fix: rewrite image_url to include BASE_URL at fetch time

## [0.1.44] — 2026-08-09
- Two-column spell redesign with images and variants

## [0.1.43] — 2026-08-09
- Set modal stays open on equip/unequip, added unequip button

## [0.1.42] — 2026-08-09
- Fix: i18n negative range separator via range_sep_neg key

## [0.1.41] — 2026-08-09
- Fix: negative ranges display the smaller absolute value first

## [0.1.40] — 2026-08-09
- Fix: equip any set item from the set modal, not just the current slot

## [0.1.39] — 2026-08-08
- Set detail modal — click a set name to view its items, bonuses and equip

## [0.1.38] — 2026-08-08
- Fix: version-based cache busting for all JSON data files

## [0.1.37] — 2026-08-08
- Fix: description/ability visibility — colors were too dark to read

## [0.1.36] — 2026-08-08
- Item description, passive ability and lore shown in catalog cards

## [0.1.35] — 2026-08-08
- Auto type-filter tabs for all multi-type slots

## [0.1.34] — 2026-08-08
- Fix: rename companion slot label to Mount/Montura in all locales

## [0.1.33] — 2026-08-08
- Merge pet/petsmount/mount into a single companion slot with type filter tabs

## [0.1.32] — 2026-08-08
- M23 — card grid layout with all stats visible

## [0.1.31] — 2026-08-08
- Petsmount, Mount and Sidekick slots added to the equipment grid

## [0.1.30] — 2026-08-08
- Fix: translate item stat labels in tooltips, stat filter and rune modal

## [0.1.29] — 2026-08-08
- Footer credits added: server Tal Kasha, creator Juan/Wembie, in-game Raik-Luck

## [0.1.28] — 2026-08-08
- M22 — mobile responsive layout with bottom tab navigation

## [0.1.27] — 2026-08-08
- Fix: full i18n pass — all hardcoded EN/ES strings replaced with t()

## [0.1.26] — 2026-08-08
- M18 — export build as PNG image

## [0.1.25] — 2026-08-08
- Fix: multilingual data — English base with translated names overlay

## [0.1.24] — 2026-08-08
- Fix: always load EN data as base; persist runes in URL snapshot

## [0.1.23] — 2026-08-08
- Fix: set bonuses apply only at the highest tier; Power displays without %

## [0.1.22] — 2026-08-08
- M15 polish — Magesmithy UX redesign + game-faithful tooltip

## [0.1.21] — 2026-08-08
- Fix: Power distributes flat to elemental stats, not as a percentage multiplier

## [0.1.20] — 2026-08-08
- M15 — Magesmithy (Forjamagia) rune system: per-slot rune management integrated into the stat engine

## [0.1.19] — 2026-08-08
- Fix: tooltip shows all stats, side positioning (right/left/top) avoids overflow-hidden clipping
- Fix: use max value for ranged item stats in stat computation

## [0.1.18] — 2026-08-08
- Fix: fmtValue uses dash instead of French "à"; SetBonusesPanel redesigned with tier cards, dots and modal button

## [0.1.17] — 2026-08-08
- M14 — item favorites (star toggle + favorites-only filter)
- M20+M21 — grade selector (1-6) + calculated damage from build stats

## [0.1.16] — 2026-08-07
- Fix: remove unused ALL_SLOTS import, static-ify codec import in useHistory

## [0.1.15] — 2026-08-06
- M08+M09+M10 — set badge, set filter, set detail modal
- M24 — set name and progress in slot hover tooltip
- M12 — stat filter with icon dropdown in item catalog
- M17 — undo/redo (Ctrl+Z/Y) with header buttons, 40-state history
- M11 — improved comparison delta (icons + color + label)

## [0.1.14] — 2026-08-06
- Version bump only — no associated code change in this commit

## [0.1.13] — 2026-08-05
- Game-faithful stats panel + item stat icons + element filters

## [0.1.12] — 2026-08-05
- Correct stat icons + full combat stats panel

## [0.1.11] — 2026-08-05
- Gender toggle, real female portraits, spell element filter with expand

## [0.1.10] — 2026-08-05
- Dofus-faithful redesign: real game icons, direct stat input, bigger equipment slots

## [0.1.9] — 2026-08-05
- Dofus-style characteristic icons + dynamic point allocation (hold-to-repeat, shift/ctrl click)

## [0.1.8] — 2026-08-05
- Fix: resolve class slugs from en.json instead of the current language
- Dofus-faithful character screen layout (left/center/right columns matching the real game UI)

## [0.1.7] — 2026-08-05
- M7 — spells viewer with per-class lazy loading

## [0.1.6] — 2026-08-05
- M6 — set bonuses panel, element filter, stat delta, virtual list, keyboard navigation

## [0.1.5] — 2026-08-05
- M5 — i18n (ES/EN/FR/PT), dark/light theme, accessibility and reduced-motion support

## [0.1.4] — 2026-08-05
- M4 — URL sharing and localStorage saved builds

## [0.1.3] — 2026-08-05
- M3 — Builder UI core: class picker, equipment grid, characteristics panel, stats panel

## [0.1.2] — 2026-08-05
- M2 — pure stat engine with 27 Vitest tests (characteristics, stat map, computeStats)

## [0.1.1] — 2026-08-05
- M1 — ETL pipeline fetching live DofusDude data (equipment, sets, mounts, consumables for ES/EN/FR/PT/DE)

## [0.1.0] — 2026-08-05
- M0 — initial scaffold: Vite 6 + React 18 + TypeScript, TailwindCSS with forge color palette, Zustand/i18next/react-router, GitHub Actions CI (deploy + weekly data update), ETL skeleton
- App version injected from VERSION file via Vite define
