# Selected B — native 0.4 product and real Dofus assets

The user chose the original illustrated B composition and requested its atmosphere and depth with the 0.4.0 identity, actual game items, the Forger and streak rewards. The earlier sparse native layouts remain archived. This version keeps the selected composition, adding the user's specific Cra build rather than the rejected Iop example. It is now applied to the public share assets and the site's default metadata, ready for the next deployment.

![Current B reconstruction](og-b-real-v04.jpg)

[1200 × 630 JPEG](og-b-real-v04.jpg) · [1200 × 630 PNG](og-b-real-v04.png) · [2400 × 1260 master](og-b-real-v04-master.png) · [600px preview](preview-600.png) · [Portable HTML source](og-b-real-v04.html)

## What is real

The workshop, Forger and magesmithy are fresh captures of the actual local production Worker, in English. The exact snapshot from the user's [shared Cra build](https://dofusforge.com/es/build/753d7618-7f68-4876-a6a1-a85d1e644793) supplies equipment, mount, characteristic points and runes. Its name is retained. The public build record is not edited. Item art was obtained from the existing site image mirror and is checked in, with original URLs, ids and checksums in [the asset manifest](sources/game-assets/manifest.json).

The foreground uses Sylvan, Crimson, Ivory, Ochre and Turquoise Dofus, the Bony Mace and War's Fortress: all are equipped in the selected build. They are original images with placement, scale, small rotations and shadows only. No generated character, equipment, rune, Dofus, interface or lettering replaces the actual assets.

The small reward teaser uses the existing Kerubim, Julith and small Ogrest profile artwork, alongside the native bronze, silver and ancestral frame geometry/styles. These are Forge-exclusive reward illustrations already offered by the site, not official Ankama art. The teaser makes no claim about a person's current streak or immediately unlocked rewards.

Brand paths, Alegreya/Barlow/Source Sans fonts and Tinta/Mineral colors come from the 0.4 design system. The copper address treatment is the primary invitation; the real Cra workspace is the main product image; overlapping tool previews explain optimization and magesmithy. The reward teaser stays secondary.

## Background provenance

The decorative teal watercolor wall, chalk sketches and corner foliage were recovered as a clean background plate from the user-selected B with built-in `image_gen`. This preserves the specifically requested atmosphere. It is a Forge illustration, not a claimed game map. All product content, generated UI, original generated eggs, props, text and branding were removed from that plate before native composition. [Exact prompt, reference roles and review notes](manifest.json). The first generated background is retained in `sources/background-plate.png`.

## Reproduce

With the local Worker at `http://127.0.0.1:4173` (`pnpm preview`), run:

```sh
node docs/brand/social/og-concepts-2026-11-30/selected-b-v04/capture.mjs
node docs/brand/social/og-concepts-2026-11-30/selected-b-v04/build.mjs
```

The capture uses the exact encoded build in `sources/build-encoded.txt`. It supplies existing local character files and the checked-in item images to Playwright. Before opening the browser, it verifies every selected item's id, canonical image path, PNG signature, dimensions, size and SHA-256 checksum. Missing or modified images stop the capture; the script never downloads or overwrites item assets or their manifest. Restore the versioned originals when validation fails. The Forger capture opens an example AP/MP order; the magesmithy capture shows the selected crown's existing transcendence. There are no database mutations or cloud publications. [Capture evidence](sources/capture-report.json).

Validate the source images without starting the app or browser:

```sh
node docs/brand/social/og-concepts-2026-11-30/selected-b-v04/capture.mjs --check-assets
```

Each image is opened once, inspected and read through the same file descriptor, then verified in memory. Playwright receives those verified bytes rather than reopening a pathname. Bounded reads reject files that grow or truncate during reading, and descriptors close on success or failure.

The capture-asset regression tests cover the original 16 images, missing and modified files, unsafe filenames, unexpected URLs, invalid PNG content, dimensions, oversized files and pathname changes before/after validation:

```sh
pnpm exec vitest run docs/brand/social/og-concepts-2026-11-30/selected-b-v04/captureAssets.test.mjs
```

Rebuilding from the retained source captures needs no running server or image-generation service: run only `build.mjs`. It embeds all graphics and fonts in the HTML and exports through Chromium and Pillow. Export sizes and SHA-256 hashes are in [exports.json](exports.json).

Reviewed full size and at 600px: clear headline and address, actual equipment and stats, coherent overlapping layers, legible tool captions, complete reward faces and no content hidden by the footer. Fine screenshot text is secondary at social-preview size.

## Public application

`node scripts/build-brand-v04.mjs` now reproduces this selected composition for all four `public/brand/og-v04-{lang}.{jpg,png,svg}` sets and the existing `og-preview` aliases, including `public/og-preview.jpg`. The SVG files are lossless raster containers; this HTML builder is the editable source. The approved English review files remain archived unchanged.

The four locales provide `brand_og_*` marketing text; the real product screenshots retain their captured English UI. Long localized headlines fit the available width. `BRAND.ogImage` and `ogImageByLang` request revision `20261130-b` so crawlers receive a new image URL after deployment. Cached social posts may still need the platform to revisit the page. Individual build, set and class previews retain their existing generation rules.

For share previews only, run `node docs/brand/social/og-concepts-2026-11-30/selected-b-v04/build.mjs --apply`. This needs the retained source captures, installed Playwright/Chromium and Pillow, but no running app, game downloads or image-generation service. Transient localized HTML and 2400px masters are saved under `temp/brand-v04/selected-b/`.
