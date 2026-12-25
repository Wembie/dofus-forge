# Versioning

This rule applies to everyone who commits to this repository: the maintainer, and every AI agent or session (Claude, Codex or any other), local or in the cloud. It replaces the older "bump the patch on every feat/fix commit" practice.

## One pending version: main + 1

- The pending version is always the `VERSION` on `main` plus one patch. If `main` is on `0.4.56`, everything waiting on `dev` is `0.4.57`.
- Every change committed to `dev`, or to a branch headed for `dev` (such as `forge-next`), shares that one number while it is not on `main`, whoever made it. There are no per-commit bumps.
- Only after the `dev` → `main` pull request is merged does the next `feat` or `fix` commit open the new version (the new `main` + 1).
- Nothing is ever numbered above `main` + 1.

The reason is simple. Several agents work in parallel. Bumping on every commit made a single pull request jump, for example, from 0.4.50 to 0.4.55, although none of the versions in between was ever released.

## Before a `feat` or `fix` commit

1. Run `git fetch origin`.
2. Read `origin/main:VERSION` (call it M) and `origin/dev:VERSION` (call it D).
   - **D is already M + 1:** keep it. Add your note to the existing D entry in `docs/CHANGELOG.md` and `src/data/changelog.ts`, and in `docs/ROADMAP.md` when the change is on it. End the commit body with `Version: D (pending release, unchanged)`.
   - **D equals M** (it was just released): set `VERSION` and `package.json` to M + 1 in that same commit, add a new entry to both changelogs, and end the body with `Version: M → M+1`.
   - **D is above M + 1:** fold it back to M + 1 in `VERSION`, `package.json`, both changelogs, the roadmap and any manifest that names it, then tell the maintainer.
3. `VERSION` and `package.json` always carry the same value. The PR check "Validate release version consistency" fails otherwise.

`chore`, `docs`, `test`, `refactor` and similar commits without a user-facing change do not touch the version.

## What's New in every language (user instruction, 2026-12-25)

The in-app "What's New" window shows `src/data/changelog.ts` (English) and, for the other languages, `public/changelog/es.json`, `fr.json` and `pt.json` (`{ "<version>": { "title"?, "notes": [...] } }`, same notes in the same order). Every note you add or change in `changelog.ts` must be added or changed in those three files in the same commit; `src/features/changelog/__tests__/changelogI18n.test.ts` fails otherwise. Write every note for players, humanized: say plainly what changed for them, keep every fact and number, no long dashes (— or –), no internal file or function names, the site's own UI names (The Forger / La Forjadora / La Forgeuse / A Forjadora), Spanish with voseo, French with "vous", Brazilian Portuguese with "você". `docs/CHANGELOG.md` stays the detailed developer history.
