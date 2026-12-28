# SongReview on AWS Amplify Gen 3

Branch `amplify` (AI-built, deployed to Amplify). `main` is built by the owner and is never modified from here.
Full plan, authoritative for every phase: `odd/amplify-plan.md`. One phase at a time; stop after each for owner review.

## Specs

- S1: "en el main lo quiero construir yo y en la otra rama quedará desplegado para amplify y lo construirá y modificará siempre la IA"
- S2: "Usa **Amplify Gen 3** (`aws amplifygen3`, `amplify.jsonc`), NO Gen 2 [...] ni Gen 1."
- S3: "Pídeme permiso antes de crear recursos en AWS, desplegar (preview o production) o gastar dinero."
- S4: "No pidas ni escribas secretos en el chat, el código o el repositorio"
- S5: "Conserva el diseño actual."
- S6: Phase 1. "Listo cuando: la app actual compila y se ve igual en local."
- S7: Phase 2. "Listo cuando: hay pruebas con dos usuarios que muestran que ninguno modifica datos del otro y que anon no escribe."
- S8: Phase 3. "Listo cuando: entro y salgo con Google en local."
- S9: Phase 4. "Listo cuando: busco una obra real y queda guardada sin duplicados."
- S10: Phase 5. "Listo cuando: `pnpm run check` y `pnpm run build` pasan."
- S11: Phase 6, deployment (ask permission first).

- S9 (source changed by L15): the same as the plan's phase 4 with MusicBrainz instead of Deezer: "utiliza musicbrainz y continua con la estructura  original". `works` is keyed by `mbid`: the recording MBID for songs, the release-group MBID for albums.
- S12: "quiero ver que todo funcine antes de comenzar a implmentar el login con google". Search and correct covers work before T3:
  - S12a: `GET /api/search?q=&kind=` queries MusicBrainz from the server only. `kind` is `song` or `album`; `q` is trimmed, 1 to 100 characters, with Lucene syntax escaped. Bad input answers 400 with a JSON message, without calling upstream. No session required until T3.
  - S12b: MusicBrainz rules: a `User-Agent` of `SongReview/0.1 (https://github.com/Stiware/SongsReview)`, at most 1 request per second per process, and 503 retried after `Retry-After`, within 10 seconds in total. Past that, answer 503 "busy, try again"; other failures answer 502. Results are cached in memory (10 minutes, bounded size).
  - S12c: Results are ordered by ListenBrainz listen counts and duplicates (same title and artist) merged. If ListenBrainz fails, MusicBrainz order is used. First result: "bohemian rhapsody queen" Queen, "blinding lights the weeknd" The Weeknd, "yesterday beatles" The Beatles (songs); "thriller" Michael Jackson, "21 adele" Adele (albums).
  - S12d: The header search box opens `/search?q=...`, which lists real songs and albums with cover, title and artist (and album for songs). It has loading, empty-query, no-results, busy and error states, works without JavaScript, keeps the query in the box, and suggests adding the artist's name. A missing cover shows a placeholder.
  - S12e: Sample songs, albums and artists show their correct cover or picture instead of `picsum.photos`: covers from the Cover Art Archive by release group, artist photos from the Wikimedia Commons file MusicBrainz links, with a credit link to that file on the artist page.
  - S12f: Existing design is kept (S5): reuse the current card look, CSS variables, dark mode and English UI copy.
- S13: "debe quedar en alguna parte uno o varios enlaces para escuchar la canción en diferentes plataformas". A "Listen on" group with Spotify, Apple Music, YouTube, YouTube Music, Deezer and Tidal search links built from title and artist, opening in a new tab. Shown on `/songs/[id]`, `/albums/[slug]` and each search result.

- S14: "buscar primero en lo que ya existe y si no pues pasar a buscar por api". Search goes to our database first:
  - S14a: A query is looked up in the reviewed works and in a saved catalog. Every word must match the title or the artist, ignoring case and accents; if nothing matches, close spellings are tried. Reviewed works come first, then the most listened.
  - S14b: If our database has a result of that kind, it is shown and MusicBrainz is not called. A "Search more on MusicBrainz" link (`more=1`, works without JavaScript) runs the full search and adds what is missing, without repeating items. If our database has none, MusicBrainz is searched directly.
  - S14c: If the database fails or takes more than 3 seconds, search works as before through MusicBrainz.
  - S14d: `GET /api/search` follows the same rules and accepts `more=1`.
- S15: "que se guarden almenos unos cuantos albums" and "guardarlos temporalmente en la base de datos":
  - S15a: Table `catalog_items`: kind, mbid, title, artist, album, cover_url, listen_count, expires_at; unique (kind, mbid). Anyone reads it; only the server writes it. It is separate from `works`, which holds only what users chose.
  - S15b: MusicBrainz results are saved for 30 days, renewed when found again; expired rows are not shown and are deleted. Saving never breaks the answer, which waits for it at most 2 seconds, because a deployed server stops once it has answered (L54).
  - S15c: A starting catalog that does not expire: ListenBrainz's 1000 most listened albums and 1000 songs, plus the best-known songs and albums of those albums' artists. It is a generated SQL file, safe to run again, under 5 MB.
  - S15d: "thriller" gives Michael Jackson first for both songs and albums, "yesterday" gives The Beatles, "blinding lights" gives The Weeknd, all without calling MusicBrainz.

- S16 (rewritten by L45): "en la pagina home esta quedando muy vacía, creo que es mejor que aparezca grande el buscador de canciones y abajo las ultimas canciones reseñadas." One home for everyone, signed in or not:
  - S16a: The big search box leads the page, as in `design/home-light/02-search-first.html`, larger than today. The review journal, the review of the day and the 5-day rule are removed, with their code and the `/?home=` preview.
  - S16b: Below it, "Últimas reseñas": the latest 4 reviews by anyone (S20e), newest first, as cards with a large cover, title, artist, stars, author, date and the start of the text. Four columns on wide screens, two on tablets, one or two on phones.
  - S16c: So the page is not empty while there are few reviews, "Álbumes populares" follows: the 6 most listened saved albums nobody has reviewed yet, linking to their pages.
  - S16d: Results from our database appear while typing (`/api/search?saved=1`, songs and albums, after a short pause, from 2 characters), never calling MusicBrainz. Keyboard and screen reader friendly; Enter opens `/search?q=`, which also works without JavaScript. The header has no second search box here.
- S17: "pues ya que tenemos bastantes registros reemplaza los artistas de prueba y albums y mustra algunos reales":
  - S17a: `/albums` lists saved albums, most listened first, 48 per page with previous and next links that work without JavaScript. It says how many there are.
  - S17b: `/artists` lists the artists of the saved catalog the same way, one entry per artist, with the number of saved albums and songs. There are no artist photos in the catalog, so the cover of their most listened album stands in; the eight artists that have a credited Wikimedia photo keep it.
  - S17c: "al ingresar al artista muestra sus albums y de los albums se muestran despues las canciones". `/artists/[slug]` shows that artist's albums; `/albums/[slug]` shows that album's songs, and each song opens its page. Saved songs whose album is not saved go last on the artist page, under "Other songs", so none is lost. Artist slugs keep letters of any alphabet; two albums with the same title have different addresses. `/artists/queen` and `/albums/thriller` keep working.
  - S17h: An album shows its full track list in order. The first visit asks MusicBrainz (its earliest official release, within the limits of S12b) and saves the list, so later visits read only our database. Meanwhile, or if MusicBrainz is busy, the page already shows the saved songs, labeled "Popular songs", and says the full list is loading or not available.
  - S17d: `/songs/[id]` also accepts a saved song's MusicBrainz id. Search results, including those shown while typing, link to these pages.
  - S17e: Nothing is invented: genre, year, biography, duration and rating appear only when we have them. An item with no reviews says so. Unknown addresses answer 404.
  - S17f: The sample artists and albums are removed. Sample songs and reviews stay only for the home until T5. If the database fails, the pages say so and answer 503.
  - S17g: Listening links stay on songs and albums (S13).

- S18 (S8 in detail, "Solo Google"):
  - S18a: `/auth` offers only "Continue with Google". It returns the visitor to the page they came from (addresses of this site only), says clearly when sign-in fails, is cancelled or is not configured, and sends signed-in users away.
  - S18b: The session is known by the server on every page load, in the local stack (cookie mode) and deployed (token mode, session kept in a cookie), so pages do not change after loading. The header shows the user's name or initial and a "Sign out" button instead of "Sign in".
  - S18c: On the first sign-in a `profiles` row is created with the Google name, trimmed to 50 characters, or "Listener" when there is none. Later sign-ins do not overwrite it.
  - S18d: The home uses the signed-in user's latest review date (S16a).
  - S18e: Email and password stay enabled only in the local stack, because the access tests need them; deployed environments accept only Google.
  - S18f: The client secret is only a `${env:GOOGLE_CLIENT_SECRET}` reference. The Google block enters `amplify.jsonc` when the owner has a client id, since `local run` does not start with a missing secret.
- S19 (non-blocking findings of the native review worth fixing):
  - S19a: While typing on the home, a highlighted result from the previous text is never opened by Enter; moving the pointer does not change what Enter does; the "Search more" link works in Safari.
  - S19b: `Cover` shows a new image after a previous one failed.
  - S19c: An album page also lists saved songs that are not in its track list, under "Also saved".
  - S19d: A song found in several albums always shows the same one, preferring an album that is visible.
  - S19e: Results found while ListenBrainz is down are not saved with zero listens.
  - S19f: Profile names are limited to 50 characters counting spaces, and names or reviews made only of blank characters of any kind are refused by the database.

- S20 (S9 and S10 in detail; plan sections 2 and 4, phases 4 and 5): writing and reading reviews.
  - S20a: "con sesión se crean reseñas; cada quien edita o borra las suyas; un admin puede moderar [...] Se reseñan canciones y álbumes (calificación 1 a 5 y texto). Una reseña por usuario y obra." The song and album pages have the form: 1 to 5 stars and up to 2000 characters. With a review already written, the page shows it first with "Edit" and "Delete" (asks to confirm). An admin sees "Delete" on every review.
  - S20b: Forms are SvelteKit form actions that also work without JavaScript. Errors keep what was typed. Signed out, the page offers "Sign in to write a review" and returns to it.
  - S20c: The visitor sends only which song or album it is, never its data. The server takes title, artist and cover from what it already saved from MusicBrainz, and saves the `works` row once, with the privileged writer. The review itself is written, edited and deleted with the user's own token, so row level security decides.
  - S20d: Song and album pages show all reviews, newest first, with author, stars, date and text, plus the average and the count. A reviewed item keeps its page after its catalog row expires.
  - S20e: "poner las ultimas reseñas hechas en general, ultimas 4 o así". The home shows them as S16b says. With no reviews yet, it invites people to write the first one. All sample songs and reviews are removed.
  - S20f: `/upload` is removed: it uploaded audio, which the plan does not include, and reviewing starts from the search. Its address goes to the home.
  - S20g: Averages come from a view with `security_invoker = true`.

- S21: "aunque el nombre le la aplicación es en ingles creo que toda la pagina y las funcionalides deberían ser en español". Replaces the English copy of S12f, S18 and S20:
  - S21a: Everything a visitor sees, hears from a screen reader or gets as a message is in neutral Spanish, with "tú": pages, titles, buttons, forms, errors (API answers included), empty states, dates and numbers. `<html lang="es">`. The name SongReview stays, and so do song, album, artist and platform names.
  - S21b: Dates read "hace 5 min", "hace 3 h", "hace 2 días", then "28 dic 2026"; numbers use Spanish separators; singular and plural are right.
  - S21c: The name for an account without one is "Oyente". The sign-in client asks the backend for Spanish.
  - S21d: Addresses, code, comments, tests' names and technical documents stay in English.

- S22: "no creo que necesitar la cantidad de escuchas ya que estas no se estarán actualizando. y el orden de los artistas y albums considero que lo debes dividir en 2 partes, los más famosos y los más reseñados":
  - S22a: Listen counts are not shown anywhere. They stay in the database only to order search results and "Más famosos".
  - S22b: `/artists` and `/albums` have two parts. "Más reseñados" goes first, on page 1 only: up to 12, by number of reviews, then average, with both shown. An artist's reviews are those of all their songs and albums. Without reviews this part is not shown. "Más famosos" follows, 48 per page as today; it goes second because it is long.

- S23: "creo que al reseñar un album no debería aparecer abajo ya que se pierden, ponlas a la derecha":
  - S23a: On wide screens the album page has two columns under the album's card: the track list on the left and the reviews, with their form, on the right, both starting at the same height. The page uses the site's full width for it.
  - S23b: On phones and narrow windows they stack, track list first, and the album's card has a button that goes to the reviews: "Escribe una reseña", or "Ver tu reseña" when there is one, next to the average and the count.
  - S23c: The song page stays in one column, since nothing comes between the song and its reviews.

- S24 (parent, needed before publishing, see L35): one visitor starts at most 20 MusicBrainz lookups a minute (searches and album track lists). Past that, saved results stay with a notice, or the answer is 429 with a clear message. Searches answered by our database never count. A visitor is their account or the address CloudFront saw (`cloudfront-viewer-address`).

## Tasks

- [x] T1: Phase 1, base (S1-S6) | inline | commit: e90b42c
- [x] T2: Phase 2, database (S7) | commit: 37854f7
- [x] T2b: Key works by MusicBrainz id (S7, S9) | inline | commit: 795e56a
- [x] T2c: MusicBrainz search, real covers and listening links (S5, S12, S13) | worker | commit: 3fc67e2
- [x] T2d: Search our database first, with a saved catalog (S7, S14, S15) | worker | commit: 019c759
- [x] T2e: Two home pages chosen by recent activity (S16) | worker | commit: b6dcd94
- [x] T2f: Real artists and albums (S17), after T2d | worker | commit: 5130b6b
- [x] T2g: Review follow-ups (S19) | commit: 978823c
- [x] T3: Phase 3, Google sign-in (S8, S18) | worker | commit: b89abee, 189a676, 094dbd5
- [x] T4: Phases 4 and 5, write and read reviews (S9, S10, S20) | worker | commit: 95448c0
- [x] T5: One home, everything in Spanish and two rankings (S16, S21, S22, S23) | worker | commit: e0322db
- [x] T6: Phase 6, deployment (S3, S11) | deployments: preview, production kunrh5bcyd

## Log

- L1 (owner request, verbatim): "Create una rama especifica para desarrolar esto. mi idea sería tener el mismo proyecto en el repositorio solo que en el main lo quiero construir yo y en la otra rama quedará desplegado para amplify y lo construirá y modificará siempre la IA. Me preguntas cualquier cosa que surja" (attached: the plan)
- L2: Pricing checked before phase 1 (aws.amazon.com/amplify/pricing): Basic is $0 and never bills Amplify; 5 vCPU-hours including builds, 100 BCU-hours and 1 GB per backend, 2 environments per app, 1 concurrent deployment; exhausted allowances pause.
- L3 (phase 1 evidence): `check` 0 errors; `build` writes `.amplify`; the built server answers 200 on pages and 404 on unknown routes; `local run` healthy and trusts the dev server. Screenshots of 8 pages match the previous build pixel for pixel, except that the active tab is now highlighted (trailing slashes and an empty home link prevented it before).
- L4 (decisions): static prerendering, the 404 fallback, `BASE_PATH` and `trailingSlash` were removed because pages are now server-rendered. Links to home use `{base}/`, since `base` is empty.
- L5 (open): plan step 6.5 turns off GitHub Pages, which conflicts with S1 (`main` stays the owner's). Ask before phase 6.
- L6 (independent verification of T1): no blockers. Follow-up for T5: unknown items such as `/songs/99999` show the "not found" message but answer 200; make them answer 404 when the pages get server `load` functions.
- L7: native review of phase 1 did not run; the tool stopped with `managed_assets_outdated` and needs a sync outside the project (owner's decision).
- L8 (owner, verbatim): "sí avanza" (authorizes phase 2; pushing, GitHub Pages and the review sync stay undecided).
- L9 (phase 2 evidence): `pnpm run test:db` failed 11/11 before the migration and passes 11/11 after it. With the update and delete policies of `reviews` opened on purpose, the matching tests failed; the policies were then restored and compared equal. `db lint` reports nothing; `check` and `build` pass.
- L10 (choices beyond the plan): review text 1 to 2000 characters, display name 1 to 50; users' rows are deleted with their account; a trigger sets `updated_at`, so clients cannot forge it; `slug` is not unique, so two works can share one and phase 5 must resolve that in `/albums/[slug]`.
- L11 (independent verification of T2): S7 met, no defects; its attack probes (upserts, unfiltered writes, embedded reads) are now permanent tests. For T3: create the `profiles` row at sign-in, since a user without one cannot post a review. For T5: edit reviews with PATCH, not upsert, which is refused by design.
- L12 (owner, verbatim): "antes de implementar los logins, no veo que me busque las canciones ni me traiga las portadas correctas ¿el buscador con la api de dezeer esta en el plan?" Proposed doing search and real covers before T3; waiting for the owner's answer.
- L13 (Deezer terms, 27 October 2026, https://developers.deezer.com/termsofuse): section III.4 forbids extracting content, metadata included, to "make a separate database" or "any local copy"; use is non-commercial only. Phase 4 as planned (saving title, artist and cover in `works`) conflicts with this. The owner must decide before T4: store only Deezer ids and read the rest live, use an open source such as MusicBrainz, or ask Deezer for permission.
- L14 (owner, verbatim): "sí quiero ver que todo funcine antes de comenzar a implmentar el login con google y proximamente con spotify ya que amplify parece soportar ambos". Amplify supports `spotify` as a built-in provider; Spotify development mode allows 5 users and needs a Premium owner.
- L15 (owner, verbatim): "creo que es mejor la segunda no quisiera depender de los terminos de una empresa. utiliza musicbrainz y continua con la estructura  original. claro despues de esto lo correcto sería poder escuchar la canción por lo que si no está en el plan de trabajo añade que debe quedar en alguna parte uno o varios enlaces para escuchar la canción en diferentes plataformas". Replaces Deezer everywhere, including `odd/amplify-plan.md`.
- L16 (probes, 27 December 2026): MusicBrainz core data is CC0, so storing it is allowed. Its search has no popularity order, and its servers answered 503 "currently busy" often that day, hence S12b and S12c. Title-only searches of much-covered songs ("blinding lights", "yesterday") can miss the famous version, because only the first 100 matches are ranked. ListenBrainz's own search ranked worse. Covers took 2 to 4 seconds.
- L17 (T2c evidence): 35 unit tests, `check` and `build` pass. Seen in a browser with `vite preview` (built app with its styles): search, song and album pages, and a phone-width search, where the content overflowed on every page (a bug from the original layout, fixed in `+layout.svelte`). Spotify, Apple Music and Deezer links opened a search for the text; the Tidal page came up blank in the test browser, so it is unconfirmed. After a new file is created, the dev server can keep an empty copy and answer 500 in the browser: save the file again or restart it.
- L18 (accepted change to S12c): soundtrack albums count as studio albums, since Help! and Purple Rain are tagged so.
- L19 (open, owner deciding): own song index in Postgres loaded from the MusicBrainz canonical dump, plus a shared search cache in Postgres; the owner asked about keeping the dump in S3. The dump's license, columns and loaded size are not confirmed yet.
- L20 (owner, verbatim): "lo que quiero mejorar actualmente es la busqueda, es el punto debil de la aplicación y es lo que mucha gente hará ¿el buscador puede partir de las canciones reseñadas? es decir buscar primero en lo que ya existe y si no pues pasar a buscar por api? tambien considero que se guarden almenos unos cuantos albums, no sé si amplify cobra por transaccion ya que pensé en guardarlos temporalmente en la base de datos para optimizar tambien la busqueda". Settles L19: no S3 and no dump; the starting catalog comes from ListenBrainz's public statistics.
- L21 (owner, verbatim): "de momento puedes ir organizando el modo claro? o lo que consideres de diseño". Relaxes S5 for visual improvements. Done in 32cc921: readable text colors, dark mode violet, forms that no longer overflow their card, focus ring, reduced motion.
- L22 (design): `design/home-light/` holds three home directions in light mode: `01-refined-list.html`, `02-search-first.html`, `03-review-journal.html`. Waiting for the owner to choose one. `design/system.md` records the tokens.
- L23 (owner, verbatim): "me gustan el 2 y el 3 implementa ambos, si el usuario ya tiene una reseña que le muestre el 3. si no ha hecho reseñas aun o en un lapso de 5 días que muestre el 2". Chosen artboards: `02-search-first.html` and `03-review-journal.html`; `01-refined-list.html` stays as an alternative. T3 must pass the session and T5 the user's latest review date and real reviews (S16a, S16e).
- L24 (T2e evidence): 9 unit tests cover the 5-day rule; both homes were compared with their artboards in light and dark, desktop and phone. Typing was tested with stubbed answers and once with the real saved catalog. Not checked: a screen reader, and that the built app ignores `?home=`.
- L25 (owner, verbatim): "pues ya que tenemos bastantes registros reemplaza los artistas de prueba y albums y mustra algunos reales". Starts when T2d ends: the owner's machine has 4 cores, so only one worker runs at a time.
- L26 (owner, verbatim): "al ingresar al artista muestra sus albums y de los albums se muestran despues las canciones". The saved catalog has only the best-known songs, so S17h adds the full track list from MusicBrainz.
- L27 (T2d evidence): 82 unit and 28 database tests pass. Saved catalog: 1290 albums and 2686 songs, 0.79 MB file, 8.8 MB in the database. From the database "thriller", "yesterday" and "blinding lights" answer in under 0.1 s with the famous version first (before: 1.6 to 6.5 s, wrong version first).
- L28 (accepted deviations): only the first 150 artists were looked up (S15c), because ListenBrainz answered too slowly for all 473; for 48 of them it asked for a token and MusicBrainz track lists were used. Listen counts mix two ListenBrainz sources, so the order between artists is approximate. If MusicBrainz fails on "search more", the saved results stay with a notice.
- L29 (T2f evidence): artist, album and song pages seen in a browser with the full catalog; 596 artists. Not shown: the 503 page. Open for T4: a deployed server may stop before a background save ends, and saving needs the environment's role to allow `amplifygen3:Connect`; the catalog must be loaded once per cloud environment. Open for T5: a reviewed work that is not in the catalog has no song page yet.
- L30 (independent verification of T2d and T2f): no security hole; signed-out and signed-in users cannot write the catalog or track lists, and the server writer never reaches the browser. One defect fixed: control characters in album and artist addresses now answer 404.
- L31: an alert program for the owner's other Linux user was tried and removed at the owner's request. Questions go in the chat.
- L32 (native review, asked for by the owner before pushing): the whole branch exceeded the reviewer's size limit, so its final code was reviewed in four slices (database; search server; browsing pages; home, styles and adapter). All approved. One correction: "Try again" on an album only worked on the first click. Left out of the review: documents, designs, the generated types, the lock file, the seed and `scripts/build-catalog.ts`.
- L33 (owner's choices): sign-in with Google only; Spotify later. Reviewers use the owner's own model.
- L34 (owner, verbatim): "ok sube la rama a github y comienza con el login de google". The push failed: this Linux user has no GitHub credentials; the owner has to sign in.
- L35 (review findings left open): names made only of symbols, such as the band "!!!", have no artist page; an album list saved again with fewer tracks would keep the old last ones (each album is saved once today); a visitor can fill the shared MusicBrainz queue, so a per-visitor limit or a session is needed before deploying.
- L36 (T2g and T3 evidence): 117 unit and 33 database tests, `check` and `build` pass. Session, header, homes, sign-out and a tampered cookie were checked with a local throwaway user. Google is configured locally with the owner's client id; the secret lives only in `.secrets/client_secrets.env`. Not yet seen: a complete sign-in with a real Google account, and token mode on a deployment. The branch is on GitHub up to 1fbee6a.
- L37: signed-in pages answer `cache-control: private, no-store`, so no shared cache keeps a user's name. S19f also refuses invisible characters.
- L38 (native review of T2g and T3): approved. Fixed from its notes: invisible names fall back to "Listener", a failed profile insert is logged and paused 30 seconds, the Google button works again after going back, and "Sign in to write a review" returns to the song without JavaScript. Left open: auth server failures are not logged yet, and no automated test covers the `private, no-store` header.
- L39 (independent verification of T3 and T2g): all specs met except S19f, which still accepted text made only of variation selectors, tags and a few other invisible characters. Fixed with one rule, `has_visible_text`, built from Unicode's Default_Ignorable_Code_Point, in the database and the app; 34 database tests. Only a deployment can prove password sign-in is off there, and token mode.
- L40 (owner, verbatim): "continua", after the sign-in was ready to try. The local database has one real user with a profile, so a complete Google sign-in worked; sign-out with that account is not confirmed. T4 now joins phases 4 and 5. Pushing after each part is still unanswered.
- L41 (owner, verbatim): "sí, sube a git ya que el login funcionó y el cerrar sesión tambien funcionó. como los cambios realizados el home debería cambiar y no sé poner las ultimas reseñas hechas en general, ultimas 4 o así". Confirms S8 with a real account, authorizes pushing each finished part to `amplify`, and rewrites S20e.
- L42 (T4 evidence): 141 unit and 42 database tests, `check` and `build` pass. With two throwaway users: write, edit, delete, a crafted delete of the other's review (refused), invalid values, signed out and without JavaScript. Seen in screenshots, light and dark, desktop and phone. Only in unit tests: an admin's delete and an expired session. SvelteKit's origin check is off in the dev server and was confirmed on the built app (403).
- L43 (independent verification and native review of T4): nobody could change, delete or impersonate another user's review; the admin deleted but could not edit; the token never reached a page. Fixed: a repeated form field was accepted; a new review could silently replace an older one; unsaved edits could be lost while an album loaded its track list (checked in a browser). Failures are now logged without personal data. Left open: `search_catalog` adds up all reviews on each search, fine for ten people but to be changed if reviews grow to many thousands.
- L44: T4 is on GitHub up to 7714042. Its last commit, a one-line fix, was tried live but not natively reviewed.
- L45 (owner, verbatim): "2 cosas, en la pagina home esta quedando muy vacía, creo que es mejor que aparezca grande el buscador de canciones y abajo las ultimas canciones reseñadas. la segunda es que aunque el nombre le la aplicación es en ingles creo que toda la pagina y las funcionalides deberían ser en español". Replaces the two homes of L23. "Álbumes populares" (S16c) is the parent's addition against the emptiness; the owner may drop it. Deployment is still waiting for the owner's answer.
- L46 (owner, verbatim): "no creo que necesitar la cantidad de escuchas ya que estas no se estarán actualizando. y el orden de los artistas y albums considero que lo debes dividir en 2 partes, los más famosos y los más reseñados".
- L47 (owner, verbatim): "creo que al reseñar un album no debería aparecer abajo ya que se pierden, ponlas a la derecha".
- L48 (T5 evidence): 146 unit and 43 database tests, `check` and `build` pass. Pages seen in a browser at 1440, 768 and 390 px, light and dark, with the owner's real reviews. The home has one version for everyone. `src/error.html` replaces the framework's English fallback page.
- L49 (native review of T5): approved. Fixed from its notes: "Álbumes populares" always finds six unreviewed albums, and an artist's page keeps what was reviewed after its catalog rows expire. Left open: the home waits for the popular albums, and equal review counts are not tested for artists.
- L50 (independent verification of T5): met, except that listen counts still travelled in the page data (S22a). Fixed: they stay on the server.
- L51 (owner, verbatim): "si, publica en amplify". Authorizes the preview environment; production still needs its own yes. The account already had two apps not made here, `songsreview` (us-east-2, with a backend) and `frontend` (us-east-1): left untouched. App `songreview` created in us-east-2 with a backend; nothing deployed yet. It uses the second and last backend of the Basic plan.
- L52 (owner, verbatim): "por cierto, puedes borrar otros proyectos que haya de amplify esta vez ya que lo que haya antes ahí era solo una prueba". Apps `songsreview` (one user, no reviews) and `frontend` (no backend) were deleted after checking their contents. "si, conectamos github despues": the first preview is uploaded from this machine; later `amplify` feeds preview, production stays manual and `main` is never deployed to Amplify.
- L53: the first preview deployment (trsxq2m3ps) created the database and applied the 10 migrations, then failed to build: pnpm 11.12.0 is a release its authors marked as broken. `packageManager` now pins 11.29.1, tried on a clean copy with the same lock file. `main` still pins 11.12.0, so its GitHub Pages workflow may fail the same way.
- L54: preview is live at https://preview-gbt2--songreview.amplify.app (deployment y4pfux0mpn, region us-east-2), with the catalog loaded. Checked there: pages, search, password sign-up refused, anonymous writes refused, forms from another site refused, no secret in the browser code. Found only in the cloud: search results were not saved, since the server stops once it has answered; now the answer waits for the save.
- L55 (corrects L54): the main cause was not timing. In the deployed bundle the AWS request signer broke ("Dynamic require", "SignatureV4 is not a constructor"), so every privileged write failed there, reviews of new songs included. Vite now bundles those packages first. `pnpm run test:build` writes a review through the built server and fails without the fix.
- L56: on Amplify `x-forwarded-for` ends in proxies that change with every request, so the limit of S24 never applied there. It now uses `cloudfront-viewer-address`. A temporary diagnostic that logged masked addresses was deployed once and removed.
- L57: Amplify runs several copies of the server, so a limit in memory cannot hold: S24 is now counted in the database (`lookup_counts`, `start_lookup`, server only, a hash per visitor, deleted after a minute). The one-request-per-second queue towards MusicBrainz is still per copy; with many visitors at once MusicBrainz may answer "busy", which the pages explain.
- L58 (native review of the deployment fixes): approved. Left open: the limit counts by calendar minute, so 40 lookups can fit around the change of minute; the visitor hash has no secret, so an IPv4 address could be guessed from it during the minute or so it exists; compressed IPv6 addresses are not expanded.
- L59 (independent verification of the preview): every check passed, no blockers. Still needs a real Google sign-in on the preview: the round trip, the first profile, a review of a new song, and edit and delete.
- L60 (owner, verbatim): "ok todo funciona correctamente", after being asked to sign in, write, edit and reload on the preview. Preview approved.
- L61 (owner, verbatim): "Lo conectamos otro día, despliega en producción" and "procede, no queda mucha cuota así que minimiza las pruebas ya que vimos que todo esta correcto en la preview". Production is live at https://songreview.amplify.app (backend https://songreview.backend.amplify.app) with the catalog loaded. Checked briefly: pages, saving, password sign-up refused, anonymous writes refused. Pending: the owner's sign-in there, his row in `admins`, and connecting GitHub (preview tracks `amplify`, production none, never `main`).
- L62: the owner signed in on production and is its administrator. Local stack stopped (data kept). Pending for another day: connect GitHub, optional Spotify, a full verification of production.
