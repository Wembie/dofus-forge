# Native 0.4.0 Open Graph proposals

**Archived directions:** the user selected the original illustrated B composition for a reconstruction using native 0.4 branding and real assets. [Current selected B](../selected-b-v04/README.md).

Current review set after the user's clarification: keep the 0.4.0 design and avoid an AI-generated appearance. No generated illustration, UI, lettering or character is used in these three compositions. The earlier generated exploration is retained in the parent directory as an archive.

![Original and the three native 0.4.0 proposals](comparison.jpg)

| Proposal | Composition | Export |
| --- | --- | --- |
| A — Workshop / Tinta | Editorial title beside a large, slightly rotated real planner capture. | [JPEG](a-workshop-tinta.jpg) · [SVG source](a-workshop-tinta.svg) |
| B — Character / Tinta | Original Iop and equipment, with three concise groups introducing planning, combat and community. | [JPEG](b-character-tinta.jpg) · [SVG source](b-character-tinta.svg) |
| C — Workshop / Mineral | Light 0.4 theme, with overlapping real planner and set catalog captures. | [JPEG](c-workshop-mineral.jpg) · [SVG source](c-workshop-mineral.svg) |

All exports are 1200 × 630. English copy matches the language of the supplied reference. The footer introduces builds, optimizer, magesmithy, combat and community. Native masters, PNG and JPEG exports are retained. The live OG files and metadata are unchanged pending user selection.

## Sources and reproduction

- Colors: Tinta and Mineral tokens from `src/ui/design-v04.css`.
- Type: existing Alegreya SemiBold, Barlow Condensed SemiBold, Source Sans 3 Regular and IBM Plex Mono Medium from `src/worker/fonts/`. All text is exported as actual font outlines.
- Brand: original `public/brand/lockup-horizontal.svg`, with the native Mineral palette applied only to its vector fills for C.
- UI: exact existing `public/brand/screenshots/planner-wide.png` and `sets-wide.png`; no reconstructed or generated interface. Captures are illustrative example builds, not equipment recommendations.
- Game art: unchanged `public/brand/workshop-character.png`, the three existing `workshop-dofus-*.png`, and equipment images from `docs/design-v0.4/assets/`. Character framing is preserved. Equipment is displayed in left/right columns around the character, with Dofus beneath.

Run `python docs/brand/social/og-concepts-2026-11-30/revised-v04/build.py` from the repository. Requires the existing fontTools/Pillow Python dependencies and `@cf-wasm/resvg` Node dependency. The builder uses no image-generation service and writes only to this review directory. SVG files embed source assets for portability. Export dimensions, byte counts and hashes are in [exports.json](exports.json).

Inspected at full size and at 600px width: native logo/type preserved, no overlapping headline text, complete original character, legible primary copy and feature footer. Actual small UI text is secondary at social-preview scale. Selection, localized final copy and activation remain for the user's chosen direction. Production build passed; this change does not alter application behavior.
