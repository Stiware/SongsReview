# AGENTS.md

## Branches

*   **`main`** is built by the owner by hand and published to GitHub Pages. Do not modify it from this branch's work.
*   **`amplify`** (this file's version) is built and maintained by the AI and targets AWS Amplify Gen 3. Plan: `odd/amplify-plan.md`; status: `odd/tasks/amplify-gen3.md`.

## Project Overview

*   **Framework:** SvelteKit 2 + Svelte 5 (runes mode forced for all project files via `vite.config.ts`)
*   **Package Manager:** pnpm (`engine-strict=true` in `.npmrc`)
*   **Language:** TypeScript (strict, `moduleResolution: "bundler"`)
*   **Adapter:** `@aws-amplifygen3/adapter-sveltekit` (server-rendered, output in `.amplify/`)

## Developer Commands

*   **Install:** `pnpm install`
*   **Local backend + dev server:** `aws amplifygen3 local run` (needs Docker; stop with `aws amplifygen3 local stop`)
*   **Dev server only:** `pnpm run dev` (add `-- --open` to open browser)
*   **Build:** `pnpm run build`
*   **Preview build:** `pnpm run preview`
*   **Type check:** `pnpm run check` (runs `svelte-kit sync` then `svelte-check`)
*   **Watch type check:** `pnpm run check:watch`

*   **Database access tests:** `pnpm run test:db` (needs `aws amplifygen3 local run`)
*   **New migration:** `aws amplifygen3 local migration create --description "..."`, write the SQL, then `aws amplifygen3 local migration apply`. Never edit an applied file. Afterwards run `aws amplifygen3 local gen-types --output-file src/db.types.ts`.

## Architecture

*   **Backend:** Amplify Gen 3 (`amplify.jsonc`, SQL in `migrations/`), not used by the pages yet. Tables: `profiles`, `admins`, `works`, `reviews`, all with RLS; each migration carries its table's grants and policies. All data is still mock data in `src/lib/stores/mockData.ts` (Song, Artist, Album interfaces + arrays). No API calls.
*   **Routes:** `/` (home), `/albums`, `/albums/[slug]`, `/artists`, `/artists/[slug]`, `/songs/[id]`, `/auth`, `/upload`
*   **Components** in `src/lib/components/`: Header, NavigationTabs, SongCard, AlbumCard, ArtistCard
*   **`$lib`** maps to `src/lib/` (SvelteKit default)

## Toolchain Quirks

*   **Svelte 5 runes mode** is forced for all project files via `vite.config.ts` (`compilerOptions.runes`). Do not use `export let` or `$$props` — use `$props()`, `$state()`, `$derived()`, etc.
*   **`prepare` script** auto-runs `svelte-kit sync` on `pnpm install`, generating `.svelte-kit/` types.
*   **`engine-strict=true`** in `.npmrc` — install will fail if Node.js version doesn't satisfy the package's `engines` field.
*   **No linter, no formatter** configured. The only tests are the database access rules (`tests/db/`).
*   **CI:** `.github/workflows/deploy.yml` publishes `main` to GitHub Pages. It does not run for `amplify`; do not run it by hand on this branch.
*   **Secrets:** never commit `.secrets/` or `amplify.local.json` (both ignored by git).
*   **pnpm:** `packageManager` pins 11.12.0. A global pnpm 11.1.1 fails here with `Cannot use 'in' operator to search for 'integrity'`; update it or run `npx pnpm@11.12.0`.
