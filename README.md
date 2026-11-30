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

For a bug report, include reproduction steps, expected and actual behavior, and your browser or device. For a feature proposal, [open an issue](https://github.com/Wembie/dofus-forge/issues) before starting a larger change.

## License and credits

Source code is available under the [MIT License](./LICENSE). **DOFUS**, the Krosmoz universe and related game assets belong to Ankama and their respective owners. Dofus Forge is an independent fan project and is not affiliated with Ankama Games.

Created and maintained by [Wembie](https://github.com/Wembie).
