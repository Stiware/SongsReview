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

*   **Database access tests:** `pnpm run test:db` (needs `aws amplifygen3 local run`; tests delete only the rows they create, the seeded catalog stays)
*   **Built server test:** `pnpm run test:build` (after `pnpm run build`, with the local stack running): writes a review through the server as Amplify runs it. Run it before every deployment; development does not bundle the server.
*   **Unit tests:** `pnpm run test:unit` (database-first search, MusicBrainz search rules, listening links, sign-in rules and session reads, review rules, Spanish formats, home and ranking rules; stubbed fetch, clock and sleep, no network)
*   **Starting catalog:** `node scripts/build-catalog.ts [--artists 150]` writes `seeds/catalog.sql` from ListenBrainz statistics (set `CATALOG_CACHE_DIR` to a scratch directory to reuse answers; about 20 minutes uncached). Load it with `aws amplifygen3 local backend seed --file seeds/catalog.sql`; it is safe to run again. `deploy` never runs seeds: each cloud environment needs it loaded once with `aws amplifygen3 backend seed --env <env> --file seeds/catalog.sql`.
*   **New migration:** `aws amplifygen3 local migration create --description "..."`, write the SQL, then `aws amplifygen3 local migration apply`. Never edit an applied file. Afterwards run `aws amplifygen3 local gen-types --output-file src/db.types.ts`.

## Architecture

*   **Backend:** Amplify Gen 3 (`amplify.jsonc`, SQL in `migrations/`). Tables: `profiles`, `admins`, `works`, `reviews`, `catalog_items`, `album_tracks`, all with RLS; each migration carries its table's grants and policies. Search and the artist, album and song pages read it; `src/lib/browse.server.ts` does the page reads and asks MusicBrainz for an album's track list on its first visit. Views `work_ratings` (count, average) and `review_feed` (review + work + album + author) are `security_invoker`; `reviewed_artists(max_results)` ranks artists by reviews; `save_work(kind, mbid)` (service_role only) saves a works row once from a live `catalog_items` row or a saved track. No sample data remains.
*   **Home (S16):** one page for everyone (`src/routes/+page.svelte`): the big search box (`components/home/HomeSearch`), "Últimas reseñas" (latest 4, `components/home/LatestReviews`) and "Álbumes populares" (6 most listened albums without reviews, `components/home/PopularAlbums`, `popularAlbums()` in `browse.server.ts`). Each part fails on its own. Rules in `src/lib/home.ts`.
*   **Language (S21):** every visible text is Spanish (`<html lang="es">`); names in code, addresses, form fields, kinds, error codes and log lines stay English. Shared words and formats (dates "hace 5 min", numbers, counts and plurals, "N de 5", "Canción"/"Álbum") live in `src/lib/format.ts` (Intl, locale `es`, pure). The browser auth client sends `locale: 'es'`. In Svelte 5 a leading space inside a tag or block is dropped: write `{" "}`.
*   **Rankings (S22):** `/albums` and `/artists` show "Más reseñados" (page 1, up to 12, from `work_ratings` + `works` and `reviewed_artists`) above "Más famosos". Listen counts are never shown; they only order lists.
*   **Album page (S23):** track list and reviews side by side from 960 px, stacked below with a "Escribe una reseña" / "Ver tu reseña" button to `#reviews`; the song page stays in one column.
*   **Reviews (S20):** rules in `src/lib/reviews.ts` (form, limits in code points, messages) and `src/lib/server/reviews.ts` (actions with injected writes, lists); wired in `src/lib/reviews.server.ts`. Song and album pages have form actions `?/write` (insert, then update on conflict) and `?/delete`, both with the user's own token (`locals.accessToken`, server only); `?edit` and `?delete=<id>` show the edit form and the delete confirmation without JavaScript. Components in `components/reviews/`. The home shows the latest 4 reviews.
*   **Images:** covers are Cover Art Archive URLs and can be slow or missing (use `Cover.svelte`). Eight artist photos come from Wikimedia Commons with a credit (`src/lib/browse.ts`).
*   **Music search:** MusicBrainz, ranked by ListenBrainz listen counts, server side only, in `src/lib/server/musicbrainz.ts` (no `$lib`/`$app` imports; injectable fetch, clock and sleep). One process-wide queue (1 request per second, `User-Agent` `SongReview/0.1 (https://github.com/Stiware/SongsReview)`, 503 retried within 10 s) and a 10-minute in-memory cache, shared by `GET /api/search?q=&kind=song|album` and the `/search` page. Covers come from the Cover Art Archive and can be slow or 404: use `Cover.svelte` (placeholder underneath). Rules: `odd/tasks/amplify-gen3.md` S12.
*   **Search order (S14, S15):** `src/lib/server/search.ts` (pure, unit-tested) and `src/lib/server/catalog.ts` (process-wide instance, Data API clients). 1) Our database: `public.search_catalog(q, search_kind, max_results)` (security invoker, publishable key) over reviewed works (at least one review) and unexpired `catalog_items`; every word must appear in title or artist ignoring case and accents (`pg_trgm` + `unaccent`, normalized `search_text` column set by trigger), close spellings if nothing matches; reviewed works first, then most listened; each row has `review_count` and `average_rating`. 2) If it has nothing of that kind, MusicBrainz. 3) If it fails or takes over 3 s, MusicBrainz as before. `more=1` ("Search more on MusicBrainz", shown only under database results) runs MusicBrainz too and appends what is missing. `saved=1` (results while typing) searches the database only, never MusicBrainz: empty list on no match, 503 on failure or timeout; it wins over `more=1`. API items carry `reviewCount` and `averageRating` (0 and null without reviews).
*   **`catalog_items`:** kind, mbid, title, artist, album, cover_url, listen_count, expires_at; unique (kind, mbid). Anyone reads live rows; only the server writes, through `public.save_catalog_items(jsonb)` (service_role only): fresh MusicBrainz results are saved in the background for 30 days, renewed when found again, and expired rows are deleted on each save. Starting-catalog rows have `expires_at` null and never expire. Writes use a service_role client (`@aws-sdk/credential-providers`, server only); `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` are read at runtime, and without them search falls back to MusicBrainz.
*   **Sign-in (S18):** Google only, through `/auth` (no email form). `src/lib/backend.ts` is the browser client (created once, in the browser, from the layout on mount so a token-mode return code is spent; `sessionStore: 'cookie'`); `vite.config.ts` inlines `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` for it. `src/hooks.server.ts` + `src/lib/server/auth.ts` read the session on every request into `locals.user` (id, name, email); no session cookie means no auth call, a failing or slow (3 s) auth server means signed out. Pages get only id and name (`+layout.server.ts`). The first load of a session inserts the user's `profiles` row with their own token (409 = already there, never overwritten). Pure rules (safe return path, display name, messages) in `src/lib/auth.ts` and `src/lib/server/session.ts`. Until `amplify.jsonc` has a Google block, `/auth` says the Google sign-in is not set up yet.
*   **Listening links:** `src/lib/listen.ts` + `ListenLinks.svelte` (Spotify, Apple Music, YouTube, YouTube Music, Deezer, Tidal search links) on `/songs/[id]`, `/albums/[slug]` and each search result.
*   **Routes:** `/` (home, the same for everyone), `/albums`, `/albums/[slug]`, `/artists`, `/artists/[slug]`, `/songs/[id]`, `/search?q=[&more=1]` (header search box, works without JavaScript), `/auth`, `/upload` (308 to the home); endpoint `/api/search?q=&kind=[&more=1][&saved=1]`
*   **Components** in `src/lib/components/`: Header, SongCard, AlbumCard, ArtistCard, SearchResultCard, Cover, ListenLinks, `home/` (HomeSearch, LatestReviews, PopularAlbums, Stars), `browse/` (ErrorMessage, Pager, TrackList), `reviews/` (ReviewSection, StarInput); `src/routes/+error.svelte` answers unknown addresses
*   **`$lib`** maps to `src/lib/` (SvelteKit default)

## Toolchain Quirks

*   **Svelte 5 runes mode** is forced for all project files via `vite.config.ts` (`compilerOptions.runes`). Do not use `export let` or `$$props` — use `$props()`, `$state()`, `$derived()`, etc.
*   **`prepare` script** auto-runs `svelte-kit sync` on `pnpm install`, generating `.svelte-kit/` types.
*   **`engine-strict=true`** in `.npmrc` — install will fail if Node.js version doesn't satisfy the package's `engines` field.
*   **No linter, no formatter** configured. Tests: database access rules (`tests/db/`) and unit tests (`tests/unit/`), both plain `node --test`.
*   **CI:** `.github/workflows/deploy.yml` publishes `main` to GitHub Pages. It does not run for `amplify`; do not run it by hand on this branch.
*   **Secrets:** never commit `.secrets/` or `amplify.local.json` (both ignored by git).
*   **pnpm:** `packageManager` pins 11.29.1. Never pin 11.12.0: its authors marked it as broken and Amplify refuses to build with it. The owner's global pnpm 11.1.1 fails here; run `npx pnpm@11.29.1` or update it.
