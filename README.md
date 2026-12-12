<div align="center">
  <a href="https://dofusforge.com">
    <img src="./public/brand/og-v04-en.jpg" alt="Dofus Forge: the build workshop, The Forger, magesmithy and streak rewards" width="100%">
  </a>

  <h1>Dofus Forge</h1>
  <p><strong>Build your character. Find the right gear. Share what works.</strong></p>
  <p>A build planner and browser-based optimizer for Dofus 3.</p>

  <p>
    <a href="https://dofusforge.com"><strong>Open the workshop ↗</strong></a>
    &nbsp; · &nbsp;
    <a href="https://dofusforge.com/en/explore">Explore builds</a>
    &nbsp; · &nbsp;
    <a href="https://dofusforge.com/en/forge-guide">Meet The Forger</a>
  </p>

  <p>
    <a href="https://dofusforge.com/es">Español</a>
    &nbsp; / &nbsp;
    <a href="https://dofusforge.com/en">English</a>
    &nbsp; / &nbsp;
    <a href="https://dofusforge.com/fr">Français</a>
    &nbsp; / &nbsp;
    <a href="https://dofusforge.com/pt">Português</a>
  </p>

  <p>
    <a href="https://github.com/Wembie/dofus-forge/actions/workflows/pr-checks.yml">
      <img src="https://github.com/Wembie/dofus-forge/actions/workflows/pr-checks.yml/badge.svg?branch=dev" alt="PR checks">
    </a>
    <a href="./LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-e4b28b?style=flat&labelColor=191e1c" alt="License: MIT">
    </a>
    <a href="./rust-optimizer">
      <img src="https://img.shields.io/badge/optimizer-Rust_%2B_WebAssembly-e4b28b?style=flat&labelColor=191e1c" alt="Optimizer: Rust and WebAssembly">
    </a>
  </p>
</div>

<p align="center">
  <a href="#the-workshop">The workshop</a> &nbsp; · &nbsp;
  <a href="#see-it-in-action">Screenshots</a> &nbsp; · &nbsp;
  <a href="#the-040-redesign">Before / after</a> &nbsp; · &nbsp;
  <a href="#brand-history">Brand history</a> &nbsp; · &nbsp;
  <a href="#run-locally">Run locally</a> &nbsp; · &nbsp;
  <a href="#development">Development</a> &nbsp; · &nbsp;
  <a href="#documentation">Documentation</a>
</p>

## The workshop

Start planning without an account. Choose a class, equip your character and see how each change affects the build. When you need help finding a combination, give **The Forger** your goals and let it search in your browser.

| Tool | What you can do |
| --- | --- |
| **Build planner** | Equip gear, Dofus, trophies, mounts and companions. Allocate characteristics and scrolls, inspect set bonuses and compare alternatives. |
| **The Forger** | Search for gear against minimums, weighted goals and caps. Pin required items, keep selected slots and include supported exos and transcendence runes. |
| **Magesmithy** | Adjust per-item runes, transcendence and supported weapon transformations, with their effects reflected in your build. |
| **Combat tools** | Inspect spells, variants, weapon damage and critical hits. Configure supported combat passives and simulate a fight. |
| **Sharing & community** | Send a build URL or image, compare two builds and explore published setups. Sign in to save and publish your own. |
| **Profile & streaks** | Personalize your profile and earn exclusive portraits, matching scenes and avatar frames through daily login streaks. |

Available in **Spanish, English, French and Portuguese**, with **Tinta** and **Mineral** themes. The optimizer runs through **Rust → WebAssembly → Web Worker**; the search happens on your device.

## See it in action

<table>
  <tr>
    <th width="50%" align="left">The workshop</th>
    <th width="50%" align="left">The Forger</th>
  </tr>
  <tr>
    <td valign="top">
      <a href="./docs/brand/social/og-concepts-2026-11-30/selected-b-v04/sources/planner.png">
        <img src="./docs/brand/social/og-concepts-2026-11-30/selected-b-v04/sources/planner.png" alt="The real Cra workshop, with equipped gear, a mount, six artifact slots and calculated statistics" width="100%">
      </a>
    </td>
    <td valign="top">
      <a href="./docs/brand/social/og-concepts-2026-11-30/selected-b-v04/sources/forger.png">
        <img src="./docs/brand/social/og-concepts-2026-11-30/selected-b-v04/sources/forger.png" alt="The real Forger order screen, showing AP and MP goals, weights, caps and search rules" width="100%">
      </a>
    </td>
  </tr>
  <tr>
    <td valign="top">Character, equipment and computed totals in one workspace.</td>
    <td valign="top">Set your goals and choose which pieces the search can change.</td>
  </tr>
</table>

Actual application captures. Open either image to inspect it at full size; the shown equipment is an example build.

## The 0.4.0 redesign

The whole app was rebuilt around the **Tinta** and **Mineral** design system: a real animated character, a readable stat sheet, and consistent theming across every surface. Real captures, same build and same community data, from before and after the migration.

**The workshop**

<table>
  <tr>
    <th width="50%" align="left">Before</th>
    <th width="50%" align="left">0.4.0</th>
  </tr>
  <tr>
    <td valign="top">
      <img src="./docs/brand/readme-history/planner-before.png" alt="The planner before the 0.4.0 redesign: dense panels, a flat character render, no grouped stats" width="100%">
    </td>
    <td valign="top">
      <img src="./docs/brand/readme-history/planner-after.png" alt="The planner after the 0.4.0 redesign: animated character, grouped equipment and a readable sheet" width="100%">
    </td>
  </tr>
</table>

**A build page**

<table>
  <tr>
    <th width="50%" align="left">Before</th>
    <th width="50%" align="left">0.4.0</th>
  </tr>
  <tr>
    <td valign="top">
      <img src="./docs/brand/readme-history/build-before.png" alt="A published build page before the 0.4.0 redesign" width="100%">
    </td>
    <td valign="top">
      <img src="./docs/brand/readme-history/build-after.png" alt="A published build page after the 0.4.0 redesign, with remix, likes and comments" width="100%">
    </td>
  </tr>
</table>

**Explore**

<table>
  <tr>
    <th width="50%" align="left">Before</th>
    <th width="50%" align="left">0.4.0</th>
  </tr>
  <tr>
    <td valign="top">
      <img src="./docs/brand/readme-history/explore-before.png" alt="The Explore page before the 0.4.0 redesign, a plain grid of build cards" width="100%">
    </td>
    <td valign="top">
      <img src="./docs/brand/readme-history/explore-after.png" alt="The Explore page after the 0.4.0 redesign, with community stats, filters and sorting" width="100%">
    </td>
  </tr>
</table>

See the full design study, with every surface, dialog and state captured in both themes, in [`docs/design-v0.4`](./docs/design-v0.4).

## Brand history

The mark went through nine creative rounds before landing on the one shipped today. Full write-ups, rejected concepts and build scripts for every round are kept in [`docs/brand/rounds`](./docs/brand/rounds) (R1–R8) and [`docs/brand/dofus-forge`](./docs/brand/dofus-forge) (R9, the definitive identity).

<table>
  <tr>
    <th width="33%" align="left">R8 · Molten Dofus</th>
    <th width="33%" align="left">R9 · The Core</th>
    <th width="34%" align="left">Current</th>
  </tr>
  <tr>
    <td valign="top">
      <img src="./docs/brand/readme-history/logo-r8.png" alt="R8 logo: a hammered-iron Dofus egg split by glowing elemental seams around a central anvil" width="100%">
    </td>
    <td valign="top">
      <img src="./docs/brand/readme-history/logo-r9.png" alt="R9 logo: a Dofus egg built from three gold plates joined at a molten diamond core" width="100%">
    </td>
    <td valign="top">
      <img src="./docs/brand/readme-history/logo-current.png" alt="Current logo: an anvil holding a faceted Dofus gem, in a single flat gold tone" width="100%">
    </td>
  </tr>
  <tr>
    <td valign="top">An illustrated egg with four glowing seams and rim light — read well as art, but broke down at 16 px and needed 16 gradients.</td>
    <td valign="top">The egg rebuilt as three flat plates around a core, following the same faceted-icon rule as the rest of the UI.</td>
    <td valign="top">The anvil and the Dofus made explicit, as one flat silhouette: legible in any single color, at any size.</td>
  </tr>
</table>

## Run locally

Use **Node.js 22+** and the pnpm version declared in [package.json](./package.json).

```bash
git clone https://github.com/Wembie/dofus-forge.git
cd dofus-forge
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by the development server.

> [!NOTE]
> The planner and optimizer work without Supabase configuration. Accounts and community features require the optional environment setup in [CONTRIBUTING.md](./CONTRIBUTING.md#set-up).

<details>
<summary><strong>Preview the production build</strong></summary>

```bash
pnpm build
pnpm preview
```

The production preview uses the Cloudflare Worker in [wrangler.jsonc](./wrangler.jsonc), including its routes and prerendered pages.

</details>

## Development

The app uses **React 19, React Router 7, TypeScript and Vite**, with Zustand for build state. Supabase provides accounts and community data; Cloudflare serves the app and share images.

### Checks

```bash
pnpm build
pnpm lint
pnpm test
```

For browser tests against the built app:

```bash
pnpm exec playwright install chromium
pnpm test:e2e
```

See [the contribution guide](./CONTRIBUTING.md#check-your-work) for CI checks, Rust/WASM rebuilding and database changes.

### Repository map

| Location | Responsibility |
| --- | --- |
| [src/features/](./src/features/) | Planner, optimizer interface, magesmithy, combat, sharing and profiles |
| [src/engine/](./src/engine/) | Build statistics, item effects, runes and combat rules |
| [rust-optimizer/](./rust-optimizer/) | Rust search engine compiled to WebAssembly |
| [src/worker/](./src/worker/) | Cloudflare routes, share-image rendering and asset delivery |
| [public/data/](./public/data/) | Versioned game catalogs and localized spell data |
| [supabase/](./supabase/) | Schema, migrations, access policies and database tests |

<details>
<summary><strong>Game data and generated assets</strong></summary>

Game catalogs and the compiled WebAssembly are checked in. A normal app build does not require Rust or a live game-data API.

Catalog data comes from [DofusDude](https://api.dofusdu.de). Refresh generated files through the project scripts:

```bash
pnpm fetch-data           # refresh when the game version changes
pnpm fetch-data --force   # force a catalog refresh
pnpm fetch-spells
pnpm fetch-images
```

Item and character images are served through the project's asset routes. Local extraction files are kept outside the tracked source; see [CONTRIBUTING.md](./CONTRIBUTING.md#data-and-generated-files).

</details>

## Documentation

| Looking for… | Start here |
| --- | --- |
| Setup, code conventions and pull requests | [Contributing](./CONTRIBUTING.md) |
| Planned work and completed features | [Roadmap](./docs/ROADMAP.md) |
| Release history | [Changelog](./docs/CHANGELOG.md) |
| A private vulnerability report | [Security policy](./SECURITY.md#reporting-a-vulnerability) |
| Help with a build or the app | [Support](./SUPPORT.md) |
| How we treat each other | [Code of conduct](./CODE_OF_CONDUCT.md) |

To report a bug or propose a feature, [open an issue](https://github.com/Wembie/dofus-forge/issues/new/choose): the forms ask for what's needed. Open one before starting a larger change.

## License and credits

Source code is available under the [MIT License](./LICENSE). **DOFUS**, the Krosmoz universe and related game assets belong to Ankama and their respective owners. Dofus Forge is an independent fan project and is not affiliated with Ankama Games.

Created and maintained by [Wembie](https://github.com/Wembie). If Dofus Forge helps you, you can [sponsor it](https://github.com/sponsors/Wembie) or, from Colombia, donate by Bre-B ([details](./SUPPORT.md#support-the-project)).
